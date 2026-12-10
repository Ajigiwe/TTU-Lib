"use client"

import React, { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Settings, Save, Building, BookOpen, AlertCircle, Image as ImageIcon, Trash2, ArrowLeft, Plus, Clock, ShieldCheck, Phone, Share2 } from "lucide-react"
import { settingsService, db } from "@/lib/database"
import { isFirebaseConfigured } from "@/lib/firebase-config"
import { pushSettings } from "@/lib/firebase-sync"
import type { Settings as SettingsType } from "@/lib/types"
import { useSyncRefresh } from "@/hooks/use-sync-refresh"
import { ProtectedRoute } from "@/components/protected-route"
import { useAuth } from "@/components/auth-provider"
import { StaffPageHeader } from "@/components/staff-page-header"
import Link from "next/link"
import { Alert, AlertDescription } from "@/components/ui/alert"
import Image from "next/image"
import { Switch } from "@/components/ui/switch"

function SettingsPageContent() {
    const { isAdmin } = useAuth()
    const [settings, setSettings] = useState<SettingsType | null>(null)
    const [isLoading, setIsLoading] = useState(true)
    const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null)
    const fileInputRef = React.useRef<HTMLInputElement>(null)

    // Snapshot of the stored settings the form currently mirrors, so a cloud
    // update can tell an untouched form from one holding unsaved edits.
    const lastLoadedRef = React.useRef<string>("")

    const isDirty = (current: SettingsType | null) =>
        !!current && JSON.stringify(current) !== lastLoadedRef.current

    const loadSettings = () => {
        const current = settingsService.get()
        lastLoadedRef.current = JSON.stringify(current)
        setSettings(current)
        setIsLoading(false)
    }

    // Settings arrive over the remote channel, not onSettingsChange: that hook
    // pushes back to Firebase, and a pull must never be pushed again.
    useSyncRefresh(() => {
        if (isDirty(settings)) return
        loadSettings()
    })

    useEffect(() => {
        // Initialize default settings if needed
        db.initializeSampleData()
        loadSettings()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault()
        if (!settings) return

        try {
            const saved = settingsService.update(settings)
            if (isFirebaseConfigured()) {
                void pushSettings()
            }
            // A save is not an unsaved edit: keep the baseline in step with
            // what was just stored so cloud updates still apply afterwards.
            lastLoadedRef.current = JSON.stringify(saved)
            setSettings(saved)
            setMessage({ type: "success", text: "Settings saved successfully!" })

            // Force refresh of settings in other components if they listen to storage events
            // For now, simple save
            setTimeout(() => setMessage(null), 3000)
        } catch (err) {
            setMessage({ type: "error", text: "Failed to save settings" })
        }
    }

    const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return

        if (file.size > 2 * 1024 * 1024) { // 2MB limit
            setMessage({ type: "error", text: "Image size must be less than 2MB" })
            return
        }

        const reader = new FileReader()
        reader.onloadend = () => {
            const base64 = reader.result as string
            setSettings(prev => prev ? { ...prev, libraryLogo: base64 } : null)
        }
        reader.readAsDataURL(file)
    }

    const removeLogo = () => {
        setSettings(prev => prev ? { ...prev, libraryLogo: "" } : null)
        if (fileInputRef.current) fileInputRef.current.value = ""
    }

    if (isLoading || !settings) {
        return <div className="p-8 text-center">Loading settings...</div>
    }

    return (
        <div className="min-h-screen bg-background overflow-x-hidden">
            <StaffPageHeader title="Settings" subtitle="Manage library configuration" />

            <div className="container mx-auto px-4 py-6 max-w-4xl">
                {message && (
                    <Alert variant={message.type === "error" ? "destructive" : "default"} className="mb-6 border-green-200 bg-green-50 text-green-800">
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription>{message.text}</AlertDescription>
                    </Alert>
                )}

                <form onSubmit={handleSave}>
                    <Tabs defaultValue="general" className="w-full">
                        <TabsList className={`grid w-full mb-6 ${isAdmin ? "grid-cols-3" : "grid-cols-2"}`}>
                            <TabsTrigger value="general">General Information</TabsTrigger>
                            <TabsTrigger value="policies">Lending Policies</TabsTrigger>
                            {isAdmin && <TabsTrigger value="landing">Landing Page</TabsTrigger>}
                        </TabsList>

                        <TabsContent value="general">
                            <Card>
                                <CardHeader>
                                    <CardTitle>Library Information</CardTitle>
                                    <CardDescription>
                                        These details appear on reports, receipts, and membership cards.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <div className="space-y-4">
                                            <div className="space-y-2">
                                                <Label htmlFor="libraryName">Library Name</Label>
                                                <Input
                                                    id="libraryName"
                                                    value={settings.libraryName}
                                                    onChange={e => setSettings({ ...settings, libraryName: e.target.value })}
                                                    required
                                                />
                                            </div>

                                            <div className="space-y-2">
                                                <Label htmlFor="libraryAddress">Address</Label>
                                                <Input
                                                    id="libraryAddress"
                                                    value={settings.libraryAddress}
                                                    onChange={e => setSettings({ ...settings, libraryAddress: e.target.value })}
                                                />
                                            </div>

                                            <div className="space-y-2">
                                                <Label htmlFor="website">Website</Label>
                                                <Input
                                                    id="website"
                                                    value={settings.website}
                                                    onChange={e => setSettings({ ...settings, website: e.target.value })}
                                                    placeholder="https://..."
                                                />
                                            </div>

                                            <div className="space-y-2">
                                                <Label htmlFor="email">Contact Email</Label>
                                                <Input
                                                    id="email"
                                                    type="email"
                                                    value={settings.email}
                                                    onChange={e => setSettings({ ...settings, email: e.target.value })}
                                                />
                                            </div>
                                        </div>

                                        {/* Logo Upload Section */}
                                        <div className="space-y-4">
                                            <Label>Library Logo</Label>
                                            <div className="border-2 border-dashed rounded-lg p-6 flex flex-col items-center justify-center text-center space-y-4 hover:bg-accent/50 transition-colors">
                                                {settings.libraryLogo ? (
                                                    <div className="relative w-40 h-40">
                                                        <Image
                                                            src={settings.libraryLogo}
                                                            alt="Library Logo"
                                                            fill
                                                            className="object-contain"
                                                        />
                                                        <Button
                                                            type="button"
                                                            variant="destructive"
                                                            size="icon"
                                                            className="absolute -top-2 -right-2 h-8 w-8 rounded-full"
                                                            onClick={removeLogo}
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
                                                    </div>
                                                ) : (
                                                    <div className="flex flex-col items-center text-muted-foreground">
                                                        <ImageIcon className="h-10 w-10 mb-2 opacity-50" />
                                                        <p className="text-sm font-medium">No logo uploaded</p>
                                                        <p className="text-xs">Supports JPG, PNG (Max 2MB)</p>
                                                    </div>
                                                )}

                                                <div>
                                                    <input
                                                        ref={fileInputRef}
                                                        type="file"
                                                        accept="image/*"
                                                        onChange={handleLogoUpload}
                                                        className="hidden"
                                                    />
                                                    {!settings.libraryLogo && (
                                                        <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}>
                                                            Upload Logo
                                                        </Button>
                                                    )}
                                                </div>
                                            </div>
                                            <p className="text-xs text-muted-foreground text-center">
                                                This logo will be displayed on membership cards and system headers.
                                            </p>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        <TabsContent value="policies">
                            <Card>
                                <CardHeader>
                                    <CardTitle>Lending Policies</CardTitle>
                                    <CardDescription>
                                        Configure how the circulation system behaves.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <div className="space-y-2">
                                            <Label htmlFor="loanPeriod">Loan Period (Days)</Label>
                                            <Input
                                                id="loanPeriod"
                                                type="number"
                                                min="1"
                                                value={settings.loanPeriodDays}
                                                onChange={e => setSettings({ ...settings, loanPeriodDays: parseInt(e.target.value) || 0 })}
                                                required
                                            />
                                            <p className="text-xs text-muted-foreground">Default number of days a book can be borrowed.</p>
                                        </div>

                                        <div className="space-y-2">
                                            <Label htmlFor="borrowIntervalDays">Borrowing Interval (Days)</Label>
                                            <Input
                                                id="borrowIntervalDays"
                                                type="number"
                                                min="1"
                                                value={settings.borrowIntervalDays}
                                                onChange={e => setSettings({ ...settings, borrowIntervalDays: parseInt(e.target.value) || 0 })}
                                                required
                                            />
                                            <p className="text-xs text-muted-foreground">Days a member must wait after borrowing before taking another book. 7 = one book per week.</p>
                                        </div>

                                        <div className="space-y-2">
                                            <Label htmlFor="maxBooks">Max Books per Member</Label>
                                            <Input
                                                id="maxBooks"
                                                type="number"
                                                min="1"
                                                value={settings.maxBooksPerMember}
                                                onChange={e => setSettings({ ...settings, maxBooksPerMember: parseInt(e.target.value) || 0 })}
                                                required
                                            />
                                            <p className="text-xs text-muted-foreground">Shown on member records. Borrowing is one book per week and one book at a time, so the effective cap is 1.</p>
                                        </div>

                                        <div className="space-y-2">
                                            <Label htmlFor="membershipValidityDays">Membership Validity (Days)</Label>
                                            <Input
                                                id="membershipValidityDays"
                                                type="number"
                                                min="1"
                                                value={settings.membershipValidityDays}
                                                onChange={e => setSettings({ ...settings, membershipValidityDays: parseInt(e.target.value) || 0 })}
                                                required
                                            />
                                            <p className="text-xs text-muted-foreground">Used only for members whose index number is not recognised. Student IDs follow their programme: PD… Diploma 2 years, 07… HND 3 years, BC/BT… BTECH 4 years.</p>
                                        </div>

                                        <div className="space-y-2">
                                            <Label htmlFor="bagWallSlots">Wall Bag Slots / Tags</Label>
                                            <Input
                                                id="bagWallSlots"
                                                type="number"
                                                min="1"
                                                value={settings.bagWallSlots}
                                                onChange={e => setSettings({ ...settings, bagWallSlots: parseInt(e.target.value) || 0 })}
                                                required
                                            />
                                            <p className="text-xs text-muted-foreground">How many numbered wall slots (or physical bag tags) are available. Extra bags overflow to the counter.</p>
                                        </div>

                                        <div className="space-y-2">
                                            <Label htmlFor="finePerDay">Fine Amount per Day</Label>
                                            <div className="relative">
                                                <span className="absolute left-3 top-2.5 text-muted-foreground">{settings.currencySymbol}</span>
                                                <Input
                                                    id="finePerDay"
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    className="pl-8"
                                                    value={settings.finePerDay}
                                                    onChange={e => setSettings({ ...settings, finePerDay: parseFloat(e.target.value) || 0 })}
                                                    required
                                                />
                                            </div>
                                            <p className="text-xs text-muted-foreground">Daily penalty for overdue items.</p>
                                        </div>

                                        <div className="space-y-2">
                                            <Label htmlFor="currencySymbol">Currency Symbol</Label>
                                            <Input
                                                id="currencySymbol"
                                                maxLength={3}
                                                value={settings.currencySymbol}
                                                onChange={e => setSettings({ ...settings, currencySymbol: e.target.value })}
                                                required
                                            />
                                            <p className="text-xs text-muted-foreground">Used for fines and fees display (e.g., $, €, £).</p>
                                        </div>
                                    </div>

                                    <Separator />

                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label htmlFor="autoCheckoutEnabled">Auto Checkout at Closing Time</Label>
                                                <p className="text-xs text-muted-foreground">
                                                    After the configured close time, any active visits and bag deposits that were not
                                                    manually checked out are ended automatically.
                                                </p>
                                            </div>
                                            <Switch
                                                id="autoCheckoutEnabled"
                                                checked={settings.autoCheckoutEnabled}
                                                onCheckedChange={checked => setSettings({ ...settings, autoCheckoutEnabled: checked })}
                                            />
                                        </div>

                                        {settings.autoCheckoutEnabled && (
                                            <div className="space-y-2">
                                                <Label htmlFor="autoCheckoutTime">Closing Time (24h)</Label>
                                                <Input
                                                    id="autoCheckoutTime"
                                                    type="time"
                                                    value={settings.autoCheckoutTime}
                                                    onChange={e => setSettings({ ...settings, autoCheckoutTime: e.target.value })}
                                                    required
                                                />
                                                <p className="text-xs text-muted-foreground">
                                                    Example: 22:00 means everyone un-checked after 10:00 PM is auto-checked out.
                                                </p>
                                            </div>
                                        )}

                                        <Separator />

                                        <div className="flex items-center justify-between gap-4">
                                            <div>
                                                <Label htmlFor="autoApproveStudents">Auto-Approve Student Self-Registrations</Label>
                                                <p className="text-xs text-muted-foreground">
                                                    When enabled, students who register themselves are active immediately. When off, new
                                                    registrations stay pending until an administrator activates them in Patrons.
                                                </p>
                                            </div>
                                            <Switch
                                                id="autoApproveStudents"
                                                checked={!!settings.autoApproveStudents}
                                                onCheckedChange={checked => setSettings({ ...settings, autoApproveStudents: checked })}
                                            />
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        {isAdmin && (
                            <TabsContent value="landing" className="space-y-6">
                                {/* Opening Hours */}
                                <Card>
                                    <CardHeader>
                                        <div className="flex items-center justify-between gap-2">
                                            <div>
                                                <CardTitle className="flex items-center gap-2 text-base">
                                                    <Clock className="h-4 w-4 text-primary" />
                                                    Opening Hours
                                                </CardTitle>
                                                <CardDescription>Displayed on the public landing page.</CardDescription>
                                            </div>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() =>
                                                    setSettings({
                                                        ...settings,
                                                        openingHours: [...(settings.openingHours || []), { day: "", hours: "" }],
                                                    })
                                                }
                                            >
                                                <Plus className="h-4 w-4 mr-1" /> Add Schedule
                                            </Button>
                                        </div>
                                    </CardHeader>
                                    <CardContent className="space-y-3">
                                        {(settings.openingHours || []).map((entry, idx) => (
                                            <div key={idx} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-center">
                                                <Input
                                                    placeholder="Day(s), e.g. Monday – Friday"
                                                    value={entry.day}
                                                    onChange={e => {
                                                        const next = [...(settings.openingHours || [])]
                                                        next[idx] = { ...next[idx], day: e.target.value }
                                                        setSettings({ ...settings, openingHours: next })
                                                    }}
                                                />
                                                <Input
                                                    placeholder="Hours, e.g. 8:00 AM – 10:00 PM"
                                                    value={entry.hours}
                                                    onChange={e => {
                                                        const next = [...(settings.openingHours || [])]
                                                        next[idx] = { ...next[idx], hours: e.target.value }
                                                        setSettings({ ...settings, openingHours: next })
                                                    }}
                                                />
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    className="text-destructive"
                                                    onClick={() => {
                                                        const next = (settings.openingHours || []).filter((_, i) => i !== idx)
                                                        setSettings({ ...settings, openingHours: next })
                                                    }}
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        ))}
                                        {(settings.openingHours || []).length === 0 && (
                                            <p className="text-sm text-muted-foreground">No opening hours added yet.</p>
                                        )}
                                    </CardContent>
                                </Card>

                                {/* Rules & Regulations */}
                                <Card>
                                    <CardHeader>
                                        <div className="flex items-center justify-between gap-2">
                                            <div>
                                                <CardTitle className="flex items-center gap-2 text-base">
                                                    <ShieldCheck className="h-4 w-4 text-primary" />
                                                    Rules &amp; Regulations
                                                </CardTitle>
                                                <CardDescription>Library rules shown to students and visitors on the landing page.</CardDescription>
                                            </div>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() =>
                                                    setSettings({
                                                        ...settings,
                                                        rulesAndRegulations: [...(settings.rulesAndRegulations || []), ""],
                                                    })
                                                }
                                            >
                                                <Plus className="h-4 w-4 mr-1" /> Add Rule
                                            </Button>
                                        </div>
                                    </CardHeader>
                                    <CardContent className="space-y-3">
                                        {(settings.rulesAndRegulations || []).map((rule, idx) => (
                                            <div key={idx} className="flex items-center gap-2">
                                                <span className="text-xs font-semibold text-muted-foreground w-6 text-right shrink-0">
                                                    {idx + 1}.
                                                </span>
                                                <Input
                                                    placeholder="Enter library rule or regulation..."
                                                    value={rule}
                                                    onChange={e => {
                                                        const next = [...(settings.rulesAndRegulations || [])]
                                                        next[idx] = e.target.value
                                                        setSettings({ ...settings, rulesAndRegulations: next })
                                                    }}
                                                />
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    className="text-destructive shrink-0"
                                                    onClick={() => {
                                                        const next = (settings.rulesAndRegulations || []).filter((_, i) => i !== idx)
                                                        setSettings({ ...settings, rulesAndRegulations: next })
                                                    }}
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        ))}
                                        {(settings.rulesAndRegulations || []).length === 0 && (
                                            <p className="text-sm text-muted-foreground">No rules added yet.</p>
                                        )}
                                    </CardContent>
                                </Card>

                                {/* Contacts */}
                                <Card>
                                    <CardHeader>
                                        <CardTitle className="flex items-center gap-2 text-base">
                                            <Phone className="h-4 w-4 text-primary" />
                                            Contacts &amp; Location
                                        </CardTitle>
                                        <CardDescription>Contact details displayed on the landing page and footer.</CardDescription>
                                    </CardHeader>
                                    <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="contactPhone">Phone Number</Label>
                                            <Input
                                                id="contactPhone"
                                                value={settings.contactPhone || ""}
                                                onChange={e => setSettings({ ...settings, contactPhone: e.target.value })}
                                                placeholder="+233 ..."
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="landingEmail">Contact Email</Label>
                                            <Input
                                                id="landingEmail"
                                                type="email"
                                                value={settings.email}
                                                onChange={e => setSettings({ ...settings, email: e.target.value })}
                                                placeholder="library@ttu.edu.gh"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="landingAddress">Campus / Location</Label>
                                            <Input
                                                id="landingAddress"
                                                value={settings.libraryAddress}
                                                onChange={e => setSettings({ ...settings, libraryAddress: e.target.value })}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="landingWebsite">Website</Label>
                                            <Input
                                                id="landingWebsite"
                                                value={settings.website}
                                                onChange={e => setSettings({ ...settings, website: e.target.value })}
                                                placeholder="https://ttu.edu.gh"
                                            />
                                        </div>
                                    </CardContent>
                                </Card>

                                {/* Socials */}
                                <Card>
                                    <CardHeader>
                                        <CardTitle className="flex items-center gap-2 text-base">
                                            <Share2 className="h-4 w-4 text-primary" />
                                            Social Media Links
                                        </CardTitle>
                                        <CardDescription>Leave any field blank to hide that social link on the landing page.</CardDescription>
                                    </CardHeader>
                                    <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="socialFacebook">Facebook URL</Label>
                                            <Input
                                                id="socialFacebook"
                                                value={settings.socials?.facebook || ""}
                                                onChange={e =>
                                                    setSettings({
                                                        ...settings,
                                                        socials: {
                                                            facebook: e.target.value,
                                                            instagram: settings.socials?.instagram || "",
                                                            x: settings.socials?.x || "",
                                                            youtube: settings.socials?.youtube || "",
                                                            whatsapp: settings.socials?.whatsapp || "",
                                                        },
                                                    })
                                                }
                                                placeholder="https://facebook.com/..."
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="socialInstagram">Instagram URL</Label>
                                            <Input
                                                id="socialInstagram"
                                                value={settings.socials?.instagram || ""}
                                                onChange={e =>
                                                    setSettings({
                                                        ...settings,
                                                        socials: {
                                                            facebook: settings.socials?.facebook || "",
                                                            instagram: e.target.value,
                                                            x: settings.socials?.x || "",
                                                            youtube: settings.socials?.youtube || "",
                                                            whatsapp: settings.socials?.whatsapp || "",
                                                        },
                                                    })
                                                }
                                                placeholder="https://instagram.com/..."
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="socialX">X (Twitter) URL</Label>
                                            <Input
                                                id="socialX"
                                                value={settings.socials?.x || ""}
                                                onChange={e =>
                                                    setSettings({
                                                        ...settings,
                                                        socials: {
                                                            facebook: settings.socials?.facebook || "",
                                                            instagram: settings.socials?.instagram || "",
                                                            x: e.target.value,
                                                            youtube: settings.socials?.youtube || "",
                                                            whatsapp: settings.socials?.whatsapp || "",
                                                        },
                                                    })
                                                }
                                                placeholder="https://x.com/..."
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="socialYoutube">YouTube URL</Label>
                                            <Input
                                                id="socialYoutube"
                                                value={settings.socials?.youtube || ""}
                                                onChange={e =>
                                                    setSettings({
                                                        ...settings,
                                                        socials: {
                                                            facebook: settings.socials?.facebook || "",
                                                            instagram: settings.socials?.instagram || "",
                                                            x: settings.socials?.x || "",
                                                            youtube: e.target.value,
                                                            whatsapp: settings.socials?.whatsapp || "",
                                                        },
                                                    })
                                                }
                                                placeholder="https://youtube.com/..."
                                            />
                                        </div>
                                        <div className="space-y-2 md:col-span-2">
                                            <Label htmlFor="socialWhatsapp">WhatsApp Link or Number</Label>
                                            <Input
                                                id="socialWhatsapp"
                                                value={settings.socials?.whatsapp || ""}
                                                onChange={e =>
                                                    setSettings({
                                                        ...settings,
                                                        socials: {
                                                            facebook: settings.socials?.facebook || "",
                                                            instagram: settings.socials?.instagram || "",
                                                            x: settings.socials?.x || "",
                                                            youtube: settings.socials?.youtube || "",
                                                            whatsapp: e.target.value,
                                                        },
                                                    })
                                                }
                                                placeholder="https://wa.me/233..."
                                            />
                                        </div>
                                    </CardContent>
                                </Card>
                            </TabsContent>
                        )}
                    </Tabs>

                    <div className="flex justify-end mt-6">
                        <Button type="submit" size="lg" className="bg-primary hover:bg-primary/90">
                            <Save className="h-4 w-4 mr-2" />
                            Save Settings
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    )
}

export default function SettingsPage() {
    return (
        <ProtectedRoute>
            <SettingsPageContent />
        </ProtectedRoute>
    )
}
