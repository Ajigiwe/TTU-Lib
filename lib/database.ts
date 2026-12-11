// Local Storage Database Implementation for LibraryMan

import type {
  Book,
  Member,
  Transaction,
  Author,
  BookSearchFilters,
  MemberSearchFilters,
  TransactionSearchFilters,
  AuthorSearchFilters,
  Visitor,
  ActiveVisit,
  BagDeposit,
  Shelf,
  Settings,
} from "./types"

export type ChangeAction = "add" | "update" | "delete"
export type ChangeListener = (table: string, action: ChangeAction, recordId: string, data?: any) => void

type StoreName =
  | "books"
  | "members"
  | "authors"
  | "transactions"
  | "visitors"
  | "active_visits"
  | "bag_deposits"
  | "shelves"
  | "settings"

function isBrowser() {
  return typeof window !== "undefined"
}

// A book sits on a shelf when its location is that shelf's code. Compare the two
// the way the shelf finder does, so a rename also catches " s-12 " for "S-12".
function normalizeShelfCode(value?: string): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
}


class LocalDatabase {
  private changeListeners: ChangeListener[] = []
  private remoteChangeListeners: Array<(table: string) => void> = []

  onChange(listener: ChangeListener) {
    this.changeListeners.push(listener)
    return () => {
      this.changeListeners = this.changeListeners.filter((l) => l !== listener)
    }
  }

  /**
   * Notified when records are applied from the cloud. Deliberately separate
   * from onChange: the firebase-sync push listener subscribes to onChange, so
   * pulled records must never reach it or they would be pushed straight back.
   */
  onRemoteChange(listener: (table: string) => void) {
    this.remoteChangeListeners.push(listener)
    return () => {
      this.remoteChangeListeners = this.remoteChangeListeners.filter((l) => l !== listener)
    }
  }

  notifyRemoteChange(table: string) {
    this.remoteChangeListeners.forEach((l) => {
      try { l(table) } catch {}
    })
  }

  private notify(table: string, action: ChangeAction, recordId: string, data?: any) {
    this.changeListeners.forEach((l) => {
      try { l(table, action, recordId, data) } catch {}
    })
  }
  private getStorageKey(table: string): string {
    return `librarymanapp_${table}`
  }

  // Generic CRUD operations
  private getAll<T>(table: StoreName): T[] {
    if (!isBrowser()) return []
    try {
      const raw = localStorage.getItem(this.getStorageKey(table))
      return raw ? JSON.parse(raw) : []
    } catch {
      return []
    }
  }

  private save<T>(table: StoreName, data: T[]): void {
    if (!isBrowser()) return
    try {
      localStorage.setItem(this.getStorageKey(table), JSON.stringify(data))
    } catch (e) {
      console.error(`Failed to save ${table} to localStorage:`, e)
    }
  }

  private generateId(): string {
    return Date.now().toString(36) + Math.random().toString(36).substr(2)
  }

  // Book operations
  getAllBooks(): Book[] {
    return this.getAll<Book>("books")
  }

  getBookById(id: string): Book | null {
    const books = this.getAllBooks()
    return books.find((book) => book.id === id) || null
  }

  addBook(bookData: Omit<Book, "id" | "addedDate" | "updatedDate">): Book {
    const books = this.getAllBooks()
    const newBook: Book = {
      ...bookData,
      id: this.generateId(),
      addedDate: new Date().toISOString(),
      updatedDate: new Date().toISOString(),
      isNew: (bookData as any).isNew ?? true,
    }
    books.push(newBook)
    this.save("books", books)
    this.notify("books", "add", newBook.id, newBook)
    return newBook
  }

  updateBook(id: string, updates: Partial<Book>): Book | null {
    const books = this.getAllBooks()
    const index = books.findIndex((book) => book.id === id)
    if (index === -1) return null

    books[index] = {
      ...books[index],
      ...updates,
      updatedDate: new Date().toISOString(),
    }
    this.save("books", books)
    this.notify("books", "update", id, books[index])
    return books[index]
  }

  deleteBook(id: string): boolean {
    const books = this.getAllBooks()
    const filteredBooks = books.filter((book) => book.id !== id)
    if (filteredBooks.length === books.length) return false
    this.save("books", filteredBooks)
    this.notify("books", "delete", id)
    return true
  }

  // Shelf directory operations
  getAllShelves(): Shelf[] {
    return this.getAll<Shelf>("shelves")
  }

  getShelfById(id: string): Shelf | null {
    return this.getAllShelves().find((shelf) => shelf.id === id) || null
  }

