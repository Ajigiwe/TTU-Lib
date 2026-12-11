"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import Image from "next/image"
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  Globe,
  Mail,
  MapPin,
  Phone,
  QrCode,
  ShieldCheck,
  Smartphone,
  UserCheck,
  Users,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { settingsService } from "@/lib/database"
import { pullSettingsFromCloud } from "@/lib/firebase-sync"
import { useSyncRefresh } from "@/hooks/use-sync-refresh"
import type { Settings } from "@/lib/types"

function normalizeUrl(url: string): string {
  const trimmed = url.trim()
  if (!trimmed) return ""
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

function normalizeWhatsapp(val: string): string {
  const trimmed = val.trim()
  if (!trimmed) return ""
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  const digits = trimmed.replace(/\D/g, "")
  return digits ? `https://wa.me/${digits}` : ""
}

export function LandingPage() {
  const [settings, setSettings] = useState<Settings>(() => settingsService.getOrDefault())

  const refreshSettings = () => {
    setSettings(settingsService.getOrDefault())
  }

  useSyncRefresh(refreshSettings)

  useEffect(() => {
    refreshSettings()
    void pullSettingsFromCloud().then(refreshSettings)
  }, [])

  const logoSrc = settings.libraryLogo || "/icon.png"
  const libraryName = settings.libraryName || "TTU Library"
  const openingHours = (settings.openingHours || []).filter((h) => h.day.trim() || h.hours.trim())
  const rules = (settings.rulesAndRegulations || []).filter((r) => r.trim())
  const socials = settings.socials || { facebook: "", instagram: "", x: "", youtube: "", whatsapp: "" }

  const socialLinks = [
    { label: "Facebook", href: normalizeUrl(socials.facebook) },
    { label: "Instagram", href: normalizeUrl(socials.instagram) },
    { label: "X (Twitter)", href: normalizeUrl(socials.x) },
    { label: "YouTube", href: normalizeUrl(socials.youtube) },
    { label: "WhatsApp", href: normalizeWhatsapp(socials.whatsapp) },
  ].filter((s) => Boolean(s.href))

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-blue-50/40 text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="container mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-blue-100 bg-white shadow-xs">
              <Image src={logoSrc} alt={libraryName} fill className="object-contain p-0.5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900 sm:text-base">{libraryName}</p>
              <p className="hidden truncate text-[11px] text-slate-500 sm:block">Takoradi Technical University</p>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a href="#features" className="hover:text-blue-700 transition-colors">
              Features
            </a>
            <a href="#hours-rules" className="hover:text-blue-700 transition-colors">
              Hours &amp; Rules
            </a>
            <a href="#get-app" className="hover:text-blue-700 transition-colors">
              Get App
            </a>
            <a href="#contact" className="hover:text-blue-700 transition-colors">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Button asChild variant="ghost" size="sm" className="text-slate-700">
              <Link href="/portal">Sign In</Link>
            </Button>
            <Button asChild size="sm" className="bg-blue-700 hover:bg-blue-800 text-white">
              <Link href="/portal?mode=register">Student Sign Up</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200/70">
        <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-blue-700 via-amber-400 to-blue-700" />
        <div className="container mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 md:grid-cols-2 md:py-20">
          <div className="space-y-6">
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl leading-tight">
              Your Smart Gateway to the{" "}
              <span className="text-blue-700">{libraryName}</span>
            </h1>
            <p className="text-base text-slate-600 sm:text-lg leading-relaxed">
              Register in seconds with your TTU index number, carry your digital library card everywhere,
              browse books &amp; shelves, and track your library visits and loans from any device.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className="bg-blue-700 hover:bg-blue-800 text-white shadow-sm">
                <Link href="/portal?mode=register">
                  Student Sign Up
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="border-slate-300 bg-white">
                <Link href="/portal">Staff &amp; Student Sign In</Link>
              </Button>
              <Button asChild size="lg" variant="ghost" className="text-blue-700 hover:bg-blue-50">
                <Link href="/download">
                  <Download className="mr-2 h-4 w-4" />
                  Get Mobile App
                </Link>
              </Button>
            </div>
          </div>

          {/* Digital Card Visual Preview */}
          <div className="flex justify-center">
            <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-xl">
              {/* TTU Logo Colors Accent Bar */}
              <div className="h-1.5 w-full bg-gradient-to-r from-[#0B3B8C] via-[#FACC15] to-[#C81E1E]" />

              {/* Blue & Gold Tinted Header Band */}
              <div className="flex items-center justify-between gap-3 border-b border-blue-100 bg-gradient-to-r from-blue-50 via-white to-amber-50/80 px-4 py-3 sm:px-5 sm:py-3.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative h-9 w-9 shrink-0">
                    <Image src={logoSrc} alt={libraryName} fill className="object-contain" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-base font-bold font-serif text-[#0B3B8C] leading-tight">{libraryName}</p>
                    <p className="truncate text-[11px] font-medium text-[#1E40AF]/75">Library Membership Card</p>
                  </div>
                </div>
                <p className="hidden sm:block text-[11px] font-medium text-[#1E3A8A]/70 shrink-0">
                  Takoradi Technical University · Member Card
                </p>
              </div>

              {/* Card Body */}
              <div className="flex flex-col sm:flex-row sm:items-stretch justify-between gap-4 p-4 sm:p-5 bg-white">
                <div className="flex-1 flex flex-col justify-between min-w-0">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#1D4ED8]">Member</p>
                    <p className="mt-0.5 text-lg sm:text-xl font-bold font-serif tracking-tight text-[#0B2249] uppercase">
                      Anthony Maclean
                    </p>
                    <p className="mt-3 text-[10px] font-semibold uppercase tracking-wider text-[#B45309]">Programme</p>
                    <p className="mt-0.5 text-xs font-medium text-slate-800 leading-snug">
                      Bachelor of Technology in Information Technology · Year 3
                    </p>
                  </div>

                  <div className="mt-4 border-t border-blue-100 pt-3">
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <p className="text-[9px] font-semibold uppercase tracking-wider text-[#1D4ED8]">Student ID</p>
                        <p className="mt-0.5 text-xs font-bold font-mono text-[#0B2249]">007-26</p>
                      </div>
                      <div className="border-l border-blue-100 pl-2">
                        <p className="text-[9px] font-semibold uppercase tracking-wider text-[#B45309]">Index Number</p>
                        <p className="mt-0.5 text-xs font-bold font-mono text-[#0B2249] truncate">BC/ITS/24/155</p>
                      </div>
                      <div className="border-l border-blue-100 pl-2">
                        <p className="text-[9px] font-semibold uppercase tracking-wider text-[#1D4ED8]">Valid Until</p>
                        <p className="mt-0.5 text-xs font-bold text-[#0B2249]">Dec 10, 2030</p>
                      </div>
                    </div>
                    <p className="mt-3 text-[10px] text-slate-500">
                      Welcome to {libraryName} · Reading, Discovery &amp; Community
                    </p>
                  </div>
                </div>

                {/* QR & Barcode Panel */}
                <div className="flex flex-row sm:flex-col items-center justify-around sm:justify-center gap-2.5 rounded-xl border border-blue-200/80 bg-gradient-to-b from-blue-50/40 to-amber-50/30 p-3 shadow-sm shrink-0 sm:w-[138px]">
                  <div className="h-20 w-20 sm:h-24 sm:w-24 shrink-0">
                    <svg viewBox="0 0 36 36" className="h-full w-full text-slate-900" fill="currentColor" aria-hidden="true">
                      <path d="M2 2h10v10H2V2zm2 2v6h6V4H4zm2 2h2v2H6V6zM24 2h10v10H24V2zm2 2v6h6V4h-6zm2 2h2v2h-2V6zM2 24h10v10H2V24zm2 2v6h6v-6H4zm2 2h2v2H6v-2zM14 2h4v2h-4V2zm6 0h2v4h-2V2zm-6 4h2v4h-2V6zm4 2h4v2h-4V8zM14 12h4v4h-4v-4zm6 0h2v2h-2v-2zm4 2h4v2h-4v-2zm6 0h4v4h-4v-4zM2 14h4v2H2v-2zm6 0h4v4H8v-4zm6 4h4v2h-4v-2zm6 0h4v4h-4v-4zm6 2h4v2h-4v-2zM14 22h2v4h-2v-4zm4 2h4v2h-4v-2zm6 0h2v4h-2v-4zm4 2h6v2h-6v-2zM14 28h4v6h-4v-6zm6 2h4v4h-4v-4zm6 0h2v4h-2v-4zm4 2h4v2h-4v-2z" />
                    </svg>
                  </div>
                  <div className="flex flex-col items-center justify-center w-28 sm:w-full">
                    <svg viewBox="0 0 120 26" className="h-6 w-full text-slate-900" fill="currentColor" aria-hidden="true">
                      <rect x="2" y="0" width="3" height="26" />
                      <rect x="7" y="0" width="1.5" height="26" />
                      <rect x="11" y="0" width="4" height="26" />
                      <rect x="18" y="0" width="2" height="26" />
                      <rect x="22" y="0" width="1.5" height="26" />
                      <rect x="26" y="0" width="3.5" height="26" />
                      <rect x="32" y="0" width="1.5" height="26" />
                      <rect x="36" y="0" width="2.5" height="26" />
                      <rect x="41" y="0" width="4" height="26" />
                      <rect x="47" y="0" width="1.5" height="26" />
                      <rect x="51" y="0" width="3" height="26" />
                      <rect x="57" y="0" width="2" height="26" />
                      <rect x="61" y="0" width="3.5" height="26" />
                      <rect x="67" y="0" width="1.5" height="26" />
                      <rect x="71" y="0" width="2.5" height="26" />
                      <rect x="76" y="0" width="4" height="26" />
                      <rect x="83" y="0" width="1.5" height="26" />
                      <rect x="87" y="0" width="3" height="26" />
                      <rect x="93" y="0" width="2" height="26" />
                      <rect x="97" y="0" width="1.5" height="26" />
                      <rect x="101" y="0" width="4" height="26" />
                      <rect x="108" y="0" width="2" height="26" />
                      <rect x="112" y="0" width="1.5" height="26" />
                      <rect x="116" y="0" width="2.5" height="26" />
                    </svg>
                    <span className="mt-1 text-[9px] font-mono tracking-widest text-slate-600">007-26</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features: Students vs Staff */}
      <section id="features" className="container mx-auto max-w-6xl px-4 py-14 sm:py-16">
        <div className="mx-auto max-w-2xl text-center mb-10">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Built for TTU Students &amp; Library Staff
          </h2>
          <p className="mt-2 text-sm text-slate-600 sm:text-base">
            One unified platform connecting mobile self-service with real-time library desk operations.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card className="border-blue-100 bg-white shadow-sm">
            <CardHeader>
              <div className="mb-2 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                <Users className="h-5 w-5" />
              </div>
              <CardTitle>For Students</CardTitle>
              <CardDescription>Fast self-service from your phone or browser</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-slate-700">
              {[
                "Self-register with your TTU index number & live programme search",
                "Access your QR & Barcode Membership Card even offline",
                "Search available books and locate exact shelf sections",
                "View your active loans, due dates, and library visit history",
              ].map((item) => (
                <div key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                  <span>{item}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="border-amber-100 bg-white shadow-sm">
            <CardHeader>
              <div className="mb-2 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                <BookOpen className="h-5 w-5" />
              </div>
              <CardTitle>For Librarians &amp; Admins</CardTitle>
              <CardDescription>Streamlined circulation, check-in, and analytics</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-slate-700">
              {[
                "Rapid QR & barcode check-in/check-out at the library desk",
                "Approve self-registered students or enable auto-approval in Settings",
                "Manage book catalog, bag wall deposits, and overdue alerts",
                "Real-time cloud sync across desktop, Android, and web",
              ].map((item) => (
                <div key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>{item}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* 3-Step Flow */}
        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          {[
            {
              step: "1",
              title: "Register Online",
              desc: "Create your student account using your TTU index number and programme.",
              icon: UserCheck,
            },
            {
              step: "2",
              title: "Get Your Card",
              desc: "Once approved, your digital QR & barcode library card activates instantly.",
              icon: QrCode,
            },
            {
              step: "3",
              title: "Scan & Borrow",
              desc: "Scan at the library desk for quick check-in, bag deposit, and book loans.",
              icon: BookOpen,
            },
          ].map((item) => {
            const Icon = item.icon
            return (
              <div key={item.step} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center gap-2.5 mb-2">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue-700 text-xs font-bold text-white">
                    {item.step}
                  </span>
                  <Icon className="h-4 w-4 text-blue-700" />
                  <h3 className="font-semibold text-slate-900">{item.title}</h3>
                </div>
                <p className="text-sm text-slate-600">{item.desc}</p>
              </div>
            )
          })}
        </div>
      </section>

      {/* Opening Hours & Rules and Regulations (Admin Editable) */}
      <section id="hours-rules" className="border-y border-slate-200/80 bg-white py-14 sm:py-16">
        <div className="container mx-auto max-w-6xl px-4">
          <div className="mx-auto max-w-2xl text-center mb-10">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Opening Hours &amp; Library Guidelines
            </h2>
            <p className="mt-2 text-sm text-slate-600 sm:text-base">
              Plan your study visits and review the library rules before entering.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <Card className="border-slate-200">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Clock className="h-5 w-5 text-blue-700" />
                  Opening Hours
                </CardTitle>
                <CardDescription>Regular library operating schedule</CardDescription>
              </CardHeader>
              <CardContent>
                {openingHours.length > 0 ? (
                  <div className="divide-y divide-slate-100">
                    {openingHours.map((entry, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-4 py-3 text-sm">
                        <span className="font-medium text-slate-800">{entry.day}</span>
                        <span className="text-slate-600 text-right">{entry.hours}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">Opening hours will be posted soon.</p>
                )}
              </CardContent>
            </Card>

            <Card className="border-slate-200">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <ShieldCheck className="h-5 w-5 text-blue-700" />
                  Rules &amp; Regulations
                </CardTitle>
                <CardDescription>Please observe these guidelines inside the library</CardDescription>
              </CardHeader>
              <CardContent>
                {rules.length > 0 ? (
                  <ol className="space-y-2.5 text-sm text-slate-700">
                    {rules.map((rule, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700">
                          {idx + 1}
                        </span>
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-slate-500">Library rules will be posted soon.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Get the App Section */}
      <section id="get-app" className="container mx-auto max-w-6xl px-4 py-14">
        <div className="rounded-2xl bg-gradient-to-r from-blue-800 via-blue-700 to-blue-900 p-6 text-white shadow-lg sm:p-10">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="space-y-2 max-w-xl">
              <Badge className="bg-amber-400 text-slate-900 hover:bg-amber-400">
                <Smartphone className="mr-1.5 h-3.5 w-3.5" />
                Android &amp; iOS Web App
              </Badge>
              <h2 className="text-2xl font-bold sm:text-3xl">Take {libraryName} With You</h2>
              <p className="text-sm text-blue-100 sm:text-base">
                Download the Android APK or install the Progressive Web App (PWA) on iPhone, iPad, or Android
                for one-tap access to your library card—even offline.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg" className="bg-amber-400 text-slate-900 hover:bg-amber-300 font-semibold">
                <Link href="/download">
                  <Download className="mr-2 h-4 w-4" />
                  Download / Install App
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Contact, Socials & Footer */}
      <footer id="contact" className="border-t border-slate-200 bg-slate-950 text-slate-300">
        <div className="container mx-auto max-w-6xl px-4 py-12">
          <div className="grid gap-8 md:grid-cols-3">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="relative h-9 w-9 overflow-hidden rounded-lg bg-white p-0.5">
                  <Image src={logoSrc} alt={libraryName} fill className="object-contain" />
                </div>
                <div>
                  <p className="font-bold text-white">{libraryName}</p>
                  <p className="text-xs text-slate-400">Takoradi Technical University</p>
                </div>
              </div>
              <p className="text-sm text-slate-400">
                Digital library access, membership cards, catalog discovery, and circulation management.
              </p>
            </div>

            <div className="space-y-2.5 text-sm">
              <p className="font-semibold text-white">Contact Information</p>
              {settings.libraryAddress && (
                <p className="flex items-start gap-2 text-slate-400">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <span>{settings.libraryAddress}</span>
                </p>
              )}
              {settings.contactPhone && (
                <p className="flex items-center gap-2 text-slate-400">
                  <Phone className="h-4 w-4 shrink-0 text-amber-400" />
                  <a href={`tel:${settings.contactPhone.trim()}`} className="hover:text-white transition-colors">
                    {settings.contactPhone}
                  </a>
                </p>
              )}
              {settings.email && (
                <p className="flex items-center gap-2 text-slate-400">
                  <Mail className="h-4 w-4 shrink-0 text-amber-400" />
                  <a href={`mailto:${settings.email.trim()}`} className="hover:text-white transition-colors">
                    {settings.email}
                  </a>
                </p>
              )}
              {settings.website && (
                <p className="flex items-center gap-2 text-slate-400">
                  <Globe className="h-4 w-4 shrink-0 text-amber-400" />
                  <a
                    href={normalizeUrl(settings.website)}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-white transition-colors"
                  >
                    {settings.website}
                  </a>
                </p>
              )}
            </div>

            <div className="space-y-3 text-sm">
              <p className="font-semibold text-white">Quick Links &amp; Socials</p>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm" variant="secondary">
                  <Link href="/portal">Sign In</Link>
                </Button>
                <Button asChild size="sm" variant="outline" className="border-slate-700 bg-transparent text-white hover:bg-slate-800">
                  <Link href="/portal?mode=register">Student Sign Up</Link>
                </Button>
                <Button asChild size="sm" variant="outline" className="border-slate-700 bg-transparent text-white hover:bg-slate-800">
                  <Link href="/download">Get App</Link>
                </Button>
              </div>
              {socialLinks.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {socialLinks.map((social) => (
                    <a
                      key={social.label}
                      href={social.href}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 hover:border-blue-500 hover:text-white transition-colors"
                    >
                      {social.label}
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-slate-800 pt-6 text-xs text-slate-500 sm:flex-row">
            <p>&copy; {new Date().getFullYear()} {libraryName}. All rights reserved.</p>
            <p>Built by Emmanuel Ajigiwe Atio</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
