"use client"

import { useEffect } from "react"
import { startDeviceHeartbeat, stopDeviceHeartbeat } from "@/lib/device-monitor"

// Reports this device to the super-admin monitoring dashboard while the app runs.
export function DeviceHeartbeat() {
  useEffect(() => {
    startDeviceHeartbeat()
    return () => stopDeviceHeartbeat()
  }, [])

  return null
}
