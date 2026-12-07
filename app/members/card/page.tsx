"use client"

import { useEffect, useState, Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { db, settingsService } from "@/lib/database"
import type { Member, Settings } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { MemberCardView } from "@/components/member-card-view"
import { SchoolLogoLoader } from "@/components/school-logo-loader"
import { BookOpen } from "lucide-react"

function MemberCardContent() {
  const searchParams = useSearchParams()
  const memberId = searchParams ? searchParams.get("id") : null
  const [member, setMember] = useState<Member | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (!memberId) return
      try {
        if (cancelled) return
        const m = db.getMemberById(memberId)
        const s = settingsService.get()
        if (m) setMember(m)
        if (s) setSettings(s)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [memberId])

  if (loading) {
    return <SchoolLogoLoader label="Loading card…" />
  }

  if (!member) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-center space-y-4">
          <BookOpen className="w-12 h-12 mx-auto text-muted-foreground" />
          <h1 className="text-xl font-semibold">Member Not Found</h1>
          <Button onClick={() => (window.location.href = "/members")}>Back to Members</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-muted/30 flex flex-col items-center justify-center p-4 safe-header-top">
      <style jsx global>{`
        @media print {
          body { background: #ffffff !important; }
          .no-print { display: none !important; }
        }
      `}</style>

      <MemberCardView member={member} settings={settings} />

      <div className="no-print mt-6 flex justify-center gap-3">
        <Button onClick={() => window.print()}>
          Print Card
        </Button>
        <Button
          variant="outline"
          onClick={() => (window.history.length > 1 ? window.history.back() : (window.location.href = "/members"))}
        >
          Close
        </Button>
      </div>
    </div>
  )
}

export default function MemberCardPage() {
  return (
    <Suspense fallback={<SchoolLogoLoader label="Loading card…" />}>
      <MemberCardContent />
    </Suspense>
  )
}
