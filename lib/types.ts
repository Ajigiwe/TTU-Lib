// LibraryMan Data Types and Schema

export interface Book {
  id: string
  isbn: string
  title: string
  authorIds: string[] // Changed from single author string to array of author IDs
  publisher: string
  publishedYear: number
  genre?: string
  // New classification fields
  category?: "Fiction" | "Non-Fiction"
  lcCallNumber?: string // Library of Congress call number, e.g. TJ265 .C46
  deweyDecimal?: string // Legacy Dewey value from earlier records; no longer edited or displayed
  totalCopies: number
  availableCopies: number
  location?: string
  description?: string
  coverImage?: string
  addedDate: string
  updatedDate: string
  isNew?: boolean
  isReference?: boolean
}

// A shelf (or shelving section) and the kind of material kept on it. The desk
// searches these to point a student at the right shelf without every book
// being catalogued: subjects hold the topics/genres shelved there.
export interface Shelf {
  id: string
  code: string // shelf number or name as staff refer to it: "S-12", "Reference Wall"
  name: string // what the shelf holds: "Physics & Thermodynamics"
  subjects: string[] // topics, genres and keywords shelved here
  notes?: string // directions or extra hints: "Second floor, north wall"
  addedDate: string
  updatedDate: string
}

export interface Member {
  id: string
  membershipId: string
  firstName: string
  lastName: string
  email?: string
  phone: string
  address?: string // legacy: no longer collected by the member form
  gender: "Male" | "Female" | "Other" | "Unspecified"
  membershipType: "patron"
  studentIndexNumber?: string // e.g. PD/IT/24/001 (Diploma), 07/2024/123 (HND), BC/CS/24/009 (BTECH)
  programme?: string
  yearStarted?: number
  currentYear?: number
  registrationSource?: "self" | "staff"
  joinDate: string
  expiryDate: string
  isActive: boolean
  maxBooksAllowed: number
  currentBooksCount: number
  renewalCount?: number
  photoUrl?: string
}

export interface Transaction {
  id: string
  bookId: string
  memberId: string
  type: "borrow" | "return" | "renew"
  borrowDate: string
  dueDate: string
  returnDate?: string
  status: "active" | "returned" | "overdue"
  fineAmount: number
  notes?: string
}

export interface Fine {
  id: string
  memberId: string
  transactionId: string
  amount: number
  reason: string
  status: "pending" | "paid" | "waived"
  createdDate: string
  paidDate?: string
}


// Search and Filter Types
export interface BookSearchFilters {
  title?: string
  authorName?: string // Changed from author to authorName for clarity
  isbn?: string
  genre?: string
  publisher?: string
  yearFrom?: number
  yearTo?: number
  availableOnly?: boolean
}

export interface MemberSearchFilters {
  name?: string
  membershipId?: string
  membershipType?: string
  isActive?: boolean
}

export interface TransactionSearchFilters {
  memberId?: string
  bookId?: string
  status?: string
  dateFrom?: string
  dateTo?: string
}

export interface Author {
  id: string
  firstName: string
  lastName: string
  biography?: string
  birthDate?: string
  nationality?: string
  website?: string
  email?: string
  addedDate: string
  updatedDate: string
}

export interface AuthorSearchFilters {
  name?: string
  nationality?: string
  birthYear?: number
}

// Visitor records (includes both members and non-members)
export interface Visitor {
  id: string
  name: string
  contact: string
  visitDate: string
  gender: "Male" | "Female" | "Other" | "Unspecified"
  memberId?: string // optional link to a registered member
}

// Active visits (auto-move to Visitor history after 12 hours)
export interface ActiveVisit {
  id: string
  name: string
  contact: string
  gender: "Male" | "Female" | "Other" | "Unspecified"
  memberId?: string
  startedAt: string
}

// Digital bag deposit records (replaces wooden bag cards)
export interface BagDeposit {
  id: string
  tokenNumber: string // "B-001", "B-002"... auto-incremented
  slot?: number // wall slot number when held on the numbered wall
  zone?: "wall" | "counter" // where the bag is held
  memberId?: string // set when scanned from a registered member
  name: string // member name (from scan) or typed name (fallback)
  issuedAt: string // bag deposited timestamp
  returnedAt?: string // bag picked up (null = still inside)
  status: "active" | "returned"
}

export interface OpeningHourEntry {
  day: string
  hours: string
}

export interface LibrarySocials {
  facebook: string
  instagram: string
  x: string
  youtube: string
  whatsapp: string
}

export interface Settings {
  libraryName: string
  libraryAddress: string
  libraryLogo: string // Base64 string
  website: string
  email: string
  contactPhone?: string
  openingHours?: OpeningHourEntry[]
  rulesAndRegulations?: string[]
  socials?: LibrarySocials
  currencySymbol: string
  loanPeriodDays: number
  borrowIntervalDays: number // days a member must wait between borrows (7 = one book per week)
  finePerDay: number
  maxBooksPerMember: number
  membershipValidityDays: number
  bagWallSlots: number
  autoCheckoutEnabled: boolean
  autoCheckoutTime: string // "HH:MM" 24h, e.g. "22:00" for library close
  autoApproveStudents?: boolean // when true, self-registered students are active immediately
  updatedAt?: string // last-modified stamp for cross-device settings sync
}