  addShelf(shelfData: Omit<Shelf, "id" | "addedDate" | "updatedDate">): Shelf {
    const shelves = this.getAllShelves()
    const newShelf: Shelf = {
      ...shelfData,
      id: this.generateId(),
      addedDate: new Date().toISOString(),
      updatedDate: new Date().toISOString(),
    }
    shelves.push(newShelf)
    this.save("shelves", shelves)
    this.notify("shelves", "add", newShelf.id, newShelf)
    return newShelf
  }

  updateShelf(id: string, updates: Partial<Shelf>): Shelf | null {
    const shelves = this.getAllShelves()
    const index = shelves.findIndex((shelf) => shelf.id === id)
    if (index === -1) return null

    const previousCode = shelves[index].code
    shelves[index] = {
      ...shelves[index],
      ...updates,
      updatedDate: new Date().toISOString(),
    }
    this.save("shelves", shelves)

    // A shelf's number/name is also the location stored on every book shelved
    // there. Carry the books over to the new code, otherwise they would keep the
    // old one and silently drop out of the shelf's catalogued count.
    const nextCode = shelves[index].code
    if (previousCode && normalizeShelfCode(previousCode) !== normalizeShelfCode(nextCode)) {
      const books = this.getAllBooks()
      const moved: Book[] = []
      const rebasedBooks = books.map((book) => {
        if (normalizeShelfCode(book.location) !== normalizeShelfCode(previousCode)) return book
        const updated: Book = {
          ...book,
          location: nextCode,
          updatedDate: new Date().toISOString(),
        }
        moved.push(updated)
        return updated
      })
      if (moved.length > 0) {
        this.save("books", rebasedBooks)
        moved.forEach((book) => this.notify("books", "update", book.id, book))
      }
    }

    this.notify("shelves", "update", id, shelves[index])
    return shelves[index]
  }

  deleteShelf(id: string): boolean {
    const shelves = this.getAllShelves()
    const filtered = shelves.filter((shelf) => shelf.id !== id)
    if (filtered.length === shelves.length) return false
    this.save("shelves", filtered)
    this.notify("shelves", "delete", id)
    return true
  }

  // Visitor operations
  getAllVisitors(): Visitor[] {
    return this.getAll<Visitor>("visitors")
  }

  addVisitor(visitorData: Omit<Visitor, "id">): Visitor {
    const visitors = this.getAllVisitors()
    const newVisitor: Visitor = {
      ...visitorData,
      id: this.generateId(),
    }
    visitors.push(newVisitor)
    this.save("visitors", visitors)
    this.notify("visitors", "add", newVisitor.id, newVisitor)
    return newVisitor
  }

  deleteVisitor(id: string): boolean {
    const visitors = this.getAllVisitors()
    const filtered = visitors.filter((v) => v.id !== id)
    if (filtered.length === visitors.length) return false
    this.save("visitors", filtered)
    this.notify("visitors", "delete", id)
    return true
  }

  // Active visit operations
  getAllActiveVisits(): ActiveVisit[] {
    return this.getAll<ActiveVisit>("active_visits")
  }

  addActiveVisit(data: Omit<ActiveVisit, "id" | "startedAt"> & { startedAt?: string }): ActiveVisit {
    const actives = this.getAllActiveVisits()
    const newVisit: ActiveVisit = {
      id: this.generateId(),
      startedAt: data.startedAt ?? new Date().toISOString(),
      name: data.name,
      contact: data.contact,
      gender: data.gender,
      memberId: data.memberId,
    }
    actives.push(newVisit)
    this.save("active_visits", actives)
    this.notify("active_visits", "add", newVisit.id, newVisit)
    return newVisit
  }

  // Ends an active visit, moving it to visitors history with visitDate = end time
  endActiveVisit(id: string, endedAt?: string): Visitor | null {
    const actives = this.getAllActiveVisits()
    const idx = actives.findIndex((v) => v.id === id)
    if (idx === -1) return null
    const [ended] = actives.splice(idx, 1)
    this.save("active_visits", actives)
    this.notify("active_visits", "delete", id)

    const visitor: Omit<Visitor, "id"> = {
      name: ended.name,
      contact: ended.contact,
      gender: ended.gender,
      memberId: ended.memberId,
      visitDate: (endedAt ?? new Date().toISOString()),
    }
    return this.addVisitor(visitor)
  }

