"use client"

import { Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { ProtectedRoute } from "@/components/protected-route"
import { HomeRouter } from "@/components/home-router"
import { SchoolLogoLoader } from "@/components/school-logo-loader"

function PortalInner() {
  const searchParams = useSearchParams()
  const mode = searchParams.get("mode")
  return (
    <ProtectedRoute allowStudent={true} defaultAuthMode={mode === "register" ? "activate" : "login"}>
      <HomeRouter />
    </ProtectedRoute>
  )
}

export default function PortalPage() {
  return (
    <Suspense fallback={<SchoolLogoLoader />}>
      <PortalInner />
    </Suspense>
  )
}
