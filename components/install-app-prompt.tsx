"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Download, Share, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

const DISMISS_KEY = "ttu_install_prompt_dismissed_v2"

function isTauriRuntime(): boolean {
  if (typeof window === "undefined") return false
  return "__TAURI_INTERNALS__" in window || "__TAURI__" in window
}

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function isIosDevice(): boolean {
  if (typeof window === "undefined") return false
  const ua = window.navigator.userAgent
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes("Mac") && "ontouchend" in document)
}

function isAndroidOrTouchWeb(): boolean {
  if (typeof window === "undefined") return false
  return /Android/i.test(window.navigator.userAgent) || window.navigator.maxTouchPoints > 0
}

/**
 * Floating "Install this app" popup for web users:
 * - Android web: opens /download to choose between PWA or Android APK.
 * - iOS Safari: opens Share -> Add to Home Screen guide.
 * - Desktop web: triggers browser beforeinstallprompt.
 * Hidden inside Tauri native shells, installed PWAs, and on /download.
 */
export function InstallAppPrompt() {
  const pathname = usePathname()
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [showIosBanner, setShowIosBanner] = useState(false)
  const [showAndroidBanner, setShowAndroidBanner] = useState(false)
  const [showIosGuide, setShowIosGuide] = useState(false)
  const [dismissed, setDismissed] = useState(true)

  useEffect(() => {
    if (typeof window === "undefined") return
    if (isTauriRuntime() || isStandaloneMode()) return
    if (sessionStorage.getItem(DISMISS_KEY) === "true") return

    setDismissed(false)

    if (isIosDevice()) {
      setShowIosBanner(true)
      return
    }

    if (isAndroidOrTouchWeb()) {
      setShowAndroidBanner(true)
      return
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
    }

    const handleInstalled = () => {
      setDeferredPrompt(null)
      setDismissed(true)
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstall)
    window.addEventListener("appinstalled", handleInstalled)

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall)
      window.removeEventListener("appinstalled", handleInstalled)
    }
  }, [])

  const handleDismiss = () => {
    setDismissed(true)
    setDeferredPrompt(null)
    setShowIosBanner(false)
    setShowAndroidBanner(false)
    sessionStorage.setItem(DISMISS_KEY, "true")
  }

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt()
      const { outcome } = await deferredPrompt.userChoice
      if (outcome === "accepted") {
        setDeferredPrompt(null)
        setDismissed(true)
      }
      return
    }

    if (showIosBanner) {
      setShowIosGuide(true)
    }
  }

  if (pathname === "/download" || dismissed || (!deferredPrompt && !showIosBanner && !showAndroidBanner)) {
    return null
  }

  return (
    <>
      <div className="fixed bottom-20 sm:bottom-5 right-4 left-4 sm:left-auto sm:w-80 z-50">
        <Card className="shadow-lg border-primary/20 py-3">
          <CardContent className="px-3.5 flex items-center gap-3">
            <Image
              src="/icon.jpeg"
              alt="TTU Library"
              width={36}
              height={36}
              className="h-9 w-9 rounded-lg shrink-0"
            />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-foreground truncate">TTU Library</p>
              {showAndroidBanner ? (
                <Link href="/download" className="block">
                  <Button type="button" size="sm" className="mt-1 h-7 text-xs px-2.5 w-full">
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                    Install App (PWA / APK)
                  </Button>
                </Link>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleInstallClick}
                  className="mt-1 h-7 text-xs px-2.5 w-full"
                >
                  <Download className="h-3.5 w-3.5 mr-1.5" />
                  Install this app
                </Button>
              )}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleDismiss}
              aria-label="Dismiss install prompt"
              className="h-7 w-7 shrink-0 text-muted-foreground"
            >
              <X className="h-4 w-4" />
            </Button>
          </CardContent>
        </Card>
      </div>

      <Dialog open={showIosGuide} onOpenChange={setShowIosGuide}>
        <DialogContent className="w-[calc(100%-2rem)] sm:max-w-sm p-5">
          <DialogHeader>
            <DialogTitle>Install TTU Library on iPhone / iPad</DialogTitle>
            <DialogDescription>
              Add this web app to your Home Screen for full-screen access:
            </DialogDescription>
          </DialogHeader>
          <ol className="space-y-2.5 text-sm text-foreground list-decimal pl-5">
            <li>
              Tap the <span className="inline-flex items-center gap-1 font-medium"><Share className="h-3.5 w-3.5" /> Share</span> button in Safari&apos;s toolbar.
            </li>
            <li>
              Scroll down and tap <span className="font-medium">Add to Home Screen</span>.
            </li>
            <li>
              Tap <span className="font-medium">Add</span> in the top-right corner.
            </li>
          </ol>
          <Button type="button" onClick={() => setShowIosGuide(false)} className="w-full mt-2">
            Got it
          </Button>
        </DialogContent>
      </Dialog>
    </>
  )
}
