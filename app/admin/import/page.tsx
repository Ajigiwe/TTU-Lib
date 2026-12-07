"use client"

import React, { useCallback, useMemo, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import Papa from "papaparse"
import * as XLSX from "xlsx"
import { ArrowLeft, FileUp, UploadCloud } from "lucide-react"

import { ProtectedRoute } from "@/components/protected-route"
import { StaffPageHeader } from "@/components/staff-page-header"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

import { authorService, bookService, db, memberService } from "@/lib/database"
import { generateMembershipId, getMembershipExpiry, isValidLcCallNumber } from "@/lib/utils/library-utils"
import { idbWriteArray } from "@/lib/idb"
import type { Author, Book, Member } from "@/lib/types"

const parseCSV = (file: File): Promise<Record<string, string>[]> => {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h: string) => h.trim(),
      complete: (results: any) => {
        if (results.errors && results.errors.length) {
          console.warn("CSV parse warnings:", results.errors)
        }
        const rows = (results.data || []).map((r: Record<string, string>) => {
          const normalized: Record<string, string> = {}
          Object.entries(r).forEach(([k, v]) => {
            normalized[String(k).trim()] = String(v ?? "").trim()
          })
          return normalized
        })
        resolve(rows)
      },
      error: (err: unknown) => reject(err),
    })
  })
}

const parseXLSX = async (file: File): Promise<Record<string, string>[]> => {
  const buf = await file.arrayBuffer()
  const wb = XLSX.read(buf, { type: "array" })
  const sheet = wb.Sheets[wb.SheetNames[0]]
  if (!sheet) return []
  // Read as rows to get header row explicitly
  const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: "" }) as any
  if (!rows.length) return []
  const headers = (rows[0] || []).map((h) => String(h || "").trim())
  const out: Record<string, string>[] = []
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i] || []
    const obj: Record<string, string> = {}
    headers.forEach((h: string, idx: number) => {
      obj[h] = String(row[idx] ?? "").trim()
    })
    // skip completely empty rows
    if (Object.values(obj).some((v) => v !== "")) out.push(obj)
  }
  return out
}

const parseFile = (file: File): Promise<Record<string, string>[]> => {
  const name = (file.name || "").toLowerCase()
  if (name.endsWith(".csv")) return parseCSV(file)
  if (name.endsWith(".xlsx") || name.endsWith(".xls")) return parseXLSX(file)
  // Fallback: try CSV
  return parseCSV(file)
}

function useImportState() {
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<Record<string, string>[]>([])
  const [results, setResults] = useState<{ ok: boolean; info: string }[]>([])

  const setSuccess = (text: string) => setMessage({ type: "success", text })
  const setError = (text: string) => setMessage({ type: "error", text })

  return { message, setMessage, setSuccess, setError, busy, setBusy, preview, setPreview, results, setResults }
}

const toInt = (v: string, fallback = 0) => {
  const n = parseInt(v, 10)
  return Number.isFinite(n) ? n : fallback
}

const toBool = (v: string) => /^(true|1|yes|y)$/i.test(v)

// Normalize gender values to allowed set
function normalizeGender(v: string): "Male" | "Female" | "Other" | "Unspecified" | null {
  const s = (v || "").trim().toLowerCase()
  if (!s) return null
  if (["m", "male"].includes(s)) return "Male"
  if (["f", "female"].includes(s)) return "Female"
  if (["o", "other", "nonbinary", "non-binary", "nb"].includes(s)) return "Other"
  if (["unspecified", "u", "unknown", "n/a", "na", "prefer not to say"].includes(s)) return "Unspecified"
  return null
}

