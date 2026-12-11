// Utility functions for library operations

import type { Book, Shelf, Transaction } from "../types"
import { db } from "../database"

export function calculateFine(dueDate: string, returnDate: string = new Date().toISOString()): number {
  const due = new Date(dueDate)
  const returned = new Date(returnDate)
  const diffTime = returned.getTime() - due.getTime()
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))

  if (diffDays <= 0) return 0

  // Daily fine from settings
  const settings = db.getSettings()
  return diffDays * (settings?.finePerDay ?? 0.5)
}

// Membership length comes from the student index number:
// - Starts with "B" (e.g. BC/ICT/22/030, BT/...) -> BTECH (4 years)
// - Starts with "PD" (e.g. PD/IT/24/001) -> Diploma (2 years)
// - Series of numbers (starts with a digit, e.g. 07/2024/1234 or 0724001) -> HND (3 years)
// Anything else falls back to the validity configured in Settings.
export type StudentProgramme = "Diploma" | "HND" | "BTECH"

export interface StudentIndexInfo {
  programme: StudentProgramme
  years: number
  yearStarted?: number
  graduationYear?: number
  currentYear?: number
}

// Index numbers are written with slashes/spaces and in any case (PD/IT/24/001,
// BC/ICT/22/030, 07/2024/1234), and spreadsheets can hand us a number.
export function normalizeIndexNumber(indexNumber: string): string {
  return String(indexNumber ?? "")
    .trim()
    .toUpperCase()
    .replace(/^[^A-Z0-9]+/, "")
}

function parseEntryYearToken(token: string | undefined): number | undefined {
  if (!token) return undefined
  const clean = token.trim()
  if (/^20\d{2}$/.test(clean)) {
    const yr = Number(clean)
    return yr >= 2010 && yr <= 2050 ? yr : undefined
  }
  if (/^\d{2}$/.test(clean)) {
    const yy = Number(clean)
    return yy >= 10 && yy <= 50 ? 2000 + yy : undefined
  }
  return undefined
}

function computeCurrentYear(yearStarted: number | undefined, maxYears: number): number | undefined {
  if (!yearStarted) return undefined
  const now = new Date()
  const academicOffset = now.getMonth() >= 8 ? 1 : 0
  return Math.min(maxYears, Math.max(1, now.getFullYear() - yearStarted + academicOffset))
}

export function parseStudentIndexInfo(indexNumber: string): StudentIndexInfo | null {
  const normalized = normalizeIndexNumber(indexNumber)
  if (!normalized) return null

  const parts = normalized.split(/[/\s-]+/).filter(Boolean)

  // Diploma: starts with PD, e.g. PD/IT/24/001 (2 years)
  if (normalized.startsWith("PD")) {
    const yearStarted = parseEntryYearToken(parts[2])
    return {
      programme: "Diploma",
      years: 2,
      yearStarted,
      graduationYear: yearStarted ? yearStarted + 2 : undefined,
      currentYear: computeCurrentYear(yearStarted, 2),
    }
  }

  // BTECH: starts with B (e.g. BC/ICT/22/030, BT/...) (4 years)
  if (normalized.startsWith("B")) {
    const yearStarted = parseEntryYearToken(parts[2])
    return {
      programme: "BTECH",
      years: 4,
      yearStarted,
      graduationYear: yearStarted ? yearStarted + 4 : undefined,
      currentYear: computeCurrentYear(yearStarted, 4),
    }
  }

  // HND: uses a series of numbers (starts with a digit) (3 years)
  if (/^\d/.test(normalized)) {
    let yearStarted = parseEntryYearToken(parts[1])
    if (!yearStarted && /^\d{6,}$/.test(normalized)) {
      // Handle unseparated numeric HND IDs like 072024001 or 0724001
      yearStarted =
        parseEntryYearToken(normalized.slice(2, 6)) ??
        parseEntryYearToken(normalized.slice(2, 4))
    }
    return {
      programme: "HND",
      years: 3,
      yearStarted,
      graduationYear: yearStarted ? yearStarted + 3 : undefined,
      currentYear: computeCurrentYear(yearStarted, 3),
    }
  }

  return null
}

export function getProgrammeForIndexNumber(
  indexNumber: string,
): { programme: StudentProgramme; years: number } | null {
  const info = parseStudentIndexInfo(indexNumber)
  return info ? { programme: info.programme, years: info.years } : null
}