  // Sweep: move any active visit startedAt older than 12h into history
  sweepExpiredActiveVisits(nowISO?: string): number {
    const now = nowISO ? new Date(nowISO).getTime() : Date.now()
    const cutoff = now - 12 * 60 * 60 * 1000
    const actives = this.getAllActiveVisits()
    let moved = 0
    const remaining: ActiveVisit[] = []
    for (const a of actives) {
      const started = new Date(a.startedAt).getTime()
      if (started <= cutoff) {
        // Move to history with visitDate = startedAt (or now?). We'll record as startedAt to reflect day of visit
        this.addVisitor({
          name: a.name,
          contact: a.contact,
          gender: a.gender,
          memberId: a.memberId,
          visitDate: a.startedAt,
        })
        moved++
      } else {
        remaining.push(a)
      }
    }
    if (moved > 0) this.save("active_visits", remaining)
    return moved
  }

  // Auto-checkout: all active visits automatically end at 10:00 PM (or configured
  // closing time) on their visit day. When autoCheckoutEnabled is also turned on,
  // active bag deposits and loans are processed after today's closing time too.
  runAutoCheckout(nowISO?: string): { visitsEnded: number; bagsReturned: number; booksReturned: number } {
    const settings = this.getSettings()
    const now = nowISO ? new Date(nowISO) : new Date()
    const [rawHour, rawMinute] = (settings?.autoCheckoutTime || "22:00")
      .split(":")
      .map((part) => parseInt(part, 10))
    const hour = !isNaN(rawHour) && rawHour >= 0 && rawHour <= 23 ? rawHour : 22
    const minute = !isNaN(rawMinute) && rawMinute >= 0 && rawMinute <= 59 ? rawMinute : 0

    let visitsEnded = 0
    const actives = this.getAllActiveVisits()
    for (const a of actives) {
      const started = new Date(a.startedAt)
      if (isNaN(started.getTime())) continue
      const visitClose = new Date(started)
      visitClose.setHours(hour, minute, 0, 0)
      // If a visit started after closing time (e.g. after 10:00 PM), close it at 10:00 PM the next day.
      if (started.getTime() >= visitClose.getTime()) {
        visitClose.setDate(visitClose.getDate() + 1)
      }
      if (now.getTime() >= visitClose.getTime()) {
        this.endActiveVisit(a.id, visitClose.toISOString())
        visitsEnded++
      }
    }

    if (!settings || !settings.autoCheckoutEnabled) {
      return { visitsEnded, bagsReturned: 0, booksReturned: 0 }
    }

    const close = new Date(now)
    close.setHours(hour, minute, 0, 0)
    if (now.getTime() < close.getTime()) {
      return { visitsEnded, bagsReturned: 0, booksReturned: 0 }
    }

    let bagsReturned = 0
    const bags = this.getActiveBagDeposits()
    for (const b of bags) {
      this.returnBagDeposit(b.id)
      bagsReturned++
    }

    let booksReturned = 0
    const nowTime = now.getTime()
    const transactions = this.getAllTransactions()
    for (const t of transactions) {
      if (t.status !== "active") continue
      const book = this.getBookById(t.bookId)
      const member = this.getMemberById(t.memberId)
      if (!book || !member) continue

      const returnDate = now.toISOString()
      const due = new Date(t.dueDate).getTime()
      const fine = due < nowTime ? Math.ceil((nowTime - due) / (1000 * 60 * 60 * 24)) * settings.finePerDay : 0

      this.updateTransaction(t.id, {
        returnDate,
        status: "returned",
        fineAmount: fine,
      })
      if ((book as any).availableCopies !== undefined) {
        this.updateBook(t.bookId, { availableCopies: (book as any).availableCopies + 1 } as Partial<Book>)
      }
      this.updateMember(t.memberId, { currentBooksCount: Math.max(0, member.currentBooksCount - 1) })
      booksReturned++
    }

    return { visitsEnded, bagsReturned, booksReturned }
  }

  // Bag deposit operations (digital bag cards)
  getAllBagDeposits(): BagDeposit[] {
    return this.getAll<BagDeposit>("bag_deposits")
  }

  getActiveBagDeposits(): BagDeposit[] {
    return this.getAllBagDeposits().filter((b) => b.status === "active")
  }

  getBagDepositById(id: string): BagDeposit | null {
    return this.getAllBagDeposits().find((b) => b.id === id) || null
  }

