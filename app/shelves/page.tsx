"use client"

import { useEffect, useMemo, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ArrowLeft, BookOpen, CheckCircle2, Edit, Library, MapPin, Plus, Search, Trash2, X } from "lucide-react"
import { db, shelfService } from "@/lib/database"
import type { Book, Shelf } from "@/lib/types"
import { getBooksOnShelf, searchShelves } from "@/lib/utils/library-utils"
import { useSyncRefresh } from "@/hooks/use-sync-refresh"
import { ProtectedRoute } from "@/components/protected-route"
import { LcClassificationGuide } from "@/components/lc-classification-guide"
import { StaffNavDrawer } from "@/components/staff-nav-drawer"
import Link from "next/link"
import Image from "next/image"

function ShelfFinderContent() {
  const [shelves, setShelves] = useState<Shelf[]>([])
  const [books, setBooks] = useState<Book[]>([])
  const [query, setQuery] = useState("")
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingShelf, setEditingShelf] = useState<Shelf | null>(null)
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null)
  const [form, setForm] = useState({ code: "", name: "", subjects: "", notes: "" })

  const loadShelves = () => {
    setShelves(shelfService.getAll())
    setBooks(db.getAllBooks())
  }

  useEffect(() => {
    loadShelves()
  }, [])

  useSyncRefresh(loadShelves)

  const matches = useMemo(() => searchShelves(query, shelves, books), [query, shelves, books])

  const showMessage = (type: "success" | "error", text: string) => {
    setMessage({ type, text })
    setTimeout(() => setMessage(null), 4000)
  }

  const resetForm = () => setForm({ code: "", name: "", subjects: "", notes: "" })

  const openAddDialog = () => {
    setEditingShelf(null)
    resetForm()
    setIsFormOpen(true)
  }

  const openEditDialog = (shelf: Shelf) => {
    setEditingShelf(shelf)
    setForm({
      code: shelf.code,
      name: shelf.name,
      subjects: shelf.subjects.join(", "),
      notes: shelf.notes || "",
    })
    setIsFormOpen(true)
  }

  const parseSubjects = (value: string) =>
    value
      .split(",")
      .map((subject) => subject.trim())
      .filter(Boolean)

  const isCodeTaken = (code: string, exceptId?: string) =>
    shelves.some(
      (shelf) => shelf.id !== exceptId && shelf.code.trim().toLowerCase() === code.trim().toLowerCase(),
    )

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const code = form.code.trim()
    const name = form.name.trim()

    if (!code || !name) {
      showMessage("error", "Shelf number/name and what it holds are both required")
      return
    }
    if (isCodeTaken(code, editingShelf?.id)) {
      showMessage("error", `Shelf ${code} is already in the directory`)
      return
    }

    const payload = {
      code,
      name,
      subjects: parseSubjects(form.subjects),
      notes: form.notes.trim(),
    }

    if (editingShelf) {
      const renamed = editingShelf.code.trim().toLowerCase() !== code.toLowerCase()
      const movedBooks = renamed ? getBooksOnShelf(editingShelf, books).length : 0
      shelfService.update(editingShelf.id, payload)
      showMessage(
        "success",
        movedBooks > 0
          ? `Shelf ${code} updated — ${movedBooks} catalogued book${movedBooks === 1 ? "" : "s"} moved with it`
          : `Shelf ${code} updated`,
      )
    } else {
      shelfService.create(payload)
      showMessage("success", `Shelf ${code} added`)
    }

    setIsFormOpen(false)
    setEditingShelf(null)
    resetForm()
    loadShelves()
  }

  const handleDelete = (shelf: Shelf) => {
    const located = getBooksOnShelf(shelf, books).length
    const stillShelved =
      located > 0
        ? `\n\n${located} catalogued book${located === 1 ? "" : "s"} still use${located === 1 ? "s" : ""} this location. They will stay in the catalogue but no longer be counted on any shelf.`
        : ""
    if (!confirm(`Remove shelf ${shelf.code} (${shelf.name}) from the directory?${stillShelved}`)) return
    shelfService.delete(shelf.id)
    loadShelves()
    showMessage("success", `Shelf ${shelf.code} removed`)
  }

  const searching = query.trim().length > 0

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
                <h1 className="text-lg sm:text-xl font-bold text-foreground truncate">Shelf Finder</h1>
                <p className="text-xs sm:text-sm text-muted-foreground truncate">Point a student at the shelf that holds their topic</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <LcClassificationGuide />
              <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
                <DialogTrigger asChild>
                  <Button className="bg-primary hover:bg-primary/90 text-primary-foreground" onClick={openAddDialog}>
                    <Plus className="h-4 w-4 mr-2" />
                    Add Shelf
                  </Button>
                </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{editingShelf ? `Edit shelf ${editingShelf.code}` : "Add a shelf"}</DialogTitle>
                  <DialogDescription>
                    Record the shelf number/name and the topics stocked there. The desk searches these when a student
                    asks for a subject.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="shelf-code">Shelf number / name *</Label>
                      <Input
                        id="shelf-code"
                        value={form.code}
                        onChange={(e) => setForm({ ...form, code: e.target.value })}
                        placeholder="S-12 or Science Wall"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="shelf-name">Holds *</Label>
                      <Input
                        id="shelf-name"
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        placeholder="Physics & Thermodynamics"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="shelf-subjects">Subjects / keywords</Label>
                    <Input
                      id="shelf-subjects"
                      value={form.subjects}
                      onChange={(e) => setForm({ ...form, subjects: e.target.value })}
                      placeholder="thermodynamics, heat transfer, physics, engineering"
                    />
                    <p className="text-xs text-muted-foreground">Separate with commas. Genres work too, e.g. novels, poetry.</p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="shelf-notes">Directions / notes</Label>
                    <Textarea
                      id="shelf-notes"
                      value={form.notes}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                      placeholder="Second floor, north wall, bays 3-5"
                      rows={3}
                    />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setIsFormOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit">{editingShelf ? "Save Changes" : "Add Shelf"}</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
            </div>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-6 space-y-6">
        {message && (
          <Alert variant={message.type === "error" ? "destructive" : "default"}>
            <AlertDescription>{message.text}</AlertDescription>
          </Alert>
        )}

        {/* Search */}
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-2">
              <Search className="h-5 w-5" />
              What is the student looking for?
            </CardTitle>
            <CardDescription>
              Type a topic, genre or keyword — the shelf that could hold those books is shown below.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. thermodynamics, accounting, novels, 530"
                className="h-12 pl-10 pr-10 text-base"
                autoFocus
              />
              {searching && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1/2 h-9 w-9 -translate-y-1/2"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {searching
                ? `${matches.length} shelf${matches.length === 1 ? "" : "s"} could hold what the student asked for`
                : `${shelves.length} shelf${shelves.length === 1 ? "" : "s"} in the directory`}
            </p>
          </CardContent>
        </Card>

        {/* Results */}
        {shelves.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
              <Library className="h-10 w-10 text-muted-foreground" />
              <div>
                <p className="font-medium">No shelves recorded yet</p>
                <p className="text-sm text-muted-foreground">
                  Add each shelf and the subjects it holds, then the desk can look books up by topic instead of
                  cataloguing every title.
                </p>
              </div>
              <Button onClick={openAddDialog}>
                <Plus className="h-4 w-4 mr-2" />
                Add the first shelf
              </Button>
            </CardContent>
          </Card>
        ) : matches.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
              <Search className="h-10 w-10 text-muted-foreground" />
              <div>
                <p className="font-medium">No shelf holds “{query.trim()}” yet</p>
                <p className="text-sm text-muted-foreground">
                  Add a shelf for this subject so the desk can find it next time.
                </p>
              </div>
              <Button
                onClick={() => {
                  resetForm()
                  setForm({ code: "", name: query.trim(), subjects: query.trim(), notes: "" })
                  setEditingShelf(null)
                  setIsFormOpen(true)
                }}
              >
                <Plus className="h-4 w-4 mr-2" />
                Add a shelf for this
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {matches.map(({ shelf, reasons }) => {
              const onShelf = getBooksOnShelf(shelf, books)
              return (
                <Card key={shelf.id} className="flex flex-col">
                  <CardHeader className="pb-3">
                    <Badge className="w-fit text-sm">{shelf.code}</Badge>
                    <CardTitle className="text-lg">{shelf.name}</CardTitle>
                    <CardDescription className="flex items-start gap-1.5">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      {shelf.notes || "No directions noted"}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col gap-3">
                    {shelf.subjects.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {shelf.subjects.map((subject) => (
                          <Badge key={subject} variant="secondary" className="text-xs">
                            {subject}
                          </Badge>
                        ))}
                      </div>
                    )}
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <BookOpen className="h-3.5 w-3.5" />
                      {onShelf.length} catalogued book{onShelf.length === 1 ? "" : "s"} located here
                    </p>
                    {reasons.length > 0 && (
                      <ul className="mt-auto space-y-1">
                        {reasons.map((reason) => (
                          <li key={reason} className="flex items-start gap-1.5 text-xs">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                            <span>{reason}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}

        {/* Directory */}
        <Card>
          <CardHeader>
            <CardTitle>Shelf Directory</CardTitle>
            <CardDescription>Every shelf the desk can point students to</CardDescription>
          </CardHeader>
          <CardContent>
            {shelves.length === 0 ? (
              <p className="py-4 text-sm text-muted-foreground">No shelves yet. Use “Add Shelf” to start the directory.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Shelf</TableHead>
                    <TableHead>Holds</TableHead>
                    <TableHead>Subjects / keywords</TableHead>
                    <TableHead>Directions</TableHead>
                    <TableHead className="text-center">Catalogued</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shelves.map((shelf) => (
                    <TableRow key={shelf.id}>
                      <TableCell className="font-medium">{shelf.code}</TableCell>
                      <TableCell>{shelf.name}</TableCell>
                      <TableCell>
                        <div className="flex max-w-xs flex-wrap gap-1">
                          {shelf.subjects.map((subject) => (
                            <Badge key={subject} variant="outline" className="text-xs">
                              {subject}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="max-w-xs text-sm text-muted-foreground">{shelf.notes || "—"}</TableCell>
                      <TableCell className="text-center">{getBooksOnShelf(shelf, books).length}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" onClick={() => openEditDialog(shelf)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleDelete(shelf)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default function ShelfFinderPage() {
  return (
    <ProtectedRoute>
      <ShelfFinderContent />
    </ProtectedRoute>
  )
}
