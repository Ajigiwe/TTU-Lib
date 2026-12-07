"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { BookOpen, Users, ArrowRightLeft, AlertTriangle, Settings, LogOut, Cloud, Wifi, RefreshCw, CheckCircle2 } from "lucide-react"
import { db } from "@/lib/database"
import { onSyncStatus, startSync, enableSyncTracking, disableSyncTracking, pushAllLocal, pushSettings } from "@/lib/firebase-sync"
import { isFirebaseConfigured } from "@/lib/firebase-config"
import { useSyncRefresh } from "@/hooks/use-sync-refresh"
import type { Book, Member, Transaction, Author } from "@/lib/types"
import { getOverdueTransactions } from "@/lib/utils/library-utils"
import { ProtectedRoute } from "@/components/protected-route"
import { StudentPortal } from "@/components/student-portal"
import { StaffNavDrawer, STAFF_NAV_ITEMS } from "@/components/staff-nav-drawer"
import { useAuth } from "@/components/auth-provider"
import Link from "next/link"
import Image from "next/image"

function DashboardContent() {
  const { user, logout, isAdmin } = useAuth()
  const [stats, setStats] = useState({
    totalBooks: 0,
    availableBooks: 0,
    totalMembers: 0,
    activeTransactions: 0,
    overdueBooks: 0,
  })

  const [recentTransactions, setRecentTransactions] = useState<Transaction[]>([])
  const [books, setBooks] = useState<Book[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [authors, setAuthors] = useState<Author[]>([])

  const [syncStatus, setSyncStatus] = useState({ connected: false, syncing: false, lastSync: 0, pushed: 0, pulled: 0 })
  const [syncFeedback, setSyncFeedback] = useState("")
  const [syncEnabled, setSyncEnabled] = useState(false)

  useEffect(() => {
    const unsub = onSyncStatus(setSyncStatus)
    return unsub
  }, [])

  useEffect(() => {
    const enabled = localStorage.getItem("librarymanapp_sync_enabled") === "true"
    setSyncEnabled(enabled)
    if (enabled && isFirebaseConfigured()) {
      // Resuming sync, not enabling it: the local dataset was pushed when sync
      // was first turned on. Pushing again here rewrote every table wholesale
      // and stamped these local rows as the newest in the database, so simply
      // opening the dashboard on an older device could overwrite fresher cloud
      // records from another one. The first-enable push stays in handleSync.
      enableSyncTracking()
      startSync()
    }
  }, [])

  const handleSync = async () => {
    if (!isFirebaseConfigured()) {
      setSyncFeedback("Firebase not configured")
      setTimeout(() => setSyncFeedback(""), 4000)
      return
    }
    const prevPushed = syncStatus.pushed
    const prevPulled = syncStatus.pulled
    if (!syncEnabled) {
      enableSyncTracking()
      await pushAllLocal()
      await pushSettings()
      await startSync()
      setSyncEnabled(true)
      localStorage.setItem("librarymanapp_sync_enabled", "true")
    } else {
      await startSync()
    }
    const newPushed = syncStatus.pushed - prevPushed
    const newPulled = syncStatus.pulled - prevPulled
    if (newPushed > 0 && newPulled > 0) setSyncFeedback(`${newPushed} pushed, ${newPulled} pulled`)
    else if (newPushed > 0) setSyncFeedback(`${newPushed} uploaded`)
    else if (newPulled > 0) setSyncFeedback(`${newPulled} downloaded`)
    else setSyncFeedback("All up to date")
    setTimeout(() => setSyncFeedback(""), 4000)
  }

  const loadDashboardData = () => {
    const allBooks = db.getAllBooks()
    const allMembers = db.getAllMembers()
    const allAuthors = db.getAllAuthors()
    const allTransactions = db.getAllTransactions()
    const overdueTransactions = getOverdueTransactions()

    setBooks(allBooks)
    setMembers(allMembers)
    setRecentTransactions(allTransactions.slice(-5).reverse())
    setAuthors(allAuthors)

    setStats({
      totalBooks: allBooks.length,
      availableBooks: allBooks.reduce((sum, book) => sum + book.availableCopies, 0),
      totalMembers: allMembers.length,
      activeTransactions: allTransactions.filter((t) => t.status === "active").length,
      overdueBooks: overdueTransactions.length,
    })
  }

  // Render pulled records as soon as they land, without a reload
  useSyncRefresh(loadDashboardData)

  useEffect(() => {
    // Initialize empty storage arrays if they don't exist, but don't create sample data
    // db.initializeSampleData() // Removed to prevent sample authors from reappearing

    // One-time clear of members as requested
    const cleared = localStorage.getItem("librarymanapp_members_cleared_once")
    if (!cleared) {
      db.clearMembers()
      localStorage.setItem("librarymanapp_members_cleared_once", "true")
    }

    // Load data
    loadDashboardData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      {/* Header */}
      <header className="border-b bg-card sticky top-0 z-30 safe-header-top">
        <div className="container mx-auto px-4 py-3 lg:py-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <StaffNavDrawer />
              <Image src="/icon.jpeg" alt="TTU Library" width={32} height={32} className="h-8 w-8 rounded shrink-0" />
              <div className="min-w-0">
                <h1 className="text-lg sm:text-2xl font-bold text-foreground truncate">TTU Library</h1>
                <p className="hidden sm:block text-sm text-muted-foreground truncate">
                  Takoradi Technical University Library
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <div className="hidden lg:flex items-center gap-2">
                <Badge variant="outline">
                  {user?.firstName} {user?.lastName}
                </Badge>
                <Badge variant={user?.role === "admin" ? "default" : "secondary"}>{user?.role}</Badge>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2">
                {isFirebaseConfigured() && (
                  <div className="relative">
                    <Button variant="outline" size="sm" onClick={handleSync} disabled={syncStatus.syncing}>
                      {syncStatus.syncing ? (
                        <RefreshCw className="h-4 w-4 sm:mr-2 animate-spin" />
                      ) : syncStatus.connected ? (
                        <Wifi className="h-4 w-4 sm:mr-2 text-green-500" />
                      ) : (
                        <Cloud className="h-4 w-4 sm:mr-2" />
                      )}
                      <span className="hidden sm:inline">Sync</span>
                    </Button>
                    {syncFeedback && (
                      <div className="absolute top-full right-0 mt-2 z-50 bg-primary text-primary-foreground text-xs rounded-md px-3 py-2 shadow-lg whitespace-nowrap flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {syncFeedback}
                      </div>
                    )}
                  </div>
                )}
                {isAdmin && (
                  <Link href="/admin" className="hidden lg:inline-flex">
                    <Button variant="outline" size="sm">
                      <Settings className="h-4 w-4 mr-2" />
                      Admin
                    </Button>
                  </Link>
                )}
                <Button variant="outline" size="sm" onClick={logout} className="hidden lg:inline-flex">
                  <LogOut className="h-4 w-4 mr-2" />
                  Logout
                </Button>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Side Navigation (Quick Actions - desktop only, mobile uses StaffNavDrawer) */}
          <aside className="hidden lg:block lg:col-span-3">
            <Card className="sticky top-20">
              <CardHeader>
                <CardTitle>Quick Actions</CardTitle>
                <CardDescription>Common tasks</CardDescription>
              </CardHeader>
              <CardContent>
                <nav className="flex flex-col gap-2">
                  {STAFF_NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin).map((item) => {
                    const Icon = item.icon
                    return (
                      <Link key={item.href} href={item.href}>
                        <Button variant="outline" className="justify-start w-full">
                          <Icon className="h-4 w-4 mr-2" /> {item.label}
                        </Button>
                      </Link>
                    )
                  })}
                </nav>
              </CardContent>
            </Card>
          </aside>

          {/* Main Content */}
          <main className="lg:col-span-9 min-w-0">
            {/* Welcome Message */}
            <div className="mb-6">
              <h2 className="text-xl font-semibold">Welcome back, {user?.firstName}!</h2>
              <p className="text-muted-foreground">Here's what's happening in your library today.</p>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 mb-6 sm:mb-8">
              <Link href="/members">
                <Card className="cursor-pointer hover:bg-accent/50 transition-colors py-3 gap-1 sm:py-6 sm:gap-6">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 px-3 sm:px-6 pb-1 sm:pb-2">
                    <CardTitle className="text-xs sm:text-sm font-medium">Patrons</CardTitle>
                    <Users className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent className="px-3 sm:px-6">
                    <div className="text-xl sm:text-2xl font-bold">{stats.totalMembers}</div>
                    <p className="text-[11px] sm:text-xs text-muted-foreground">Active memberships</p>
                  </CardContent>
                </Card>
              </Link>

              <Link href="/circulation">
                <Card className="cursor-pointer hover:bg-accent/50 transition-colors py-3 gap-1 sm:py-6 sm:gap-6">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 px-3 sm:px-6 pb-1 sm:pb-2">
                    <CardTitle className="text-xs sm:text-sm font-medium">Active Loans</CardTitle>
                    <ArrowRightLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent className="px-3 sm:px-6">
                    <div className="text-xl sm:text-2xl font-bold">{stats.activeTransactions}</div>
                    <p className="text-[11px] sm:text-xs text-muted-foreground">Currently borrowed</p>
                  </CardContent>
                </Card>
              </Link>

              <Link href="/circulation">
                <Card className="cursor-pointer hover:bg-accent/50 transition-colors py-3 gap-1 sm:py-6 sm:gap-6">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 px-3 sm:px-6 pb-1 sm:pb-2">
                    <CardTitle className="text-xs sm:text-sm font-medium">Overdue</CardTitle>
                    <AlertTriangle className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-destructive" />
                  </CardHeader>
                  <CardContent className="px-3 sm:px-6">
                    <div className="text-xl sm:text-2xl font-bold text-destructive">{stats.overdueBooks}</div>
                    <p className="text-[11px] sm:text-xs text-muted-foreground">Need attention</p>
                  </CardContent>
                </Card>
              </Link>

              <Link href="/books">
                <Card className="cursor-pointer hover:bg-accent/50 transition-colors py-3 gap-1 sm:py-6 sm:gap-6">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 px-3 sm:px-6 pb-1 sm:pb-2">
                    <CardTitle className="text-xs sm:text-sm font-medium">Available</CardTitle>
                    <BookOpen className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-primary" />
                  </CardHeader>
                  <CardContent className="px-3 sm:px-6">
                    <div className="text-xl sm:text-2xl font-bold text-primary">{stats.availableBooks}</div>
                    <p className="text-[11px] sm:text-xs text-muted-foreground">Ready to borrow</p>
                  </CardContent>
                </Card>
              </Link>
            </div>

            {/* Main Content Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Recent Books */}
              <Card>
                <CardHeader>
                  <CardTitle>Recent Books</CardTitle>
                  <CardDescription>Recently added to the collection</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {books.slice(0, 5).map((book) => (
                      <div key={book.id} className="flex items-center justify-between">
                        <div className="flex-1">
                          <p className="font-medium">{book.title}</p>
                          <p className="text-sm text-muted-foreground">
                            by {authors
                              .filter((a) => book.authorIds?.includes(a.id))
                              .map((a) => `${a.firstName} ${a.lastName}`)
                              .join(", ")}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={book.availableCopies > 0 ? "default" : "secondary"}>
                            {book.availableCopies}/{book.totalCopies}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Recent Members */}
              <Card>
                <CardHeader>
                  <CardTitle>Recent Members</CardTitle>
                  <CardDescription>Newly registered members</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {members.slice(0, 5).map((member) => (
                      <div key={member.id} className="flex items-center justify-between">
                        <div className="flex-1">
                          <p className="font-medium">
                            {member.firstName} {member.lastName}
                          </p>
                          <p className="text-sm text-muted-foreground">{member.membershipId}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={member.isActive ? "default" : "destructive"}>
                            {member.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>

          </main>
        </div>
      </div>
    </div>
  )
}

function HomeRouter() {
  const { isStudent } = useAuth()
  return isStudent ? <StudentPortal /> : <DashboardContent />
}

export default function HomePage() {
  return (
    <ProtectedRoute allowStudent={true}>
      <HomeRouter />
    </ProtectedRoute>
  )
}