  // Matches "W-012", "C-213", "012", "12", "S3", or a scanned card id/raw text
  findActiveBagDepositByTokenOrSlot(query: string): BagDeposit | null {
    const q = query.trim()
    if (!q) return null
    const active = this.getActiveBagDeposits()
    const raw = q.replace(/\s+/g, "")
    const digits = raw.match(/(\d+)/)
    const num = digits ? parseInt(digits[1], 10) : null
    // token match
    const byToken = active.find((b) => b.tokenNumber.toLowerCase() === raw.toLowerCase())
    if (byToken) return byToken
    // slot match: S3 or just the slot number on a wall bag
    if (num !== null) {
      const bySlot = active.find(
        (b) => b.zone === "wall" && b.slot === num
      ) || active.find((b) => b.id === num.toString())
      if (bySlot) return bySlot
    }
    // member card id lookup
    const byMemberCard = active.find((b) => b.memberId && b.memberId.replace(/[- ]/g, "").toLowerCase().includes(raw.toLowerCase()))
    if (byMemberCard) return byMemberCard
    // fallback to id
    return active.find((b) => b.id === raw) || null
  }

  // Assigns a wall slot + token if a wall slot is free, otherwise overflows
  // to a counter token (kept sequential forever, no daily reset).
  generateBagSlotAndToken(): { tokenNumber: string; slot?: number; zone: "wall" | "counter" } {
    const active = this.getActiveBagDeposits()
    const settings = this.getSettings()
    const wallSlots = settings?.bagWallSlots ?? 30

    // Lowest free wall slot
    const usedSlots = new Set<number>()
    active.forEach((b) => {
      if (b.slot) usedSlots.add(b.slot)
    })
    for (let n = 1; n <= wallSlots; n++) {
      if (!usedSlots.has(n)) {
        return { tokenNumber: `W-${n.toString().padStart(3, "0")}`, slot: n, zone: "wall" }
      }
    }

    // Wall full -> overflow to counter, next sequential C-number
    let max = 0
    this.getAllBagDeposits().forEach((b) => {
      const match = b.tokenNumber.match(/^C-(\d+)$/)
      if (match) {
        const n = parseInt(match[1], 10)
        if (n > max) max = n
      }
    })
    return { tokenNumber: `C-${(max + 1).toString().padStart(3, "0")}`, zone: "counter" }
  }

  addBagDeposit(data: Omit<BagDeposit, "id" | "tokenNumber" | "issuedAt" | "status">): BagDeposit {
    const deposits = this.getAllBagDeposits()
    const { tokenNumber, slot, zone } = this.generateBagSlotAndToken()
    const newDeposit: BagDeposit = {
      ...data,
      id: this.generateId(),
      tokenNumber,
      slot,
      zone,
      issuedAt: new Date().toISOString(),
      status: "active",
    }
    deposits.push(newDeposit)
    this.save("bag_deposits", deposits)
    this.notify("bag_deposits", "add", newDeposit.id, newDeposit)
    return newDeposit
  }

  returnBagDeposit(id: string): BagDeposit | null {
    const deposits = this.getAllBagDeposits()
    const index = deposits.findIndex((b) => b.id === id)
    if (index === -1) return null
    deposits[index] = {
      ...deposits[index],
      status: "returned",
      returnedAt: new Date().toISOString(),
    }
    this.save("bag_deposits", deposits)
    this.notify("bag_deposits", "update", id, deposits[index])
    return deposits[index]
  }

  deleteBagDeposit(id: string): boolean {
    const deposits = this.getAllBagDeposits()
    const filtered = deposits.filter((b) => b.id !== id)
    if (filtered.length === deposits.length) return false
    this.save("bag_deposits", filtered)
    this.notify("bag_deposits", "delete", id)
    return true
  }

  // Member operations
  getAllMembers(): Member[] {
    return this.getAll<Member>("members")
  }

  getMemberById(id: string): Member | null {
    const members = this.getAllMembers()
    return members.find((member) => member.id === id) || null
  }

  private generateMembershipId(joinDate: string): string {
    const members = this.getAllMembers()
    const joinYear = new Date(joinDate).getFullYear()
    const yearSuffix = joinYear.toString().slice(-2) // Get last 2 digits of year

    // Find the highest sequential number for this year
    const yearMembers = members.filter(m => m.membershipId.endsWith(`-${yearSuffix}`))
    let maxNumber = 0

    yearMembers.forEach(member => {
      const match = member.membershipId.match(/^(\d{3})-\d{2}$/)
      if (match) {
        const number = parseInt(match[1], 10)
        if (number > maxNumber) {
          maxNumber = number
        }
      }
    })

    const nextNumber = maxNumber + 1
    const paddedNumber = nextNumber.toString().padStart(3, '0')
    return `${paddedNumber}-${yearSuffix}`
  }

