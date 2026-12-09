"use client"

import { useMemo, useRef, useState } from "react"
import { Input } from "@/components/ui/input"
import { TTU_PROGRAMMES } from "@/lib/ttu-programmes"

interface ProgrammeInputProps {
  id?: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  required?: boolean
}

const SHORTCUTS: Record<string, string[]> = {
  btech: ["bachelor of technology"],
  bsc: ["bachelor of science"],
  mtech: ["master of technology"],
  ict: ["information technology", "information and communication technology"],
  hcim: ["hotel, catering"],
}

/**
 * Searchable input for TTU academic programmes that filters live as the user types.
 */
export function ProgrammeInput({
  id,
  value,
  onChange,
  placeholder = "Start typing your programme (e.g. HND ICT, BTech Civil)...",
  required = false,
}: ProgrammeInputProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const matches = useMemo(() => {
    const raw = value.trim().toLowerCase()
    if (!raw) return TTU_PROGRAMMES.slice(0, 12)

    const tokens = raw.split(/\s+/).filter(Boolean)
    return TTU_PROGRAMMES.filter((prog) => {
      const lower = prog.toLowerCase()
      return tokens.every((tok) => {
        if (lower.includes(tok)) return true
        const expanded = SHORTCUTS[tok]
        return expanded ? expanded.some((alt) => lower.includes(alt)) : false
      })
    }).slice(0, 15)
  }, [value])

  return (
    <div ref={containerRef} className="relative">
      <Input
        id={id}
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          // Delay closing slightly so click/tap on an option registers first
          setTimeout(() => setOpen(false), 150)
        }}
        placeholder={placeholder}
        autoComplete="off"
        required={required}
      />

      {open && matches.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-56 overflow-y-auto rounded-md border bg-popover text-popover-foreground shadow-md">
          {matches.map((prog) => (
            <button
              key={prog}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault()
                onChange(prog)
                setOpen(false)
              }}
              className="w-full px-3 py-2 text-left text-xs sm:text-sm hover:bg-accent hover:text-accent-foreground border-b last:border-b-0"
            >
              {prog}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