// Membership expiry = end of graduation year (yearStarted + programme length)
// when the index number encodes the entry year (e.g. BC/ICT/22/030 -> 2022 + 4 = 2026-12-31),
// else joinDate + programme length, else configured validity period (default 90 days).
export function getMembershipExpiry(joinDate: string, indexNumber?: string): string {
  const info = parseStudentIndexInfo(indexNumber ?? "")
  if (info?.graduationYear) {
    return `${info.graduationYear}-12-31`
  }

  const d = new Date(joinDate)
  if (isNaN(d.getTime())) return ""

  if (info) {
    const e = new Date(d)
    e.setFullYear(e.getFullYear() + info.years)
    return e.toISOString().split("T")[0]
  }

  const settings = db.getSettings()
  const days = settings?.membershipValidityDays ?? 90
  const e = new Date(d)
  e.setDate(e.getDate() + days)
  return e.toISOString().split("T")[0]
}

// Patrons borrow one book per week: a new loan is allowed once the borrowing interval
// has passed since their most recent borrow, whether or not that book was returned.
// The interval is staff-editable in Settings → Lending Policies; this is its default.
export const DEFAULT_BORROW_INTERVAL_DAYS = 7

export function canMemberBorrowBook(memberId: string): { canBorrow: boolean; reason?: string } {
  const member = db.getMemberById(memberId)
  if (!member) return { canBorrow: false, reason: "Member not found" }
  if (!member.isActive) return { canBorrow: false, reason: "Member account is inactive" }

  // Membership validity: the expiry stored on the member, else joinDate + programme/validity length
  const expiry = new Date(member.expiryDate || getMembershipExpiry(member.joinDate, member.studentIndexNumber))
  if (new Date() > expiry) {
    return { canBorrow: false, reason: "Membership expired. Please renew." }
  }

  const memberTransactions = db.getAllTransactions().filter((t) => t.memberId === memberId)
  const now = new Date()

  // One book per week, measured from the last borrow rather than from its return
  const intervalDays = db.getSettings()?.borrowIntervalDays ?? DEFAULT_BORROW_INTERVAL_DAYS
  const lastBorrow = memberTransactions
    .filter((t) => t.type === "borrow")
    .reduce((latest, t) => Math.max(latest, new Date(t.borrowDate).getTime()), 0)
  if (lastBorrow > 0) {
    const nextAllowed = new Date(lastBorrow)
    nextAllowed.setDate(nextAllowed.getDate() + intervalDays)
    if (now < nextAllowed) {
      return {
        canBorrow: false,
        reason: `One book per week. Next borrow allowed on ${nextAllowed.toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })}.`,
      }
    }
  }

  // One book at a time: the weekly rule keeps loans a week apart, and this stops a
  // member starting the next week's loan while last week's book is still out. The
  // transaction ledger decides; a non-zero counter also counts as a loan, so a record
  // whose loan rows went missing (restore, older import) cannot slip through.
  const openLoans = memberTransactions.filter(
    (t) => t.type === "borrow" && t.status !== "returned" && !t.returnDate,
  ).length
  if (openLoans > 0 || member.currentBooksCount > 0) {
    return {
      canBorrow: false,
      reason: "One book at a time. Return the book already on loan before borrowing another.",
    }
  }

  if (memberTransactions.some((t) => t.status === "overdue")) {
    return { canBorrow: false, reason: "Member has overdue books" }
  }

  return { canBorrow: true }
}

export function borrowBook(
  bookId: string,
  memberId: string,
): { success: boolean; message: string; transaction?: Transaction } {
  const book = db.getBookById(bookId)
  const member = db.getMemberById(memberId)

  if (!book) return { success: false, message: "Book not found" }
  if (!member) return { success: false, message: "Member not found" }
  if ((book as any).isReference) return { success: false, message: "This is a reference-only book and cannot be borrowed" }
  if ((book as any).availableCopies !== undefined && (book as any).availableCopies <= 0)
    return { success: false, message: "No copies available" }

  const canBorrow = canMemberBorrowBook(memberId)
  if (!canBorrow.canBorrow) return { success: false, message: canBorrow.reason || "Cannot borrow book" }

  // Calculate due date from settings (default 14 days)
  const settings = db.getSettings()
  const loanDays = settings?.loanPeriodDays ?? 14
  const borrowDate = new Date()
  const dueDate = new Date(borrowDate)
  dueDate.setDate(dueDate.getDate() + loanDays)

  // Create transaction
  const transaction = db.addTransaction({
    bookId,
    memberId,
    type: "borrow",
    borrowDate: borrowDate.toISOString(),
    dueDate: dueDate.toISOString(),
    status: "active",
    fineAmount: 0,
  })

  // Update book and member counts
  if ((book as any).availableCopies !== undefined) {
    db.updateBook(bookId, { availableCopies: (book as any).availableCopies - 1 } as Partial<Book>)
  }
  db.updateMember(memberId, { currentBooksCount: member.currentBooksCount + 1 })

  return { success: true, message: "Book borrowed successfully", transaction }
}

