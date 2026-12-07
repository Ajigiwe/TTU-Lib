"use client"

import { useEffect, useState } from "react"
import { db, settingsService } from "@/lib/database"
import type { Member, Settings } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { MemberCardView } from "@/components/member-card-view"
import { Printer } from "lucide-react"

interface MemberCardDialogProps {
  memberId: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function MemberCardDialog({ memberId, open, onOpenChange }: MemberCardDialogProps) {
  const [member, setMember] = useState<Member | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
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

  if (!open) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-1.5rem)] sm:max-w-[700px] max-h-[90vh] overflow-y-auto p-3.5 sm:p-6" showCloseButton={false}>
        <DialogTitle className="sr-only">Member Card</DialogTitle>
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <p className="text-muted-foreground">Loading card…</p>
          </div>
        ) : !member ? (
          <div className="flex items-center justify-center py-12">
            <p className="text-muted-foreground">Member not found.</p>
          </div>
        ) : (
          <>
            <MemberCardView member={member} settings={settings} />

            <div className="flex justify-center gap-3 mt-2">
              <Button onClick={() => { window.location.href = `/members/card?id=${member.id}` }}>
                <Printer className="h-4 w-4 mr-2" />
                Print Card
              </Button>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