// Resolve or create authors and return ids
async function resolveAuthorIds(authorsCells: string): Promise<string[]> {
  // Expect formats like: "First Last; Another Author" or "Last, First | Last2, First2"
  const parts = authorsCells
    .split(/[;|]/)
    .map((p) => p.trim())
    .filter(Boolean)

  if (parts.length === 0) return []

  const existing = db.getAllAuthors()
  const ids: string[] = []

  for (const full of parts) {
    const tokens = full.split(/\s+/)
    const firstName = tokens.length > 1 ? tokens.slice(0, -1).join(" ") : tokens[0]
    const lastName = tokens.length > 1 ? tokens[tokens.length - 1] : ""

    const found = existing.find(
      (a) => a.firstName.toLowerCase() === firstName.toLowerCase() && a.lastName.toLowerCase() === lastName.toLowerCase(),
    )
    if (found) {
      ids.push(found.id)
    } else {
      const created = authorService.create({ firstName, lastName }) as unknown as Author
      ids.push(created.id)
    }
  }

  return ids
}

async function importAuthors(rows: Record<string, string>[]) {
  const results: { ok: boolean; info: string }[] = []
  const existing = db.getAllAuthors()
  const authorsToAdd: Omit<Author, 'id' | 'addedDate' | 'updatedDate'>[] = []

  // First pass: validate and collect authors to add
  for (const r of rows) {
    const firstName = r.firstName || r.first || r["first_name"] || ""
    const lastName = r.lastName || r.last || r["last_name"] || ""
    const nationality = r.nationality || ""
    const birthDate = r.birthDate || r["birth_date"] || ""
    const biography = r.biography || r.bio || ""

    if (!firstName || !lastName) {
      results.push({ ok: false, info: "Missing firstName/lastName" })
      continue
    }

    const dup = existing.find(
      (a) => a.firstName.toLowerCase() === firstName.toLowerCase() && 
             a.lastName.toLowerCase() === lastName.toLowerCase(),
    )
    if (dup) {
      results.push({ ok: true, info: `Skipped (exists): ${firstName} ${lastName}` })
      continue
    }

    authorsToAdd.push({ firstName, lastName, nationality, birthDate, biography })
    results.push({ ok: true, info: `Will add: ${firstName} ${lastName}` })
  }

  // Second pass: add all authors in a batch
  if (authorsToAdd.length > 0) {
    try {
      // Get current authors
      const currentAuthors = db.getAllAuthors()
      
      // Add new authors to the current list
      const updatedAuthors = [
        ...currentAuthors,
        ...authorsToAdd.map(author => ({
          ...author,
          id: crypto.randomUUID(),
          addedDate: new Date().toISOString(),
          updatedDate: new Date().toISOString()
        }))
      ]
      
      // Save all authors at once
      await idbWriteArray('authors', updatedAuthors)
      
      // Force a refresh of the authors list in the database instance
      const updated = db.getAllAuthors()
      
      // Force a re-render of components that might be watching for changes
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('authors-updated'))
      }
      
      // Log success for each added author
      authorsToAdd.forEach(author => {
        console.log(`Successfully added author: ${author.firstName} ${author.lastName}`)
      })
      
    } catch (error) {
      console.error('Error saving authors to IndexedDB:', error)
      // Update results to reflect the error
      const errorIndex = results.findIndex(r => r.info.startsWith('Will add:'))
      if (errorIndex !== -1) {
        results[errorIndex] = { 
          ok: false, 
          info: `Error: Failed to save authors to database` 
        }
      }
    }
  }

  return results
}

async function importBooks(rows: Record<string, string>[]) {
  const results: { ok: boolean; info: string }[] = []

  for (const r of rows) {
    const isbn = r.isbn || r.ISBN || ""
    const title = r.title || r.Title || ""
    const authorsCell = r.authors || r.author || r["author_names"] || ""
    const publisher = r.publisher || ""
    const publishedYear = toInt(r.publishedYear || r.year || r["published_year"] || "0")
    const genre = r.genre || ""
    const totalCopies = toInt(r.totalCopies || r["total_copies"] || "1", 1)
    const availableCopies = toInt(r.availableCopies || r["available_copies"] || String(totalCopies), totalCopies)
    const location = r.location || ""
    const lcCallNumber = r.lcCallNumber || r["LC Call Number"] || ""
    const description = r.description || ""

    if (!isbn || !title) {
      results.push({ ok: false, info: `Missing isbn/title for row: ${JSON.stringify(r)}` })
      continue
    }

    // The form rejects a malformed LC call number, so the importer does too rather
    // than filing a Dewey number or a typo under the call number column.
    if (lcCallNumber && !isValidLcCallNumber(lcCallNumber)) {
      results.push({ ok: false, info: `Invalid LC call number \"${lcCallNumber}\" for: ${title}` })
      continue
    }

    const authorIds = await resolveAuthorIds(authorsCell)

    bookService.create({
      isbn,
      title,
      authorIds,
      publisher,
      publishedYear,
      genre,
      totalCopies,
      availableCopies,
      location,
      lcCallNumber,
      description,
    } as Omit<Book, "id" | "addedDate" | "updatedDate">)

    results.push({ ok: true, info: `Added book: ${title}` })
  }

  return results
}