export function returnBook(transactionId: string): { success: boolean; message: string; fine?: number } {
  const transactions = db.getAllTransactions()
  const transaction = transactions.find((t) => t.id === transactionId)

  if (!transaction) return { success: false, message: "Transaction not found" }
  if (transaction.status === "returned") return { success: false, message: "Book already returned" }

  const book = db.getBookById(transaction.bookId)
  const member = db.getMemberById(transaction.memberId)

  if (!book || !member) return { success: false, message: "Book or member not found" }

  const returnDate = new Date().toISOString()
  const fine = calculateFine(transaction.dueDate, returnDate)

  // Update transaction
  db.updateTransaction(transactionId, {
    returnDate,
    status: "returned",
    fineAmount: fine,
  })

  // Update book and member counts
  if ((book as any).availableCopies !== undefined) {
    db.updateBook(transaction.bookId, { availableCopies: (book as any).availableCopies + 1 } as Partial<Book>)
  }
  db.updateMember(transaction.memberId, { currentBooksCount: member.currentBooksCount - 1 })

  return { success: true, message: "Book returned successfully", fine }
}

export function searchBooks(
  query: string,
  filters?: { genre?: string; author?: string; availableOnly?: boolean },
): Book[] {
  const books = db.getAllBooks()
  const authors = db.getAllAuthors()

  const resolveAuthorNames = (book: Book): string[] => {
    if (!book.authorIds || book.authorIds.length === 0) return []
    return authors
      .filter((a) => book.authorIds!.includes(a.id))
      .map((a) => `${a.firstName} ${a.lastName}`.trim())
  }

  return books.filter((book) => {
    const authorNames = resolveAuthorNames(book)
    const matchesQuery =
      !query ||
      book.title.toLowerCase().includes(query.toLowerCase()) ||
      authorNames.some((name) => name.toLowerCase().includes(query.toLowerCase())) ||
      book.isbn.includes(query)

    const matchesGenre = !filters?.genre || book.genre === filters.genre
    const matchesAuthor =
      !filters?.author ||
      authorNames.some((name) => name.toLowerCase().includes(filters.author!.toLowerCase()))
    const matchesAvailable = !filters?.availableOnly || book.availableCopies > 0

    return matchesQuery && matchesGenre && matchesAuthor && matchesAvailable
  })
}

// ---- Shelf finder ----
// The desk does not need every book in the system: each shelf records the
// topics/genres kept on it, and a keyword search points the student at the
// shelf that could hold what they asked for.

export interface ShelfMatch {
  shelf: Shelf
  reasons: string[]
  score: number
}

