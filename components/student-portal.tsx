"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Image from "next/image"
import { QRCodeSVG } from "qrcode.react"
import {
  ArrowRightLeft,
  BookOpen,
  Clock,
  LogOut,
  MapPin,
  QrCode,
  RefreshCw,
  Search,
  ShoppingBag,
} from "lucide-react"
import { useAuth } from "@/components/auth-provider"
import { Barcode } from "@/components/barcode"
import { LcClassificationGuide } from "@/components/lc-classification-guide"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { db } from "@/lib/database"
import { pullTablesFromCloud } from "@/lib/firebase-sync"
import type { ActiveVisit, Author, BagDeposit, Book, Member, Shelf, Transaction, Visitor } from "@/lib/types"
import { getLcClass, LC_CLASSES, searchBooks, searchShelves } from "@/lib/utils/library-utils"

type StudentTab = "card" | "catalog" | "loans" | "visits"

export function StudentPortal() {
  const { user, logout } = useAuth()
  const [tab, setTab] = useState<StudentTab>("card")
  const [catalogView, setCatalogView] = useState<"books" | "shelves">("books")
  const [refreshing, setRefreshing] = useState(false)

  const [books, setBooks] = useState<Book[]>([])
  const [authors, setAuthors] = useState<Author[]>([])
  const [shelves, setShelves] = useState<Shelf[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [bagDeposits, setBagDeposits] = useState<BagDeposit[]>([])
  const [visitors, setVisitors] = useState<Visitor[]>([])
  const [activeVisits, setActiveVisits] = useState<ActiveVisit[]>([])

  const [bookQuery, setBookQuery] = useState("")
  const [availableOnly, setAvailableOnly] = useState(false)
  const [lcFilter, setLcFilter] = useState("ALL")
  const [selectedBook, setSelectedBook] = useState<Book | null>(null)

  const loadLocal = useCallback(() => {
    setBooks(db.getAllBooks())
    setAuthors(db.getAllAuthors())
    setShelves(db.getAllShelves())
    setMembers(db.getAllMembers())
    setTransactions(db.getAllTransactions())
    setBagDeposits(db.getAllBagDeposits())
    setVisitors(db.getAllVisitors())
    setActiveVisits(db.getAllActiveVisits())
  }, [])

  const syncData = useCallback(async () => {
    setRefreshing(true)
    try {
      await pullTablesFromCloud([
        "books",
        "authors",
        "shelves",
        "members",
        "transactions",
        "bag_deposits",
        "visitors",
        "active_visits",
      ])
      loadLocal()
    } finally {
      setRefreshing(false)
    }
  }, [loadLocal])

  useEffect(() => {
    loadLocal()
    void syncData()
  }, [loadLocal, syncData])

  // Refresh live data when switching to Loans or Visits tabs
  useEffect(() => {
    if (tab === "loans" || tab === "visits") {
      void syncData()
    }
  }, [tab, syncData])

  const authorMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const a of authors) {
      map.set(a.id, `${a.firstName} ${a.lastName}`.trim())
    }
    return map
  }, [authors])

  // Match the signed-in student account to their Member record
  const member = useMemo(() => {
    if (!user) return null
    const targetId = (user.membershipId || user.staffId || user.username || "").trim().toLowerCase()
    return (
      members.find((m) => m.id === user.memberId) ||
      members.find((m) => m.membershipId.toLowerCase() === targetId) ||
      members.find((m) => m.studentIndexNumber?.toLowerCase() === targetId) ||
      null
    )
  }, [members, user])

  const filteredBooks = useMemo(() => {
    const q = bookQuery.trim()
    let list: Book[]
    if (!q) {
      list = books
    } else {
      const byFields = searchBooks(q)
      const lower = q.toLowerCase()
      const byExtra = books.filter(
        (b) =>
          b.isbn?.toLowerCase().includes(lower) ||
          b.lcCallNumber?.toLowerCase().includes(lower) ||
          b.genre?.toLowerCase().includes(lower) ||
          b.authorIds?.some((aid) => authorMap.get(aid)?.toLowerCase().includes(lower)),
      )
      const seen = new Set<string>()
      list = [...byFields, ...byExtra].filter((b) => {
        if (seen.has(b.id)) return false
        seen.add(b.id)
        return true
      })
    }

    if (availableOnly) {
      list = list.filter((b) => b.availableCopies > 0)
    }
    if (lcFilter !== "ALL") {
      list = list.filter((b) => b.lcCallNumber && getLcClass(b.lcCallNumber)?.code === lcFilter)
    }

    return q || availableOnly || lcFilter !== "ALL" ? list : list.slice(0, 40)
  }, [books, bookQuery, availableOnly, lcFilter, authorMap])

  const shelfResults = useMemo(() => {
    const q = bookQuery.trim()
    if (!q) return shelves.map((shelf) => ({ shelf, reasons: [] as string[] }))
    return searchShelves(q, shelves, books).map((r) => ({ shelf: r.shelf, reasons: r.reasons }))
  }, [shelves, books, bookQuery])

  const myTransactions = useMemo(() => {
    if (!member) return []
    return transactions
      .filter((t) => t.memberId === member.id)
      .sort((a, b) => new Date(b.borrowDate).getTime() - new Date(a.borrowDate).getTime())
  }, [transactions, member])

  const activeBag = useMemo(() => {
    if (!member) return null
    return bagDeposits.find((d) => d.memberId === member.id && d.status === "active") || null
  }, [bagDeposits, member])

  const bookMap = useMemo(() => new Map(books.map((b) => [b.id, b])), [books])

  const membershipCode = member?.membershipId || user?.membershipId || user?.staffId || user?.username || ""
  const displayName = member
    ? `${member.firstName} ${member.lastName}`
    : `${user?.firstName || ""} ${user?.lastName || ""}`.trim() || "Student"

  const qrPayload = useMemo(
    () =>
      JSON.stringify({
        id: membershipCode,
        name: displayName,
        type: "patron",
      }),
    [membershipCode, displayName],
  )

  return (
    <div className="min-h-screen bg-background pb-24">
      {/* Sticky Mobile Header */}
      <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur safe-header-top">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Image src="/icon.jpeg" alt="TTU Library" width={32} height={32} className="h-8 w-8 rounded shrink-0" />
            <div className="min-w-0">
              <h1 className="text-base font-bold truncate">TTU Library</h1>
              <p className="text-xs text-muted-foreground truncate">Welcome, {displayName}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <LcClassificationGuide />
            <Button
              variant="outline"
              size="icon"
              onClick={syncData}
              disabled={refreshing}
              aria-label="Refresh library data"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            </Button>
            <Button variant="ghost" size="icon" onClick={logout} aria-label="Sign out">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-3xl mx-auto px-4 py-4 space-y-4">
        {member && !member.isActive && (
          <Card className="border-yellow-400 bg-yellow-50/70">
            <CardContent className="p-3.5 text-xs sm:text-sm text-yellow-900">
              <p className="font-semibold">Pending Library Approval</p>
              <p className="text-yellow-800 mt-0.5">
                Your registration is awaiting administrator approval. You can browse the catalog and view your ID card, and borrowing will be enabled once approved.
              </p>
            </CardContent>
          </Card>
        )}
        {tab === "catalog" && (
          <>
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-1 p-1 bg-muted rounded-lg">
                <Button
                  type="button"
                  size="sm"
                  variant={catalogView === "books" ? "default" : "ghost"}
                  onClick={() => setCatalogView("books")}
                >
                  Books ({filteredBooks.length})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={catalogView === "shelves" ? "default" : "ghost"}
                  onClick={() => setCatalogView("shelves")}
                >
                  Shelves ({shelfResults.length})
                </Button>
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={bookQuery}
                  onChange={(e) => setBookQuery(e.target.value)}
                  placeholder={
                    catalogView === "books"
                      ? "Search books by title, author, ISBN, or call no..."
                      : "Search shelves or subjects (e.g. Thermodynamics, Law)..."
                  }
                  className="pl-9"
                />
              </div>

              {catalogView === "books" && (
                <div className="flex items-center gap-2">
                  <Select value={lcFilter} onValueChange={setLcFilter}>
                    <SelectTrigger className="flex-1 min-w-0 h-9 text-xs">
                      <SelectValue placeholder="All Subject Classes" />
                    </SelectTrigger>
                    <SelectContent className="w-[calc(100vw-2rem)] sm:w-auto max-w-[calc(100vw-2rem)] max-h-72">
                      <SelectItem value="ALL">All Subject Classes</SelectItem>
                      {LC_CLASSES.map((c) => (
                        <SelectItem key={c.code} value={c.code} className="truncate">
                          {c.code} — {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    variant={availableOnly ? "default" : "outline"}
                    onClick={() => setAvailableOnly((v) => !v)}
                    className="shrink-0"
                  >
                    Available Only
                  </Button>
                </div>
              )}
            </div>

            {catalogView === "books" ? (
              <div className="space-y-3">
                {filteredBooks.length === 0 ? (
                  <Card>
                    <CardContent className="py-8 text-center text-sm text-muted-foreground">
                      No matching books found.
                    </CardContent>
                  </Card>
                ) : (
                  filteredBooks.map((book) => {
                    const lc = book.lcCallNumber ? getLcClass(book.lcCallNumber) : undefined
                    const authorNames = (book.authorIds || [])
                      .map((id) => authorMap.get(id))
                      .filter(Boolean)
                      .join(", ")

                    return (
                      <Card
                        key={book.id}
                        className="cursor-pointer hover:bg-accent/40 transition-colors"
                        onClick={() => setSelectedBook(book)}
                      >
                        <CardContent className="p-4 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="font-semibold text-sm leading-snug">{book.title}</h3>
                              {authorNames && (
                                <p className="text-xs text-muted-foreground truncate">{authorNames}</p>
                              )}
                            </div>
                            <Badge
                              variant={book.availableCopies > 0 ? "default" : "secondary"}
                              className="shrink-0"
                            >
                              {book.availableCopies}/{book.totalCopies} avail
                            </Badge>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            {book.lcCallNumber && (
                              <Badge variant="outline" className="font-mono">
                                {book.lcCallNumber}
                              </Badge>
                            )}
                            {lc && (
                              <Badge variant="secondary">
                                {lc.code} · {lc.name}
                              </Badge>
                            )}
                            {book.location && (
                              <span className="inline-flex items-center gap-1 text-muted-foreground">
                                <MapPin className="h-3 w-3" />
                                {book.location}
                              </span>
                            )}
                            {book.isReference && <Badge variant="outline">Reference Only</Badge>}
                          </div>
                        </CardContent>
                      </Card>
                    )
                  })
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {shelfResults.length === 0 ? (
                  <Card>
                    <CardContent className="py-8 text-center text-sm text-muted-foreground">
                      No matching shelves found. Try a broader subject or open the LC Guide above.
                    </CardContent>
                  </Card>
                ) : (
                  shelfResults.map(({ shelf, reasons }) => (
                    <Card key={shelf.id}>
                      <CardHeader className="pb-2">
                        <div className="flex items-center justify-between gap-2">
                          <CardTitle className="text-base">{shelf.name}</CardTitle>
                          <Badge className="font-mono shrink-0">{shelf.code}</Badge>
                        </div>
                        {shelf.notes && <CardDescription>{shelf.notes}</CardDescription>}
                      </CardHeader>
                      <CardContent className="space-y-2">
                        <div className="flex flex-wrap gap-1.5">
                          {shelf.subjects.map((subj) => (
                            <Badge key={subj} variant="secondary" className="text-xs">
                              {subj}
                            </Badge>
                          ))}
                        </div>
                        {reasons.length > 0 && (
                          <p className="text-xs text-muted-foreground">{reasons.join(" · ")}</p>
                        )}
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            )}
          </>
        )}

        {tab === "loans" && (() => {
          const activeLoans = myTransactions.filter((t) => t.status === "active").length
          const overdueLoans = myTransactions.filter(
            (t) => t.status === "overdue" || (t.status === "active" && new Date() > new Date(t.dueDate)),
          ).length
          const allowance = member ? Math.max(0, member.maxBooksAllowed - member.currentBooksCount) : 0
          return (
          <div className="space-y-4">
            {/* Stat Cards (2-column mobile grid) */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <Card className="py-3 gap-1">
                <CardHeader className="px-3 pb-1">
                  <CardTitle className="text-xs font-medium text-muted-foreground">Active Loans</CardTitle>
                </CardHeader>
                <CardContent className="px-3">
                  <div className="text-xl font-bold">{activeLoans}</div>
                </CardContent>
              </Card>
              <Card className="py-3 gap-1">
                <CardHeader className="px-3 pb-1">
                  <CardTitle className="text-xs font-medium text-muted-foreground">Overdue</CardTitle>
                </CardHeader>
                <CardContent className="px-3">
                  <div className={`text-xl font-bold ${overdueLoans > 0 ? "text-destructive" : ""}`}>
                    {overdueLoans}
                  </div>
                </CardContent>
              </Card>
              <Card className="py-3 gap-1">
                <CardHeader className="px-3 pb-1">
                  <CardTitle className="text-xs font-medium text-muted-foreground">Can Still Borrow</CardTitle>
                </CardHeader>
                <CardContent className="px-3">
                  <div className="text-xl font-bold">{allowance}</div>
                </CardContent>
              </Card>
              <Card className="py-3 gap-1">
                <CardHeader className="px-3 pb-1">
                  <CardTitle className="text-xs font-medium text-muted-foreground">Bag Deposit</CardTitle>
                </CardHeader>
                <CardContent className="px-3">
                  <div className="text-lg font-bold truncate">
                    {activeBag ? activeBag.tokenNumber : "None"}
                  </div>
                </CardContent>
              </Card>
            </div>

            {activeBag && (
              <Card className="border-primary/40">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <ShoppingBag className="h-4 w-4 text-primary" />
                    Active Bag Deposit
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex items-center justify-between text-sm">
                  <div>
                    <p className="font-medium">Token: {activeBag.tokenNumber}</p>
                    <p className="text-xs text-muted-foreground">
                      {activeBag.zone === "wall" && activeBag.slot
                        ? `Wall Slot #${activeBag.slot}`
                        : "Counter Storage"}
                    </p>
                  </div>
                  <Badge>Checked In</Badge>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">My Borrowed Books</CardTitle>
                <CardDescription>
                  {member
                    ? `Active & past loans for ${member.membershipId}`
                    : "Link your Membership ID to view your borrowing history."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {myTransactions.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-4 text-center">
                    No borrowing records found.
                  </p>
                ) : (
                  myTransactions.map((tx) => {
                    const b = bookMap.get(tx.bookId)
                    const isOverdue =
                      tx.status === "overdue" ||
                      (tx.status === "active" && new Date() > new Date(tx.dueDate))
                    return (
                      <div key={tx.id} className="border rounded-lg p-3 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium text-sm truncate">{b?.title || "Unknown Book"}</p>
                          <p className="text-xs text-muted-foreground">
                            Due: {new Date(tx.dueDate).toLocaleDateString()}
                            {tx.returnDate ? ` · Returned: ${new Date(tx.returnDate).toLocaleDateString()}` : ""}
                            {tx.fineAmount > 0 ? ` · Fine: ${tx.fineAmount.toFixed(2)}` : ""}
                          </p>
                        </div>
                        <Badge variant={isOverdue ? "destructive" : tx.status === "active" ? "default" : "secondary"}>
                          {isOverdue && tx.status === "active" ? "Overdue" : tx.status}
                        </Badge>
                      </div>
                    )
                  })
                )}
              </CardContent>
            </Card>
          </div>
          )
        })()}

        {tab === "visits" && (() => {
          const myActiveVisit = member
            ? activeVisits.find((v) => v.memberId === member.id) || null
            : null
          const myVisitHistory = member
            ? visitors
                .filter((v) => v.memberId === member.id)
                .sort((a, b) => new Date(b.visitDate).getTime() - new Date(a.visitDate).getTime())
            : []

          return (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <Card className="py-3 gap-1">
                  <CardHeader className="px-3 pb-1">
                    <CardTitle className="text-xs font-medium text-muted-foreground">Current Status</CardTitle>
                  </CardHeader>
                  <CardContent className="px-3">
                    <div className={`text-base font-bold ${myActiveVisit ? "text-primary" : ""}`}>
                      {myActiveVisit ? "Checked In" : "Not Checked In"}
                    </div>
                  </CardContent>
                </Card>
                <Card className="py-3 gap-1">
                  <CardHeader className="px-3 pb-1">
                    <CardTitle className="text-xs font-medium text-muted-foreground">Total Visits</CardTitle>
                  </CardHeader>
                  <CardContent className="px-3">
                    <div className="text-xl font-bold">{myVisitHistory.length}</div>
                  </CardContent>
                </Card>
              </div>

              {myActiveVisit && (
                <Card className="border-primary/40">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Clock className="h-4 w-4 text-primary" />
                      Active Library Visit
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="flex items-center justify-between text-sm">
                    <div>
                      <p className="font-medium">
                        Checked in at {new Date(myActiveVisit.startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(myActiveVisit.startedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <Badge>In Library</Badge>
                  </CardContent>
                </Card>
              )}

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Visit History</CardTitle>
                  <CardDescription>
                    {member
                      ? `Past library visits for ${member.membershipId}`
                      : "Link your Membership ID to view your visit history."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {myVisitHistory.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-4 text-center">
                      No recorded visits yet.
                    </p>
                  ) : (
                    myVisitHistory.map((v) => (
                      <div key={v.id} className="border rounded-lg p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium text-sm">
                            {new Date(v.visitDate).toLocaleDateString(undefined, {
                              weekday: "short",
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(v.visitDate).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </p>
                        </div>
                        <Badge variant="secondary">Visited</Badge>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          )
        })()}

        {tab === "card" && (
          <Card>
            <CardHeader className="text-center pb-2">
              <CardTitle className="text-lg">Digital Library Card</CardTitle>
              <CardDescription>Show this QR code or barcode at the circulation or bag desk</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-4 pt-2">
              <div className="text-center space-y-1">
                <div className="flex items-center justify-center gap-2">
                  <p className="font-bold text-lg">{displayName}</p>
                  {member && (
                    <Badge
                      variant={
                        !member.isActive
                          ? "secondary"
                          : new Date(member.expiryDate) < new Date()
                            ? "destructive"
                            : "default"
                      }
                    >
                      {!member.isActive
                        ? "Pending Approval"
                        : new Date(member.expiryDate) < new Date()
                          ? "Expired"
                          : "Active"}
                    </Badge>
                  )}
                </div>
                <p className="font-mono text-sm text-muted-foreground">{membershipCode || "No ID"}</p>
                {member?.studentIndexNumber && (
                  <p className="text-xs text-muted-foreground">Index: {member.studentIndexNumber}</p>
                )}
                {member?.programme && (
                  <p className="text-xs text-muted-foreground">
                    {member.programme}
                    {member.currentYear ? ` · Year ${member.currentYear}` : ""}
                    {member.yearStarted ? ` (Started ${member.yearStarted})` : ""}
                  </p>
                )}
                {member?.phone && (
                  <p className="text-xs text-muted-foreground">Contact: {member.phone}</p>
                )}
                {member?.expiryDate && (
                  <p className="text-xs text-muted-foreground mt-1">
                    Valid until {new Date(member.expiryDate).toLocaleDateString()}
                  </p>
                )}
              </div>

              {membershipCode ? (
                <>
                  <div className="p-3 bg-white rounded-xl border">
                    <QRCodeSVG value={qrPayload} size={156} level="M" includeMargin={false} />
                  </div>
                  <div className="w-full flex justify-center">
                    <Barcode value={membershipCode} />
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">No Membership ID linked to this account.</p>
              )}
            </CardContent>
          </Card>
        )}
      </main>

      {/* Book Details Dialog */}
      <Dialog open={!!selectedBook} onOpenChange={(open) => { if (!open) setSelectedBook(null) }}>
        <DialogContent className="max-w-md">
          {selectedBook && (() => {
            const lc = selectedBook.lcCallNumber ? getLcClass(selectedBook.lcCallNumber) : undefined
            const authorNames = (selectedBook.authorIds || [])
              .map((id) => authorMap.get(id))
              .filter(Boolean)
              .join(", ")
            return (
              <>
                <DialogHeader>
                  <DialogTitle>{selectedBook.title}</DialogTitle>
                  {authorNames && <DialogDescription>{authorNames}</DialogDescription>}
                </DialogHeader>
                <div className="space-y-2 text-sm">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant={selectedBook.availableCopies > 0 ? "default" : "secondary"}>
                      {selectedBook.availableCopies}/{selectedBook.totalCopies} available
                    </Badge>
                    {selectedBook.isReference && <Badge variant="outline">Reference Only</Badge>}
                    {selectedBook.category && <Badge variant="secondary">{selectedBook.category}</Badge>}
                  </div>
                  {selectedBook.lcCallNumber && (
                    <p>
                      <span className="text-muted-foreground">Call No:</span>{" "}
                      <span className="font-mono font-medium">{selectedBook.lcCallNumber}</span>
                      {lc ? ` (${lc.code} · ${lc.name})` : ""}
                    </p>
                  )}
                  {selectedBook.location && (
                    <p>
                      <span className="text-muted-foreground">Shelf Location:</span> {selectedBook.location}
                    </p>
                  )}
                  <p>
                    <span className="text-muted-foreground">ISBN:</span>{" "}
                    <span className="font-mono">{selectedBook.isbn}</span>
                  </p>
                  <p>
                    <span className="text-muted-foreground">Publisher:</span> {selectedBook.publisher} (
                    {selectedBook.publishedYear})
                  </p>
                  {selectedBook.description && (
                    <p className="text-xs text-muted-foreground pt-1 border-t">{selectedBook.description}</p>
                  )}
                </div>
              </>
            )
          })()}
        </DialogContent>
      </Dialog>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t bg-card/95 backdrop-blur">
        <div className="max-w-3xl mx-auto grid grid-cols-4">
          <button
            type="button"
            onClick={() => setTab("card")}
            className={`flex flex-col items-center py-2.5 text-xs gap-1 ${
              tab === "card" ? "text-primary font-semibold" : "text-muted-foreground"
            }`}
          >
            <QrCode className="h-5 w-5" />
            <span>My Card</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("catalog")}
            className={`flex flex-col items-center py-2.5 text-xs gap-1 ${
              tab === "catalog" ? "text-primary font-semibold" : "text-muted-foreground"
            }`}
          >
            <BookOpen className="h-5 w-5" />
            <span>Catalog</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("loans")}
            className={`flex flex-col items-center py-2.5 text-xs gap-1 ${
              tab === "loans" ? "text-primary font-semibold" : "text-muted-foreground"
            }`}
          >
            <ArrowRightLeft className="h-5 w-5" />
            <span>Loans</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("visits")}
            className={`flex flex-col items-center py-2.5 text-xs gap-1 ${
              tab === "visits" ? "text-primary font-semibold" : "text-muted-foreground"
            }`}
          >
            <Clock className="h-5 w-5" />
            <span>Visits</span>
          </button>
        </div>
      </nav>
    </div>
  )
}