  addMember(memberData: Omit<Member, "id" | "membershipId">): Member {
    const members = this.getAllMembers()
    const membershipId = this.generateMembershipId(memberData.joinDate)
    const newMember: Member = {
      ...memberData,
      id: this.generateId(),
      membershipId: membershipId,
      renewalCount: (memberData as any).renewalCount ?? 0,
    }
    members.push(newMember)
    this.save("members", members)
    this.notify("members", "add", newMember.id, newMember)
    return newMember
  }

  updateMember(id: string, updates: Partial<Member>): Member | null {
    const members = this.getAllMembers()
    const index = members.findIndex((member) => member.id === id)
    if (index === -1) return null

    members[index] = { ...members[index], ...updates }
    this.save("members", members)
    this.notify("members", "update", id, members[index])
    return members[index]
  }

  deleteMember(id: string): boolean {
    const members = this.getAllMembers()
    const filteredMembers = members.filter((member) => member.id !== id)
    if (filteredMembers.length === members.length) return false
    this.save("members", filteredMembers)
    this.notify("members", "delete", id)
    return true
  }

  clearMembers(): void {
    this.save("members", [])
  }

  // Transaction operations
  getAllTransactions(): Transaction[] {
    return this.getAll<Transaction>("transactions")
  }

  addTransaction(transactionData: Omit<Transaction, "id">): Transaction {
    const transactions = this.getAllTransactions()
    const newTransaction: Transaction = {
      ...transactionData,
      id: this.generateId(),
    }
    transactions.push(newTransaction)
    this.save("transactions", transactions)
    this.notify("transactions", "add", newTransaction.id, newTransaction)
    return newTransaction
  }

  updateTransaction(id: string, updates: Partial<Transaction>): Transaction | null {
    const transactions = this.getAllTransactions()
    const index = transactions.findIndex((transaction) => transaction.id === id)
    if (index === -1) return null

    transactions[index] = { ...transactions[index], ...updates }
    this.save("transactions", transactions)
    this.notify("transactions", "update", id, transactions[index])
    return transactions[index]
  }

  // Author operations
  getAllAuthors(): Author[] {
    return this.getAll<Author>("authors")
  }

  getAuthorById(id: string): Author | null {
    const authors = this.getAllAuthors()
    return authors.find((author) => author.id === id) || null
  }

  addAuthor(authorData: Omit<Author, "id" | "addedDate" | "updatedDate">): Author {
    const authors = this.getAllAuthors()
    const newAuthor: Author = {
      ...authorData,
      id: this.generateId(),
      addedDate: new Date().toISOString(),
      updatedDate: new Date().toISOString(),
    }
    authors.push(newAuthor)
    this.save("authors", authors)
    this.notify("authors", "add", newAuthor.id, newAuthor)
    return newAuthor
  }

  updateAuthor(id: string, updates: Partial<Author>): Author | null {
    const authors = this.getAllAuthors()
    const index = authors.findIndex((author) => author.id === id)
    if (index === -1) return null

    authors[index] = {
      ...authors[index],
      ...updates,
      updatedDate: new Date().toISOString(),
    }
    this.save("authors", authors)
    this.notify("authors", "update", id, authors[index])
    return authors[index]
  }

  deleteAuthor(id: string): boolean {
    // Check if author has any books
    const books = this.getAllBooks()
    const hasBooks = books.some((book) => book.authorIds?.includes(id))
    if (hasBooks) {
      throw new Error("Cannot delete author with associated books")
    }

    const authors = this.getAllAuthors()
    const filteredAuthors = authors.filter((author) => author.id !== id)
    if (filteredAuthors.length === authors.length) return false
    this.save("authors", filteredAuthors)
    this.notify("authors", "delete", id)
    return true
  }

  // Initialize with sample data
  initializeSampleData(): void {
    // Initialize authors first
    if (this.getAllAuthors().length === 0) {
      const sampleAuthors: Omit<Author, "id" | "addedDate" | "updatedDate">[] = [
        {
          firstName: "F. Scott",
          lastName: "Fitzgerald",
          nationality: "American",
          birthDate: "1896-09-24",
          biography:
            "American novelist and short story writer, widely regarded as one of the greatest American writers of the 20th century.",
        },
        {
          firstName: "Harper",
          lastName: "Lee",
          nationality: "American",
          birthDate: "1926-04-28",
          biography: "American novelist best known for her 1960 novel To Kill a Mockingbird.",
        },
        {
          firstName: "George",
          lastName: "Orwell",
          nationality: "British",
          birthDate: "1903-06-25",
          biography:
            "English novelist, essayist, journalist and critic, best known for his novels Animal Farm and Nineteen Eighty-Four.",
        },
      ]

      sampleAuthors.forEach((author) => this.addAuthor(author))
    }

    // Do not auto-seed books anymore; ensure storage key exists with empty array
    if (this.getAllBooks().length === 0) {
      this.save("books", [])
    }

    // No default members seed

    // Initialize empty visitors list if not present
    if (this.getAllVisitors().length === 0) {
      this.save("visitors", [])
    }

    // Initialize empty active visits list if not present
    if (this.getAllActiveVisits().length === 0) {
      this.save("active_visits", [])
    }

    // Initialize empty bag deposits list if not present
    if (this.getAllBagDeposits().length === 0) {
      this.save("bag_deposits", [])
    }

    // Initialize default settings if not present
    if (!this.getSettings()) {
      this.updateSettings(this.getDefaultSettings())
    }
  }

