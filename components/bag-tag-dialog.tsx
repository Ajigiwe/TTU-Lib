"use client"

import { useEffect, useState } from "react"
import { db, settingsService } from "@/lib/database"
import type { BagDeposit, Settings } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Printer } from "lucide-react"

interface BagTagDialogProps {
  deposit: BagDeposit | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function BagTagDialog({ deposit, open, onOpenChange }: BagTagDialogProps) {
  const [settings, setSettings] = useState<Settings | null>(null)

  useEffect(() => {
    if (open) setSettings(settingsService.get())
  }, [open])

  if (!open || !deposit) return null

  const zone = deposit.zone === "counter" || !deposit.slot ? "counter" : "wall"
  const bigLabel = zone === "wall" ? `SLOT ${deposit.slot}` : "COUNTER"
  const when = new Date(deposit.issuedAt).toLocaleTimeString("en-US", {
    hour: "numeric", minute: "2-digit",
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px]" showCloseButton={false}>
        <DialogTitle className="sr-only">Bag Tag</DialogTitle>

        <style jsx global>{`
          @media print {
            body * { visibility: hidden; }
            #bag-tag-sheet, #bag-tag-sheet * { visibility: visible; }
            #bag-tag-sheet {
              position: absolute;
              left: 0;
              top: 0;
              width: 100%;
            }
          }
        `}</style>

        <div id="bag-tag-sheet" className="rounded-xl border border-primary/20 overflow-hidden shadow-lg">
          <div className="h-2 bg-gradient-to-r from-primary to-[#facc15]" />
          <div className="px-5 py-4 flex items-center gap-3 bg-gradient-to-r from-primary/5 to-yellow-50 border-b border-primary/10">
            <div className="relative h-11 w-11 flex items-center justify-center rounded-lg overflow-hidden ring-2 ring-primary/20 bg-white">
              <img
                src={settings?.libraryLogo || "/icon.jpeg"}
                alt="Library Logo"
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <h1 className="text-base font-bold text-primary">{settings?.libraryName || "TTU Library"}</h1>
              <p className="text-xs text-primary/60 font-medium">Bag Deposit Tag</p>
            </div>
          </div>

          <div className="p-5 bg-white text-center space-y-4">
            <div className="rounded-xl bg-gradient-to-b from-primary/5 to-yellow-50 ring-1 ring-primary/10 py-6">
              <div className="text-xs text-primary/50 uppercase tracking-wider font-semibold">{bigLabel}</div>
              <div className="text-5xl font-black text-primary font-mono mt-1">{deposit.tokenNumber}</div>
              <div className="text-xs text-muted-foreground mt-1">{zone === "wall" ? "Tag must hang at this numbered slot" : "Tag sits behind the counter"}</div>
            </div>

            <div className="space-y-1">
              <div className="text-xs text-primary/50 uppercase tracking-wider font-semibold">STUDENT</div>
              <div className="text-xl font-bold text-gray-900 leading-tight">{deposit.name}</div>
            </div>

            <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <span>Deposited {when}</span>
            </div>

            <div className="rounded-lg bg-primary/10 text-primary font-semibold px-4 py-3 text-sm">
              Present this tag at the counter to collect your bag.
            </div>
          </div>
        </div>

        <div className="flex justify-center gap-3 mt-4 no-print">
          <Button onClick={() => window.print()} size="lg">
            <Printer className="h-4 w-4 mr-2" />
            Print Tag
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)} size="lg">
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}