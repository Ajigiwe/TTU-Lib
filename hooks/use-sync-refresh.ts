"use client"

import * as React from "react"
import { db } from "@/lib/database"

/**
 * Re-runs `refresh` whenever records are applied from the cloud.
 *
 * Pulled records are written straight to localStorage by lib/firebase-sync, so
 * they never fire db.onChange and a page would otherwise keep rendering the
 * list it read on mount until a reload. This listens on the separate remote
 * channel, which keeps a pull from being echoed back to Firebase as a push.
 *
 * Bursts are coalesced: attaching the RTDB listeners replays every existing
 * record, and that should cause one refresh, not one per record.
 */
export function useSyncRefresh(refresh: () => void) {
  const refreshRef = React.useRef(refresh)
  refreshRef.current = refresh

  React.useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null

    const unsubscribe = db.onRemoteChange(() => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        timer = null
        refreshRef.current()
      }, 150)
    })

    return () => {
      if (timer) clearTimeout(timer)
      unsubscribe()
    }
  }, [])
}