  getDefaultSettings(): Settings {
    return {
      libraryName: "TTU Library",
      libraryAddress: "Takoradi Technical University, Main Campus, Effiakuma, Takoradi",
      libraryLogo: "/icon.png",
      website: "https://ttu.edu.gh",
      email: "library@ttu.edu.gh",
      contactPhone: "",
      openingHours: [
        { day: "Monday – Friday", hours: "8:00 AM – 10:00 PM" },
        { day: "Saturday", hours: "9:00 AM – 5:00 PM" },
        { day: "Sunday & Public Holidays", hours: "Closed" },
      ],
      rulesAndRegulations: [
        "Eating, drinking, and smoking in the library is strictly prohibited. Only bottled drinking water is allowed inside the library.",
        "Leave all carrier bags at the library's security checkpoint. Tie your bag with an identification tag or collect a tag on depositing your bag at the baggage bay.",
        "Gowns, hats, caps, raincoats, briefcases, etc. are NOT allowed in the library.",
        "On leaving the library, readers must show books in their possession to the staff at the entrance.",
        "It is an offense to take out of the library book(s) which has not been properly issued out.",
        "Disciplinary action, including expulsion, will be taken against anyone found to mutilate or steal library material including books, journals, newspapers, etc.",
        "Valuable, including money and mobile phones SHOULD NOT be kept in handbags deposited at the baggage bay or on reading tables. The library will not accept any responsibility for the loss of any item in a bag deposited at the baggage bay.",
        "Any foreign item mistakenly left in the library by a user should be handed over to the librarian/assistants if found.",
        "Charging mobile phones or any electrical gadgets in the library is prohibited. However, users are allowed to plug their laptops into available sockets using three plug pins only.",
        "Group discussions are strictly prohibited in the library.",
        "Seats should not be reserved in the library.",
        "Students' project works, and thesis are regarded as reference materials and cannot be borrowed, photocopied, photographed, or taken out of the library.",
        "Staff have the right to search users if they are in doubt of a library property in users' possession.",
      ],
      socials: {
        facebook: "",
        instagram: "",
        x: "",
        youtube: "",
        whatsapp: "",
      },
      currencySymbol: "$",
      loanPeriodDays: 14,
      borrowIntervalDays: 7,
      finePerDay: 0.5,
      maxBooksPerMember: 2,
      membershipValidityDays: 90,
      bagWallSlots: 30,
      autoCheckoutEnabled: false,
      autoCheckoutTime: "22:00",
      autoApproveStudents: false,
    }
  }

