"use client"

import type React from "react"

import { useState, useEffect, useMemo } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Checkbox } from "@/components/ui/checkbox"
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Users, Plus, Search, Edit, Trash2, ArrowLeft, Calendar, Phone, Printer, UploadCloud, BookOpen, Filter, ChevronDown, CheckCircle2, UserCheck } from "lucide-react"
import { db } from "@/lib/database"
import { isFirebaseConfigured } from "@/lib/firebase-config"
import { deleteRemoteRecord, pushRecord } from "@/lib/firebase-sync"
import { getMembershipExpiry, getProgrammeForIndexNumber, parseStudentIndexInfo } from "@/lib/utils/library-utils"
import type { Member } from "@/lib/types"
import Link from "next/link"
import Image from "next/image"
import { ProtectedRoute } from "@/components/protected-route"
import { StaffNavDrawer } from "@/components/staff-nav-drawer"
import { MemberCardDialog } from "@/components/member-card-dialog"
import { ProgrammeInput } from "@/components/programme-input"

function MembersPageContent() {
  const [members, setMembers] = useState<Member[]>([])
  const [filteredMembers, setFilteredMembers] = useState<Member[]>([])
  const [searchQuery, setSearchQuery] = useState("")
  // Only status filter remains; membership type removed (single type: patron)
  const [statusFilter, setStatusFilter] = useState("All Status")
  // New filters
  const [genderFilter, setGenderFilter] = useState<"All Genders" | "Male" | "Female" | "Other" | "Unspecified">(
    "All Genders",
  )
  const [joinFrom, setJoinFrom] = useState<string>("") // YYYY-MM-DD
  const [joinTo, setJoinTo] = useState<string>("") // YYYY-MM-DD
  const [showFilters, setShowFilters] = useState(false)
  const [sortKey, setSortKey] = useState<
    | "name_asc"
    | "name_desc"
    | "expiry_asc"
    | "expiry_desc"
    | "status_asc"
    | "status_desc"
    | "gender_asc"
    | "gender_desc"
  >("name_asc")
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [editingMember, setEditingMember] = useState<Member | null>(null)
  const [cardMemberId, setCardMemberId] = useState<string | null>(null)
  const [isCardDialogOpen, setIsCardDialogOpen] = useState(false)
  // Multi-select for deletion
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<string>>(new Set())

  // Plain-language explanation of what the typed index number means for the expiry
  const describeIndexNumber = (indexNumber: string): string => {
    const info = getProgrammeForIndexNumber(indexNumber)
    if (info) return `${info.programme} student · ${info.years}-year membership from the join date`
    if (indexNumber.trim()) return "Unrecognised index number — using the validity set in Settings instead."
    return "PD… Diploma (2 years) · 07… HND (3 years) · BC/BT… BTECH (4 years)."
  }

  // Form state
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    phone: "",
    gender: "Unspecified" as "Male" | "Female" | "Other" | "Unspecified",
    studentIndexNumber: "",
    programme: "",
    yearStarted: "",
    currentYear: "",
    joinDate: new Date().toISOString().split("T")[0],
    expiryDate: getMembershipExpiry(new Date().toISOString().split("T")[0], ""),
    isActive: true,
    maxBooksAllowed: db.getSettings()?.maxBooksPerMember ?? 2,
  })

  // Single membership type: patron

  useEffect(() => {
    loadMembers()
  }, [])

  // Expiry = end of graduation year (yearStarted + programme length: PD… Diploma 2 yrs,
  // numeric HND 3 yrs, B… BTECH 4 yrs), else joinDate + programme length or Settings validity.
  // Recomputing from the two inputs, rather than in an effect, leaves an existing
  // member's stored expiry untouched when the edit dialog is only opened.
  const updateMembershipTerm = (patch: { joinDate?: string; studentIndexNumber?: string }) =>
    setFormData((prev) => {
      const next = { ...prev, ...patch }
      const info = patch.studentIndexNumber !== undefined ? parseStudentIndexInfo(patch.studentIndexNumber) : null
      const detected =
        patch.studentIndexNumber !== undefined && !prev.programme.trim()
          ? info?.programme || ""
          : prev.programme
      return {
        ...next,
        programme: detected,
        yearStarted:
          prev.yearStarted.trim() || !info?.yearStarted ? prev.yearStarted : String(info.yearStarted),
        currentYear:
          prev.currentYear.trim() || !info?.currentYear ? prev.currentYear : String(info.currentYear),
        expiryDate: getMembershipExpiry(next.joinDate, next.studentIndexNumber),
      }
    })

  useEffect(() => {
    // Apply filters
    const filtered = members.filter((member) => {
      const matchesQuery =
        !searchQuery ||
        member.firstName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        member.lastName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        member.membershipId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (member.studentIndexNumber || "").toLowerCase().includes(searchQuery.toLowerCase())
      const matchesStatus =
        statusFilter === "All Status" ||
        (statusFilter === "Active" && member.isActive) ||
        (statusFilter === "Inactive" && !member.isActive) ||
        (statusFilter === "Expired" && new Date(member.expiryDate) < new Date())

      const g = (member.gender || "Unspecified") as "Male" | "Female" | "Other" | "Unspecified"
      const matchesGender = genderFilter === "All Genders" || g === genderFilter

      // Join date range filter (inclusive)
      const jd = member.joinDate
      const matchesFrom = !joinFrom || jd >= joinFrom
      const matchesTo = !joinTo || jd <= joinTo

      return matchesQuery && matchesStatus && matchesGender && matchesFrom && matchesTo
    })

    const sorted = [...filtered].sort((a, b) => {
      const na = `${a.firstName} ${a.lastName}`.toLowerCase()
      const nb = `${b.firstName} ${b.lastName}`.toLowerCase()
      const ea = new Date(a.expiryDate).getTime()
      const eb = new Date(b.expiryDate).getTime()
      const sa = a.isActive ? 1 : 0
      const sb = b.isActive ? 1 : 0
      const ga = (a.gender || "").toString()
      const gb = (b.gender || "").toString()
      switch (sortKey) {
        case "name_desc":
          return nb.localeCompare(na)
        case "expiry_asc":
          return ea - eb
        case "expiry_desc":
          return eb - ea
        case "status_asc":
          return sa - sb // Inactive (0) then Active (1)
        case "status_desc":
          return sb - sa // Active first
        case "gender_asc":
          return ga.localeCompare(gb)
        case "gender_desc":
          return gb.localeCompare(ga)
        case "name_asc":
        default:
          return na.localeCompare(nb)
      }
    })

    setFilteredMembers(sorted)
  }, [members, searchQuery, statusFilter, genderFilter, joinFrom, joinTo, sortKey])

  const loadMembers = () => {
    const allMembers = db.getAllMembers()

    // One-time backfill: normalize missing gender to "Unspecified"
    const needsBackfill = allMembers.some((m) => !m.gender)
    if (needsBackfill) {
      allMembers.forEach((m) => {
        if (!m.gender) {
          db.updateMember(m.id, { gender: "Unspecified" as any })
        }
      })
    }

    // Auto-deactivate expired members
    const today = new Date()
    allMembers.forEach((m) => {
      const expired = new Date(m.expiryDate) < today
      if (expired && m.isActive) {
        db.updateMember(m.id, { isActive: false })
      }
    })

    const fresh = needsBackfill ? db.getAllMembers() : allMembers
    setMembers(fresh)
    setFilteredMembers(fresh)
  }

  // Re-read the list when members arrive from the cloud
  useSyncRefresh(loadMembers)

  // Selection helpers
  const isMemberSelected = (id: string) => selectedMemberIds.has(id)
  const toggleSelectMember = (id: string, checked: boolean) => {
    setSelectedMemberIds((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }
  const toggleSelectAllMembers = (list: Member[], checked: boolean) => {
    setSelectedMemberIds((prev) => {
      const next = new Set(prev)
      if (checked) list.forEach((m) => next.add(m.id))
      else list.forEach((m) => next.delete(m.id))
      return next
    })
  }
  const handleBulkDeleteMembers = (ids: string[]) => {
    if (ids.length === 0) return
    const deletable: string[] = []
    const blocked: string[] = []
    ids.forEach((id) => {
      const m = db.getMemberById(id)
      if (m && (m.currentBooksCount || 0) > 0) blocked.push(id)
      else deletable.push(id)
    })
    if (deletable.length === 0) {
      alert("No selected members can be deleted. Ensure they have no active book loans.")
      return
    }
    if (!confirm(`Delete ${deletable.length} member(s)?`)) return
    deletable.forEach((id) => db.deleteMember(id))
    setSelectedMemberIds((prev) => {
      const next = new Set(prev)
      deletable.forEach((id) => next.delete(id))
      return next
    })
    loadMembers()
    if (blocked.length > 0) {
      alert(`${blocked.length} member(s) were skipped because they have active book loans.`)
    }
  }

  const resetForm = () => {
    const joinDate = new Date().toISOString().split("T")[0]
    const settings = db.getSettings()

    setFormData({
      firstName: "",
      lastName: "",
      phone: "",
      gender: "Unspecified",
      studentIndexNumber: "",
      programme: "",
      yearStarted: "",
      currentYear: "",
      joinDate,
      expiryDate: getMembershipExpiry(joinDate, ""),
      isActive: true,
      maxBooksAllowed: settings?.maxBooksPerMember ?? 2,
    })
  }

  // membership type selection removed

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault()

    // Membership ID will be auto-generated by the database
    const exp = getMembershipExpiry(formData.joinDate, formData.studentIndexNumber)
    const yearStartedNum = formData.yearStarted.trim() ? Number.parseInt(formData.yearStarted, 10) : undefined
    const currentYearNum = formData.currentYear.trim() ? Number.parseInt(formData.currentYear, 10) : undefined

    const newMember = {
      firstName: formData.firstName,
      lastName: formData.lastName,
      phone: formData.phone,
      gender: (formData.gender || "Unspecified") as "Male" | "Female" | "Other" | "Unspecified",
      membershipType: "patron" as const,
      studentIndexNumber: formData.studentIndexNumber.trim() || undefined,
      programme: formData.programme.trim() || undefined,
      yearStarted: Number.isFinite(yearStartedNum) ? yearStartedNum : undefined,
      currentYear: Number.isFinite(currentYearNum) ? currentYearNum : undefined,
      joinDate: formData.joinDate,
      expiryDate: exp,
      isActive: true,
      maxBooksAllowed: formData.maxBooksAllowed,
      currentBooksCount: 0,
    }

    const newMemberAdded = db.addMember(newMember)
    if (isFirebaseConfigured()) {
      void pushRecord("members", newMemberAdded)
    }

    loadMembers()
    setIsAddDialogOpen(false)
    resetForm()
    // Open printable membership card dialog
    setCardMemberId(newMemberAdded.id)
    setIsCardDialogOpen(true)
  }

  const handleEditMember = (e: React.FormEvent) => {
    e.preventDefault()

    if (!editingMember) return

    const yearStartedNum = formData.yearStarted.trim() ? Number.parseInt(formData.yearStarted, 10) : undefined
    const currentYearNum = formData.currentYear.trim() ? Number.parseInt(formData.currentYear, 10) : undefined

    const updatedMember = db.updateMember(editingMember.id, {
      firstName: formData.firstName,
      lastName: formData.lastName,
      phone: formData.phone,
      gender: (formData.gender || "Unspecified") as "Male" | "Female" | "Other" | "Unspecified",
      studentIndexNumber: formData.studentIndexNumber.trim() || undefined,
      programme: formData.programme.trim() || undefined,
      yearStarted: Number.isFinite(yearStartedNum) ? yearStartedNum : undefined,
      currentYear: Number.isFinite(currentYearNum) ? currentYearNum : undefined,
      joinDate: formData.joinDate,
      expiryDate: formData.expiryDate,
      isActive: formData.isActive,
      maxBooksAllowed: formData.maxBooksAllowed,
    })

    if (updatedMember) {
      if (isFirebaseConfigured()) {
        void pushRecord("members", updatedMember)
      }
      loadMembers()
      setIsEditDialogOpen(false)
      setEditingMember(null)
      resetForm()
    }
  }

  const handleDeleteMember = (memberId: string) => {
    const member = db.getMemberById(memberId)
    if (!member) return

    if (member.currentBooksCount > 0) {
      alert("Cannot delete member with active book loans. Please return all books first.")
      return
    }

    if (confirm("Are you sure you want to delete this member?")) {
      db.deleteMember(memberId)
      if (isFirebaseConfigured()) {
        void deleteRemoteRecord("members", memberId)
      }
      loadMembers()
    }
  }

  const toggleMemberStatus = (memberId: string) => {
    const member = db.getMemberById(memberId)
    if (!member) return

    if (member.currentBooksCount > 0 && member.isActive) {
      alert("Cannot deactivate member with active book loans. Please return all books first.")
      return
    }

    const updated = db.updateMember(memberId, { isActive: !member.isActive })
    if (updated && isFirebaseConfigured()) {
      void pushRecord("members", updated)
    }
    loadMembers()
  }

  const openEditDialog = (member: Member) => {
    setEditingMember(member)
    setFormData({
      firstName: member.firstName,
      lastName: member.lastName,
      phone: member.phone,
      gender: member.gender || "Unspecified",
      studentIndexNumber: member.studentIndexNumber || "",
      programme: member.programme || "",
      yearStarted: member.yearStarted ? String(member.yearStarted) : "",
      currentYear: member.currentYear ? String(member.currentYear) : "",
      joinDate: member.joinDate,
      expiryDate: member.expiryDate,
      isActive: member.isActive,
      maxBooksAllowed: member.maxBooksAllowed,
    })
    setIsEditDialogOpen(true)
  }

  const isExpired = (expiryDate: string) => {
    return new Date(expiryDate) < new Date()
  }

  const renewMembership = (memberId: string) => {
    const member = db.getMemberById(memberId)
    if (!member) return
    const newExpiry = getMembershipExpiry(new Date().toISOString().split("T")[0], member.studentIndexNumber)
    db.updateMember(memberId, {
      expiryDate: newExpiry,
      isActive: true,
      renewalCount: (member as any).renewalCount ? (member as any).renewalCount + 1 : 1,
    })
    loadMembers()
  }

  // Top dashboard stats
  const totalActive = useMemo(() => members.filter((m) => m.isActive).length, [members])
  const totalExpired = useMemo(() => members.filter((m) => new Date(m.expiryDate) < new Date()).length, [members])
  const totalMale = useMemo(() => members.filter((m) => (m.gender || "Unspecified") === "Male").length, [members])
  const totalFemale = useMemo(() => members.filter((m) => (m.gender || "Unspecified") === "Female").length, [members])
  const pendingMembers = useMemo(
    () =>
      members.filter(
        (m) => !m.isActive && (m.registrationSource === "self" || (!m.registrationSource && !!m.studentIndexNumber)),
      ),
    [members],
  )

  const activeVisibleMembers = useMemo(
    () => filteredMembers.filter((m) => m.isActive && !isExpired(m.expiryDate)),
    [filteredMembers],
  )

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      {/* Header */}
      <header className="border-b bg-card sticky top-0 z-30 safe-header-top">
        <div className="container mx-auto px-4 py-3 lg:py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <StaffNavDrawer />
              <div className="hidden md:flex items-center gap-3 shrink-0">
                <Image src="/icon.png" alt="TTU Library" width={32} height={32} className="h-8 w-8 rounded" />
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
                <h1 className="text-lg sm:text-xl font-bold text-foreground truncate">Patron Management</h1>
                <p className="text-xs sm:text-sm text-muted-foreground truncate">Manage library patrons</p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Link href="/admin/import?tab=members">
                <Button variant="outline" size="sm">
                  <UploadCloud className="h-4 w-4 mr-2" /> Import
                </Button>
              </Link>
            <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="h-4 w-4 mr-2" />
                  Add Patron
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle>Add New Patron</DialogTitle>
                  <DialogDescription>Register a new library patron.</DialogDescription>
                </DialogHeader>
                <form onSubmit={handleAddMember} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="firstName">First Name</Label>
                      <Input
                        id="firstName"
                        value={formData.firstName}
                        onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                        placeholder="John"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="lastName">Last Name</Label>
                      <Input
                        id="lastName"
                        value={formData.lastName}
                        onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                        placeholder="Doe"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="phone">Contact</Label>
                      <Input
                        id="phone"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        placeholder="024-000-0000"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="studentIndexNumber">Index Number</Label>
                      <Input
                        id="studentIndexNumber"
                        value={formData.studentIndexNumber}
                        onChange={(e) => updateMembershipTerm({ studentIndexNumber: e.target.value })}
                        placeholder="e.g. PD/IT/24/001"
                        className="font-mono"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground -mt-2">{describeIndexNumber(formData.studentIndexNumber)}</p>

                  <div className="space-y-2">
                    <Label htmlFor="programme">Programme</Label>
                    <ProgrammeInput
                      id="programme"
                      value={formData.programme}
                      onChange={(val) => setFormData({ ...formData, programme: val })}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="yearStarted">Year Started / Applied</Label>
                      <Input
                        id="yearStarted"
                        type="number"
                        min={2000}
                        max={2100}
                        value={formData.yearStarted}
                        onChange={(e) => setFormData({ ...formData, yearStarted: e.target.value })}
                        placeholder="e.g. 2024"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="currentYear">Current Year</Label>
                      <Select
                        value={formData.currentYear || undefined}
                        onValueChange={(v) => setFormData({ ...formData, currentYear: v })}
                      >
                        <SelectTrigger id="currentYear">
                          <SelectValue placeholder="Select year" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="1">Year 1</SelectItem>
                          <SelectItem value="2">Year 2</SelectItem>
                          <SelectItem value="3">Year 3</SelectItem>
                          <SelectItem value="4">Year 4</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="joinDate">Join Date</Label>
                      <Input
                        id="joinDate"
                        type="date"
                        value={formData.joinDate}
                        onChange={(e) => updateMembershipTerm({ joinDate: e.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="expiryDate">Expiry Date</Label>
                      <Input
                        id="expiryDate"
                        type="date"
                        value={formData.expiryDate}
                        readOnly
                        aria-readonly
                        required
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setIsAddDialogOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit">Add Member</Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
            </div>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-6">
        {/* Top Dashboard Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 mb-6">
          <Card className="py-3 gap-1 sm:py-6 sm:gap-6">
            <CardHeader className="px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-base">Active Members</CardTitle>
              <CardDescription className="text-[11px] sm:text-xs">Currently active</CardDescription>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl sm:text-3xl font-bold">{totalActive}</div>
            </CardContent>
          </Card>
          <Card className="py-3 gap-1 sm:py-6 sm:gap-6">
            <CardHeader className="px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-base">Expired Members</CardTitle>
              <CardDescription className="text-[11px] sm:text-xs">Past expiry date</CardDescription>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl sm:text-3xl font-bold">{totalExpired}</div>
            </CardContent>
          </Card>
          <Card className="py-3 gap-1 sm:py-6 sm:gap-6">
            <CardHeader className="px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-base">Total Male</CardTitle>
              <CardDescription className="text-[11px] sm:text-xs">Members</CardDescription>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl sm:text-3xl font-bold">{totalMale}</div>
            </CardContent>
          </Card>
          <Card className="py-3 gap-1 sm:py-6 sm:gap-6">
            <CardHeader className="px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-base">Total Female</CardTitle>
              <CardDescription className="text-[11px] sm:text-xs">Members</CardDescription>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl sm:text-3xl font-bold">{totalFemale}</div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card className="mb-6">
          <CardHeader className="pb-3">
            <CardTitle>Search & Filter</CardTitle>
            <CardDescription>Find members in your library</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1">
                <div className="relative">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by name or membership ID..."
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
                  {(statusFilter !== "All Status" || genderFilter !== "All Genders" || joinFrom || joinTo) && (
                    <Badge variant="secondary" className="ml-1 px-1.5 py-0 text-xs">
                      {[statusFilter !== "All Status", genderFilter !== "All Genders", !!joinFrom, !!joinTo].filter(Boolean).length}
                    </Badge>
                  )}
                </span>
                <ChevronDown className={`h-4 w-4 ml-2 transition-transform ${showFilters ? "rotate-180" : ""}`} />
              </Button>
            </div>

            {showFilters && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Status</Label>
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger>
                      <SelectValue placeholder="All Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="All Status">All Status</SelectItem>
                      <SelectItem value="Active">Active</SelectItem>
                      <SelectItem value="Inactive">Inactive</SelectItem>
                      <SelectItem value="Expired">Expired</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Gender</Label>
                  <Select value={genderFilter} onValueChange={(v) => setGenderFilter(v as any)}>
                    <SelectTrigger>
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
                <div className="space-y-1.5">
                  <Label htmlFor="join-from" className="text-xs text-muted-foreground">Joined From</Label>
                  <Input id="join-from" type="date" value={joinFrom} onChange={(e) => setJoinFrom(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="join-to" className="text-xs text-muted-foreground">Joined To</Label>
                  <Input id="join-to" type="date" value={joinTo} onChange={(e) => setJoinTo(e.target.value)} />
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Pending Student Approvals */}
        {pendingMembers.length > 0 && (
          <Card className="mb-6 border-yellow-400 bg-yellow-50/40">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base sm:text-lg flex items-center gap-2">
                    <UserCheck className="h-5 w-5 text-primary" />
                    Pending Student Approvals ({pendingMembers.length})
                  </CardTitle>
                  <CardDescription>
                    Review self-registered students and approve them to enable borrowing.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {pendingMembers.map((member) => (
                <div
                  key={member.id}
                  className="bg-card border rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-sm">
                        {member.firstName} {member.lastName}
                      </p>
                      <Badge variant="secondary" className="font-mono text-xs">
                        {member.membershipId}
                      </Badge>
                      {member.studentIndexNumber && (
                        <Badge variant="outline" className="font-mono text-xs">
                          {member.studentIndexNumber}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {[
                        member.programme,
                        member.currentYear ? `Year ${member.currentYear}` : "",
                        member.yearStarted ? `Started ${member.yearStarted}` : "",
                        member.phone ? `Contact: ${member.phone}` : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      onClick={() => toggleMemberStatus(member.id)}
                      className="flex-1 sm:flex-initial"
                    >
                      <CheckCircle2 className="h-4 w-4 mr-1.5" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDeleteMember(member.id)}
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4 mr-1" />
                      Reject
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Members Table */}
        <Card>
          <CardHeader>
            <CardTitle>Library Members ({activeVisibleMembers.length})</CardTitle>
            <CardDescription>Manage library memberships</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between mb-4">
              <div className="text-sm text-muted-foreground">Sort</div>
              <div className="flex gap-2">
                <Select value={sortKey} onValueChange={(v) => setSortKey(v as any)}>
                  <SelectTrigger className="w-56">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="name_asc">Name: A → Z</SelectItem>
                    <SelectItem value="name_desc">Name: Z → A</SelectItem>
                    <SelectItem value="expiry_asc">Expiry: Soonest</SelectItem>
                    <SelectItem value="expiry_desc">Expiry: Latest</SelectItem>
                    <SelectItem value="status_desc">Status: Active first</SelectItem>
                    <SelectItem value="status_asc">Status: Inactive/Expired first</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1" />
              <div>
                {(() => {
                  const visibleIds = activeVisibleMembers.map((m) => m.id)
                  const selectedCount = visibleIds.filter((id) => isMemberSelected(id)).length
                  return (
                    <Button
                      className="bg-primary hover:bg-primary/90 text-primary-foreground"
                      disabled={selectedCount === 0}
                      onClick={() => handleBulkDeleteMembers(visibleIds.filter((id) => isMemberSelected(id)))}
                    >
                      Delete Selected ({selectedCount})
                    </Button>
                  )
                })()}
              </div>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8 px-2 sm:px-4">
                    <Checkbox
                      checked={activeVisibleMembers.length > 0 && activeVisibleMembers.every((m) => isMemberSelected(m.id))}
                      onCheckedChange={(val) => toggleSelectAllMembers(activeVisibleMembers, !!val)}
                    />
                  </TableHead>
                  <TableHead className="px-2 sm:px-4">Patron</TableHead>
                  <TableHead className="hidden md:table-cell">Books</TableHead>
                  <TableHead className="hidden md:table-cell">Status</TableHead>
                  <TableHead className="hidden lg:table-cell">Expiry</TableHead>
                  <TableHead className="text-right px-2 sm:px-4">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activeVisibleMembers.map((member) => (
                  <TableRow key={member.id}>
                    <TableCell className="w-8 px-2 sm:px-4">
                      <Checkbox
                        checked={isMemberSelected(member.id)}
                        onCheckedChange={(val) => toggleSelectMember(member.id, !!val)}
                        aria-label={`Select ${member.firstName} ${member.lastName}`}
                      />
                    </TableCell>
                    <TableCell className="px-2 sm:px-4 min-w-0">
                      <div className="min-w-0">
                        <p className="font-medium truncate">
                          {member.firstName} {member.lastName}
                        </p>
                        <p className="text-xs sm:text-sm text-muted-foreground font-mono">
                          {member.membershipId}
                          {member.studentIndexNumber ? ` · ${member.studentIndexNumber}` : ""}
                        </p>
                        {(member.programme || member.currentYear || member.yearStarted) && (
                          <p className="text-xs text-muted-foreground truncate">
                            {[
                              member.programme,
                              member.currentYear ? `Yr ${member.currentYear}` : "",
                              member.yearStarted ? `(${member.yearStarted})` : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-1 mt-1 md:hidden">
                          <Badge variant={member.isActive ? "default" : "secondary"} className="text-[10px] px-1.5 py-0">
                            {member.isActive ? "Active" : "Inactive"}
                          </Badge>
                          {isExpired(member.expiryDate) && (
                            <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                              Expired
                            </Badge>
                          )}
                          <span className="text-[11px] text-muted-foreground font-mono">
                            {member.currentBooksCount}/{member.maxBooksAllowed} books
                          </span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <span className="font-mono">
                        {member.currentBooksCount}/{member.maxBooksAllowed}
                      </span>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <div className="flex gap-1">
                        <Badge variant={member.isActive ? "default" : "secondary"}>
                          {member.isActive ? "Active" : "Inactive"}
                        </Badge>
                        {isExpired(member.expiryDate) && <Badge variant="destructive">Expired</Badge>}
                      </div>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      <div className="flex items-center gap-1 text-sm">
                        <Calendar className="h-3 w-3" />
                        {new Date(member.expiryDate).toLocaleDateString()}
                      </div>
                    </TableCell>
                    <TableCell className="text-right px-2 sm:px-4">
                      <div className="flex justify-end gap-1 sm:gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 w-8 p-0 sm:w-auto sm:px-2.5"
                          title="View/Print Card"
                          onClick={() => { setCardMemberId(member.id); setIsCardDialogOpen(true) }}
                        >
                          <Printer className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 w-8 p-0 sm:w-auto sm:px-2.5"
                          onClick={() => openEditDialog(member)}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => toggleMemberStatus(member.id)}
                          className={`hidden sm:inline-flex ${member.isActive ? "text-orange-600" : "text-primary"}`}
                        >
                          {member.isActive ? "Deactivate" : "Activate"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDeleteMember(member.id)}
                          className="h-8 w-8 p-0 sm:w-auto sm:px-2.5 text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {activeVisibleMembers.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                {searchQuery || statusFilter !== "All Status" || genderFilter !== "All Genders" || joinFrom || joinTo
                  ? "No members match your search criteria."
                  : "No members registered yet."}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Expired Members & Renewal */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Expired Members</CardTitle>
            <CardDescription>
              Renew from today for the programme length of the member&apos;s index number (Diploma 2 years, HND 3
              years, BTECH 4 years), or the configured validity when the ID is not recognised
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Gender</TableHead>
                  <TableHead>Expired On</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.filter((m) => isExpired(m.expiryDate)).map((member) => (
                  <TableRow key={member.id}>
                    <TableCell>
                      <div>
                        <p className="font-medium">
                          {member.firstName} {member.lastName}
                        </p>
                        <p className="text-sm text-muted-foreground">{member.membershipId}</p>
                        {member.studentIndexNumber && (
                          <p className="text-xs text-muted-foreground font-mono">{member.studentIndexNumber}</p>
                        )}
                        {(member.programme || member.currentYear || member.yearStarted) && (
                          <p className="text-xs text-muted-foreground">
                            {[
                              member.programme,
                              member.currentYear ? `Yr ${member.currentYear}` : "",
                              member.yearStarted ? `(${member.yearStarted})` : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1 text-sm">
                        <Phone className="h-3 w-3" />
                        {member.phone}
                      </div>
                    </TableCell>
                    <TableCell>{member.gender || "-"}</TableCell>
                    <TableCell>{new Date(member.expiryDate).toLocaleDateString()}</TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => renewMembership(member.id)}>
                          Renew
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {members.filter((m) => isExpired(m.expiryDate)).length === 0 && (
              <div className="text-center py-6 text-muted-foreground">No expired members.</div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit Patron</DialogTitle>
            <DialogDescription>Update patron details.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditMember} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-firstName">First Name</Label>
                <Input
                  id="edit-firstName"
                  value={formData.firstName}
                  onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                  placeholder="John"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-lastName">Last Name</Label>
                <Input
                  id="edit-lastName"
                  value={formData.lastName}
                  onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                  placeholder="Doe"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-phone">Contact</Label>
                <Input
                  id="edit-phone"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="024-000-0000"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-studentIndexNumber">Index Number</Label>
                <Input
                  id="edit-studentIndexNumber"
                  value={formData.studentIndexNumber}
                  onChange={(e) => updateMembershipTerm({ studentIndexNumber: e.target.value })}
                  placeholder="e.g. 07/2024/123"
                  className="font-mono"
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground -mt-2">{describeIndexNumber(formData.studentIndexNumber)}</p>

            <div className="space-y-2">
              <Label htmlFor="edit-programme">Programme</Label>
              <ProgrammeInput
                id="edit-programme"
                value={formData.programme}
                onChange={(val) => setFormData({ ...formData, programme: val })}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-yearStarted">Year Started / Applied</Label>
                <Input
                  id="edit-yearStarted"
                  type="number"
                  min={2000}
                  max={2100}
                  value={formData.yearStarted}
                  onChange={(e) => setFormData({ ...formData, yearStarted: e.target.value })}
                  placeholder="e.g. 2024"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-currentYear">Current Year</Label>
                <Select
                  value={formData.currentYear || undefined}
                  onValueChange={(v) => setFormData({ ...formData, currentYear: v })}
                >
                  <SelectTrigger id="edit-currentYear">
                    <SelectValue placeholder="Select year" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Year 1</SelectItem>
                    <SelectItem value="2">Year 2</SelectItem>
                    <SelectItem value="3">Year 3</SelectItem>
                    <SelectItem value="4">Year 4</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-joinDate">Join Date</Label>
                <Input
                  id="edit-joinDate"
                  type="date"
                  value={formData.joinDate}
                  onChange={(e) => updateMembershipTerm({ joinDate: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-expiryDate">Expiry Date</Label>
                <Input
                  id="edit-expiryDate"
                  type="date"
                  value={formData.expiryDate}
                  readOnly
                  aria-readonly
                  required
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Update Member</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <MemberCardDialog
        memberId={cardMemberId}
        open={isCardDialogOpen}
        onOpenChange={(open) => { setIsCardDialogOpen(open); if (!open) setCardMemberId(null) }}
      />
    </div>
  )
}

export default function MembersPage() {
  return (
    <ProtectedRoute>
      <MembersPageContent />
    </ProtectedRoute>
  )
}