async function importMembers(rows: Record<string, string>[]) {
  const results: { ok: boolean; info: string }[] = []
  const existing = db.getAllMembers()

  for (const r of rows) {
    // Membership ID is always auto-generated by system
    let membershipId = ""
    const firstName = r.firstName || r.first || r["first_name"] || ""
    const lastName = r.lastName || r.last || r["last_name"] || ""
    // Email not required for import (can be absent)
    const email = r.email || ""
    const phone = r.phone || ""
    const genderRaw = r.gender || r.Gender || r["sex"] || r["Sex"] || ""
    const gender = normalizeGender(genderRaw)
    const membershipType: Member["membershipType"] = "patron"
    const joinDate = r.joinDate || r["join_date"] || ""
    if (!joinDate) {
      results.push({ ok: false, info: `Missing required field joinDate for row: ${JSON.stringify(r)}` })
      continue
    }
    // Student index number decides the membership length: PD… Diploma 2 years,
    // 07… HND 3 years, BC/BT… BTECH 4 years. Otherwise the configured validity is used.
    const studentIndexNumber = String(
      r.studentIndexNumber ||
        r.indexNumber ||
        r["Student Index Number"] ||
        r["Index Number"] ||
        r["Student ID"] ||
        r["index_number"] ||
        r["student_index_number"] ||
        r["index"] ||
        "",
    ).trim()
    // system computes expiry from join date (programme length or configured validity), stored as YYYY-MM-DD
    const expiryDate = getMembershipExpiry(joinDate, studentIndexNumber)
    const isActive = true
    const maxBooksAllowed = db.getSettings()?.maxBooksPerMember ?? 2
    const currentBooksCount = 0

    // auto-generate membershipId if missing
    membershipId = generateMembershipId("patron")

    // Required fields: firstName, lastName, gender, joinDate
    if (!firstName || !lastName || !gender) {
      results.push({ ok: false, info: `Missing/invalid required fields (firstName, lastName, gender, joinDate) for row: ${JSON.stringify(r)}` })
      continue
    }

    // Basic duplicate check: same name + joinDate
    const dup = existing.find(
      (m) => m.firstName.toLowerCase() === firstName.toLowerCase() && m.lastName.toLowerCase() === lastName.toLowerCase() && m.joinDate === joinDate,
    )
    if (dup) {
      results.push({ ok: true, info: `Skipped (possible duplicate by name+joinDate): ${firstName} ${lastName}` })
      continue
    }

    memberService.create({
      membershipId,
      firstName,
      lastName,
      email,
      phone,
      gender,
      membershipType,
      studentIndexNumber: studentIndexNumber || undefined,
      joinDate,
      expiryDate,
      isActive,
      maxBooksAllowed,
      currentBooksCount,
    } as Omit<Member, "id">)

    results.push({ ok: true, info: `Added member: ${membershipId}` })
  }

  return results
}

