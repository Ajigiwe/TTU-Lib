"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { useSyncRefresh } from "@/hooks/use-sync-refresh"
import {
  ArrowRightLeft,
  Search,
  BookOpen,
  User,
  Calendar,
  AlertTriangle,
  CheckCircle,
  ArrowLeft,
  Clock,
  DollarSign,
} from "lucide-react"
import { db } from "@/lib/database"
import type { Book, Member, Transaction } from "@/lib/types"
import {
  borrowBook,
  returnBook,
  canMemberBorrowBook,
  calculateFine,
  getOverdueTransactions,
} from "@/lib/utils/library-utils"
import Link from "next/link"
import Image from "next/image"
import { ProtectedRoute } from "@/components/protected-route"
import { StaffNavDrawer } from "@/components/staff-nav-drawer"

function CirculationPageContent() {
  const [activeTransactions, setActiveTransactions] = useState<Transaction[]>([])
  const [overdueTransactions, setOverdueTransactions] = useState<Transaction[]>([])
  const [recentTransactions, setRecentTransactions] = useState<Transaction[]>([])

  // Borrow form state
  const [borrowBookSearch, setBorrowBookSearch] = useState("")
  const [borrowMemberSearch, setBorrowMemberSearch] = useState("")
  const [selectedBook, setSelectedBook] = useState<Book | null>(null)
  const [selectedMember, setSelectedMember] = useState<Member | null>(null)
  const [borrowMessage, setBorrowMessage] = useState<{ type: "success" | "error"; text: string } | null>(null)

  // Return form state
  const [returnTransactionId, setReturnTransactionId] = useState("")
  const [returnMessage, setReturnMessage] = useState<{ type: "success" | "error"; text: string } | null>(null)

  // Search results
  const [bookSearchResults, setBookSearchResults] = useState<Book[]>([])
  const [memberSearchResults, setMemberSearchResults] = useState<Member[]>([])

  useEffect(() => {
    loadTransactions()
  }, [])

  useEffect(() => {
    // Search books
    if (borrowBookSearch.length >= 2) {
      const books = db
        .getAllBooks()
        .filter((book) => {
          const query = borrowBookSearch.toLowerCase()
          const titleMatch = book.title.toLowerCase().includes(query)
          const authorNames = db
            .getAllAuthors()
            .filter((a) => book.authorIds?.includes(a.id))
            .map((a) => `${a.firstName} ${a.lastName}`)
            .join(", ")
            .toLowerCase()
          const authorMatch = authorNames.includes(query)
          const isbnMatch = book.isbn.includes(borrowBookSearch)
          return titleMatch || authorMatch || isbnMatch
        })
      setBookSearchResults(books.slice(0, 5))
    } else {
      setBookSearchResults([])
    }
  }, [borrowBookSearch])

  useEffect(() => {
    // Search members
    if (borrowMemberSearch.length >= 2) {
      const members = db
        .getAllMembers()
        .filter(
          (member) =>
            member.firstName.toLowerCase().includes(borrowMemberSearch.toLowerCase()) ||
            member.lastName.toLowerCase().includes(borrowMemberSearch.toLowerCase()) ||
            member.membershipId.toLowerCase().includes(borrowMemberSearch.toLowerCase()) ||
            (member.email?.toLowerCase() || "").includes(borrowMemberSearch.toLowerCase()),
        )
      setMemberSearchResults(members.slice(0, 5))
    } else {
      setMemberSearchResults([])
    }
  }, [borrowMemberSearch])

  const loadTransactions = () => {
    const allTransactions = db.getAllTransactions()
    const active = allTransactions.filter((t) => t.status === "active")
    const overdue = getOverdueTransactions()
    const recent = allTransactions.slice(-10).reverse()

    setActiveTransactions(active)
    setOverdueTransactions(overdue)
    setRecentTransactions(recent)
  }

  // Re-read the lists when transactions arrive from the cloud
  useSyncRefresh(loadTransactions)

  const handleBorrowBook = () => {
    if (!selectedBook || !selectedMember) {
      setBorrowMessage({ type: "error", text: "Please select both a book and a member" })
      return
    }

    const result = borrowBook(selectedBook.id, selectedMember.id)

    if (result.success) {
      setBorrowMessage({ type: "success", text: result.message })
      setSelectedBook(null)
      setSelectedMember(null)
      setBorrowBookSearch("")
      setBorrowMemberSearch("")
      loadTransactions()
    } else {
      setBorrowMessage({ type: "error", text: result.message })
    }

    setTimeout(() => setBorrowMessage(null), 5000)
  }

  const handleReturnBook = () => {
    if (!returnTransactionId) {
      setReturnMessage({ type: "error", text: "Please enter a transaction ID" })
      return
    }

    const result = returnBook(returnTransactionId)

    if (result.success) {
      const fineText = result.fine && result.fine > 0 ? ` Fine: $${result.fine.toFixed(2)}` : ""
      setReturnMessage({ type: "success", text: `${result.message}${fineText}` })
      setReturnTransactionId("")
      loadTransactions()
    } else {
      setReturnMessage({ type: "error", text: result.message })
    }

    setTimeout(() => setReturnMessage(null), 5000)
  }

  const getTransactionDetails = (transaction: Transaction) => {
    const book = db.getBookById(transaction.bookId)
    const member = db.getMemberById(transaction.memberId)
    return { book, member }
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString()
  }

  const getDaysOverdue = (dueDate: string) => {
    const due = new Date(dueDate)
    const now = new Date()
    const diffTime = now.getTime() - due.getTime()
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24))
  }

  // Resolve author full names for a book using authorIds
  const getAuthorNames = (book: Book) => {
    const names = db
      .getAllAuthors()
      .filter((a) => book.authorIds?.includes(a.id))
      .map((a) => `${a.firstName} ${a.lastName}`)
    return names.join(", ")
  }

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      {/* Header */}
      <header className="border-b bg-card sticky top-0 z-30 safe-header-top">
        <div className="container mx-auto px-4 py-3 lg:py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <StaffNavDrawer />
              <div className="hidden md:flex items-center gap-3 shrink-0">
                <Image src="/icon.jpeg" alt="TTU Library" width={32} height={32} className="h-8 w-8 rounded" />
                <div>
                  <h1 className="text-xl font-bold text-foreground">TTU Library</h1>
                  <p className="text-sm text-muted-foreground">Library Management System</p>
                </div>
                <div className="mx-2 h-6 w-px bg-border"></div>
              </div>
              <Link href="/" className="shrink-0">
                <Button variant="ghost" size="sm" className="px-2 sm:px-3">
                  <ArrowLeft className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">Back</span>
                </Button>
              </Link>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-bold text-foreground truncate">Circulation</h1>
                <p className="text-xs sm:text-sm text-muted-foreground truncate">Borrow and return books</p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-sm">
              <div className="flex items-center gap-2">
                <Badge variant="default">{activeTransactions.length} Active</Badge>
                <Badge variant="destructive">{overdueTransactions.length} Overdue</Badge>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-6">
        <Tabs defaultValue="borrow" className="space-y-6">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="borrow">Borrow Book</TabsTrigger>
            <TabsTrigger value="return">Return Book</TabsTrigger>
            <TabsTrigger value="transactions">Active Loans</TabsTrigger>
          </TabsList>

          {/* Borrow Book Tab */}
          <TabsContent value="borrow" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Borrow Book</CardTitle>
                <CardDescription>Issue a book to a library member</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {borrowMessage && (
                  <Alert variant={borrowMessage.type === "error" ? "destructive" : "default"}>
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription>{borrowMessage.text}</AlertDescription>
                  </Alert>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Book Selection */}
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label>Search Book</Label>
                      <div className="relative">
                        <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input
                          placeholder="Search by title, author, or ISBN..."
                          value={borrowBookSearch}
                          onChange={(e) => setBorrowBookSearch(e.target.value)}
                          className="pl-10"
                        />
                      </div>
                    </div>

                    {bookSearchResults.length > 0 && (
                      <Card>
                        <CardContent className="p-4">
                          <div className="space-y-2">
                            {bookSearchResults.map((book) => (
                              <div
                                key={book.id}
                                className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                                  selectedBook?.id === book.id
                                    ? "border-primary bg-primary/5"
                                    : "border-border hover:bg-muted/50"
                                }`}
                                onClick={() => setSelectedBook(book)}
                              >
                                <div className="flex justify-between items-start">
                                  <div className="flex-1">
                                    <p className="font-medium flex items-center gap-2">
                                      {book.title}
                                      {book.isReference && <Badge variant="destructive">Reference</Badge>}
                                    </p>
                                    <p className="text-sm text-muted-foreground">by {getAuthorNames(book)}</p>
                                    <p className="text-xs text-muted-foreground">{book.isbn}</p>
                                  </div>
                                  <div className="text-right">
                                    <Badge variant={book.availableCopies > 0 ? "default" : "secondary"}>
                                      {book.availableCopies}/{book.totalCopies}
                                    </Badge>
                                    <p className="text-xs text-muted-foreground mt-1">{book.location}</p>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    )}

                    {selectedBook && (
                      <Card>
                        <CardContent className="p-4">
                          <div className="flex items-center gap-2 mb-2">
                            <BookOpen className="h-4 w-4 text-primary" />
                            <span className="font-medium">Selected Book</span>
                          </div>
                          <div>
                            <p className="font-medium">{selectedBook.title}</p>
                            <p className="text-sm text-muted-foreground">by {getAuthorNames(selectedBook)}</p>
                            <div className="flex items-center gap-2 mt-2">
                              <Badge variant={selectedBook.availableCopies > 0 ? "default" : "secondary"}>
                                {selectedBook.availableCopies} available
                              </Badge>
                              <span className="text-sm text-muted-foreground">{selectedBook.location}</span>
                              {selectedBook.isReference && <Badge variant="destructive">Reference</Badge>}
                            </div>
                            {selectedBook.isReference && (
                              <Alert variant="destructive" className="mt-3">
                                <AlertTriangle className="h-4 w-4" />
                                <AlertDescription>This is a reference-only book and cannot be borrowed.</AlertDescription>
                              </Alert>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    )}
                  </div>

                  {/* Member Selection */}
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label>Search Member</Label>
                      <div className="relative">
                        <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input
                          placeholder="Search by name, ID, or email..."
                          value={borrowMemberSearch}
                          onChange={(e) => setBorrowMemberSearch(e.target.value)}
                          className="pl-10"
                        />
                      </div>
                    </div>

                    {memberSearchResults.length > 0 && (
                      <Card>
                        <CardContent className="p-4">
                          <div className="space-y-2">
                            {memberSearchResults.map((member) => {
                              const canBorrow = canMemberBorrowBook(member.id)
                              return (
                                <div
                                  key={member.id}
                                  className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                                    selectedMember?.id === member.id
                                      ? "border-primary bg-primary/5"
                                      : "border-border hover:bg-muted/50"
                                  }`}
                                  onClick={() => setSelectedMember(member)}
                                >
                                  <div className="flex justify-between items-start">
                                    <div className="flex-1">
                                      <p className="font-medium">
                                        {member.firstName} {member.lastName}
                                      </p>
                                      <p className="text-sm text-muted-foreground">{member.membershipId}</p>
                                    </div>
                                    <div className="text-right">
                                      <p className="text-xs text-muted-foreground mt-1">
                                        {member.currentBooksCount}/{member.maxBooksAllowed} books
                                      </p>
                                      {!canBorrow.canBorrow && (
                                        <Badge variant="destructive" className="mt-1 text-xs">
                                          Cannot borrow
                                        </Badge>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </CardContent>
                      </Card>
                    )}

                    {selectedMember && (
                      <Card>
                        <CardContent className="p-4">
                          <div className="flex items-center gap-2 mb-2">
                            <User className="h-4 w-4 text-primary" />
                            <span className="font-medium">Selected Member</span>
                          </div>
                          <div>
                            <p className="font-medium">
                              {selectedMember.firstName} {selectedMember.lastName}
                            </p>
                            <p className="text-sm text-muted-foreground">{selectedMember.membershipId}</p>
                            <div className="flex items-center gap-2 mt-2">
                              <span className="text-sm text-muted-foreground">
                                {selectedMember.currentBooksCount}/{selectedMember.maxBooksAllowed} books
                              </span>
                            </div>
                            {(() => {
                              const canBorrow = canMemberBorrowBook(selectedMember.id)
                              if (!canBorrow.canBorrow) {
                                return (
                                  <Alert variant="destructive" className="mt-2">
                                    <AlertTriangle className="h-4 w-4" />
                                    <AlertDescription>{canBorrow.reason}</AlertDescription>
                                  </Alert>
                                )
                              }
                              return null
                            })()}
                          </div>
                        </CardContent>
                      </Card>
                    )}
                  </div>
                </div>

                <Separator />

                <div className="flex justify-end">
                  <Button
                    onClick={handleBorrowBook}
                    disabled={!selectedBook || !selectedMember || selectedBook.availableCopies === 0 || !!selectedBook?.isReference}
                    className="min-w-32"
                  >
                    <ArrowRightLeft className="h-4 w-4 mr-2" />
                    Borrow Book
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Return Book Tab */}
          <TabsContent value="return" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Return Book</CardTitle>
                <CardDescription>Process book returns and calculate fines</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {returnMessage && (
                  <Alert variant={returnMessage.type === "error" ? "destructive" : "default"}>
                    <CheckCircle className="h-4 w-4" />
                    <AlertDescription>{returnMessage.text}</AlertDescription>
                  </Alert>
                )}

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="transactionId">Transaction ID</Label>
                    <Input
                      id="transactionId"
                      placeholder="Enter transaction ID..."
                      value={returnTransactionId}
                      onChange={(e) => setReturnTransactionId(e.target.value)}
                    />
                  </div>

                  <Button onClick={handleReturnBook} disabled={!returnTransactionId} className="min-w-32">
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Return Book
                  </Button>
                </div>

                <Separator />

                {/* Quick Return from Active Transactions */}
                <div>
                  <h3 className="text-lg font-medium mb-4">Quick Return</h3>
                  <div className="space-y-2">
                    {activeTransactions.slice(0, 5).map((transaction) => {
                      const { book, member } = getTransactionDetails(transaction)
                      if (!book || !member) return null

                      const isOverdue = new Date(transaction.dueDate) < new Date()
                      const fine = isOverdue ? calculateFine(transaction.dueDate) : 0

                      return (
                        <div
                          key={transaction.id}
                          className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50"
                        >
                          <div className="flex-1">
                            <p className="font-medium">{book.title}</p>
                            <p className="text-sm text-muted-foreground">
                              {member.firstName} {member.lastName} ({member.membershipId})
                            </p>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-xs text-muted-foreground">
                                Due: {formatDate(transaction.dueDate)}
                              </span>
                              {isOverdue && (
                                <Badge variant="destructive" className="text-xs">
                                  {getDaysOverdue(transaction.dueDate)} days overdue
                                </Badge>
                              )}
                              {fine > 0 && (
                                <Badge variant="outline" className="text-xs">
                                  Fine: ${fine.toFixed(2)}
                                </Badge>
                              )}
                            </div>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setReturnTransactionId(transaction.id)
                              handleReturnBook()
                            }}
                          >
                            Return
                          </Button>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Active Transactions Tab */}
          <TabsContent value="transactions" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Active Loans */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Clock className="h-5 w-5" />
                    Active Loans ({activeTransactions.length})
                  </CardTitle>
                  <CardDescription>Currently borrowed books</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {activeTransactions.map((transaction) => {
                      const { book, member } = getTransactionDetails(transaction)
                      if (!book || !member) return null

                      const isOverdue = new Date(transaction.dueDate) < new Date()

                      return (
                        <div key={transaction.id} className="p-3 border rounded-lg">
                          <div className="flex justify-between items-start mb-2">
                            <div className="flex-1">
                              <p className="font-medium text-sm">{book.title}</p>
                              <p className="text-xs text-muted-foreground">
                                {member.firstName} {member.lastName}
                              </p>
                            </div>
                            <Badge variant={isOverdue ? "destructive" : "default"} className="text-xs">
                              {isOverdue ? "Overdue" : "Active"}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Calendar className="h-3 w-3" />
                            <span>Due: {formatDate(transaction.dueDate)}</span>
                            <span>ID: {transaction.id.slice(-6)}</span>
                          </div>
                        </div>
                      )
                    })}
                    {activeTransactions.length === 0 && (
                      <p className="text-center text-muted-foreground py-4">No active loans</p>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Overdue Books */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-destructive" />
                    Overdue Books ({overdueTransactions.length})
                  </CardTitle>
                  <CardDescription>Books that need immediate attention</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {overdueTransactions.map((transaction) => {
                      const { book, member } = getTransactionDetails(transaction)
                      if (!book || !member) return null

                      const daysOverdue = getDaysOverdue(transaction.dueDate)
                      const fine = calculateFine(transaction.dueDate)

                      return (
                        <div
                          key={transaction.id}
                          className="p-3 border border-destructive/20 rounded-lg bg-destructive/5"
                        >
                          <div className="flex justify-between items-start mb-2">
                            <div className="flex-1">
                              <p className="font-medium text-sm">{book.title}</p>
                              <p className="text-xs text-muted-foreground">
                                {member.firstName} {member.lastName}
                              </p>
                            </div>
                            <Badge variant="destructive" className="text-xs">
                              {daysOverdue} days
                            </Badge>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Calendar className="h-3 w-3" />
                            <span>Due: {formatDate(transaction.dueDate)}</span>
                            <DollarSign className="h-3 w-3" />
                            <span>Fine: ${fine.toFixed(2)}</span>
                          </div>
                        </div>
                      )
                    })}
                    {overdueTransactions.length === 0 && (
                      <p className="text-center text-muted-foreground py-4">No overdue books</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Recent Transactions */}
            <Card>
              <CardHeader>
                <CardTitle>Recent Transactions</CardTitle>
                <CardDescription>Latest borrowing and return activity</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Book</TableHead>
                      <TableHead>Member</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Fine</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentTransactions.map((transaction) => {
                      const { book, member } = getTransactionDetails(transaction)
                      if (!book || !member) return null

                      return (
                        <TableRow key={transaction.id}>
                          <TableCell>
                            <div>
                              <p className="font-medium text-sm">{book.title}</p>
                              <p className="text-xs text-muted-foreground">by {getAuthorNames(book)}</p>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div>
                              <p className="text-sm">
                                {member.firstName} {member.lastName}
                              </p>
                              <p className="text-xs text-muted-foreground">{member.membershipId}</p>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                transaction.type === "borrow"
                                  ? "default"
                                  : transaction.type === "return"
                                    ? "secondary"
                                    : "outline"
                              }
                            >
                              {transaction.type}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm">
                            {formatDate(
                              transaction.type === "return" && transaction.returnDate
                                ? transaction.returnDate
                                : transaction.borrowDate,
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                transaction.status === "active"
                                  ? "default"
                                  : transaction.status === "returned"
                                    ? "secondary"
                                    : "destructive"
                              }
                            >
                              {transaction.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm">
                            {transaction.fineAmount > 0 ? `$${transaction.fineAmount.toFixed(2)}` : "-"}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

export default function CirculationPage() {
  return (
    <ProtectedRoute>
      <CirculationPageContent />
    </ProtectedRoute>
  )
}
