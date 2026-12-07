"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ProtectedRoute } from "@/components/protected-route"
import { StaffPageHeader } from "@/components/staff-page-header"
import { bagDepositService, memberService, settingsService } from "@/lib/database"
import { useSyncRefresh } from "@/hooks/use-sync-refresh"
import type { BagDeposit, Member, Settings } from "@/lib/types"
import Link from "next/link"
import Image from "next/image"
import { ArrowLeft, ArrowRightLeft, ShoppingBag, QrCode, CheckCircle2, X, Trash2, UserPlus, Printer, Undo2 } from "lucide-react"
import { toast } from "@/components/ui/use-toast"
import { WebcamScanner } from "@/components/webcam-scanner"
import { BagTagDialog } from "@/components/bag-tag-dialog"

function BagsPageContent() {
  const [deposits, setDeposits] = useState<BagDeposit[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [settings, setSettings] = useState<Settings | null>(null)
  const [code, setCode] = useState("")
  const [name, setName] = useState("")
  const [linkedMember, setLinkedMember] = useState<Member | null>(null)
  const [isQRDialogOpen, setIsQRDialogOpen] = useState(false)
  const [lastIssued, setLastIssued] = useState<BagDeposit | null>(null)
  const [returningId, setReturningId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [returnQuery, setReturnQuery] = useState("")
  const [resolvingReturn, setResolvingReturn] = useState(false)
  const [tagDeposit, setTagDeposit] = useState<BagDeposit | null>(null)

  const load = useCallback(() => {
    try {
      setDeposits(bagDepositService.getAll())
      setMembers(memberService.getAll())
      setSettings(settingsService.get())
    } catch (err) {
      console.error("Failed to load bag deposits", err)
      toast({ title: "Load failed", description: "Could not load bag deposits.", variant: "destructive" })
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // Re-read the lists when deposits arrive from the cloud
  useSyncRefresh(load)

  const activeDeposits = useMemo(() => deposits.filter((d) => d.status === "active"), [deposits])
  const wallSlots = settings?.bagWallSlots ?? 30

  const stats = useMemo(() => {
    const today = new Date().toISOString().split("T")[0]
    const todayIssued = deposits.filter((d) => d.issuedAt.startsWith(today)).length
    const todayReturned = deposits.filter((d) => d.returnedAt && d.returnedAt.startsWith(today)).length
    const wall = activeDeposits.filter((d) => d.zone === "wall" || d.slot).length
    const counter = activeDeposits.filter((d) => d.zone === "counter").length
    return { active: activeDeposits.length, todayIssued, todayReturned, wall, counter }
  }, [deposits, activeDeposits])

  const resolveMemberLabel = (memberId?: string) => {
    if (!memberId) return "-"
    const m = members.find((mm) => mm.id === memberId)
    return m ? `${m.membershipId} • ${m.firstName} ${m.lastName}` : "Unknown"
  }

  const findMemberByCode = (code: string): Member | null => {
    const c = code.trim().toLowerCase()
    if (!c) return null
    return (
      members.find((m) => m.membershipId.toLowerCase() === c) ||
      members.find((m) => m.membershipId.toLowerCase().endsWith(c)) ||
      null
    )
  }

  const zoneLabel = (d: BagDeposit) =>
    d.zone === "counter" ? "Counter" : d.slot ? `Wall · slot ${d.slot}` : "Wall"

  const handleDepositForMember = (member: Member | null) => {
    if (member) {
      const existing = bagDepositService.findActiveByMember(member.id)
      if (existing) {
        toast({
          title: "Bag already stored",
          description: `${member.firstName} already has an active bag — token ${existing.tokenNumber} (${zoneLabel(existing)}).`,
          variant: "destructive",
        })
        return
      }
    }
    const deposit = bagDepositService.create({
      name: member ? `${member.firstName} ${member.lastName}` : name.trim(),
      memberId: member ? member.id : undefined,
    })
    setLastIssued(deposit)
    setCode("")
    setName("")
    setLinkedMember(null)
    load()
    toast({
      title: "Bag deposited",
      description: `${deposit.name} — ${deposit.tokenNumber} (${zoneLabel(deposit)}).`,
    })
  }

  const handleDepositById = () => {
    const c = code.trim()
    if (!c) {
      toast({ title: "Missing ID", description: "Scan or type a membership ID.", variant: "destructive" })
      return
    }
    const member = findMemberByCode(c)
    if (!member) {
      toast({ title: "Not found", description: `No member with ID ${c}.`, variant: "destructive" })
      return
    }
    handleDepositForMember(member)
  }

  const handleDepositByName = () => {
    if (!name.trim()) {
      toast({ title: "Missing name", description: "Enter the visitor's name.", variant: "destructive" })
      return
    }
    handleDepositForMember(null)
  }

  const handleQrScanSuccess = (raw: string) => {
    setIsQRDialogOpen(false)
    const c = raw.trim()
    if (!c) {
      toast({ title: "Invalid code", description: "The scanned code was empty.", variant: "destructive" })
      return
    }
    const member = findMemberByCode(c)
    if (!member) {
      toast({ title: "Not found", description: `No member with ID ${c}.`, variant: "destructive" })
      return
    }
    handleDepositForMember(member)
  }

  const handleReturn = async (id: string) => {
    if (returningId === id) return
    setReturningId(id)
    try {
      const d = bagDepositService.return(id)
      if (d) setLastIssued(null)
      toast({ title: "Bag returned", description: "Slot freed for the next bag." })
      load()
    } catch (err) {
      console.error("Failed to return bag", err)
      toast({ title: "Action failed", description: "Could not return bag.", variant: "destructive" })
    } finally {
      setReturningId(null)
    }
  }

  const handleReturnByToken = async () => {
    const q = returnQuery.trim()
    if (!q) {
      toast({ title: "Missing token", description: "Enter a token (e.g. W-012), slot, or scan a card.", variant: "destructive" })
      return
    }
    if (resolvingReturn) return
    setResolvingReturn(true)
    try {
      const found = bagDepositService.findActiveByTokenOrSlot(q)
      if (!found) {
        toast({ title: "No match", description: `No active bag matches "${q}".`, variant: "destructive" })
        return
      }
      await handleReturn(found.id)
      setReturnQuery("")
    } finally {
      setResolvingReturn(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (deletingId === id) return
    setDeletingId(id)
    try {
      bagDepositService.delete(id)
      toast({ title: "Record removed" })
      load()
    } catch (err) {
      console.error("Failed to delete deposit", err)
      toast({ title: "Delete failed", description: "Could not remove record.", variant: "destructive" })
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      <StaffPageHeader title="Bag Deposit" subtitle="Digital bag tokens for students" />

      <div className="container mx-auto px-4 py-6 space-y-6">
        {/* Statistics Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-4">
          <Card className="py-3 gap-1 sm:py-6 sm:gap-6">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-sm font-medium">Active Bags</CardTitle>
              <ShoppingBag className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-primary" />
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl sm:text-2xl font-bold text-primary">{stats.active}</div>
              <p className="text-[11px] sm:text-xs text-muted-foreground">Currently in storage</p>
            </CardContent>
          </Card>
          <Card className="py-3 gap-1 sm:py-6 sm:gap-6">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-sm font-medium">On the Wall</CardTitle>
              <QrCode className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl sm:text-2xl font-bold">{stats.wall}<span className="text-sm sm:text-lg text-muted-foreground">/{wallSlots}</span></div>
              <p className="text-[11px] sm:text-xs text-muted-foreground">Numbered slots in use</p>
            </CardContent>
          </Card>
          <Card className="py-3 gap-1 sm:py-6 sm:gap-6">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-sm font-medium">Counter Overflow</CardTitle>
              <Undo2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl sm:text-2xl font-bold">{stats.counter}</div>
              <p className="text-[11px] sm:text-xs text-muted-foreground">Beyond the wall capacity</p>
            </CardContent>
          </Card>
          <Card className="py-3 gap-1 sm:py-6 sm:gap-6">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-sm font-medium">Deposited Today</CardTitle>
              <ArrowRightLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl sm:text-2xl font-bold">{stats.todayIssued}</div>
              <p className="text-[11px] sm:text-xs text-muted-foreground">Bags checked in today</p>
            </CardContent>
          </Card>
          <Card className="py-3 gap-1 sm:py-6 sm:gap-6">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-sm font-medium">Returned Today</CardTitle>
              <CheckCircle2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl sm:text-2xl font-bold">{stats.todayReturned}</div>
              <p className="text-[11px] sm:text-xs text-muted-foreground">Bags picked up today</p>
            </CardContent>
          </Card>
        </div>

        {/* Deposit a bag */}
        <Card>
          <CardHeader>
            <CardTitle>Deposit a Bag</CardTitle>
            <CardDescription>
              Scan the student&apos;s membership card — the bag is deposited instantly. It is placed on the numbered wall while slots are free, then overflows to the counter with a sequential token.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="scan">Membership ID / Barcode</Label>
                <Input
                  id="scan"
                  placeholder="Scan or type ID (e.g., 001-26)"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value)
                    const m = findMemberByCode(e.target.value)
                    if (m) {
                      setLinkedMember(m)
                      setName(`${m.firstName} ${m.lastName}`)
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      handleDepositById()
                    }
                  }}
                />
                <p className="text-xs text-muted-foreground">Barcode scanners usually type the code then press Enter. A scan deposits the bag immediately.</p>
              </div>
              <div className="space-y-2 md:col-span-3">
                <Label className="text-muted-foreground">Quick Actions</Label>
                <div className="flex flex-col md:flex-row gap-2 w-full">
                  <Button type="button" onClick={handleDepositById}>
                    <ShoppingBag className="h-4 w-4 mr-2" /> Deposit by ID
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setIsQRDialogOpen(true)
                    }}
                  >
                    <QrCode className="h-4 w-4 mr-2" /> Scan QR
                  </Button>
                </div>
              </div>
            </div>

            <WebcamScanner
              open={isQRDialogOpen}
              onClose={() => setIsQRDialogOpen(false)}
              onScan={handleQrScanSuccess}
            />

            <div className="border-t pt-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Visitor Name</Label>
                  <Input
                    id="name"
                    placeholder="e.g., Kwame Mensah"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        handleDepositByName()
                      }
                    }}
                  />
                  <p className="text-xs text-muted-foreground">Fallback for students without a membership card.</p>
                </div>
                <div className="flex items-end">
                  <Button type="button" variant="outline" onClick={handleDepositByName}>
                    <UserPlus className="h-4 w-4 mr-2" /> Deposit by Name
                  </Button>
                </div>
              </div>
            </div>

            {linkedMember && (
              <Alert>
                <AlertDescription className="flex items-center justify-between gap-3">
                  <span>
                    <strong>Linked:</strong> {linkedMember.membershipId} • {linkedMember.firstName} {linkedMember.lastName}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2"
                    onClick={() => {
                      setLinkedMember(null)
                      setCode("")
                      setName("")
                    }}
                  >
                    <X className="h-3 w-3 mr-1" /> Clear
                  </Button>
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>

        {/* Latest token issued */}
        {lastIssued && (
          <Alert>
            <AlertDescription className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                <strong>{lastIssued.tokenNumber}</strong> deposited for {lastIssued.name} — {zoneLabel(lastIssued)}. Show this at pickup.
              </span>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setTagDeposit(lastIssued)}>
                  <Printer className="h-3 w-3 mr-1" /> Print tag
                </Button>
                <Button type="button" variant="ghost" size="sm" className="h-6 px-2" onClick={() => setLastIssued(null)}>
                  <X className="h-3 w-3" />
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        )}

        {/* Return by token / slot */}
        <Card>
          <CardHeader>
            <CardTitle>Return a Bag</CardTitle>
            <CardDescription>
              Enter the token (e.g. W-012, C-213), a wall slot (12, S3), or scan the student&apos;s card to find and return their bag instantly.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col md:flex-row gap-3">
              <Input
                placeholder="Token, slot, or card scan…"
                value={returnQuery}
                onChange={(e) => setReturnQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    handleReturnByToken()
                  }
                }}
              />
              <Button type="button" onClick={handleReturnByToken} disabled={resolvingReturn}>
                {resolvingReturn ? "Finding…" : "Return Bag"}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Active bags */}
        <Card>
          <CardHeader>
            <CardTitle>Active Bags ({activeDeposits.length})</CardTitle>
            <CardDescription>Bags currently held. Click Return when the student picks up their bag.</CardDescription>
          </CardHeader>
          <CardContent>
            {activeDeposits.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">No bags in storage.</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Token</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Member</TableHead>
                    <TableHead>Deposited</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...activeDeposits]
                    .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime())
                    .map((d) => (
                      <TableRow key={d.id}>
                        <TableCell className="font-mono font-bold text-primary">{d.tokenNumber}</TableCell>
                        <TableCell>
                          <Badge variant={d.zone === "counter" ? "secondary" : "default"}>{zoneLabel(d)}</Badge>
                        </TableCell>
                        <TableCell className="font-medium">{d.name}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{resolveMemberLabel(d.memberId)}</TableCell>
                        <TableCell>{new Date(d.issuedAt).toLocaleString()}</TableCell>
                        <TableCell>
                          <Badge variant="default">Active</Badge>
                        </TableCell>
                        <TableCell className="text-right space-x-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setTagDeposit(d)}
                            title="Print tag"
                          >
                            <Printer className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-primary text-primary hover:bg-primary/10"
                            onClick={() => handleReturn(d.id)}
                            disabled={returningId === d.id}
                          >
                            {returningId === d.id ? "Returning..." : "Return"}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Today's returned */}
        <Card>
          <CardHeader>
            <CardTitle>Returned Today ({stats.todayReturned})</CardTitle>
            <CardDescription>Bags picked up today (kept for the day only).</CardDescription>
          </CardHeader>
          <CardContent>
            {stats.todayReturned === 0 ? (
              <div className="text-center py-6 text-muted-foreground">No bags returned yet today.</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Token</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Member</TableHead>
                    <TableHead>Deposited</TableHead>
                    <TableHead>Returned</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {deposits
                    .filter((d) => d.status === "returned" && d.returnedAt && d.returnedAt.startsWith(new Date().toISOString().split("T")[0]))
                    .sort((a, b) => new Date((b.returnedAt as string)).getTime() - new Date((a.returnedAt as string)).getTime())
                    .map((d) => (
                      <TableRow key={d.id}>
                        <TableCell className="font-mono font-bold text-muted-foreground">{d.tokenNumber}</TableCell>
                        <TableCell className="font-medium">{d.name}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{resolveMemberLabel(d.memberId)}</TableCell>
                        <TableCell>{new Date(d.issuedAt).toLocaleTimeString()}</TableCell>
                        <TableCell>{d.returnedAt ? new Date(d.returnedAt).toLocaleTimeString() : "-"}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(d.id)}
                            disabled={deletingId === d.id}
                          >
                            <Trash2 className="h-4 w-4 mr-1" /> Delete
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

      <BagTagDialog
        deposit={tagDeposit}
        open={tagDeposit !== null}
        onOpenChange={(open) => {
          if (!open) setTagDeposit(null)
        }}
      />
    </div>
  )
}

export default function BagsPage() {
  return (
    <ProtectedRoute>
      <BagsPageContent />
    </ProtectedRoute>
  )
}