function ImportSection({
  kind,
  onImport,
}: {
  kind: "authors" | "books" | "members"
  onImport: (rows: Record<string, string>[]) => Promise<{ ok: boolean; info: string }[]>
}) {
  const s = useImportState()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState("")

  const template = useMemo(() => {
    if (kind === "authors") return ["firstName", "lastName", "nationality", "birthDate", "biography"]
    if (kind === "books")
      return [
        "isbn",
        "title",
        "authors", // e.g. "F. Scott Fitzgerald; George Orwell"
        "publisher",
        "publishedYear",
        "genre",
        "totalCopies",
        "availableCopies",
        "lcCallNumber",
        "location",
        "description",
      ]
    return [
      "firstName",
      "lastName",
      "gender",
      "joinDate",
      "phone",
    ]
  }, [kind])

  const handleFile = useCallback(
    async (file?: File) => {
      if (!file) return
      s.setBusy(true)
      s.setMessage(null)
      try {
        setFileName(file.name)
        const rows = await parseFile(file)
        s.setPreview(rows.slice(0, 10))
        const res = await onImport(rows)
        s.setResults(res)
        const okCount = res.filter((r) => r.ok).length
        s.setSuccess(`Finished: ${okCount}/${res.length} succeeded`)
      } catch (e: any) {
        s.setError(e?.message || "Failed to import")
      } finally {
        s.setBusy(false)
        // Allow selecting the same file again by clearing input value
        if (fileInputRef.current) fileInputRef.current.value = ""
        // Keep or clear file name display as preferred; clear to prompt re-selection
        setFileName("")
      }
    },
    [onImport],
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UploadCloud className="h-5 w-5" /> Import {kind}
        </CardTitle>
        <CardDescription>Upload a CSV or Excel (.xlsx, .xls) file. Expected columns (case-insensitive): {template.join(", ")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {s.message && (
          <Alert variant={s.message.type === "error" ? "destructive" : "default"}>
            <AlertDescription>{s.message.text}</AlertDescription>
          </Alert>
        )}

        <div className="flex items-center gap-3">
          <Label className="shrink-0">CSV/Excel File</Label>
          <Input
            ref={fileInputRef}
            id={`file-${kind}`}
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()} disabled={s.busy}>
            <FileUp className="h-4 w-4 mr-2" /> Choose File
          </Button>
          <span className="text-sm text-muted-foreground">{fileName || "No file selected"}</span>
        </div>

        {s.preview.length > 0 && (
          <div>
            <p className="text-sm text-muted-foreground mb-2">Preview (first 10 rows)</p>
            <div className="rounded-md border overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {Object.keys(s.preview[0]).map((h) => (
                      <TableHead key={h}>{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {s.preview.map((row, idx) => (
                    <TableRow key={idx}>
                      {Object.values(row).map((v, i) => (
                        <TableCell key={i} className="text-xs whitespace-nowrap">
                          {String(v)}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        {s.results.length > 0 && (
          <div>
            <p className="text-sm text-muted-foreground mb-2">Results</p>
            <div className="rounded-md border max-h-64 overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Status</TableHead>
                    <TableHead>Info</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {s.results.map((r, i) => (
                    <TableRow key={i}>
                      <TableCell className={r.ok ? "text-primary" : "text-destructive"}>{r.ok ? "OK" : "ERR"}</TableCell>
                      <TableCell className="text-xs">{r.info}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function ImportContent() {
  const searchParams = useSearchParams()
  const tab = (searchParams.get("tab") || "authors").toLowerCase()
  const initialTab = ["authors", "books", "members"].includes(tab) ? (tab as "authors" | "books" | "members") : "authors"

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      <StaffPageHeader
        title="Data Import"
        subtitle="Import authors, books, and members from CSV files"
        backHref="/admin"
      />

      <div className="container mx-auto px-4 py-6 space-y-6">
        <Tabs defaultValue={initialTab}>
          <TabsList>
            <TabsTrigger value="authors">Authors</TabsTrigger>
            <TabsTrigger value="books">Books</TabsTrigger>
            <TabsTrigger value="members">Members</TabsTrigger>
          </TabsList>

          <TabsContent value="authors">
            <ImportSection kind="authors" onImport={importAuthors} />
          </TabsContent>

          <TabsContent value="books">
            <ImportSection kind="books" onImport={importBooks} />
          </TabsContent>

          <TabsContent value="members">
            <ImportSection kind="members" onImport={importMembers} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

export default function ImportPage() {
  return (
    <ProtectedRoute requireAdmin={true}>
      <ImportContent />
    </ProtectedRoute>
  )
}
