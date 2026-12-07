"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Monitor, Wifi, WifiOff, Smartphone, ArrowLeft, Clock, RefreshCw, Save } from "lucide-react"
import { ProtectedRoute } from "@/components/protected-route"
import { StaffPageHeader } from "@/components/staff-page-header"
import Link from "next/link"
import Image from "next/image"
import { watchDevices, setDeviceName, getThisDeviceInfo } from "@/lib/device-monitor"
import type { DeviceInfo } from "@/lib/device-monitor"
import { toast } from "@/components/ui/use-toast"
import { onSyncStatus } from "@/lib/firebase-sync"

const OFFLINE_THRESHOLD_MS = 60 * 1000

function DeviceMonitorContent() {
  const [devices, setDevices] = useState<DeviceInfo[]>([])
  const [deviceName, setDeviceNameState] = useState("")

  useEffect(() => {
    const unsub = watchDevices(setDevices)
    setDeviceNameState(getThisDeviceInfo().name)
    return unsub
  }, [])

  useEffect(() => {
    // Keep syncing counts fresh (any status change re-renders the "last synced" footer)
    const unsub = onSyncStatus(() => {})
    return unsub
  }, [])

  const handleSaveName = () => {
    setDeviceName(deviceName.trim() || getThisDeviceInfo().name)
    toast({ title: "Device name saved", description: "This device will report under the new name." })
  }

  const formatTime = (ts: number) => {
    if (!ts) return "Never"
    const diff = Date.now() - ts
    if (diff < 60_000) return "just now"
    if (diff < 3600_000) return `${Math.floor(diff / 60_000)}m ago`
    return new Date(ts).toLocaleString()
  }

  const onlineCount = devices.filter((d) => Date.now() - d.lastSeen < OFFLINE_THRESHOLD_MS).length

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      <StaffPageHeader
        title="Device Monitor"
        subtitle="Super admin — monitor all connected devices"
      />

      <div className="container mx-auto px-4 py-6 max-w-5xl">
        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4 mb-6">
          <Card className="py-3 gap-1 sm:py-6 sm:gap-6">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-sm font-medium">Total Devices</CardTitle>
              <Monitor className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl sm:text-2xl font-bold">{devices.length}</div>
            </CardContent>
          </Card>
          <Card className="py-3 gap-1 sm:py-6 sm:gap-6">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-sm font-medium">Online Now</CardTitle>
              <Wifi className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-green-500" />
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl sm:text-2xl font-bold text-green-600">{onlineCount}</div>
            </CardContent>
          </Card>
          <Card className="py-3 gap-1 sm:py-6 sm:gap-6">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 px-3 sm:px-6 pb-1 sm:pb-2">
              <CardTitle className="text-xs sm:text-sm font-medium">Offline</CardTitle>
              <WifiOff className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl sm:text-2xl font-bold">{devices.length - onlineCount}</div>
            </CardContent>
          </Card>
        </div>

        {/* This device */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>This Device</CardTitle>
            <CardDescription>Rename how this device appears on the dashboard</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-end gap-3 max-w-md">
              <div className="flex-1 space-y-2">
                <Label htmlFor="deviceName">Device Name</Label>
                <Input
                  id="deviceName"
                  value={deviceName}
                  onChange={(e) => setDeviceNameState(e.target.value)}
                  placeholder="e.g. Front Desk"
                />
              </div>
              <Button onClick={handleSaveName}>
                <Save className="h-4 w-4 mr-2" />
                Save
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Devices list */}
        <Card>
          <CardHeader>
            <CardTitle>Connected Devices</CardTitle>
            <CardDescription>Devices reporting to Firebase in real time</CardDescription>
          </CardHeader>
          <CardContent>
            {devices.length === 0 ? (
              <div className="text-center py-10 text-muted-foreground">
                <Smartphone className="h-10 w-10 mx-auto mb-3 opacity-50" />
                <p className="text-sm">No devices reporting yet.</p>
                <p className="text-xs mt-1">Other devices will appear here once they are running with Firebase configured.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {devices.map((d) => {
                  const online = Date.now() - d.lastSeen < OFFLINE_THRESHOLD_MS
                  return (
                    <div key={d.deviceId} className="flex items-center justify-between p-4 border rounded-lg">
                      <div className="flex items-center gap-3">
                        <div className={`flex h-10 w-10 items-center justify-center rounded-full ${online ? "bg-green-100 text-green-700" : "bg-muted text-muted-foreground"}`}>
                          <Smartphone className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-medium">{d.name}</p>
                            {online ? (
                              <Badge variant="default" className="bg-green-600">Online</Badge>
                            ) : (
                              <Badge variant="secondary">Offline</Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {d.platform} · ID {d.deviceId.slice(0, 8)} · v{d.appVersion || "-"}
                            {d.user ? ` · User: ${d.user}` : ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4 text-sm text-muted-foreground">
                        <div className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          <span>{formatTime(d.lastSeen)}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          {d.syncEnabled ? (
                            <Wifi className="h-3.5 w-3.5 text-green-500" />
                          ) : (
                            <WifiOff className="h-3.5 w-3.5" />
                          )}
                          <span>{d.syncEnabled ? "Sync on" : "Sync off"}</span>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default function DeviceMonitorPage() {
  return (
    <ProtectedRoute requireSuperAdmin>
      <DeviceMonitorContent />
    </ProtectedRoute>
  )
}
