"use client"

import { useEffect, useState } from "react"
import { ProtectedRoute } from "@/components/protected-route"
import { HomeRouter } from "@/components/home-router"
import { LandingPage } from "@/components/landing-page"
import { SchoolLogoLoader } from "@/components/school-logo-loader"
import { useAuth } from "@/components/auth-provider"

export default function RootPage() {
  const { isAuthenticated, loading } = useAuth()
  const [isAppShell, setIsAppShell] = useState(false)
  const [checkedShell, setCheckedShell] = useState(false)

  useEffect(() => {
    const isTauri = typeof window !== "undefined" && Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__)
    const isStandalone =
      typeof window !== "undefined" &&
      (window.matchMedia("(display-mode: standalone)").matches ||
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true)
    setIsAppShell(isTauri || isStandalone)
    setCheckedShell(true)
  }, [])

  if (loading || !checkedShell) {
    return <SchoolLogoLoader />
  }

  if (isAuthenticated || isAppShell) {
    return (
      <ProtectedRoute allowStudent={true}>
        <HomeRouter />
      </ProtectedRoute>
    )
  }

  return <LandingPage />
}