const normalizeShelfText = (value: string | undefined): string =>
  String(value ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()

// A catalogued book sits on a shelf when its location is the shelf's number/name
// (books imported from a spreadsheet carry this in the "location" column).
export function getBooksOnShelf(shelf: Shelf, books: Book[] = []): Book[] {
  const code = normalizeShelfText(shelf.code)
  if (!code) return []
  return books.filter((book) => normalizeShelfText(book.location) === code)
}

// Ranks shelves by how well they answer the query: shelf number/name, then the
// subjects shelved there, then its description, then catalogued books on it.
// An empty query returns every shelf in code order.
export function searchShelves(query: string, shelves: Shelf[] = [], books: Book[] = []): ShelfMatch[] {
  const q = normalizeShelfText(query)
  const tokens = q.split(" ").filter((token) => token.length > 1)

  const matches: ShelfMatch[] = []
  for (const shelf of shelves) {
    if (!q) {
      matches.push({ shelf, reasons: [], score: 0 })
      continue
    }

    const reasons: string[] = []
    let score = 0

    if (normalizeShelfText(shelf.code).includes(q)) {
      score += 100
      reasons.push(`Shelf number/name: ${shelf.code}`)
    } else if (tokens.some((token) => normalizeShelfText(shelf.code).includes(token))) {
      score += 30
    }

    const subjectHits = shelf.subjects.filter(
      (subject) =>
        normalizeShelfText(subject).includes(q) ||
        tokens.some((token) => normalizeShelfText(subject).includes(token)),
    )
    if (subjectHits.length > 0) {
      score += subjectHits.some((subject) => normalizeShelfText(subject).includes(q)) ? 80 : 40
      reasons.push(`Shelved subject: ${subjectHits.join(", ")}`)
    }

    if (normalizeShelfText(shelf.name).includes(q)) {
      score += 60
      reasons.push(`Shelf description: ${shelf.name}`)
    } else if (tokens.some((token) => normalizeShelfText(shelf.name).includes(token))) {
      score += 20
    }

    if (shelf.notes && normalizeShelfText(shelf.notes).includes(q)) {
      score += 15
      reasons.push("Shelf note matches")
    }

    const bookHits = getBooksOnShelf(shelf, books).filter((book) =>
      [book.title, book.genre ?? "", book.description ?? ""].some(
        (field) =>
          normalizeShelfText(field).includes(q) ||
          tokens.some((token) => normalizeShelfText(field).includes(token)),
      ),
    )
    if (bookHits.length > 0) {
      score += 50
      reasons.push(`Catalogued on this shelf: ${bookHits.slice(0, 3).map((book) => book.title).join(", ")}`)
    }

    if (score > 0) matches.push({ shelf, reasons, score })
  }

  return matches.sort(
    (a, b) => b.score - a.score || a.shelf.code.localeCompare(b.shelf.code, undefined, { numeric: true }),
  )
}

export function getOverdueTransactions(): Transaction[] {
  const transactions = db.getAllTransactions()
  const now = new Date()

  return transactions.filter((transaction) => {
    if (transaction.status !== "active") return false
    const dueDate = new Date(transaction.dueDate)
    return now > dueDate
  })
}

// Library of Congress classification. A call number starts with its class letters
// (TJ265 .C46 → T, Technology); I, O, W, X and Y are unassigned in LC.
export const LC_CLASSES = [
  { code: "A", name: "General Reference Works" },
  { code: "B", name: "Philosophy and Religion" },
  { code: "C", name: "Auxiliary Science of History (e.g. Biography, Genealogy)" },
  { code: "D", name: "History and Topography of all countries except the Americas" },
  { code: "E", name: "History and Topography of the continent of America" },
  { code: "F", name: "History and Topography of the continent of America" },
  { code: "G", name: "Geography, Anthropology, Recreation" },
  { code: "H", name: "Social Science" },
  { code: "J", name: "Political Science" },
  { code: "K", name: "Law" },
  { code: "L", name: "Education" },
  { code: "M", name: "Music" },
  { code: "N", name: "Fine Art" },
  { code: "P", name: "Languages" },
  { code: "Q", name: "Science" },
  { code: "R", name: "Medicine" },
  { code: "S", name: "Agriculture" },
  { code: "T", name: "Technology" },
  { code: "U", name: "Military Science" },
  { code: "V", name: "Naval Science" },
  { code: "Z", name: "Librarianship & Bibliography" },
] as const

// Grouped outline for display in the Arrangement of Books guide (E-F combined).
export const LC_CLASS_OUTLINE = [
  { code: "A", name: "General Reference Works" },
  { code: "B", name: "Philosophy and Religion" },
  { code: "C", name: "Auxiliary Science of History (e.g. Biography, Genealogy)" },
  { code: "D", name: "History and Topography of all countries except the Americas" },
  { code: "E-F", name: "History and Topography of the continent of America" },
  { code: "G", name: "Geography, Anthropology, Recreation" },
  { code: "H", name: "Social Science" },
  { code: "J", name: "Political Science" },
  { code: "K", name: "Law" },
  { code: "L", name: "Education" },
  { code: "M", name: "Music" },
  { code: "N", name: "Fine Art" },
  { code: "P", name: "Languages" },
  { code: "Q", name: "Science" },
  { code: "R", name: "Medicine" },
  { code: "S", name: "Agriculture" },
  { code: "T", name: "Technology" },
  { code: "U", name: "Military Science" },
  { code: "V", name: "Naval Science" },
  { code: "Z", name: "Librarianship & Bibliography" },
] as const

export function getLcClass(callNumber: string) {
  const match = callNumber.trim().toUpperCase().match(/^[A-Z]/)
  return match ? LC_CLASSES.find((c) => c.code === match[0]) : undefined
}

// Light format check only: class letters, then the class number (TJ265,
// QA76.73.C15, PZ7). Anything stricter would reject valid numbers.
export function isValidLcCallNumber(callNumber: string): boolean {
  return /^[A-Z]{1,3}\s*\d/.test(callNumber.trim().toUpperCase())
}

export function generateMembershipId(type: "patron" = "patron"): string {
  const prefix = "PAT"
  const members = db.getAllMembers()
  const existingIds = members
    .filter((m) => m.membershipId.startsWith(prefix))
    .map((m) => Number.parseInt(m.membershipId.slice(3)))
    .filter((n) => !isNaN(n))

  const nextNumber = existingIds.length > 0 ? Math.max(...existingIds) + 1 : 1
  return `${prefix}${nextNumber.toString().padStart(3, "0")}`
}
