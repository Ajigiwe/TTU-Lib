import { ref, get, set, remove } from "firebase/database"
import { getFirebaseDb, isFirebaseConfigured, ensureFirebaseAuth } from "./firebase-config"
import type { User } from "./auth"

export interface CloudAuthRecord {
  user: User
  passwordHash: string | null
  updatedAt: number
}

const AUTH_PATH = "nexuslib/auth_users"

export async function pushAuthRecordToCloud(user: User, passwordHash: string | null): Promise<void> {
  if (typeof window === "undefined" || !isFirebaseConfigured()) return
  try {
    await ensureFirebaseAuth()
    const rtdb = getFirebaseDb()
    if (!rtdb) return
    const record: CloudAuthRecord = {
      user: JSON.parse(JSON.stringify(user)),
      passwordHash,
      updatedAt: Date.now(),
    }
    await set(ref(rtdb, `${AUTH_PATH}/${user.id}`), record)
  } catch (err) {
    console.warn("Failed to push auth record to cloud:", err)
  }
}

export async function deleteAuthRecordFromCloud(userId: string): Promise<void> {
  if (typeof window === "undefined" || !isFirebaseConfigured()) return
  try {
    await ensureFirebaseAuth()
    const rtdb = getFirebaseDb()
    if (!rtdb) return
    await remove(ref(rtdb, `${AUTH_PATH}/${userId}`))
  } catch (err) {
    console.warn("Failed to delete auth record from cloud:", err)
  }
}

export async function fetchAuthRecordsFromCloud(): Promise<CloudAuthRecord[]> {
  if (typeof window === "undefined" || !isFirebaseConfigured()) return []
  try {
    await ensureFirebaseAuth()
    const rtdb = getFirebaseDb()
    if (!rtdb) return []
    const snap = await get(ref(rtdb, AUTH_PATH))
    if (!snap.exists()) return []
    const val = snap.val() as Record<string, CloudAuthRecord>
    return Object.values(val).filter((r) => r && r.user && r.user.id)
  } catch (err) {
    console.warn("Failed to fetch auth records from cloud:", err)
    return []
  }
}
