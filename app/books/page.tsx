"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useSyncRefresh } from "@/hooks/use-sync-refresh"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { BookOpen, Users, Plus, Search, Edit, Trash2, ArrowLeft, Calendar, Download, UploadCloud, Eye, Filter, ChevronDown } from "lucide-react"
import { bookService, authorService, shelfService } from "@/lib/database"
import type { Book, Author, Shelf } from "@/lib/types"
import { searchBooks, isValidLcCallNumber, getLcClass } from "@/lib/utils/library-utils"
import Link from "next/link"
import Image from "next/image"
import { ProtectedRoute } from "@/components/protected-route"
import { LcClassificationGuide } from "@/components/lc-classification-guide"
import { StaffNavDrawer } from "@/components/staff-nav-drawer"

function BooksPageContent() {
  const [books, setBooks] = useState<Book[]>([])
  const [authors, setAuthors] = useState<Author[]>([])
  const [shelves, setShelves] = useState<Shelf[]>([])
  const [filteredBooks, setFilteredBooks] = useState<Book[]>([])
  const [searchQuery, setSearchQuery] = useState("")
  const [scanIsbn, setScanIsbn] = useState("")
  const [genreFilter, setGenreFilter] = useState("All Genres")
  const [availableOnlyFilter, setAvailableOnlyFilter] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false)
  const [editingBook, setEditingBook] = useState<Book | null>(null)
  const [viewingBook, setViewingBook] = useState<Book | null>(null)
  // Multi-select for deletion
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  // Author typeahead state
  const [authorQuery, setAuthorQuery] = useState("")

  // Form state
  const [formData, setFormData] = useState({
    isbn: "",
    title: "",
    authorIds: [] as string[],
    publisher: "",
    publishedYear: new Date().getFullYear(),
    category: undefined as undefined | "Fiction" | "Non-Fiction",
    lcCallNumber: "",
    totalCopies: 1,
    location: "",
    description: "",
    isNew: false,
    isReference: false,
  })

  const genres = [
    "Fiction",
    "Non-Fiction",
    "Science Fiction",
    "Fantasy",
    "Mystery",
    "Romance",
    "Thriller",
    "Biography",
    "History",
    "Science",
    "Technology",
    "Self-Help",
    "Children",
    "Young Adult",
    "Poetry",
    "Drama",
    "Other",
  ]

  useEffect(() => {
    loadBooks()
    loadAuthors()
  }, [])

  useEffect(() => {
    // Apply filters
    const filtered = searchBooks(searchQuery, {
      genre: genreFilter === "All Genres" ? undefined : genreFilter,
      availableOnly: availableOnlyFilter,
    })
    setFilteredBooks(filtered)
  }, [books, searchQuery, genreFilter, availableOnlyFilter])

  // Normalize and validate ISBN/EAN13
  const normalizeIsbn = (value: string) => {
    const raw = value.trim()
    // Some scanners append EAN-5 price like "978... 51295" – take first token
    const first = raw.split(/\s+/)[0]
    // Remove hyphens and non-digits
    const digits = first.replace(/[^0-9Xx]/g, "")
    return digits
  }

  const isValidEAN13 = (code: string) => {
    const digits = code.replace(/\D/g, "")
    if (digits.length !== 13) return false
    const sum = digits
      .slice(0, 12)
      .split("")
      .reduce((acc, d, i) => acc + parseInt(d, 10) * (i % 2 === 0 ? 1 : 3), 0)
    const check = (10 - (sum % 10)) % 10
    return check === parseInt(digits[12], 10)
  }

  const handleScanSubmit = () => {
    const normalized = normalizeIsbn(scanIsbn)
    if (!normalized) return
    // Prefer exact ISBN search. Accept 10 or 13; ISBN-10 may still appear.
    // If 13 digits, optionally validate EAN-13; if invalid, still set query to show no results rather than crashing.
    if (normalized.length === 13 && !isValidEAN13(normalized)) {
      // Still proceed; user can correct. Alternatively, we could early return.
    }
    setSearchQuery(normalized)
    setScanIsbn("")
  }

  const loadBooks = () => {
    const allBooks = bookService.getAll()
    setBooks(allBooks)
    setFilteredBooks(allBooks)
    setShelves(shelfService.getAll())
  }

  // Re-read the list when books arrive from the cloud
  useSyncRefresh(loadBooks)

  const isSelected = (id: string) => selectedIds.has(id)
  const toggleSelect = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }
  const toggleSelectAll = (list: Book[], checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (checked) {
        list.forEach((b) => next.add(b.id))
      } else {
        list.forEach((b) => next.delete(b.id))
      }
      return next
    })
  }
  const handleBulkDelete = (ids: string[]) => {
    if (ids.length === 0) return
    if (!confirm(`Delete ${ids.length} selected book(s)?`)) return
    ids.forEach((id) => bookService.delete(id))
    setSelectedIds((prev) => {
      const next = new Set(prev)
      ids.forEach((id) => next.delete(id))
      return next
    })
    loadBooks()
  }

  const loadAuthors = () => {
    const allAuthors = authorService.getAll()
    setAuthors(allAuthors)
  }

  const getAuthorFullName = (a: Author) => `${a.firstName ?? ""} ${a.lastName ?? ""}`.trim()

  const findAuthorByNameCI = (name: string) => {
    const target = name.trim().toLowerCase()
    return authors.find((a) => getAuthorFullName(a).toLowerCase() === target)
  }

  const addAuthorByName = (name: string) => {
    const trimmed = name.trim()
    if (!trimmed) return
    // If exists, reuse; else create new author
    let author = findAuthorByNameCI(trimmed)
    if (!author) {
      const parts = trimmed.split(/\s+/)
      const firstName = parts.slice(0, -1).join(" ") || parts[0]
      const lastName = parts.length > 1 ? parts.slice(-1)[0] : ""
      author = authorService.create({ firstName, lastName })
      // reflect in local state immediately
      setAuthors((prev) => [...prev, author!])
    }
    const id = author.id
    setFormData((f) => (f.authorIds.includes(id) ? f : { ...f, authorIds: [...f.authorIds, id] }))
    setAuthorQuery("")
  }

  const removeAuthor = (id: string) => {
    setFormData((f) => ({ ...f, authorIds: f.authorIds.filter((x) => x !== id) }))
  }

  const resetForm = () => {
    setFormData({
      isbn: "",
      title: "",
      authorIds: [],
      publisher: "",
      publishedYear: new Date().getFullYear(),
      category: undefined,
      lcCallNumber: "",
      totalCopies: 1,
      location: "",
      description: "",
      isNew: false,
      isReference: false,
    })
  }

  // Shared by the add and edit dialogs so the two forms cannot drift apart.
  const firstFormError = (f: typeof formData) => {
    if (f.authorIds.length === 0) return "Please select at least one author."
    if (f.category === "Non-Fiction" && !f.lcCallNumber.trim())
      return "Please enter a Library of Congress call number for Non-Fiction books."
    if (f.lcCallNumber.trim() && !isValidLcCallNumber(f.lcCallNumber))
      return "That does not look like an LC call number. Use class letters then a number, e.g. TJ265 .C46."
    return null
  }

  const handleAddBook = (e: React.FormEvent) => {
    e.preventDefault()

    const error = firstFormError(formData)
    if (error) {
      alert(error)
      return
    }

    const newBook = bookService.create({
      ...formData,
      availableCopies: formData.totalCopies,
    })

    loadBooks()
    setIsAddDialogOpen(false)
    resetForm()
  }

  const handleEditBook = (e: React.FormEvent) => {
    e.preventDefault()

    if (!editingBook) return

    const error = firstFormError(formData)
    if (error) {
      alert(error)
      return
    }

    const updatedBook = bookService.update(editingBook.id, {
      ...formData,
      availableCopies: Math.max(0, editingBook.availableCopies + (formData.totalCopies - editingBook.totalCopies)),
    })

    if (updatedBook) {
      loadBooks()
      setIsEditDialogOpen(false)
      setEditingBook(null)
      resetForm()
    }
  }

  const handleDeleteBook = (bookId: string) => {
    if (confirm("Are you sure you want to delete this book?")) {
      bookService.delete(bookId)
      loadBooks()
    }
  }

  const openEditDialog = (book: Book) => {
    setEditingBook(book)
    setFormData({
      isbn: book.isbn,
      title: book.title,
      authorIds: book.authorIds || [],
      publisher: book.publisher,
      publishedYear: book.publishedYear,
      category: book.category,
      lcCallNumber: book.lcCallNumber || "",
      totalCopies: book.totalCopies,
      location: book.location || "",
      description: book.description || "",
      isNew: book.isNew ?? false,
      isReference: !!book.isReference,
    })
    setIsEditDialogOpen(true)
  }

  const openViewDialog = (book: Book) => {
    setViewingBook(book)
    setIsViewDialogOpen(true)
  }

  const getShelfNameForLocation = (location?: string) => {
    const code = (location || "").trim().toLowerCase()
    if (!code) return ""
    return shelves.find((shelf) => shelf.code.trim().toLowerCase() === code)?.name || ""
  }

  const getAuthorNames = (authorIds: string[]) => {
    return authorIds
      .map((id) => {
        const author = authors.find((a) => a.id === id)
        return author ? `${author.firstName} ${author.lastName}` : "Unknown Author"
      })
      .join(", ")
  }

  const handleAuthorToggle = (authorId: string, checked: boolean) => {
    if (checked) {
      setFormData({ ...formData, authorIds: [...formData.authorIds, authorId] })
    } else {
      setFormData({ ...formData, authorIds: formData.authorIds.filter((id) => id !== authorId) })
    }
  }

  // Separate lists for circulating vs reference items
  const circulatingBooks = filteredBooks.filter((b) => !b.isReference)
  const referenceBooks = filteredBooks.filter((b) => !!b.isReference)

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
                <h1 className="text-lg sm:text-xl font-bold text-foreground truncate">Book Management</h1>
                <p className="text-xs sm:text-sm text-muted-foreground truncate">Manage your library collection</p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <LcClassificationGuide />
              <Link href="/admin/import?tab=books">
                <Button variant="outline" size="sm" className="border-primary text-primary hover:bg-primary/10">
                  <UploadCloud className="h-4 w-4 mr-2" /> Import
                </Button>
              </Link>
            <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground">
                  <Plus className="h-4 w-4 mr-2" />
                  Add Book
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle>Add New Book</DialogTitle>
                  <DialogDescription>Enter the book details to add it to the library collection.</DialogDescription>
                </DialogHeader>
                <form onSubmit={handleAddBook} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="isbn">ISBN</Label>
                      <Input
                        id="isbn"
                        value={formData.isbn}
                        onChange={(e) => setFormData({ ...formData, isbn: e.target.value })}
                        placeholder="978-0-123456-78-9"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="title">Title</Label>
                    <Input
                      id="title"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      placeholder="Book title"
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Authors *</Label>
                    <div>
                      <Input
                        placeholder="Type an author name and press Enter..."
                        value={authorQuery}
                        onChange={(e) => setAuthorQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault()
                            addAuthorByName(authorQuery)
                          }
                        }}
                      />
                      {/* Suggestions */}
                      {authorQuery.trim() && (
                        <div className="mt-1 border rounded-md max-h-40 overflow-y-auto bg-popover">
                          {authors
                            .filter((a) =>
                              getAuthorFullName(a).toLowerCase().includes(authorQuery.trim().toLowerCase()) &&
                              !formData.authorIds.includes(a.id)
                            )
                            .slice(0, 8)
                            .map((a) => (
                              <button
                                key={a.id}
                                type="button"
                                className="w-full text-left px-3 py-2 hover:bg-accent hover:text-accent-foreground"
                                onClick={() => addAuthorByName(getAuthorFullName(a))}
                              >
                                {getAuthorFullName(a)}
                              </button>
                            ))}
                          {/* Option to create new */}
                          <button
                            type="button"
                            className="w-full text-left px-3 py-2 hover:bg-accent hover:text-accent-foreground border-t"
                            onClick={() => addAuthorByName(authorQuery)}
                          >
                            Add new author “{authorQuery.trim()}”
                          </button>
                        </div>
                      )}
                      {/* Selected authors as chips */}
                      {formData.authorIds.length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-2">
                          {formData.authorIds.map((id) => {
                            const a = authors.find((x) => x.id === id)
                            const name = a ? getAuthorFullName(a) : "Unknown Author"
                            return (
                              <Badge key={id} variant="secondary" className="flex items-center gap-1">
                                {name}
                                <button type="button" className="ml-1 text-xs" onClick={() => removeAuthor(id)}>
                                  ×
                                </button>
                              </Badge>
                            )
                          })}
                        </div>
                      )}
                      {authors.length === 0 && (
                        <p className="text-xs text-muted-foreground mt-1">No authors yet. Type a name and press Enter to add.</p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="publisher">Publisher</Label>
                    <Input
                      id="publisher"
                      value={formData.publisher}
                      onChange={(e) => setFormData({ ...formData, publisher: e.target.value })}
                      placeholder="Publisher name"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="publishedYear">Published Year</Label>
                      <Input
                        id="publishedYear"
                        type="number"
                        value={formData.publishedYear}
                        onChange={(e) => setFormData({ ...formData, publishedYear: Number.parseInt(e.target.value) })}
                        min="1000"
                        max={new Date().getFullYear()}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="totalCopies">Total Copies</Label>
                      <Input
                        id="totalCopies"
                        type="number"
                        value={formData.totalCopies}
                        onChange={(e) => setFormData({ ...formData, totalCopies: Number.parseInt(e.target.value) })}
                        min="1"
                        required
                      />
                    </div>
                  </div>

                  {/* Classification */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="category">Category</Label>
                      <Select
                        value={formData.category}
                        onValueChange={(value) => setFormData({ ...formData, category: value as any })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select category" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Fiction">Fiction</SelectItem>
                          <SelectItem value="Non-Fiction">Non-Fiction</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="lcCallNumber">LC Call Number (Non-Fiction)</Label>
                      <Input
                        id="lcCallNumber"
                        value={formData.lcCallNumber}
                        onChange={(e) => setFormData({ ...formData, lcCallNumber: e.target.value })}
                        placeholder="TJ265 .C46"
                        className="font-mono"
                      />
                      {formData.lcCallNumber.trim() && (
                        <p className="text-xs text-muted-foreground">
                          {getLcClass(formData.lcCallNumber)?.name || "Unknown LC class — start with the class letters, e.g. TJ265"}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="location">Shelf / Location</Label>
                    <Select
                      value={formData.location || "none"}
                      onValueChange={(value) => setFormData({ ...formData, location: value === "none" ? "" : value })}
                    >
                      <SelectTrigger id="location">
                        <SelectValue placeholder="Not assigned" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Not assigned</SelectItem>
                        {shelves.map((shelf) => (
                          <SelectItem key={shelf.id} value={shelf.code}>
                            {shelf.code} — {shelf.name}
                          </SelectItem>
                        ))}
                        {formData.location && !shelves.some((shelf) => shelf.code === formData.location) && (
                          <SelectItem value={formData.location}>{formData.location} (not in shelf directory)</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      {shelves.length === 0
                        ? "Add shelves in Shelf Finder to pick one here."
                        : "Books on this shelf are counted in Shelf Finder."}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="description">Description</Label>
                    <Textarea
                      id="description"
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      placeholder="Book description (optional)"
                      rows={3}
                    />
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="isNew"
                      checked={!!formData.isNew}
                      onCheckedChange={(checked) => setFormData({ ...formData, isNew: !!checked })}
                    />
                    <Label htmlFor="isNew">Mark as New</Label>
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="isReference"
                      checked={!!formData.isReference}
                      onCheckedChange={(checked) => setFormData({ ...formData, isReference: !!checked })}
                    />
                    <Label htmlFor="isReference">Reference Book (non-circulating)</Label>
                  </div>

                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" className="border-primary text-primary hover:bg-primary/10" onClick={() => setIsAddDialogOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" className="bg-primary hover:bg-primary/90 text-primary-foreground">Add Book</Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
            </div>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-6">
        {/* Filters */}
        <Card className="mb-6">
          <CardHeader className="pb-3">
            <CardTitle>Search & Filter</CardTitle>
            <CardDescription>Find books in your collection</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1">
                <div className="relative">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by title, author, or ISBN..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowFilters((v) => !v)}
                className="justify-between sm:w-auto"
              >
                <span className="flex items-center gap-2">
                  <Filter className="h-4 w-4" />
                  Filters
                  {(genreFilter !== "All Genres" || availableOnlyFilter || !!scanIsbn) && (
                    <Badge variant="secondary" className="ml-1 px-1.5 py-0 text-xs">
                      {[genreFilter !== "All Genres", availableOnlyFilter, !!scanIsbn].filter(Boolean).length}
                    </Badge>
                  )}
                </span>
                <ChevronDown className={`h-4 w-4 ml-2 transition-transform ${showFilters ? "rotate-180" : ""}`} />
              </Button>
            </div>

            {showFilters && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t items-end">
                <div>
                  <Label className="text-xs text-muted-foreground">Scan ISBN-13</Label>
                  <Input
                    placeholder="Scan ISBN-13 (Bookland EAN)"
                    value={scanIsbn}
                    onChange={(e) => setScanIsbn(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        handleScanSubmit()
                      }
                    }}
                  />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Genre</Label>
                  <Select value={genreFilter} onValueChange={setGenreFilter}>
                    <SelectTrigger className="border-primary text-primary">
                      <SelectValue placeholder="All Genres" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="All Genres">All Genres</SelectItem>
                      {genres.map((genre) => (
                        <SelectItem key={genre} value={genre}>
                          {genre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  variant={availableOnlyFilter ? "default" : "outline"}
                  className={availableOnlyFilter ? "bg-primary hover:bg-primary/90 text-primary-foreground" : "border-primary text-primary hover:bg-primary/10"}
                  onClick={() => setAvailableOnlyFilter(!availableOnlyFilter)}
                >
                  Available Only
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Books Tables */}
        <div className="flex justify-end mb-3">
          {(() => {
            const selectedInCirculating = circulatingBooks.filter((b) => isSelected(b.id)).map((b) => b.id)
            const selectedInReference = referenceBooks.filter((b) => isSelected(b.id)).map((b) => b.id)
            const totalSelected = selectedInCirculating.length + selectedInReference.length
            return (
              <Button
                className="bg-primary hover:bg-primary/90 text-primary-foreground"
                disabled={totalSelected === 0}
                onClick={() => handleBulkDelete([...selectedInCirculating, ...selectedInReference])}
              >
                Delete Selected ({totalSelected})
              </Button>
            )
          })()}
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Circulating Books ({circulatingBooks.length})</CardTitle>
            <CardDescription>Manage books that can be borrowed</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      checked={circulatingBooks.length > 0 && circulatingBooks.every((b) => isSelected(b.id))}
                      onCheckedChange={(val) => toggleSelectAll(circulatingBooks, !!val)}
                    />
                  </TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Authors</TableHead>
                  <TableHead>Genre</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Call No.</TableHead>
                  <TableHead>Copies</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {circulatingBooks.map((book) => (
                  <TableRow key={book.id}>
                    <TableCell className="w-10">
                      <Checkbox
                        checked={isSelected(book.id)}
                        onCheckedChange={(val) => toggleSelect(book.id, !!val)}
                        aria-label={`Select ${book.title}`}
                      />
                    </TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium">{book.title}</p>
                        <p className="text-sm text-muted-foreground">{book.isbn}</p>
                      </div>
                    </TableCell>
                    <TableCell>{getAuthorNames(book.authorIds || [])}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="border-primary text-primary">{book.genre}</Badge>
                    </TableCell>
                    <TableCell>
                      {book.category ? (
                        <Badge variant="secondary" className="bg-primary/20 text-primary">{book.category}</Badge>
                      ) : (
                        <span className="text-muted-foreground text-sm">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {book.lcCallNumber ? (
                        <span className="font-mono">{book.lcCallNumber}</span>
                      ) : (
                        <span className="text-muted-foreground text-sm">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="font-mono">
                        {book.availableCopies}/{book.totalCopies}
                      </span>
                    </TableCell>
                    <TableCell>
                      {book.availableCopies > 0 ? (
                        <Badge className="bg-green-600 text-white">Available</Badge>
                      ) : (
                        <Badge variant="secondary">Out of Stock</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" className="border-green-600 text-green-700 hover:bg-green-50" onClick={() => openViewDialog(book)} title="View details">
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" size="sm" className="border-primary text-primary hover:bg-primary/10" onClick={() => openEditDialog(book)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDeleteBook(book.id)}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {circulatingBooks.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                {searchQuery || genreFilter !== "All Genres" || availableOnlyFilter
                  ? "No circulating books match your search criteria."
                  : "No circulating books in the collection yet."}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Reference Books Table */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Reference Books ({referenceBooks.length})</CardTitle>
            <CardDescription>Non-circulating items (cannot be borrowed)</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      checked={referenceBooks.length > 0 && referenceBooks.every((b) => isSelected(b.id))}
                      onCheckedChange={(val) => toggleSelectAll(referenceBooks, !!val)}
                    />
                  </TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Authors</TableHead>
                  <TableHead>Genre</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Call No.</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {referenceBooks.map((book) => (
                  <TableRow key={book.id}>
                    <TableCell className="w-10">
                      <Checkbox
                        checked={isSelected(book.id)}
                        onCheckedChange={(val) => toggleSelect(book.id, !!val)}
                        aria-label={`Select ${book.title}`}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <p className="font-medium">{book.title}</p>
                        <Badge variant="destructive">Reference</Badge>
                        <p className="text-sm text-muted-foreground">{book.isbn}</p>
                      </div>
                    </TableCell>
                    <TableCell>{getAuthorNames(book.authorIds || [])}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="border-green-600 text-green-700">{book.genre}</Badge>
                    </TableCell>
                    <TableCell>
                      {book.category ? (
                        <Badge variant="secondary" className="bg-primary/20 text-primary">{book.category}</Badge>
                      ) : (
                        <span className="text-muted-foreground text-sm">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {book.lcCallNumber ? (
                        <span className="font-mono">{book.lcCallNumber}</span>
                      ) : (
                        <span className="text-muted-foreground text-sm">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" className="border-green-600 text-green-700 hover:bg-green-50" onClick={() => openViewDialog(book)} title="View details">
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" size="sm" className="border-primary text-primary hover:bg-primary/10" onClick={() => openEditDialog(book)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDeleteBook(book.id)}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {referenceBooks.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                {searchQuery || genreFilter !== "All Genres" || availableOnlyFilter
                  ? "No reference books match your search criteria."
                  : "No reference books yet."}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit Book</DialogTitle>
            <DialogDescription>Update the book details.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditBook} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-isbn">ISBN</Label>
                <Input
                  id="edit-isbn"
                  value={formData.isbn}
                  onChange={(e) => setFormData({ ...formData, isbn: e.target.value })}
                  placeholder="978-0-123456-78-9"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-title">Title</Label>
              <Input
                id="edit-title"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder="Book title"
                required
              />
            </div>

            <div className="space-y-2">
              <Label>Authors *</Label>
              <div className="space-y-2">
                <div className="flex gap-2">
                  <Input
                    value={authorQuery}
                    onChange={(e) => setAuthorQuery(e.target.value)}
                    placeholder="Type author name and press Enter"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        addAuthorByName(authorQuery)
                      }
                    }}
                  />
                  <Button type="button" onClick={() => addAuthorByName(authorQuery)} disabled={!authorQuery.trim()}>
                    Add
                  </Button>
                </div>
                {formData.authorIds.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {formData.authorIds.map((id) => {
                      const author = authors.find((a) => a.id === id)
                      return (
                        <Badge key={id} variant="secondary" className="flex items-center gap-1">
                          {author ? `${author.firstName} ${author.lastName}` : "Unknown"}
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-4 w-4 p-0 hover:bg-destructive hover:text-destructive-foreground"
                            onClick={() => removeAuthor(id)}
                          >
                            ×
                          </Button>
                        </Badge>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-publisher">Publisher</Label>
                <Input
                  id="edit-publisher"
                  value={formData.publisher}
                  onChange={(e) => setFormData({ ...formData, publisher: e.target.value })}
                  placeholder="Publisher name"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-publishedYear">Published Year</Label>
                <Input
                  id="edit-publishedYear"
                  type="number"
                  value={formData.publishedYear}
                  onChange={(e) => setFormData({ ...formData, publishedYear: Number.parseInt(e.target.value) })}
                  min="1000"
                  max={new Date().getFullYear()}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-totalCopies">Total Copies</Label>
                <Input
                  id="edit-totalCopies"
                  type="number"
                  value={formData.totalCopies}
                  onChange={(e) => setFormData({ ...formData, totalCopies: Number.parseInt(e.target.value) })}
                  min="1"
                  required
                />
              </div>
            </div>

            {/* Classification (Edit) */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-category">Category</Label>
                <Select
                  value={formData.category}
                  onValueChange={(value) => setFormData({ ...formData, category: value as any })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Fiction">Fiction</SelectItem>
                    <SelectItem value="Non-Fiction">Non-Fiction</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-lcCallNumber">LC Call Number (Non-Fiction)</Label>
                <Input
                  id="edit-lcCallNumber"
                  value={formData.lcCallNumber}
                  onChange={(e) => setFormData({ ...formData, lcCallNumber: e.target.value })}
                  placeholder="TJ265 .C46"
                  className="font-mono"
                />
                {formData.lcCallNumber.trim() && (
                  <p className="text-xs text-muted-foreground">
                    {getLcClass(formData.lcCallNumber)?.name || "Unknown LC class — start with the class letters, e.g. TJ265"}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-location">Shelf / Location</Label>
              <Select
                value={formData.location || "none"}
                onValueChange={(value) => setFormData({ ...formData, location: value === "none" ? "" : value })}
              >
                <SelectTrigger id="edit-location">
                  <SelectValue placeholder="Not assigned" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not assigned</SelectItem>
                  {shelves.map((shelf) => (
                    <SelectItem key={shelf.id} value={shelf.code}>
                      {shelf.code} — {shelf.name}
                    </SelectItem>
                  ))}
                  {formData.location && !shelves.some((shelf) => shelf.code === formData.location) && (
                    <SelectItem value={formData.location}>{formData.location} (not in shelf directory)</SelectItem>
                  )}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {shelves.length === 0
                  ? "Add shelves in Shelf Finder to pick one here."
                  : "Books on this shelf are counted in Shelf Finder."}
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-description">Description</Label>
              <Textarea
                id="edit-description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Book description (optional)"
                rows={3}
              />
            </div>

            <div className="flex items-center space-x-2">
              <Checkbox
                id="edit-isNew"
                checked={!!formData.isNew}
                onCheckedChange={(checked) => setFormData({ ...formData, isNew: !!checked })}
              />
              <Label htmlFor="edit-isNew">Mark as New</Label>
            </div>

            <div className="flex items-center space-x-2">
              <Checkbox
                id="edit-isReference"
                checked={!!formData.isReference}
                onCheckedChange={(checked) => setFormData({ ...formData, isReference: !!checked })}
              />
              <Label htmlFor="edit-isReference">Reference Book (non-circulating)</Label>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" className="border-green-600 text-green-700 hover:bg-green-50" onClick={() => setIsEditDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" className="bg-green-600 hover:bg-green-700 text-white">Update Book</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* View Dialog */}
      <Dialog open={isViewDialogOpen} onOpenChange={setIsViewDialogOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Book Details</DialogTitle>
            <DialogDescription>View full information about this book.</DialogDescription>
          </DialogHeader>
          {viewingBook && (
            <div className="space-y-3">
              <div>
                <p className="text-sm text-muted-foreground">Title</p>
                <p className="font-medium">{viewingBook.title}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">ISBN</p>
                  <p className="font-mono">{viewingBook.isbn}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Publisher</p>
                  <p>{viewingBook.publisher}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Published Year</p>
                  <p>{viewingBook.publishedYear}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Authors</p>
                  <p>{getAuthorNames(viewingBook.authorIds || [])}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Category</p>
                  <p>{viewingBook.category || "-"}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Shelf / Location</p>
                  <p>{viewingBook.location || "-"}</p>
                  {getShelfNameForLocation(viewingBook.location) && (
                    <p className="text-xs text-muted-foreground">{getShelfNameForLocation(viewingBook.location)}</p>
                  )}
                </div>
              </div>
              {viewingBook.lcCallNumber && (
                <div>
                  <p className="text-sm text-muted-foreground">LC Call Number</p>
                  <p className="font-mono">{viewingBook.lcCallNumber}</p>
                  {getLcClass(viewingBook.lcCallNumber) && (
                    <p className="text-xs text-muted-foreground">{getLcClass(viewingBook.lcCallNumber)!.name}</p>
                  )}
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Copies</p>
                  <p className="font-mono">{viewingBook.availableCopies}/{viewingBook.totalCopies}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Status</p>
                  <p>{viewingBook.availableCopies > 0 ? "Available" : "Out of Stock"}</p>
                </div>
              </div>
              {viewingBook.description && (
                <div>
                  <p className="text-sm text-muted-foreground">Description</p>
                  <p className="whitespace-pre-wrap">{viewingBook.description}</p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default function BooksPage() {
  return (
    <ProtectedRoute>
      <BooksPageContent />
    </ProtectedRoute>
  )
}
