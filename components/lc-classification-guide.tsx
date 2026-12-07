"use client"

import { useState } from "react"
import { BookMarked, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { LC_CLASS_OUTLINE } from "@/lib/utils/library-utils"

/**
 * Dialog showing the library's Arrangement of Books (Library of Congress
 * Classification main classes outline) with quick subject filtering.
 */
export function LcClassificationGuide() {
  const [filter, setFilter] = useState("")

  const q = filter.trim().toLowerCase()
  const classes = q
    ? LC_CLASS_OUTLINE.filter(
        (c) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q),
      )
    : LC_CLASS_OUTLINE

  return (
    <Dialog onOpenChange={(open) => { if (!open) setFilter("") }}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <BookMarked className="h-4 w-4 mr-2" />
          LC Guide
        </Button>
      </DialogTrigger>
      <DialogContent className="w-[calc(100%-2rem)] sm:max-w-lg max-h-[80vh] p-4 sm:p-6 flex flex-col">
        <DialogHeader className="pr-6 text-left">
          <DialogTitle className="text-base sm:text-lg">
            Arrangement of Books — Library of Congress Classification
          </DialogTitle>
          <DialogDescription>
            The books in the library are arranged according to their subject content by the Library
            of Congress Classification scheme, combining Roman alphabet letters and Arabic numerals
            to denote each book&apos;s subject.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by class letter or subject (e.g. Q, Medicine, Law)..."
            className="pl-9"
          />
        </div>

        <div className="overflow-y-auto pr-1 divide-y border rounded-md">
          {classes.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">
              No matching classification class found.
            </p>
          ) : (
            classes.map((item) => (
              <div key={item.code} className="flex items-center gap-3 px-3 py-2 text-sm">
                <Badge variant="secondary" className="font-mono w-12 justify-center shrink-0">
                  {item.code}
                </Badge>
                <span className="text-foreground">{item.name}</span>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
