"use client"

import { useEffect, useMemo, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ProtectedRoute } from "@/components/protected-route"
import { StaffPageHeader } from "@/components/staff-page-header"
import { memberService, visitorService } from "@/lib/database"
import type { Member, Visitor, ActiveVisit } from "@/lib/types"
import { useSyncRefresh } from "@/hooks/use-sync-refresh"
import Link from "next/link"
import Image from "next/image"
import { ArrowLeft, UserPlus, Trash2, Users, Calendar, Clock, TrendingUp, Download, BookOpen, QrCode } from "lucide-react"
import { toast } from "@/components/ui/use-toast"
import * as XLSX from "xlsx"
import { WebcamScanner } from "@/components/webcam-scanner"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Alert, AlertDescription } from "@/components/ui/alert"

function VisitorsPageContent() {
  const [visitors, setVisitors] = useState<Visitor[]>([])
  const [activeVisits, setActiveVisits] = useState<ActiveVisit[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [sortKey, setSortKey] = useState<"date_desc" | "date_asc" | "name_asc" | "name_desc" | "gender_asc" | "gender_desc">("date_desc")

  // New filters
  const [nameSearch, setNameSearch] = useState<string>("")
  const [genderFilter, setGenderFilter] = useState<"All Genders" | "Male" | "Female" | "Other" | "Unspecified">(
    "All Genders",
  )
  const [dateFrom, setDateFrom] = useState<string>("") // YYYY-MM-DD
  const [dateTo, setDateTo] = useState<string>("") // YYYY-MM-DD

  type VisitorGroup = {
    key: string
    name: string
    contact: string
    memberId?: string
    gender?: string
    visitCount: number
    lastVisit: string
    visits: Visitor[]
  }

  const [name, setName] = useState("")
  const [contact, setContact] = useState("")
  const [linkedMemberId, setLinkedMemberId] = useState<string>("")
  const [gender, setGender] = useState<"Male" | "Female" | "Other" | "">("")
  // Quick add by Membership ID / Barcode
  const [scanCode, setScanCode] = useState<string>("")
  const [isQRDialogOpen, setIsQRDialogOpen] = useState(false)
  const [qrError, setQRError] = useState<string | null>(null)
  const [selectedGroup, setSelectedGroup] = useState<VisitorGroup | null>(null)

  useEffect(() => {
    load()
  }, [])

  const load = () => {
    try {
      const vs = visitorService as unknown as { getAll?: () => Visitor[]; getAllActive?: () => ActiveVisit[]; sweep?: () => number }
      const ms = memberService as unknown as { getAll?: () => Member[] }
      // Sweep expired active visits (>24h) before loading
      if (typeof vs?.sweep === "function") {
        const moved = vs.sweep()
        if (moved > 0) {
          // optional: notify quietly or ignore
        }
      }
      const v = typeof vs?.getAll === "function" ? vs.getAll() : []
      const a = typeof vs?.getAllActive === "function" ? vs.getAllActive() : []
      const m = typeof ms?.getAll === "function" ? ms.getAll() : []
      setVisitors(v)
      setActiveVisits(a)
      setMembers(m)
    } catch (err) {
      console.error("Failed to load visitors/members", err)
      toast({ title: "Load failed", description: "Could not load visitors or members.", variant: "destructive" })
    }
  }

  // Re-read the lists when visitors arrive from the cloud
  useSyncRefresh(load)

  const memberOptions = useMemo(
    () => members.map((m) => ({ id: m.id, label: `${m.membershipId} - ${m.firstName} ${m.lastName}` })),
    [members],
  )

  const suggestions = useMemo(() => {
    const qName = name.trim().toLowerCase()
    const qContact = contact.trim().toLowerCase()
    if (!qName && !qContact) return { members: [] as Member[], visitors: [] as Visitor[] }

    // Search members
    const memberMatches = members.filter((m) => {
      const full = `${m.firstName} ${m.lastName}`.toLowerCase()
      const byName = qName ? full.includes(qName) || m.membershipId.toLowerCase().includes(qName) : false
      const byContact = qContact
        ? (m.phone || "").toLowerCase().includes(qContact)
        : false
      return byName || byContact
    })

    // Search past visitors (exclude duplicates with members)
    const visitorMatches = visitors.filter((v) => {
      const full = v.name.toLowerCase()
      const byName = qName ? full.includes(qName) : false
      const byContact = qContact ? (v.contact || "").toLowerCase().includes(qContact) : false

      // Exclude if this visitor is already linked to a member that's in memberMatches
      const isLinkedMember = v.memberId && memberMatches.some(m => m.id === v.memberId)

      return (byName || byContact) && !isLinkedMember
    })

    // Sort and limit results
    const sortedMembers = memberMatches
      .sort((a, b) => {
        const af = `${a.firstName} ${a.lastName}`.toLowerCase()
        const bf = `${b.firstName} ${b.lastName}`.toLowerCase()
        const ax = af === qName ? 0 : 1
        const bx = bf === qName ? 0 : 1
        return ax - bx
      })
      .slice(0, 3)

    const sortedVisitors = visitorMatches
      .sort((a, b) => {
        const ax = a.name.toLowerCase() === qName ? 0 : 1
        const bx = b.name.toLowerCase() === qName ? 0 : 1
        if (ax !== bx) return ax - bx
        // Sort by most recent visit date
        return new Date(b.visitDate).getTime() - new Date(a.visitDate).getTime()
      })
      .slice(0, 3)

    return { members: sortedMembers, visitors: sortedVisitors }
  }, [name, contact, members, visitors])

  const handleLinkMember = (m: Member) => {
    setLinkedMemberId(m.id)
    // Prefill name/contact from member for consistency
    setName(`${m.firstName} ${m.lastName}`)
    setContact(m.phone || contact)
    // Prefill gender from member (except Unspecified)
    if (m.gender && m.gender !== "Unspecified") {
      setGender(m.gender as "Male" | "Female" | "Other")
    }
  }

  const handleSelectPastVisitor = (v: Visitor) => {
    setName(v.name)
    setContact(v.contact || "")
    if (v.gender && v.gender !== "Unspecified") {
      setGender(v.gender as "Male" | "Female" | "Other")
    }
    if (v.memberId) {
      setLinkedMemberId(v.memberId)
    }
  }

  const startVisitForMember = (member: Member) => {
    try {
      const startFn = (visitorService as unknown as { start?: (d: any) => ActiveVisit }).start
      if (typeof startFn === "function") {
        startFn({
          name: `${member.firstName} ${member.lastName}`,
          contact: member.phone || "-",
          gender: member.gender !== "Unspecified" ? (member.gender as any) : "",
          memberId: member.id,
        })
        toast({
          title: "Visit recorded",
          description: `${member.firstName} ${member.lastName} (${member.membershipId})`,
        })
        setScanCode("")
        load()
      }
    } catch (err) {
      console.error("Failed to start visit", err)
      toast({ title: "Add failed", description: "Could not start visit from ID.", variant: "destructive" })
    }
  }

  // Quick add: enter/scan Membership ID to start an active visit immediately
  const handleAddByIdOrBarcode = () => {
    const code = scanCode.trim()
    if (!code) {
      toast({ title: "Missing ID", description: "Enter or scan a membership ID.", variant: "destructive" })
      return
    }
    const member = members.find((m) => m.membershipId.toLowerCase() === code.toLowerCase())
    if (!member) {
      toast({ title: "Not found", description: `No member with ID ${code}.`, variant: "destructive" })
      return
    }
    startVisitForMember(member)
  }

  const handleQrScanSuccess = (raw: string) => {
    const code = raw.trim()
    setIsQRDialogOpen(false)
    setQRError(null)

    if (!code) {
      toast({ title: "Invalid QR", description: "The scanned code was empty.", variant: "destructive" })
      return
    }

    const member = members.find((m) => m.membershipId.toLowerCase() === code.toLowerCase())
    if (!member) {
      toast({ title: "Not found", description: `No member with ID ${code}.`, variant: "destructive" })
      return
    }

    startVisitForMember(member)
  }

  const handleQrScanError = (message: string) => {
    setQRError(message)
  }

  const filteredVisitors = useMemo(() => {
    return visitors.filter((v) => {
      const g = (v.gender || "Unspecified") as "Male" | "Female" | "Other" | "Unspecified"
      const matchesGender = genderFilter === "All Genders" || g === genderFilter
      const d = v.visitDate.split("T")[0]
      const matchesFrom = !dateFrom || d >= dateFrom
      const matchesTo = !dateTo || d <= dateTo
      const matchesName = !nameSearch || v.name.toLowerCase().includes(nameSearch.toLowerCase())
      return matchesGender && matchesFrom && matchesTo && matchesName
    })
  }, [visitors, genderFilter, dateFrom, dateTo, nameSearch])

  const allVisitsByKey = useMemo(() => {
    const map = new Map<string, Visitor[]>()
    visitors.forEach((visit) => {
      const key = visit.memberId
        ? `member-${visit.memberId}`
        : `guest-${visit.name.toLowerCase()}|${(visit.contact || "").toLowerCase()}`
      if (!map.has(key)) {
        map.set(key, [])
      }
      map.get(key)!.push(visit)
    })
    map.forEach((arr) => arr.sort((a, b) => new Date(b.visitDate).getTime() - new Date(a.visitDate).getTime()))
    return map
  }, [visitors])

  const groupedVisitors = useMemo<VisitorGroup[]>(() => {
    const map = new Map<string, VisitorGroup>()
    filteredVisitors.forEach((visit) => {
      const key = visit.memberId ? `member-${visit.memberId}` : `guest-${visit.name.toLowerCase()}|${(visit.contact || "").toLowerCase()}`
      if (!map.has(key)) {
        map.set(key, {
          key,
          name: visit.name,
          contact: visit.contact || "",
          memberId: visit.memberId,
          gender: visit.gender,
          visitCount: 0,
          lastVisit: visit.visitDate,
          visits: [],
        })
      }
      const entry = map.get(key)!
      entry.visits.push(visit)
      entry.visitCount += 1
      if (new Date(visit.visitDate).getTime() > new Date(entry.lastVisit).getTime()) {
        entry.lastVisit = visit.visitDate
      }
      // Prefer gender if current visit has one
      if (visit.gender && visit.gender !== "Unspecified") {
        entry.gender = visit.gender
      }
    })

    const arr = Array.from(map.values()).map((entry) => ({
      ...entry,
      visits: entry.visits.sort((a, b) => new Date(b.visitDate).getTime() - new Date(a.visitDate).getTime()),
    }))

    return arr.sort((a, b) => {
      switch (sortKey) {
        case "date_asc":
          return new Date(a.lastVisit).getTime() - new Date(b.lastVisit).getTime()
        case "name_asc":
          return a.name.toLowerCase().localeCompare(b.name.toLowerCase())
        case "name_desc":
          return b.name.toLowerCase().localeCompare(a.name.toLowerCase())
        case "gender_asc":
          return (a.gender || "").localeCompare(b.gender || "")
        case "gender_desc":
          return (b.gender || "").localeCompare(a.gender || "")
        case "date_desc":
        default:
          return new Date(b.lastVisit).getTime() - new Date(a.lastVisit).getTime()
      }
    })
  }, [filteredVisitors, sortKey])

  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleAddVisit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (isSubmitting) return; // Prevent double submission

    if (!name.trim() || !contact.trim() || !gender) {
      toast({ title: "Missing fields", description: "Please provide name, contact, and gender.", variant: "destructive" })
      return
    }

    setIsSubmitting(true)

    try {
      const startFn = (visitorService as unknown as { start?: (d: any) => ActiveVisit }).start
      if (typeof startFn === "function") {
        await new Promise(resolve => setTimeout(resolve, 0)) // Allow UI to update

        startFn({
          name: name.trim(),
          contact: contact.trim(),
          gender: gender,
          memberId: linkedMemberId || undefined,
        })

        toast({ title: "Active visit started", description: `${name.trim()} is now active.` })

        // Reset form state (keep gender for consecutive entries)
        setName("")
        setContact("")
        setLinkedMemberId("")
        // Don't reset gender - keep last selection for consecutive entries

        // Reload data in the next tick
        setTimeout(load, 0)
      }
    } catch (err) {
      console.error("Failed to add visit", err)
      toast({ title: "Add failed", description: "Could not record visit.", variant: "destructive" })
    } finally {
      setIsSubmitting(false)
    }
  }

  const [endingVisitId, setEndingVisitId] = useState<string | null>(null)

  const handleEndActive = async (id: string) => {
    if (endingVisitId === id) return; // Prevent double-click
    setEndingVisitId(id)
    try {
      const endFn = (visitorService as unknown as { end?: (id: string, endedAt?: string) => Visitor | null }).end
      if (typeof endFn === "function") {
        const moved = endFn(id)
        if (moved) toast({ title: "Visit ended", description: "Moved to visit history." })
      }
      await new Promise(resolve => setTimeout(resolve, 0)) // Allow UI to update
      load()
    } catch (err) {
      console.error("Failed to end active visit", err)
      toast({ title: "Action failed", description: "Could not end active visit.", variant: "destructive" })
    } finally {
      setEndingVisitId(null)
    }
  }

  const [deletingVisitId, setDeletingVisitId] = useState<string | null>(null)

  const handleDeleteVisit = async (id: string) => {
    if (deletingVisitId === id) return; // Prevent double-click
    setDeletingVisitId(id)
    try {
      const delFn = (visitorService as unknown as { delete?: (id: string) => boolean }).delete
      if (typeof delFn === "function") {
        delFn(id)
        toast({ title: "Visit removed" })
      }
      await new Promise(resolve => setTimeout(resolve, 0)) // Allow UI to update
      load()
    } catch (err) {
      console.error("Failed to delete visit", err)
      toast({ title: "Delete failed", description: "Could not remove visit.", variant: "destructive" })
    } finally {
      setDeletingVisitId(null)
    }
  }

  const resolveMember = (memberId?: string) => {
    if (!memberId) return "-"
    const m = members.find((mm) => mm.id === memberId)
    return m ? `${m.membershipId} • ${m.firstName} ${m.lastName}` : "Unknown"
  }

  // Calculate visitor statistics
  const visitorStats = useMemo(() => {
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const weekStart = new Date(today)
    weekStart.setDate(today.getDate() - today.getDay()) // Start of this week (Sunday)
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)

    const todayVisits = visitors.filter(v => {
      const visitDate = new Date(v.visitDate)
      return visitDate >= today
    }).length

    const weekVisits = visitors.filter(v => {
      const visitDate = new Date(v.visitDate)
      return visitDate >= weekStart
    }).length

    const monthVisits = visitors.filter(v => {
      const visitDate = new Date(v.visitDate)
      return visitDate >= monthStart
    }).length

    return {
      today: todayVisits,
      week: weekVisits,
      month: monthVisits,
      active: activeVisits.length
    }
  }, [visitors, activeVisits])

  // Export filtered visitor data to Excel
  const handleExportVisitors = () => {
    const filteredVisitors = visitors.filter((v) => {
      const g = (v.gender || "Unspecified") as "Male" | "Female" | "Other" | "Unspecified"
      const matchesGender = genderFilter === "All Genders" || g === genderFilter
      const d = v.visitDate.split("T")[0]
      const matchesFrom = !dateFrom || d >= dateFrom
      const matchesTo = !dateTo || d <= dateTo
      const matchesName = !nameSearch || v.name.toLowerCase().includes(nameSearch.toLowerCase())
      return matchesGender && matchesFrom && matchesTo && matchesName
    })

    const exportData = filteredVisitors.map((v, index) => ({
      "#": index + 1,
      "Name": v.name,
      "Contact": v.contact,
      "Date/Time": new Date(v.visitDate).toLocaleString(),
      "Gender": v.gender || "Unspecified",
      "Member Link": resolveMember(v.memberId)
    }))

    const worksheet = XLSX.utils.json_to_sheet(exportData)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, "Visitor Logs")

    // Generate filename with current filter state
    const date = new Date().toISOString().split("T")[0]
    const filters = []
    if (nameSearch) filters.push(`name-${nameSearch}`)
    if (dateFrom) filters.push(`from-${dateFrom}`)
    if (dateTo) filters.push(`to-${dateTo}`)
    if (genderFilter !== "All Genders") filters.push(`gender-${genderFilter}`)

    const filterSuffix = filters.length > 0 ? `-${filters.join("-")}` : ""
    const filename = `visitor-logs${filterSuffix}-${date}.xlsx`

    XLSX.writeFile(workbook, filename)
    toast({
      title: "Export successful",
      description: `Exported ${exportData.length} visitor records to ${filename}`
    })
  }

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      <StaffPageHeader title="Visitors" subtitle="Active visits and visitor log" />

      <div className="container mx-auto px-4 py-6 space-y-6">
        {/* Statistics Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          <Card className="py-3 gap-1 sm:py-6 sm:gap-6">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-sm font-medium">Today's Visitors</CardTitle>
              <Calendar className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl sm:text-2xl font-bold">{visitorStats.today}</div>
              <p className="text-[11px] sm:text-xs text-muted-foreground">Visits today</p>
            </CardContent>
          </Card>

          <Card className="py-3 gap-1 sm:py-6 sm:gap-6">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-sm font-medium">This Week</CardTitle>
              <TrendingUp className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl sm:text-2xl font-bold">{visitorStats.week}</div>
              <p className="text-[11px] sm:text-xs text-muted-foreground">Visits this week</p>
            </CardContent>
          </Card>

          <Card className="py-3 gap-1 sm:py-6 sm:gap-6">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-sm font-medium">This Month</CardTitle>
              <Users className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl sm:text-2xl font-bold">{visitorStats.month}</div>
              <p className="text-[11px] sm:text-xs text-muted-foreground">Visits this month</p>
            </CardContent>
          </Card>

          <Card className="py-3 gap-1 sm:py-6 sm:gap-6">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-sm font-medium">Active Now</CardTitle>
              <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-primary" />
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl sm:text-2xl font-bold text-primary">{visitorStats.active}</div>
              <p className="text-[11px] sm:text-xs text-muted-foreground">Currently in library</p>
            </CardContent>
          </Card>
        </div>

        {/* Add Visit */}
        <Card>
          <CardHeader>
            <CardTitle>Record Visit</CardTitle>
            <CardDescription>Add a visitor entry. Link to a member if applicable.</CardDescription>
          </CardHeader>
          <CardContent>
            {/* Quick Add by Membership ID / Barcode */}
            <div className="mb-4 grid grid-cols-1 md:grid-cols-5 gap-3">
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="scan">Membership ID / Barcode</Label>
                <Input
                  id="scan"
                  placeholder="Scan or type ID (e.g., 022-25)"
                  value={scanCode}
                  onChange={(e) => setScanCode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      handleAddByIdOrBarcode()
                    }
                  }}
                />
                <p className="text-xs text-muted-foreground">Barcode scanners usually type the code then press Enter.</p>
              </div>
              <div className="space-y-2 md:col-span-3">
                <Label className="text-muted-foreground">Quick Actions</Label>
                <div className="flex flex-col md:flex-row gap-2 w-full">
                  <Button
                    type="button"
                    className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 md:px-5"
                    onClick={handleAddByIdOrBarcode}
                  >
                    <UserPlus className="h-4 w-4 mr-2" /> Add by ID
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="px-4 md:px-5"
                    onClick={() => {
                      setIsQRDialogOpen(true)
                      setQRError(null)
                    }}
                  >
                    <QrCode className="h-4 w-4 mr-2" /> Scan QR
                  </Button>
                </div>
              </div>
            </div>

            {/* Webcam Scanner (Dialog included) */}
            <WebcamScanner
              open={isQRDialogOpen}
              onClose={() => {
                setIsQRDialogOpen(false)
                setQRError(null)
              }}
              onScan={handleQrScanSuccess}
            />

            <form onSubmit={handleAddVisit} className="grid grid-cols-1 md:grid-cols-6 gap-4">
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="name">Name</Label>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Visitor name" required />
                {/* Suggestions under name */}
                {!linkedMemberId && (suggestions.members.length > 0 || suggestions.visitors.length > 0) && (
                  <div className="rounded-md border bg-muted/30 p-2 text-xs text-muted-foreground">
                    {suggestions.members.length > 0 && (
                      <>
                        <div className="mb-1 font-medium text-foreground">Registered Members</div>
                        <div className="space-y-1 mb-3">
                          {suggestions.members.map((m: Member) => (
                            <div key={m.id} className="flex items-center justify-between gap-2">
                              <div className="truncate">
                                <span className="font-medium text-foreground">{m.firstName} {m.lastName}</span>
                                <span className="mx-1">•</span>
                                <span>{m.membershipId}</span>
                                {m.phone && (
                                  <>
                                    <span className="mx-1">•</span>
                                    <span>{m.phone}</span>
                                  </>
                                )}
                              </div>
                              <Button type="button" variant="outline" size="sm" className="border-primary text-primary hover:bg-primary/10" onClick={() => handleLinkMember(m)}>
                                Link
                              </Button>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                    {suggestions.visitors.length > 0 && (
                      <>
                        <div className="mb-1 font-medium text-foreground">Past Visitors</div>
                        <div className="space-y-1">
                          {suggestions.visitors.map((v: Visitor) => (
                            <div key={v.id} className="flex items-center justify-between gap-2">
                              <div className="truncate">
                                <span className="font-medium text-foreground">{v.name}</span>
                                {v.contact && (
                                  <>
                                    <span className="mx-1">•</span>
                                    <span>{v.contact}</span>
                                  </>
                                )}
                                <span className="mx-1">•</span>
                                <span className="text-xs">Last visit: {new Date(v.visitDate).toLocaleDateString()}</span>
                              </div>
                              <Button type="button" variant="outline" size="sm" className="border-blue-600 text-blue-700 hover:bg-blue-50" onClick={() => handleSelectPastVisitor(v)}>
                                Use
                              </Button>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="contact">Contact</Label>
                <Input id="contact" value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Phone" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="gender">Gender *</Label>
                <Select value={gender || undefined} onValueChange={(v) => setGender((v as any) || "")}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select gender" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Male">Male</SelectItem>
                    <SelectItem value="Female">Female</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="member">Link Member (optional)</Label>
                <Select
                  value={linkedMemberId || undefined}
                  onValueChange={(v) => setLinkedMemberId(v === "none" ? "" : v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Not linked" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Not linked</SelectItem>
                    {memberOptions.map((opt) => (
                      <SelectItem key={opt.id} value={opt.id}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {linkedMemberId && (
                  <div className="text-xs text-muted-foreground">
                    Linked to: {(() => {
                      const m = members.find((mm) => mm.id === linkedMemberId)
                      return m ? `${m.membershipId} • ${m.firstName} ${m.lastName}` : "Unknown"
                    })()}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="ml-2 h-6 px-2"
                      onClick={() => setLinkedMemberId("")}
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? (
                        <>
                          <svg className="animate-spin -ml-1 mr-2 h-3 w-3 text-gray-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          Clearing...
                        </>
                      ) : (
                        'Clear link'
                      )}
                    </Button>
                  </div>
                )}
              </div>
              <div className="flex items-end">
                <Button
                  type="submit"
                  className="w-full md:w-auto bg-primary hover:bg-primary/90 text-primary-foreground"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Adding...
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-4 w-4 mr-2" /> Add Visit
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Dialog
          open={!!selectedGroup}
          onOpenChange={(open) => {
            if (!open) setSelectedGroup(null)
          }}
        >
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle>Visit History: {selectedGroup?.name}</DialogTitle>
              <DialogDescription>
                {selectedGroup?.visitCount ?? 0} visit{selectedGroup && selectedGroup.visitCount !== 1 ? "s" : ""} in the selected range
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              {selectedGroup?.visits.map((visit) => (
                <div key={visit.id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                  <div>
                    <div className="font-medium">{new Date(visit.visitDate).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}</div>
                    <div className="text-xs text-muted-foreground">{new Date(visit.visitDate).toLocaleTimeString()}</div>
                  </div>
                  <div className="text-xs text-muted-foreground">{visit.gender || "Unspecified"}</div>
                </div>
              ))}
              {selectedGroup && selectedGroup.visits.length === 0 && (
                <p className="text-sm text-muted-foreground">No visits recorded in this period.</p>
              )}
            </div>
          </DialogContent>
        </Dialog>

        {/* Active Visits */}
        <Card>
          <CardHeader>
            <CardTitle>Active Visits ({activeVisits.length})</CardTitle>
            <CardDescription>These visits will automatically move to history after 12 hours.</CardDescription>
          </CardHeader>
          <CardContent>
            {activeVisits.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">No active visits.</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>#</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>Started</TableHead>
                    <TableHead>Gender</TableHead>
                    <TableHead>Member Link</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...activeVisits]
                    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
                    .map((v, index) => (
                      <TableRow key={v.id}>
                        <TableCell className="text-sm text-muted-foreground">{index + 1}</TableCell>
                        <TableCell className="font-medium">{v.name}</TableCell>
                        <TableCell>{v.contact}</TableCell>
                        <TableCell>{new Date(v.startedAt).toLocaleString()}</TableCell>
                        <TableCell>{v.gender || "-"}</TableCell>
                        <TableCell>{resolveMember(v.memberId)}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-primary text-primary hover:bg-primary/10"
                            onClick={() => handleEndActive(v.id)}
                            disabled={endingVisitId === v.id}
                          >
                            {endingVisitId === v.id ? (
                              <>
                                <svg className="animate-spin -ml-1 mr-2 h-3 w-3 text-primary" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                                Ending...
                              </>
                            ) : 'End now'}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Visit History */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Visit History ({groupedVisitors.length})</CardTitle>
                <CardDescription>Filter by date and gender. Sort by date, name, or gender.</CardDescription>
              </div>
              <Button onClick={handleExportVisitors} variant="outline" size="sm">
                <Download className="h-4 w-4 mr-2" />
                Export Excel
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-4 mb-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <Label htmlFor="vf-name">Search Name</Label>
                  <Input
                    id="vf-name"
                    placeholder="Search visitor names..."
                    value={nameSearch}
                    onChange={(e) => setNameSearch(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="vf-from">From</Label>
                  <Input id="vf-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="vf-to">To</Label>
                  <Input id="vf-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="vf-gender">Gender</Label>
                  <Select value={genderFilter} onValueChange={(v) => setGenderFilter(v as any)}>
                    <SelectTrigger id="vf-gender">
                      <SelectValue placeholder="All Genders" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="All Genders">All Genders</SelectItem>
                      <SelectItem value="Male">Male</SelectItem>
                      <SelectItem value="Female">Female</SelectItem>
                      <SelectItem value="Other">Other</SelectItem>
                      <SelectItem value="Unspecified">Unspecified</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center gap-3 justify-end">
                <div className="text-sm text-muted-foreground">Sort</div>
                <Select value={sortKey} onValueChange={(v) => setSortKey(v as any)}>
                  <SelectTrigger className="w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="date_desc">Date: Newest</SelectItem>
                    <SelectItem value="date_asc">Date: Oldest</SelectItem>
                    <SelectItem value="name_asc">Name: A → Z</SelectItem>
                    <SelectItem value="name_desc">Name: Z → A</SelectItem>
                    <SelectItem value="gender_asc">Gender: A → Z</SelectItem>
                    <SelectItem value="gender_desc">Gender: Z → A</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Visitor</TableHead>
                  <TableHead>Total Visits</TableHead>
                  <TableHead>Last Visit</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Gender</TableHead>
                  <TableHead>Member Link</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {groupedVisitors.map((group, index) => (
                  <TableRow key={group.key}>
                    <TableCell className="text-sm text-muted-foreground">{index + 1}</TableCell>
                    <TableCell>
                      <button
                        type="button"
                        className="text-primary font-medium hover:underline"
                        onClick={() =>
                          setSelectedGroup({
                            ...group,
                            visits: allVisitsByKey.get(group.key) ?? [],
                            visitCount: allVisitsByKey.get(group.key)?.length ?? group.visitCount,
                          })
                        }
                      >
                        {group.name}
                      </button>
                    </TableCell>
                    <TableCell>{group.visitCount}</TableCell>
                    <TableCell>{new Date(group.lastVisit).toLocaleString()}</TableCell>
                    <TableCell>{group.contact || "-"}</TableCell>
                    <TableCell>{group.gender || "-"}</TableCell>
                    <TableCell>{resolveMember(group.memberId)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {groupedVisitors.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                {visitors.length === 0 && !dateFrom && !dateTo && genderFilter === "All Genders" && !nameSearch
                  ? "No visits recorded yet."
                  : "No visits match your filters."}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default function VisitorsPage() {
  return (
    <ProtectedRoute>
      <VisitorsPageContent />
    </ProtectedRoute>
  )
}
