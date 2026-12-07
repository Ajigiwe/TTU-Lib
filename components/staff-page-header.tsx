"use client"

import type React from "react"
import Link from "next/link"
import Image from "next/image"
import { ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { StaffNavDrawer } from "@/components/staff-nav-drawer"

interface StaffPageHeaderProps {
  title: string
  subtitle?: string
  backHref?: string
  actions?: React.ReactNode
}

/**
 * Responsive page header for all staff sub-pages.
 * Shows the hamburger drawer on mobile (< lg), hides the redundant desktop
 * brand block on small screens, and wraps action buttons cleanly.
 */
export function StaffPageHeader({
  title,
  subtitle,
  backHref = "/",
  actions,
}: StaffPageHeaderProps) {
  return (
    <header className="border-b bg-card sticky top-0 z-30 safe-header-top">
      <div className="container mx-auto px-4 py-3 lg:py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <StaffNavDrawer />
            <div className="hidden md:flex items-center gap-3 shrink-0">
              <Image src="/icon.jpeg" alt="TTU Library" width={32} height={32} className="h-8 w-8 rounded" />
              <div>
                <p className="text-lg font-bold text-foreground leading-tight">TTU Library</p>
                <p className="text-xs text-muted-foreground">Library Management System</p>
              </div>
              <div className="mx-2 h-6 w-px bg-border" />
            </div>
            <Link href={backHref} className="shrink-0">
              <Button variant="ghost" size="sm" className="px-2 sm:px-3">
                <ArrowLeft className="h-4 w-4 sm:mr-1.5" />
                <span className="hidden sm:inline">Back</span>
              </Button>
            </Link>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold text-foreground truncate">{title}</h1>
              {subtitle && (
                <p className="text-xs sm:text-sm text-muted-foreground truncate">{subtitle}</p>
              )}
            </div>
          </div>

          {actions && (
            <div className="flex items-center gap-2 flex-wrap">
              {actions}
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