  // Settings operations
  getSettings(): Settings | null {
    if (!isBrowser()) return null
    try {
      const raw = localStorage.getItem(this.getStorageKey("settings"))
      const s: Settings | null = raw ? JSON.parse(raw) : null
      // Records saved before the borrowing interval existed, or restored from an older
      // backup, get the 7-day default so the lending rule always reads a number.
      if (s && typeof s.borrowIntervalDays !== "number") s.borrowIntervalDays = 7
      if (s) {
        const defaults = this.getDefaultSettings()
        if (typeof s.contactPhone !== "string") s.contactPhone = defaults.contactPhone
        if (!Array.isArray(s.openingHours)) s.openingHours = defaults.openingHours
        if (!Array.isArray(s.rulesAndRegulations)) s.rulesAndRegulations = defaults.rulesAndRegulations
        if (!s.socials || typeof s.socials !== "object") {
          s.socials = defaults.socials
        } else {
          s.socials = { ...defaults.socials!, ...s.socials }
        }
      }
      if (s && (!s.libraryLogo || s.libraryLogo === "/icon.jpeg")) {
        s.libraryLogo = "/icon.png"
      }
      // One-time migration: fix old defaults (My Library, old logo, new fields)
      const migrated = localStorage.getItem(this.getStorageKey("_migrated_v6"))
      if (!migrated && s) {
        let changed = false
        if (s.libraryName === "My Library") {
          s.libraryName = "TTU Library"
          changed = true
        }
        if (s.libraryLogo && s.libraryLogo.startsWith("data:")) {
          s.libraryLogo = "/icon.png"
          changed = true
        }
        if (typeof s.autoCheckoutEnabled !== "boolean") {
          s.autoCheckoutEnabled = false
          changed = true
        }
        if (typeof s.autoCheckoutTime !== "string") {
          s.autoCheckoutTime = "22:00"
          changed = true
        }
        if (typeof s.autoApproveStudents !== "boolean") {
          s.autoApproveStudents = false
          changed = true
        }
        if (typeof s.membershipValidityDays !== "number") {
          s.membershipValidityDays = 90
          changed = true
        }
        if (typeof s.maxBooksPerMember !== "number") {
          s.maxBooksPerMember = 2
          changed = true
        }
        if (typeof s.bagWallSlots !== "number") {
          s.bagWallSlots = 30
          changed = true
        }
        if (changed) {
          localStorage.setItem(this.getStorageKey("settings"), JSON.stringify(s))
        }
        localStorage.setItem(this.getStorageKey("_migrated_v6"), "1")
      }
      return s
    } catch {
      return null
    }
  }

  updateSettings(updates: Partial<Settings>): Settings {
    const current = this.getSettings() || this.getDefaultSettings()
    const updated = {
      ...current,
      ...updates,
      updatedAt: new Date().toISOString(),
    }
    if (isBrowser()) {
      localStorage.setItem(this.getStorageKey("settings"), JSON.stringify(updated))
    }
    this.notifySettingsChange(updated)
    return updated
  }

  // Apply settings pushed from the cloud without stamping updatedAt or
  // notifying (avoids a push loop back to Firebase).
  applySettings(data: Settings): Settings {
    const merged = {
      ...data,
      borrowIntervalDays: data.borrowIntervalDays ?? 7,
      updatedAt: data.updatedAt || new Date().toISOString(),
    }
    if (isBrowser()) {
      localStorage.setItem(this.getStorageKey("settings"), JSON.stringify(merged))
    }
    return merged
  }

  // Cross-device settings sync hook (set up by firebase-sync)
  private settingsChangeCallbacks: Array<(s: Settings) => void> = []

  onSettingsChange(cb: (s: Settings) => void): () => void {
    this.settingsChangeCallbacks.push(cb)
    return () => {
      this.settingsChangeCallbacks = this.settingsChangeCallbacks.filter((c) => c !== cb)
    }
  }

  private notifySettingsChange(s: Settings) {
    this.settingsChangeCallbacks.forEach((cb) => {
      try {
        cb(s)
      } catch {
        // ignore listener errors
      }
    })
  }
}

export const db = new LocalDatabase()



// Service objects for easier access
export const bookService = {
  getAll: () => db.getAllBooks(),
  getById: (id: string) => db.getBookById(id),
  create: (data: Omit<Book, "id" | "addedDate" | "updatedDate">) => db.addBook(data),
  update: (id: string, data: Partial<Book>) => db.updateBook(id, data),
  delete: (id: string) => db.deleteBook(id),
  search: (filters: BookSearchFilters) => {
    const books = db.getAllBooks()
    const authors = db.getAllAuthors()

    return books.filter((book) => {
      if (filters.title && !book.title.toLowerCase().includes(filters.title.toLowerCase())) return false
      if (filters.isbn && !book.isbn.toLowerCase().includes(filters.isbn.toLowerCase())) return false
      if (filters.genre && book.genre && !book.genre.toLowerCase().includes(filters.genre.toLowerCase())) return false
      if (filters.publisher && !book.publisher.toLowerCase().includes(filters.publisher.toLowerCase())) return false
      if (filters.yearFrom && book.publishedYear < filters.yearFrom) return false
      if (filters.genre && book.genre && book.genre !== filters.genre) return false
      if (filters.availableOnly && book.availableCopies === 0) return false

      if (filters.authorName) {
        const bookAuthors = authors.filter((author) => book.authorIds?.includes(author.id))
        const authorMatch = bookAuthors.some((author) =>
          `${author.firstName} ${author.lastName}`.toLowerCase().includes(filters.authorName!.toLowerCase()),
        )
        if (!authorMatch) return false
      }

      return true
    })
  },
}

