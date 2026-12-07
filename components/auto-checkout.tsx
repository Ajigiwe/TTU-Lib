"use client"

import { useEffect } from "react"
import { visitorService } from "@/lib/database"
import { toast } from "@/components/ui/use-toast"

// Polls for the configured library close time and auto-ends any active
// visits / bag deposits that were not manually checked out.
export function AutoCheckout() {
  useEffect(() => {
    const run = () => {
      try {
        const result = visitorService.runAutoCheckout()
        if (result.visitsEnded > 0 || result.bagsReturned > 0 || result.booksReturned > 0) {
          toast({
            title: "Library closed — auto checkout",
            description: `${result.visitsEnded} visit(s) ended, ${result.bagsReturned} bag deposit(s) returned, ${result.booksReturned} book(s) returned automatically.`,
          })
        }
      } catch {
        // ignore transient errors; retry on next tick
      }
    }

    run()
    const interval = setInterval(run, 60 * 1000)
    return () => clearInterval(interval)
  }, [])

  return null
}
