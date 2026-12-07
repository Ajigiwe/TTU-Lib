import { ref, set, onValue, Unsubscribe } from "firebase/database"
import { getFirebaseDb, isFirebaseConfigured, ensureFirebaseAuth } from "./firebase-config"
import { authManager } from "./auth"

export interface DeviceInfo {
  deviceId: string
  name: string
  platform: string
  lastSeen: number
  syncEnabled: boolean
  user?: string
  appVersion?: string
}

function getDeviceId(): string {
  if (typeof window === "undefined") return ""
  let id = localStorage.getItem("librarymanapp_device_id")
  if (!id) {
    id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2)}`
    localStorage.setItem("librarymanapp_device_id", id)
  }
  return id
}

function getPlatform(): string {
  if (typeof window === "undefined") return "unknown"
  const ua = navigator.userAgent
  if (/Windows/i.test(ua)) return "Windows"
  if (/Mac/i.test(ua)) return "macOS"
  if (/Linux/i.test(ua)) return "Linux"
  if (/Android/i.test(ua)) return "Android"
  if (/iPhone|iPad/i.test(ua)) return "iOS"
  return "Browser"
}

function getDeviceName(): string {
  if (typeof window === "undefined") return "Device"
  const stored = localStorage.getItem("librarymanapp_device_name")
  if (stored) return stored
  return `${getPlatform()} ${getDeviceId().slice(0, 6).toUpperCase()}`
}

export function getThisDeviceInfo(): DeviceInfo {
  return {
    deviceId: getDeviceId(),
    name: getDeviceName(),
    platform: getPlatform(),
    lastSeen: Date.now(),
    syncEnabled: localStorage.getItem("librarymanapp_sync_enabled") === "true",
    user: authManager.getCurrentUser()?.username ?? "",
    appVersion: "1.0.3",
  }
}

export function setDeviceName(name: string): void {
  localStorage.setItem("librarymanapp_device_name", name)
}

let heartbeatInterval: ReturnType<typeof setInterval> | null = null

export function startDeviceHeartbeat(intervalMs = 30 * 1000): void {
  if (heartbeatInterval) return
  if (!isFirebaseConfigured()) return
  const rtdb = getFirebaseDb()
  if (!rtdb) return

  const beat = () => {
    const deviceRef = ref(rtdb, `nexuslib/devices/${getDeviceId()}`)
    set(deviceRef, getThisDeviceInfo()).catch((e) => {
      console.error("Device heartbeat failed:", e)
    })
  }

  ensureFirebaseAuth()
    .then(() => {
      beat()
      if (!heartbeatInterval) heartbeatInterval = setInterval(beat, intervalMs)
    })
    .catch((e) => {
      console.error("Device heartbeat sign-in failed:", e)
    })
}

export function stopDeviceHeartbeat(): void {
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval)
    heartbeatInterval = null
  }
}

export type DevicesCallback = (devices: DeviceInfo[]) => void

let devicesWatcher: Unsubscribe | null = null

export function watchDevices(cb: DevicesCallback): () => void {
  if (!isFirebaseConfigured()) return () => {}
  const rtdb = getFirebaseDb()
  if (!rtdb) return () => {}

  let unsub: Unsubscribe | null = null
  let stopped = false
  ensureFirebaseAuth()
    .then(() => {
      if (stopped) return
      const devicesRef = ref(rtdb, "nexuslib/devices")
      unsub = onValue(devicesRef, (snapshot) => {
        const val = snapshot.val() || {}
        const devices = Object.keys(val).map((key) => val[key] as DeviceInfo)
        devices.sort((a, b) => b.lastSeen - a.lastSeen)
        cb(devices)
      })
      devicesWatcher = unsub
    })
    .catch((e) => console.error("Device watcher sign-in failed:", e))
  return () => {
    stopped = true
    if (unsub) unsub()
    if (devicesWatcher === unsub) devicesWatcher = null
  }
}

export function stopWatchingDevices(): void {
  if (devicesWatcher) {
    devicesWatcher()
    devicesWatcher = null
  }
}
