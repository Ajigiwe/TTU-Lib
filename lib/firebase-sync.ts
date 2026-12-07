import {
  ref,
  set,
  remove,
  onChildAdded,
  onChildChanged,
  onChildRemoved,
  onValue,
  get,
  off,
  DatabaseReference,
} from "firebase/database"
import { getFirebaseDb, isFirebaseConfigured, ensureFirebaseAuth } from "./firebase-config"
import { db } from "./database"

export type SyncTable = "books" | "members" | "authors" | "transactions" | "visitors" | "active_visits" | "bag_deposits" | "shelves"

const SYNC_TABLES: SyncTable[] = ["books", "members", "authors", "transactions", "visitors", "active_visits", "bag_deposits", "shelves"]

function getDeviceId(): string {
  if (typeof window === "undefined") return ""
  let id = localStorage.getItem("librarymanapp_device_id")
  if (!id) {
    id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2)}`
    localStorage.setItem("librarymanapp_device_id", id)
  }
  return id
}

let _lastSync = 0

function getLastSyncTime(): number {
  if (typeof window === "undefined") return 0
  if (_lastSync > 0) return _lastSync
  const raw = localStorage.getItem("librarymanapp_last_sync")
  _lastSync = raw ? parseInt(raw, 10) : 0
  return _lastSync
}

function setLastSyncTime(t: number) {
  _lastSync = t
  if (typeof window !== "undefined") {
    localStorage.setItem("librarymanapp_last_sync", t.toString())
  }
}

export type SyncStatus = {
  connected: boolean
  syncing: boolean
  lastSync: number
  tableCounts: Record<string, number>
  pushed: number
  pulled: number
  error?: string
}

export type SyncStatusCallback = (status: SyncStatus) => void

let tableRefs: DatabaseReference[] = []
let statusCallbacks: SyncStatusCallback[] = []
let currentStatus = {
  connected: false,
  syncing: false,
  lastSync: 0,
  tableCounts: {} as Record<string, number>,
  pushed: 0,
  pulled: 0,
  error: undefined as string | undefined,
}

function notifyStatus() {
  const status = { ...currentStatus, lastSync: getLastSyncTime() }
  statusCallbacks.forEach((cb) => cb(status))
}

export function onSyncStatus(cb: SyncStatusCallback) {
  statusCallbacks.push(cb)
  cb({ ...currentStatus })
  return () => {
    statusCallbacks = statusCallbacks.filter((c) => c !== cb)
  }
}

function getLocalData(table: SyncTable): any[] {
  switch (table) {
    case "books": return db.getAllBooks()
    case "members": return db.getAllMembers()
    case "authors": return db.getAllAuthors()
    case "transactions": return db.getAllTransactions()
    case "visitors": return db.getAllVisitors()
    case "active_visits": return db.getAllActiveVisits()
    case "bag_deposits": return db.getAllBagDeposits()
    case "shelves": return db.getAllShelves()
    default: return []
  }
}

function setLocalData(table: SyncTable, records: any[]) {
  const key = `librarymanapp_${table}`
  localStorage.setItem(key, JSON.stringify(records))
}

function watchTable(rtdb: import("firebase/database").Database, table: SyncTable) {
  const tableRef = ref(rtdb, `nexuslib/${table}`)
  tableRefs.push(tableRef)

  onChildAdded(tableRef, (snapshot) => {
    const val = snapshot.val()
    if (!val || !val.data) return
    const records = getLocalData(table)
    if (records.some((r) => r.id === snapshot.key)) return
    records.push(val.data)
    setLocalData(table, records)
    db.notifyRemoteChange(table)
    currentStatus.pulled++
    setLastSyncTime(Date.now())
    currentStatus.tableCounts[table] = records.length
    notifyStatus()
  })

  onChildChanged(tableRef, (snapshot) => {
    const val = snapshot.val()
    if (!val || !val.data) return
    const records = getLocalData(table)
    const idx = records.findIndex((r) => r.id === snapshot.key)
    if (idx !== -1) {
      records[idx] = val.data
      setLocalData(table, records)
      db.notifyRemoteChange(table)
      currentStatus.pulled++
      setLastSyncTime(Date.now())
      currentStatus.tableCounts[table] = records.length
      notifyStatus()
    }
  })

  onChildRemoved(tableRef, (snapshot) => {
    const records = getLocalData(table)
    const idx = records.findIndex((r) => r.id === snapshot.key)
    if (idx !== -1) {
      records.splice(idx, 1)
      setLocalData(table, records)
      db.notifyRemoteChange(table)
      setLastSyncTime(Date.now())
      currentStatus.tableCounts[table] = records.length
      notifyStatus()
    }
  })
}

export async function startSync(): Promise<void> {
  if (!isFirebaseConfigured()) {
    currentStatus.error = "Firebase not configured. Add credentials to .env.local"
    notifyStatus()
    return
  }

  const rtdb = getFirebaseDb()
  if (!rtdb) {
    currentStatus.error = "Failed to initialize Realtime Database"
    notifyStatus()
    return
  }

  try {
    await ensureFirebaseAuth()
  } catch {
    currentStatus.error = "Firebase sign-in failed. Check that Anonymous Authentication is enabled."
    notifyStatus()
    return
  }

  stopSync()
  currentStatus.syncing = true
  currentStatus.pushed = 0
  currentStatus.pulled = 0
  currentStatus.error = undefined
  notifyStatus()

  for (const table of SYNC_TABLES) {
    watchTable(rtdb, table)
  }
  watchSettings()

  currentStatus.syncing = false
  currentStatus.connected = true
  notifyStatus()
}

export function stopSync(): void {
  tableRefs.forEach((tableRef) => {
    off(tableRef)
  })
  tableRefs = []
  stopSettingsWatch()
  currentStatus.syncing = false
  currentStatus.connected = false
  notifyStatus()
}

function sanitizeForFirebase<T>(value: T): T {
  return JSON.parse(JSON.stringify(value))
}

export async function pushRecord(table: SyncTable, record: any): Promise<void> {
  if (!isFirebaseConfigured()) return
  const rtdb = getFirebaseDb()
  if (!rtdb) return
  try {
    await ensureFirebaseAuth()
    const recordRef = ref(rtdb, `nexuslib/${table}/${record.id}`)
    await set(recordRef, {
      data: sanitizeForFirebase(record),
      deviceId: getDeviceId(),
      lastModified: Date.now(),
    })
    currentStatus.pushed++
    notifyStatus()
  } catch (e) {
    console.error(`Failed to push ${table}/${record.id}:`, e)
  }
}

export async function deleteRemoteRecord(table: SyncTable, recordId: string): Promise<void> {
  if (!isFirebaseConfigured()) return
  const rtdb = getFirebaseDb()
  if (!rtdb) return
  try {
    await ensureFirebaseAuth()
    const recordRef = ref(rtdb, `nexuslib/${table}/${recordId}`)
    await remove(recordRef)
  } catch (e) {
    console.error(`Failed to delete ${table}/${recordId}:`, e)
  }
}

export async function pushAllLocal(): Promise<void> {
  if (!isFirebaseConfigured()) return
  const rtdb = getFirebaseDb()
  if (!rtdb) return
  await ensureFirebaseAuth()
  const deviceId = getDeviceId()

  for (const table of SYNC_TABLES) {
    const records = getLocalData(table)
    const tableRef = ref(rtdb, `nexuslib/${table}`)
    const snapshot = await get(tableRef)
    const existing = snapshot.val() || {}
    for (const record of records) {
      existing[record.id] = {
        data: sanitizeForFirebase(record),
        deviceId,
        lastModified: Date.now(),
      }
    }
    await set(tableRef, existing)
  }
  setLastSyncTime(Date.now())
}

export async function clearRemoteData(): Promise<void> {
  if (!isFirebaseConfigured()) return
  const rtdb = getFirebaseDb()
  if (!rtdb) return
  await ensureFirebaseAuth()
  for (const table of SYNC_TABLES) {
    const tableRef = ref(rtdb, `nexuslib/${table}`)
    await set(tableRef, null)
  }
}

// ---- Settings sync (single record, last-write-wins) ----

function getSettingsRef(rtdb: import("firebase/database").Database) {
  return ref(rtdb, "nexuslib/settings")
}

export async function pushSettings(): Promise<void> {
  if (!isFirebaseConfigured()) return
  const rtdb = getFirebaseDb()
  if (!rtdb) return
  await ensureFirebaseAuth()
  const settings = db.getSettings()
  if (!settings) return
  try {
    const recordRef = getSettingsRef(rtdb)
    await set(recordRef, {
      data: sanitizeForFirebase(settings),
      deviceId: getDeviceId(),
      lastModified: Date.parse(settings.updatedAt || "") || Date.now(),
    })
  } catch (e) {
    console.error("Failed to push settings:", e)
  }
}

let removeSettingsWatcher: (() => void) | null = null

export function watchSettings(): void {
  if (!isFirebaseConfigured()) return
  const rtdb = getFirebaseDb()
  if (!rtdb) return

  stopSettingsWatch()
  removeSettingsWatcher = onValue(getSettingsRef(rtdb), (snapshot) => {
    const val = snapshot.val()
    if (!val || !val.data) return
    const remote = val.data
    const local = db.getSettings()
    // The record keeps a numeric lastModified (epoch ms) beside the payload.
    // Records written before that existed, or by hand, may only carry a stamp
    // inside data.updatedAt. Reading data.updatedAt alone made every remote
    // timestamp 0, so the comparison below could never see a newer remote.
    const lastModified =
      typeof val.lastModified === "number" ? val.lastModified : Number(val.lastModified ?? 0)
    const remoteTime =
      Number.isFinite(lastModified) && lastModified > 0
        ? lastModified
        : Date.parse(remote.updatedAt || "") || 0
    // Settings saved before stamping was introduced have no updatedAt and count
    // as oldest, so the first stamped remote record wins over a pristine local.
    const localTime = Date.parse(local?.updatedAt || "") || 0
    // Last-write-wins: only apply remote settings when they are newer
    if (remoteTime > localTime) {
      db.applySettings(remote)
      db.notifyRemoteChange("settings")
      setLastSyncTime(Date.now())
    }
  })
}

export function stopSettingsWatch(): void {
  if (removeSettingsWatcher) {
    removeSettingsWatcher()
    removeSettingsWatcher = null
  }
}

export function isSyncRunning(): boolean {
  return currentStatus.syncing
}

let removeChangeListener: (() => void) | null = null
let removeSettingsChangeListener: (() => void) | null = null

export function enableSyncTracking() {
  if (removeChangeListener) return
  removeChangeListener = db.onChange((table, action, recordId, data) => {
    if (!isFirebaseConfigured()) return
    if (!SYNC_TABLES.includes(table as SyncTable)) return
    if (action === "delete") {
      deleteRemoteRecord(table as SyncTable, recordId)
    } else if (data) {
      pushRecord(table as SyncTable, data)
    }
  })
  removeSettingsChangeListener = db.onSettingsChange(() => {
    if (!isFirebaseConfigured()) return
    pushSettings()
  })
}

export function disableSyncTracking() {
  if (removeChangeListener) {
    removeChangeListener()
    removeChangeListener = null
  }
  if (removeSettingsChangeListener) {
    removeSettingsChangeListener()
    removeSettingsChangeListener = null
  }
}

/**
 * Read-only pull of specific tables from Firebase RTDB into localStorage.
 * Used by the Student Portal so mobile clients stay up to date without
 * enabling full staff write-sync listeners.
 */
export async function pullTablesFromCloud(
  tables: SyncTable[],
  options?: { mergeLocal?: boolean },
): Promise<void> {
  if (typeof window === "undefined" || !isFirebaseConfigured()) return
  try {
    await ensureFirebaseAuth()
    const rtdb = getFirebaseDb()
    if (!rtdb) return

    await Promise.all(
      tables.map(async (table) => {
        const snap = await get(ref(rtdb, `nexuslib/${table}`))
        const val = snap.exists() ? (snap.val() as Record<string, { data?: any }>) : {}
        const cloudRecords = Object.values(val)
          .map((entry) => entry?.data)
          .filter(Boolean)

        if (options?.mergeLocal) {
          const localRecords = getLocalData(table)
          const merged = new Map<string, any>()
          for (const r of localRecords) {
            if (r?.id) merged.set(r.id, r)
          }
          for (const r of cloudRecords) {
            if (r?.id) merged.set(r.id, r)
          }
          setLocalData(table, Array.from(merged.values()))
        } else {
          setLocalData(table, cloudRecords)
        }
      }),
    )
  } catch (err) {
    console.warn("Failed to pull tables from cloud:", err)
  }
}

export async function pullSettingsFromCloud(): Promise<void> {
  if (typeof window === "undefined" || !isFirebaseConfigured()) return
  try {
    await ensureFirebaseAuth()
    const rtdb = getFirebaseDb()
    if (!rtdb) return
    const snap = await get(getSettingsRef(rtdb))
    if (!snap.exists()) return
    const val = snap.val()
    if (val?.data) {
      db.applySettings(val.data)
    }
  } catch (err) {
    console.warn("Failed to pull settings from cloud:", err)
  }
}
