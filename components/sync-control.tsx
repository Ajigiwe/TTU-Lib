"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Cloud, Wifi, WifiOff, RefreshCw, CheckCircle2 } from "lucide-react"
import { onSyncStatus, startSync, stopSync, enableSyncTracking, disableSyncTracking, pushAllLocal } from "@/lib/firebase-sync"
import type { SyncStatus } from "@/lib/firebase-sync"
import { isFirebaseConfigured } from "@/lib/firebase-config"

export function SyncControl() {
  const [status, setStatus] = useState<SyncStatus>({
    connected: false,
    syncing: false,
    lastSync: 0,
    tableCounts: {},
    pushed: 0,
    pulled: 0,
  })
  const [syncEnabled, setSyncEnabled] = useState(false)
  const [feedback, setFeedback] = useState("")

  useEffect(() => {
    const unsub = onSyncStatus(setStatus)
    return unsub
  }, [])

  useEffect(() => {
    const enabled = localStorage.getItem("librarymanapp_sync_enabled") === "true"
    setSyncEnabled(enabled)
    if (enabled && isFirebaseConfigured()) {
      enableSyncTracking()
      pushAllLocal().then(() => startSync())
    }
  }, [])

  const handleSync = async () => {
    if (!isFirebaseConfigured()) {
      setFeedback("Firebase not configured. Add credentials to .env.local")
      setTimeout(() => setFeedback(""), 4000)
      return
    }

    const prevPushed = status.pushed
    const prevPulled = status.pulled

    if (!syncEnabled) {
      enableSyncTracking()
      await pushAllLocal()
      await startSync()
      setSyncEnabled(true)
      localStorage.setItem("librarymanapp_sync_enabled", "true")
    } else {
      await startSync()
    }

    const newPushed = status.pushed - prevPushed
    const newPulled = status.pulled - prevPulled

    if (newPushed > 0 && newPulled > 0) {
      setFeedback(`${newPushed} pushed to cloud, ${newPulled} pulled from cloud`)
    } else if (newPushed > 0) {
      setFeedback(`${newPushed} uploaded to cloud`)
    } else if (newPulled > 0) {
      setFeedback(`${newPulled} downloaded from cloud`)
    } else {
      setFeedback("All up to date")
    }
    setTimeout(() => setFeedback(""), 4000)
  }

  if (!isFirebaseConfigured()) return null

  return (
    <div className="relative">
      <Button
        variant="outline"
        size="sm"
        onClick={handleSync}
        disabled={status.syncing}
        className="relative"
      >
        {status.syncing ? (
          <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
        ) : status.connected ? (
          <Wifi className="h-4 w-4 mr-2 text-green-500" />
        ) : (
          <Cloud className="h-4 w-4 mr-2" />
        )}
        Sync
      </Button>
      {feedback && (
        <div className="absolute top-full right-0 mt-2 z-50 bg-primary text-primary-foreground text-xs rounded-md px-3 py-2 shadow-lg whitespace-nowrap flex items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {feedback}
        </div>
      )}
    </div>
  )
}
