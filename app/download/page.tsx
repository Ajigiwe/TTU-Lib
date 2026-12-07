"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { ArrowLeft, CheckCircle2, Download, Globe, Share, Smartphone } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

const APK_URL = "/downloads/TTU-Library-1.0.3.apk"

export default function DownloadPage() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [isIos, setIsIos] = useState(false)
  const [isStandalone, setIsStandalone] = useState(false)
  const [pwaInstalled, setPwaInstalled] = useState(false)

  useEffect(() => {
    if (typeof window === "undefined") return
    const ua = window.navigator.userAgent
    setIsIos(/iPad|iPhone|iPod/.test(ua) || (ua.includes("Mac") && "ontouchend" in document))
    setIsStandalone(
      window.matchMedia("(display-mode: standalone)").matches ||
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true,
    )

    const onBeforeInstall = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setDeferredPrompt(null)
      setPwaInstalled(true)
    }

    window.addEventListener("beforeinstallprompt", onBeforeInstall)
    window.addEventListener("appinstalled", onInstalled)
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall)
      window.removeEventListener("appinstalled", onInstalled)
    }
  }, [])

  const handleInstallPwa = async () => {
    if (!deferredPrompt) return
    await deferredPrompt.prompt()
    const { outcome } = await deferredPrompt.userChoice
    if (outcome === "accepted") {
      setDeferredPrompt(null)
      setPwaInstalled(true)
    }
  }

  return (
    <div className="min-h-screen bg-background safe-header-top">
      <header className="border-b bg-card">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Image src="/icon.jpeg" alt="TTU Library" width={32} height={32} className="h-8 w-8 rounded shrink-0" />
            <div className="min-w-0">
              <h1 className="text-base font-bold truncate">TTU Library</h1>
              <p className="text-xs text-muted-foreground truncate">Get the App</p>
            </div>
          </div>
          <Link href="/">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              Open Web App
            </Button>
          </Link>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-4">
        <div className="text-center space-y-1 pb-2">
          <h2 className="text-xl font-bold">Install TTU Library</h2>
          <p className="text-sm text-muted-foreground">
            Choose how you want to install TTU Library on your phone.
          </p>
        </div>

        {/* Option 1: Native Android App (.apk) */}
        <Card className="border-primary/30">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-primary" />
                Android App (APK)
              </CardTitle>
              <Badge>v1.0.3</Badge>
            </div>
            <CardDescription>
              Dedicated Android app with offline support and camera QR/barcode scanning.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <a href={APK_URL} download="TTU-Library-1.0.3.apk" className="block">
              <Button className="w-full" size="lg">
                <Download className="h-4 w-4 mr-2" />
                Download Android APK (42 MB)
              </Button>
            </a>
            <p className="text-xs text-muted-foreground">
              After downloading, open the file and allow &ldquo;Install from this source&rdquo; if prompted by Android.
            </p>
          </CardContent>
        </Card>

        {/* Option 2: Web App (PWA) */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Globe className="h-5 w-5 text-primary" />
                Web App (PWA)
              </CardTitle>
              <Badge variant="secondary">Android &amp; iOS</Badge>
            </div>
            <CardDescription>
              Lightweight Home Screen app that updates automatically — no APK download needed.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {isStandalone || pwaInstalled ? (
              <div className="flex items-center gap-2 text-sm text-primary font-medium py-1">
                <CheckCircle2 className="h-4 w-4" />
                Web App is installed on this device.
              </div>
            ) : deferredPrompt ? (
              <Button onClick={handleInstallPwa} variant="outline" className="w-full" size="lg">
                <Download className="h-4 w-4 mr-2" />
                Install Web App (PWA)
              </Button>
            ) : isIos ? (
              <ol className="space-y-1.5 text-xs text-muted-foreground list-decimal pl-4">
                <li>
                  Tap <span className="inline-flex items-center gap-1 font-medium text-foreground"><Share className="h-3 w-3" /> Share</span> in Safari&apos;s toolbar.
                </li>
                <li>
                  Tap <span className="font-medium text-foreground">Add to Home Screen</span>, then <span className="font-medium text-foreground">Add</span>.
                </li>
              </ol>
            ) : (
              <ol className="space-y-1.5 text-xs text-muted-foreground list-decimal pl-4">
                <li>Open your browser menu (<span className="font-medium text-foreground">⋮</span> in Chrome).</li>
                <li>Tap <span className="font-medium text-foreground">Add to Home screen</span> or <span className="font-medium text-foreground">Install app</span>.</li>
              </ol>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
