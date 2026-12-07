"use client"

import React, { useState, useRef, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { 
  Download, 
  Upload, 
  Database, 
  FileText, 
  Users, 
  BookOpen, 
  Library,
  UserPlus,
  Eye,
  Trash2,
  ArrowLeft,
  AlertTriangle,
  Cloud,
  Wifi,
  WifiOff,
  RefreshCw,
  Smartphone,
  Clock,
  ShoppingBag
} from "lucide-react"
import { db } from "@/lib/database"
import { authManager } from "@/lib/auth"
import { ProtectedRoute } from "@/components/protected-route"
import { StaffPageHeader } from "@/components/staff-page-header"
import Link from "next/link"
import Image from "next/image"
import * as XLSX from "xlsx"
import { isFirebaseConfigured } from "@/lib/firebase-config"
import { startSync, stopSync, onSyncStatus, enableSyncTracking, disableSyncTracking, pushAllLocal, pushSettings } from "@/lib/firebase-sync"
import type { SyncStatus } from "@/lib/firebase-sync"

function BackupPageContent() {
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null)
  const [selectedTables, setSelectedTables] = useState({
    books: true,
    members: true,
    authors: true,
    transactions: true,
    visitors: true,
    activeVisits: true,
    bagDeposits: true,
    shelves: true,
    users: false
  })
  const restoreInputRef = useRef<HTMLInputElement | null>(null)
  const importInputRef = useRef<HTMLInputElement | null>(null)

  const showMessage = (type: "success" | "error", text: string) => {
    setMessage({ type, text })
    setTimeout(() => setMessage(null), 5000)
  }

  const [syncEnabled, setSyncEnabled] = useState(false)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    connected: false,
    syncing: false,
    lastSync: 0,
    tableCounts: {},
    pushed: 0,
    pulled: 0,
  })
  const [deviceId, setDeviceId] = useState("")

  useEffect(() => {
    const unsub = onSyncStatus(setSyncStatus)
    return unsub
  }, [])

  useEffect(() => {
    setDeviceId(localStorage.getItem("librarymanapp_device_id")?.slice(0, 8) || "")
    const enabled = localStorage.getItem("librarymanapp_sync_enabled") === "true"
    setSyncEnabled(enabled)
    if (enabled && isFirebaseConfigured()) {
      // Same as the dashboard: reopening resumes sync, it must not re-upload a
      // whole local dataset over newer records from other devices. Enabling
      // sync still pushes, in handleToggleSync below.
      enableSyncTracking()
      startSync()
    }
  }, [])

  const handleToggleSync = async (enabled: boolean) => {
    setSyncEnabled(enabled)
    localStorage.setItem("librarymanapp_sync_enabled", enabled ? "true" : "false")
    if (enabled) {
      enableSyncTracking()
      await pushAllLocal()
      await pushSettings()
      await startSync()
      showMessage("success", "Cloud sync enabled. All data pushed to cloud. Other devices will sync automatically.")
    } else {
      stopSync()
      disableSyncTracking()
      showMessage("success", "Cloud sync disabled. Local data preserved.")
    }
  }

  const handleSyncNow = async () => {
    if (!isFirebaseConfigured()) {
      showMessage("error", "Firebase not configured. Add credentials to .env.local")
      return
    }
    await startSync()
    showMessage("success", "Sync complete. Pulled all data from cloud.")
  }

  // Debug function to check localStorage persistence
  const debugLocalStorage = () => {
    console.log("=== LocalStorage Debug ===")
    const libraryKeys = Object.keys(localStorage).filter(key => key.startsWith('librarymanapp_'))
    libraryKeys.forEach(key => {
      const data = localStorage.getItem(key)
      try {
        const parsed = data ? JSON.parse(data) : null
        console.log(`${key}: ${Array.isArray(parsed) ? parsed.length + ' items' : typeof parsed}`)
      } catch (error) {
        console.log(`${key}: CORRUPTED DATA - ${data?.substring(0, 50)}...`)
        // Clear corrupted data
        localStorage.removeItem(key)
      }
    })
    console.log("Total library keys:", libraryKeys.length)
    
    // Check specific data with error handling
    const checkData = (keyName: string) => {
      const data = localStorage.getItem(keyName)
      if (!data) return 0
      try {
        const parsed = JSON.parse(data)
        return Array.isArray(parsed) ? parsed.length : 0
      } catch (error) {
        console.log(`Corrupted ${keyName}, clearing...`)
        localStorage.removeItem(keyName)
        return 0
      }
    }
    
    console.log("Authors data exists:", checkData('librarymanapp_authors'))
    console.log("Members data exists:", checkData('librarymanapp_members'))
    console.log("Books data exists:", checkData('librarymanapp_books'))
  }

  const getTableData = (tableName: string) => {
    switch (tableName) {
      case 'books': return db.getAllBooks()
      case 'members': return db.getAllMembers()
      case 'authors': return db.getAllAuthors()
      case 'transactions': return db.getAllTransactions()
      case 'visitors': return db.getAllVisitors()
      case 'activeVisits': return db.getAllActiveVisits()
      case 'bagDeposits': return db.getAllBagDeposits()
      case 'shelves': return db.getAllShelves()
      case 'users': return authManager.getAllUsers()
      default: return []
    }
  }

  const getTableCount = (tableName: string) => {
    return getTableData(tableName).length
  }

  const handleTableSelection = (tableName: string, checked: boolean) => {
    setSelectedTables(prev => ({
      ...prev,
      [tableName]: checked
    }))
  }

  const handleSelectAll = () => {
    const allSelected = Object.values(selectedTables).every(Boolean)
    const newState = Object.keys(selectedTables).reduce((acc, key) => ({
      ...acc,
      [key]: !allSelected
    }), {} as typeof selectedTables)
    setSelectedTables(newState)
  }

  const buildBackupPayload = () => {
    const data: any = {}
    
    Object.entries(selectedTables).forEach(([tableName, isSelected]) => {
      if (isSelected) {
        data[tableName] = getTableData(tableName)
      }
    })

    return {
      version: 1,
      createdAt: new Date().toISOString(),
      selectedTables: Object.keys(selectedTables).filter(key => selectedTables[key as keyof typeof selectedTables]),
      data
    }
  }

  const handleBackup = () => {
    const selectedCount = Object.values(selectedTables).filter(Boolean).length
    if (selectedCount === 0) {
      showMessage("error", "Please select at least one table to backup")
      return
    }

    try {
      const payload = buildBackupPayload()
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      const date = new Date().toISOString().split("T")[0]
      const tableNames = payload.selectedTables.join("-")
      a.download = `library-backup-${tableNames}-${date}.json`
      a.click()
      URL.revokeObjectURL(url)
      showMessage("success", `Backup created successfully with ${selectedCount} table(s)`)
    } catch (e: any) {
      showMessage("error", e?.message || "Failed to create backup")
    }
  }

  const handleRestoreClick = () => {
    restoreInputRef.current?.click()
  }

  const handleImportClick = () => {
    importInputRef.current?.click()
  }

  const applyRestore = async (payload: any) => {
    if (!payload || typeof payload !== "object" || !payload.data) {
      throw new Error("Invalid backup file format")
    }

    const d = payload.data
    const ensureArray = (v: any) => (Array.isArray(v) ? v : [])

    // Restore data based on what's in the backup
    if (d.books) {
      localStorage.setItem("librarymanapp_books", JSON.stringify(ensureArray(d.books)))
    }
    if (d.members) {
      localStorage.setItem("librarymanapp_members", JSON.stringify(ensureArray(d.members)))
    }
    if (d.authors) {
      localStorage.setItem("librarymanapp_authors", JSON.stringify(ensureArray(d.authors)))
    }
    if (d.transactions) {
      localStorage.setItem("librarymanapp_transactions", JSON.stringify(ensureArray(d.transactions)))
    }
    if (d.visitors) {
      localStorage.setItem("librarymanapp_visitors", JSON.stringify(ensureArray(d.visitors)))
    }
    if (d.activeVisits) {
      localStorage.setItem("librarymanapp_active_visits", JSON.stringify(ensureArray(d.activeVisits)))
    }
    if (d.bagDeposits) {
      localStorage.setItem("librarymanapp_bag_deposits", JSON.stringify(ensureArray(d.bagDeposits)))
    }
    if (d.shelves) {
      localStorage.setItem("librarymanapp_shelves", JSON.stringify(ensureArray(d.shelves)))
    }
    if (d.users) {
      localStorage.setItem("librarymanapp_auth_users", JSON.stringify(ensureArray(d.users)))
      localStorage.setItem("librarymanapp_auth_currentUser", "")
      localStorage.setItem("librarymanapp_auth_sessionToken", "")
    }
  }

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      const text = await file.text()
      const payload = JSON.parse(text)
      await applyRestore(payload)

      const restoredTables = payload.selectedTables || Object.keys(payload.data || {})
      showMessage("success", `Data restored successfully for: ${restoredTables.join(", ")}. Please reload the page.`)

      if (syncEnabled && isFirebaseConfigured()) {
        await pushAllLocal()
      }
    } catch (err: any) {
      showMessage("error", err?.message || "Failed to restore from backup")
    } finally {
      if (restoreInputRef.current) restoreInputRef.current.value = ""
    }
  }

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      const data = await file.arrayBuffer()
      const workbook = XLSX.read(data, { type: 'array' })
      
      let importedCount = 0
      const importResults: string[] = []

      // Process each sheet
      workbook.SheetNames.forEach(sheetName => {
        const worksheet = workbook.Sheets[sheetName]
        const jsonData = XLSX.utils.sheet_to_json(worksheet)
        
        if (jsonData.length === 0) return

        const lowerSheetName = sheetName.toLowerCase()
        
        // More flexible sheet name detection
        if (lowerSheetName.includes('book') || lowerSheetName === 'books' || lowerSheetName === 'sheet1' || sheetName === 'Sheet1') {
          // Import books
          const books = jsonData.map((row: any) => ({
            id: row.id || `book_${Date.now()}_${Math.random()}`,
            title: row.title || row.Title || '',
            author: row.author || row.Author || '',
            isbn: row.isbn || row.ISBN || '',
            category: row.category || row.Category || 'General',
            totalCopies: parseInt(row.totalCopies || row['Total Copies'] || '1'),
            availableCopies: parseInt(row.availableCopies || row['Available Copies'] || '1'),
            location: row.location || row.Location || '',
            addedDate: row.addedDate || row['Added Date'] || new Date().toISOString()
          }))
          
          const existingBooks = db.getAllBooks()
          const mergedBooks = [...existingBooks, ...books]
          localStorage.setItem("librarymanapp_books", JSON.stringify(mergedBooks))
          
          importedCount += books.length
          importResults.push(`${books.length} books`)
        }
        
        if (lowerSheetName.includes('member') || lowerSheetName === 'members' || (lowerSheetName === 'sheet1' && jsonData.some((row: any) => row.name || row.Name || row.email || row.Email))) {
          // Import members
          const members = jsonData.map((row: any) => ({
            id: row.id || `member_${Date.now()}_${Math.random()}`,
            name: row.name || row.Name || '',
            email: row.email || row.Email || '',
            phone: row.phone || row.Phone || '',
            membershipType: row.membershipType || row['Membership Type'] || 'Regular',
            joinDate: row.joinDate || row['Join Date'] || new Date().toISOString(),
            isActive: row.isActive !== false && row['Is Active'] !== false
          }))
          
          const existingMembers = db.getAllMembers()
          const mergedMembers = [...existingMembers, ...members]
          localStorage.setItem("librarymanapp_members", JSON.stringify(mergedMembers))
          
          importedCount += members.length
          importResults.push(`${members.length} members`)
        }
        
        // Process authors
        if (lowerSheetName.includes('author') || lowerSheetName === 'authors' || (lowerSheetName === 'sheet1' && jsonData.some((row: any) => row.firstName || row['First Name'] || row.lastName || row['Last Name']))) {
          const authors = jsonData.map((row: any) => ({
            firstName: row['First Name'] || row['firstName'] || row['first_name'] || row['FirstName'] || '',
            lastName: row['Last Name'] || row['lastName'] || row['last_name'] || row['LastName'] || '',
            biography: row['Biography'] || row['biography'] || row['bio'] || '',
            nationality: row['Nationality'] || row['nationality'] || '',
            birthDate: row['Birth Date'] || row['birthDate'] || row['birth_date'] || row['BirthDate'] || '',
            email: row['Email'] || row['email'] || '',
            website: row['Website'] || row['website'] || '',
          })).filter((author: any) => author.firstName && author.lastName)

          let addedAuthors = 0
          authors.forEach((authorData: any) => {
            try {
              db.addAuthor(authorData)
              addedAuthors++
            } catch (error) {
              console.error('Error adding author:', error)
            }
          })
        
          importedCount += addedAuthors
          importResults.push(`${addedAuthors} authors`)
        }
      })

      if (importedCount > 0) {
        showMessage("success", `Successfully imported: ${importResults.join(", ")}. Please reload the page.`)
        console.log("=== After Import Debug ===")
        debugLocalStorage()
      } else {
        showMessage("error", "No valid data found in Excel file. Please check sheet names and column headers.")
      }
    } catch (err: any) {
      showMessage("error", err?.message || "Failed to import Excel file")
    } finally {
      if (importInputRef.current) importInputRef.current.value = ""
    }
  }

  const tableInfo = [
    { key: 'books', name: 'Books', icon: BookOpen, description: 'Library book catalog' },
    { key: 'members', name: 'Members', icon: Users, description: 'Library members' },
    { key: 'authors', name: 'Authors', icon: UserPlus, description: 'Author information' },
    { key: 'transactions', name: 'Transactions', icon: FileText, description: 'Borrowing history' },
    { key: 'visitors', name: 'Visitors', icon: Eye, description: 'Visitor logs' },
    { key: 'activeVisits', name: 'Active Visits', icon: Eye, description: 'Current visitors' },
    { key: 'bagDeposits', name: 'Bag Deposits', icon: ShoppingBag, description: 'Digital bag tokens' },
    { key: 'shelves', name: 'Shelves', icon: Library, description: 'Shelf directory for finding books by subject' },
    { key: 'users', name: 'Users', icon: Users, description: 'System users (Admin only)' }
  ]

  // Clear all data except admin users
  const handleClearAllData = async () => {
    try {
      // Step 1: Create automatic backup before clearing
      const backupPayload = {
        version: 1,
        createdAt: new Date().toISOString(),
        selectedTables: ['books', 'members', 'authors', 'transactions', 'visitors', 'activeVisits', 'bagDeposits', 'shelves'],
        data: {
          books: db.getAllBooks(),
          members: db.getAllMembers(),
          authors: db.getAllAuthors(),
          transactions: db.getAllTransactions(),
          visitors: db.getAllVisitors(),
          activeVisits: db.getAllActiveVisits(),
          bagDeposits: db.getAllBagDeposits(),
          shelves: db.getAllShelves()
        }
      }

      // Download the backup automatically
      const blob = new Blob([JSON.stringify(backupPayload, null, 2)], { type: "application/json" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      const date = new Date().toISOString().split("T")[0]
      a.download = `auto-backup-before-clear-${date}.json`
      a.click()
      URL.revokeObjectURL(url)

      // Step 2: Clear all data except admin users
      localStorage.setItem("librarymanapp_books", JSON.stringify([]))
      localStorage.setItem("librarymanapp_members", JSON.stringify([]))
      localStorage.setItem("librarymanapp_authors", JSON.stringify([]))
      localStorage.setItem("librarymanapp_transactions", JSON.stringify([]))
      localStorage.setItem("librarymanapp_visitors", JSON.stringify([]))
      localStorage.setItem("librarymanapp_active_visits", JSON.stringify([]))
      localStorage.setItem("librarymanapp_bag_deposits", JSON.stringify([]))
      localStorage.setItem("librarymanapp_shelves", JSON.stringify([]))
      
      // Keep admin users intact - don't clear users data
      // localStorage.setItem("librarymanapp_auth_users", JSON.stringify([]))

      showMessage("success", "All library data has been cleared. Admin users preserved. Auto-backup created and downloaded. Cloud data is untouched — enable sync to restore.")
      
      // Refresh the page to reflect changes
      setTimeout(() => {
        window.location.reload()
      }, 2000)
      
    } catch (error: any) {
      console.error("Failed to clear data:", error)
      showMessage("error", `Failed to clear data: ${error?.message || "Unknown error"}`)
    }
  }

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      <StaffPageHeader
        title="Backup & Import"
        subtitle="Manage your library data backups and imports"
      />

      <div className="container mx-auto px-4 py-6">
        {message && (
          <Alert variant={message.type === "error" ? "destructive" : "default"} className="mb-6">
            <AlertDescription>{message.text}</AlertDescription>
          </Alert>
        )}

        {/* Table Selection */}
        <Card className="mb-6">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Select Data Tables</CardTitle>
                <CardDescription>Choose which data tables to include in your backup</CardDescription>
              </div>
              <Button variant="outline" onClick={handleSelectAll}>
                {Object.values(selectedTables).every(Boolean) ? 'Deselect All' : 'Select All'}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {tableInfo.map(({ key, name, icon: Icon, description }) => (
                <div key={key} className="flex items-center space-x-3 p-3 border rounded-lg">
                  <Checkbox
                    id={key}
                    checked={selectedTables[key as keyof typeof selectedTables]}
                    onCheckedChange={(checked) => handleTableSelection(key, checked as boolean)}
                  />
                  <Icon className="h-5 w-5 text-primary" />
                  <div className="flex-1">
                    <label htmlFor={key} className="text-sm font-medium cursor-pointer">
                      {name}
                    </label>
                    <p className="text-xs text-muted-foreground">{description}</p>
                    <Badge variant="secondary" className="text-xs mt-1">
                      {getTableCount(key)} records
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Cloud Sync */}
        <Card className="mb-6">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Cloud className="h-5 w-5" />
                  Cloud Sync
                </CardTitle>
                <CardDescription>
                  {isFirebaseConfigured()
                    ? "Keep your data in sync across multiple devices via Firebase"
                    : "Add Firebase credentials to .env.local to enable cloud sync"}
                </CardDescription>
              </div>
              {isFirebaseConfigured() && (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    {syncStatus.connected ? (
                      <Wifi className="h-4 w-4 text-green-500" />
                    ) : (
                      <WifiOff className="h-4 w-4 text-muted-foreground" />
                    )}
                    <span className="text-sm text-muted-foreground">
                      {syncStatus.connected ? "Connected" : "Disconnected"}
                    </span>
                  </div>
                  <Switch
                    checked={syncEnabled}
                    onCheckedChange={handleToggleSync}
                  />
                </div>
              )}
            </div>
          </CardHeader>
          {isFirebaseConfigured() && (
            <CardContent>
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                  {["books", "members", "authors", "transactions", "visitors", "active_visits", "bag_deposits"].map((table) => (
                    <div key={table} className="flex items-center justify-between p-2 border rounded-lg">
                      <span className="text-sm capitalize">{table.replace("_", " ")}</span>
                      <Badge variant="secondary" className="ml-2">
                        {syncStatus.tableCounts[table] ?? getTableCount(table)}
                      </Badge>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4 text-sm text-muted-foreground">
                    <div className="flex items-center gap-1">
                      <Smartphone className="h-3.5 w-3.5" />
                      <span>Device: {deviceId || "..."}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        {syncStatus.lastSync
                          ? `Last sync: ${new Date(syncStatus.lastSync).toLocaleTimeString()}`
                          : "Not synced yet"}
                      </span>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSyncNow}
                    disabled={syncStatus.syncing}
                  >
                    <RefreshCw className={`h-4 w-4 mr-2 ${syncStatus.syncing ? "animate-spin" : ""}`} />
                    Sync Now
                  </Button>
                </div>
                {syncStatus.error && (
                  <Alert variant="destructive">
                    <AlertDescription>{syncStatus.error}</AlertDescription>
                  </Alert>
                )}
              </div>
            </CardContent>
          )}
        </Card>

        {/* Backup Actions */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Backup Actions</CardTitle>
            <CardDescription>Export and restore your selected data</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-3">
              <Button onClick={handleBackup} className="bg-primary hover:bg-primary/90 text-primary-foreground">
                <Download className="h-4 w-4 mr-2" />
                Create Backup
              </Button>
              <Button onClick={handleRestoreClick} variant="outline">
                <Upload className="h-4 w-4 mr-2" />
                Restore Backup
              </Button>
              <Button onClick={handleImportClick} className="w-full">
                <Upload className="mr-2 h-4 w-4" />
                Import from Excel
              </Button>
              <Button onClick={debugLocalStorage} variant="outline" className="w-full">
                <Eye className="mr-2 h-4 w-4" />
                Debug Storage
              </Button>
              
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" className="w-full">
                    <AlertTriangle className="mr-2 h-4 w-4" />
                    Clear All Data
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle className="flex items-center gap-2">
                      <AlertTriangle className="h-5 w-5 text-destructive" />
                      Clear All Library Data
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      <span className="block mb-2"><strong>This action will permanently delete ALL library data:</strong></span>
                      <span className="block mb-1">• All books and authors</span>
                      <span className="block mb-1">• All members and their data</span>
                      <span className="block mb-1">• All borrowing transactions</span>
                      <span className="block mb-1">• All visitor records</span>
                      <span className="block mb-3">• All active visits</span>
                      <span className="block mb-2"><strong>What will be preserved:</strong></span>
                      <span className="block mb-3">• Admin user accounts and login credentials</span>
                      <span className="block text-destructive font-medium">
                        ⚠️ An automatic backup will be created and downloaded before clearing the data.
                      </span>
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction 
                      onClick={handleClearAllData}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Clear All Data
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              <input
                ref={restoreInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleRestoreFile}
                className="hidden"
              />
              <input
                ref={importInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>
          </CardContent>
        </Card>

        <Separator className="my-6" />

        {/* Import Actions */}
        <Card>
          <CardHeader>
            <CardTitle>Import from Excel</CardTitle>
            <CardDescription>
              Import books, members, and authors from Excel files (.xlsx, .xls)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <Button onClick={handleImportClick} variant="outline" className="text-blue-600 border-blue-600">
                <Upload className="h-4 w-4 mr-2" />
                Import Excel File
              </Button>
              <input
                ref={importInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleImportFile}
                className="hidden"
              />
              <div className="text-sm text-muted-foreground space-y-2">
                <p><strong>Excel Format Requirements:</strong></p>
                <ul className="list-disc list-inside space-y-1 ml-4">
                  <li><strong>Books:</strong> Sheet name should contain "book". Columns: title, author, isbn, category, totalCopies, availableCopies, location</li>
                  <li><strong>Members:</strong> Sheet name should contain "member". Columns: name, email, phone, membershipType, studentIndexNumber (PD… = Diploma, 07… = HND, BC/BT… = BTECH)</li>
                  <li><strong>Authors:</strong> Sheet name should contain "author". Columns: name, biography, nationality, birthDate, website</li>
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default function BackupPage() {
  return (
    <ProtectedRoute>
      <BackupPageContent />
    </ProtectedRoute>
  )
}