export const shelfService = {
  getAll: () => db.getAllShelves(),
  getById: (id: string) => db.getShelfById(id),
  create: (data: Omit<Shelf, "id" | "addedDate" | "updatedDate">) => db.addShelf(data),
  update: (id: string, data: Partial<Shelf>) => db.updateShelf(id, data),
  delete: (id: string) => db.deleteShelf(id),
}

export const memberService = {
  getAll: () => db.getAllMembers(),
  getById: (id: string) => db.getMemberById(id),
  create: (data: Omit<Member, "id" | "membershipId">) => db.addMember(data),
  update: (id: string, data: Partial<Member>) => db.updateMember(id, data),
  delete: (id: string) => db.deleteMember(id),
  search: (filters: MemberSearchFilters) => {
    const members = db.getAllMembers()
    return members.filter((member) => {
      if (filters.name) {
        const fullName = `${member.firstName} ${member.lastName}`.toLowerCase()
        if (!fullName.includes(filters.name.toLowerCase())) return false
      }
      if (filters.membershipId && !member.membershipId.toLowerCase().includes(filters.membershipId.toLowerCase()))
        return false
      if (filters.membershipType && member.membershipType !== filters.membershipType) return false
      if (filters.isActive !== undefined && member.isActive !== filters.isActive) return false
      return true
    })
  },
}

export const authorService = {
  getAll: () => db.getAllAuthors(),
  getById: (id: string) => db.getAuthorById(id),
  create: (data: Omit<Author, "id" | "addedDate" | "updatedDate">) => db.addAuthor(data),
  update: (id: string, data: Partial<Author>) => db.updateAuthor(id, data),
  delete: (id: string) => db.deleteAuthor(id),
  search: (filters: AuthorSearchFilters) => {
    const authors = db.getAllAuthors()
    return authors.filter((author) => {
      if (filters.name) {
        const fullName = `${author.firstName} ${author.lastName}`.toLowerCase()
        if (!fullName.includes(filters.name.toLowerCase())) return false
      }
      if (filters.nationality && !author.nationality?.toLowerCase().includes(filters.nationality.toLowerCase()))
        return false
      if (filters.birthYear && author.birthDate) {
        const birthYear = new Date(author.birthDate).getFullYear()
        if (birthYear !== filters.birthYear) return false
      }
      return true
    })
  },
}

export const transactionService = {
  getAll: () => db.getAllTransactions(),
  create: (data: Omit<Transaction, "id">) => db.addTransaction(data),
  update: (id: string, data: Partial<Transaction>) => db.updateTransaction(id, data),
  search: (filters: TransactionSearchFilters) => {
    const transactions = db.getAllTransactions()
    return transactions.filter((transaction) => {
      if (filters.memberId && transaction.memberId !== filters.memberId) return false
      if (filters.bookId && transaction.bookId !== filters.bookId) return false
      if (filters.status && transaction.status !== filters.status) return false
      if (filters.dateFrom && transaction.borrowDate < filters.dateFrom) return false
      if (filters.dateTo && transaction.borrowDate > filters.dateTo) return false
      return true
    })
  },
}

export const visitorService = {
  getAll: () => db.getAllVisitors(),
  create: (data: Omit<Visitor, "id">) => db.addVisitor(data),
  delete: (id: string) => db.deleteVisitor(id),
  // Active visits
  getAllActive: () => db.getAllActiveVisits(),
  start: (data: Omit<ActiveVisit, "id" | "startedAt"> & { startedAt?: string }) => db.addActiveVisit(data),
  end: (id: string, endedAt?: string) => db.endActiveVisit(id, endedAt),
  sweep: (nowISO?: string) => db.sweepExpiredActiveVisits(nowISO),
  runAutoCheckout: (nowISO?: string) => db.runAutoCheckout(nowISO),
}

export const bagDepositService = {
  getAll: () => db.getAllBagDeposits(),
  getActive: () => db.getActiveBagDeposits(),
  create: (data: Omit<BagDeposit, "id" | "tokenNumber" | "issuedAt" | "status">) => db.addBagDeposit(data),
  return: (id: string) => db.returnBagDeposit(id),
  delete: (id: string) => db.deleteBagDeposit(id),
  nextToken: () => db.generateBagSlotAndToken().tokenNumber,
  findActiveByMember: (memberId: string) => db.getActiveBagDeposits().find((b) => b.memberId === memberId) || null,
  findActiveByTokenOrSlot: (query: string) => db.findActiveBagDepositByTokenOrSlot(query),
}

export const settingsService = {
  get: () => db.getSettings(),
  getOrDefault: () => db.getSettings() || db.getDefaultSettings(),
  update: (data: Partial<Settings>) => db.updateSettings(data),
}
