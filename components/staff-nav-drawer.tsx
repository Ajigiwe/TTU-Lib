"use client"

import { useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { usePathname } from "next/navigation"
import {
  ArrowRightLeft,
  BarChart3,
  BookOpen,
  Database,
  Home,
  Library,
  LogOut,
  Menu,
  Monitor,
  Settings,
  ShoppingBag,
  Users,
} from "lucide-react"
import { useAuth } from "@/components/auth-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"

export const STAFF_NAV_ITEMS = [
  { href: "/books", label: "Manage Books", icon: BookOpen, adminOnly: false },
  { href: "/members", label: "Manage Patrons", icon: Users, adminOnly: false },
  { href: "/shelves", label: "Shelf Finder", icon: Library, adminOnly: false },
  { href: "/circulation", label: "Circulation", icon: ArrowRightLeft, adminOnly: false },
  { href: "/analytics", label: "Analytics", icon: BarChart3, adminOnly: false },
  { href: "/visitors", label: "Visitors", icon: Users, adminOnly: false },
  { href: "/bags", label: "Bag Deposit", icon: ShoppingBag, adminOnly: false },
  { href: "/devices", label: "Device Monitor", icon: Monitor, adminOnly: true },
  { href: "/backup", label: "Backup & Import", icon: Database, adminOnly: false },
  { href: "/settings", label: "Settings", icon: Settings, adminOnly: false },
] as const

export const MOBILE_STAFF_HREFS = new Set(["/members", "/visitors", "/analytics"])

export function StaffNavDrawer() {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()
  const { user, isAdmin, logout } = useAuth()

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="lg:hidden shrink-0"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72 p-0 flex flex-col">
        <SheetHeader className="p-4 border-b text-left">
          <div className="flex items-center gap-2.5">
            <Image src="/icon.jpeg" alt="TTU Library" width={28} height={28} className="h-7 w-7 rounded" />
            <div className="min-w-0">
              <SheetTitle className="text-base leading-tight">TTU Library</SheetTitle>
              <p className="text-xs text-muted-foreground truncate">
                {user?.firstName} {user?.lastName}
              </p>
            </div>
            {user?.role && (
              <Badge variant={isAdmin ? "default" : "secondary"} className="ml-auto shrink-0 text-[10px]">
                {user.role}
              </Badge>
            )}
          </div>
        </SheetHeader>

        <nav className="flex-1 overflow-y-auto p-3 flex flex-col gap-1.5">
          <Link href="/" onClick={() => setOpen(false)}>
            <Button
              variant={pathname === "/" ? "secondary" : "ghost"}
              className="justify-start w-full"
            >
              <Home className="h-4 w-4 mr-2" /> Dashboard
            </Button>
          </Link>

          {STAFF_NAV_ITEMS.filter((item) => MOBILE_STAFF_HREFS.has(item.href)).map((item) => {
            const Icon = item.icon
            const active = pathname === item.href
            return (
              <Link key={item.href} href={item.href} onClick={() => setOpen(false)}>
                <Button
                  variant={active ? "secondary" : "ghost"}
                  className="justify-start w-full"
                >
                  <Icon className="h-4 w-4 mr-2" /> {item.label}
                </Button>
              </Link>
            )
          })}
        </nav>

        <div className="p-3 border-t">
          <Button
            variant="outline"
            className="w-full justify-start"
            onClick={() => {
              setOpen(false)
              logout()
            }}
          >
            <LogOut className="h-4 w-4 mr-2" /> Logout
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
