"use client"

import { useEffect, useRef, useState } from "react"
import { Html5Qrcode } from "html5-qrcode"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Camera, X, Keyboard } from "lucide-react"

interface WebcamScannerProps {
    open: boolean
    onClose: () => void
    onScan: (result: string) => void
    title?: string
}

export function WebcamScanner({ open, onClose, onScan, title = "Scan Code" }: WebcamScannerProps) {
    const [scanning, setScanning] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [manualInput, setManualInput] = useState("")
    const [showManual, setShowManual] = useState(false)
    const [dialogRendered, setDialogRendered] = useState(false)
    const scannerRef = useRef<Html5Qrcode | null>(null)
    const readerRef = useRef<HTMLDivElement>(null)
    // Unique per instance: html5-qrcode throws if two elements share an id
    const readerId = useRef(`qr-reader-${Math.random().toString(36).slice(2, 10)}`)

    const stopScanning = async () => {
        // Use the scanner instance itself rather than the `scanning` state:
        // in effect cleanups the state is stale, which left the camera running
        const scanner = scannerRef.current
        if (!scanner) return

        scannerRef.current = null

        try {
            await scanner.stop()
        } catch (err) {
            // html5-qrcode throws here when the scanner never actually started
            console.warn("Scanner was not running:", err)
        }

        try {
            scanner.clear()
        } catch (err) {
            console.error("Error clearing scanner:", err)
        }

        setScanning(false)
    }

    const handleScan = async (result: string) => {
        await stopScanning()

        // Parse if JSON (QR code) or use as-is (barcode)
        try {
            const parsed = JSON.parse(result)
            onScan(parsed.id || result)
        } catch {
            onScan(result)
        }

        onClose()
    }

    const startScanning = async () => {
        try {
            console.log("Starting scanner...")

            // Tear down any previous instance so html5-qrcode does not fail
            // with a duplicate-element / already-running scanner error
            if (scannerRef.current) {
                await stopScanning()
            }

            // Check if the reader ref exists
            if (!readerRef.current) {
                console.error("Reader ref not found")
                setError("Scanner element not found. Please try again.")
                return
            }

            console.log("Reader ref found:", readerRef.current)

            // Check if camera is available
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                console.error("Camera API not supported")
                setError("Camera not supported on this device.")
                return
            }

            console.log("Camera API available")

            // Html5Qrcode expects a string ID, not a DOM element
            const scanner = new Html5Qrcode(readerRef.current.id)
            scannerRef.current = scanner

            console.log("Scanner created")

            const config = { fps: 10, qrbox: { width: 250, height: 250 } }
            const onDecoded = (decodedText: string) => {
                console.log("Scanned:", decodedText)
                handleScan(decodedText)
            }
            const onDecodeError = () => {
                // Fires continuously while no code is in frame - ignore
            }

            // Start with facingMode rather than enumerating cameras first.
            // Html5Qrcode.getCameras() is permission-gated and on some PCs it
            // rejects or never settles, which left the dialog stuck on
            // "Starting camera..." even though the camera itself works.
            try {
                await scanner.start({ facingMode: "environment" }, config, onDecoded, onDecodeError)
                console.log("Scanner started with facingMode: environment")
            } catch (facingModeError) {
                console.warn("facingMode start failed, falling back to camera list:", facingModeError)

                // Reset the instance before starting again on the same element
                try { await scanner.stop() } catch { /* never started */ }
                try { scanner.clear() } catch { /* nothing to clear */ }

                const cameras = await Html5Qrcode.getCameras()
                console.log("Available cameras:", cameras)

                if (cameras.length === 0) {
                    setError("No cameras found. Please connect a camera.")
                    return
                }

                await scanner.start(cameras[0].id, config, onDecoded, onDecodeError)
                console.log("Scanner started with camera:", cameras[0].id)
            }

            setScanning(true)
            setError(null)

        } catch (err: any) {
            console.error("Scanner error:", err)

            if (err.name === 'NotAllowedError') {
                setError("Camera permission denied. Please allow camera access and try again.")
            } else if (err.name === 'NotFoundError') {
                setError("No camera found. Please connect a camera and try again.")
            } else if (err.name === 'NotSupportedError') {
                setError("Camera not supported. Please use a modern browser.")
            } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
                setError("Camera is busy or in use by another app. Close other apps using the camera and try again.")
            } else if (err.name === 'OverconstrainedError') {
                setError("The requested camera is not available on this device. Try another camera.")
            } else if (err.message && err.message.includes('Permission denied')) {
                setError("Camera permission denied. Please allow camera access and try again.")
            } else {
                setError(`Camera error: ${err.message || "Unknown error"}`)
            }
        }
    }

    // Set dialog as rendered when it opens
    useEffect(() => {
        const timer = setTimeout(() => {
            setDialogRendered(open)
        }, 0)
        return () => clearTimeout(timer)
    }, [open])

    useEffect(() => {
        if (open && !scanning && dialogRendered) {
            // Use a more robust approach with multiple attempts
            let attempts = 0
            const maxAttempts = 10

            const tryStartScanning = () => {
                attempts++
                console.log(`Attempt ${attempts} to start scanning...`)

                // Check if ref element exists
                if (readerRef.current) {
                    console.log("Reader ref found, starting scanner...")
                    startScanning()
                } else if (attempts < maxAttempts) {
                    console.log(`Reader ref not found, retrying in 100ms... (attempt ${attempts}/${maxAttempts})`)
                    setTimeout(tryStartScanning, 100)
                } else {
                    console.error("Reader element not found after all attempts")
                    setError("Scanner element not found. Please try again.")
                }
            }

            // Start trying after a short delay
            const timer = setTimeout(tryStartScanning, 50)

            return () => {
                clearTimeout(timer)
                stopScanning()
            }
        }

        return () => {
            stopScanning()
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, dialogRendered])

    const handleClose = async () => {
        await stopScanning()
        onClose()
    }

    const handleManualSubmit = () => {
        if (manualInput.trim()) {
            onScan(manualInput.trim())
            onClose()
        }
    }

    return (
        <Dialog open={open} onOpenChange={handleClose}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Camera className="h-5 w-5" />
                        {title}
                    </DialogTitle>
                </DialogHeader>

                <div className="space-y-4">
                    {/* Always mounted: html5-qrcode needs this element to be in the
                        DOM, and unmounting it broke the retry buttons below */}
                    <div
                        id={readerId.current}
                        ref={readerRef}
                        className={error ? "hidden" : "w-full rounded-lg overflow-hidden"}
                    />

                    {error ? (
                        <div className="text-center p-6">
                            <div className="text-destructive mb-4">
                                <p className="font-medium">{error}</p>
                            </div>
                            <div className="space-y-2">
                                <Button
                                    onClick={() => {
                                        setError(null)
                                        startScanning()
                                    }}
                                    className="w-full"
                                >
                                    <Camera className="h-4 w-4 mr-2" />
                                    Try Camera Again
                                </Button>
                                <Button
                                    onClick={() => setShowManual(true)}
                                    variant="outline"
                                    className="w-full"
                                >
                                    <Keyboard className="h-4 w-4 mr-2" />
                                    Enter Manually
                                </Button>
                                <Button
                                    onClick={handleClose}
                                    variant="outline"
                                    className="w-full"
                                >
                                    <X className="h-4 w-4 mr-2" />
                                    Cancel
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <>
                            {scanning ? (
                                <div className="text-center space-y-2">
                                    <p className="text-sm text-muted-foreground">
                                        Position QR code or barcode in frame
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        Scanning automatically...
                                    </p>
                                </div>
                            ) : showManual ? (
                                <div className="space-y-4">
                                    <div>
                                        <label className="text-sm font-medium">Enter Membership ID</label>
                                        <Input
                                            value={manualInput}
                                            onChange={(e) => setManualInput(e.target.value)}
                                            placeholder="e.g., M-000123"
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter") {
                                                    handleManualSubmit()
                                                }
                                            }}
                                            autoFocus
                                        />
                                    </div>
                                    <div className="flex gap-2">
                                        <Button
                                            onClick={handleManualSubmit}
                                            className="flex-1"
                                            disabled={!manualInput.trim()}
                                        >
                                            <Keyboard className="h-4 w-4 mr-2" />
                                            Submit
                                        </Button>
                                        <Button
                                            onClick={() => setShowManual(false)}
                                            variant="outline"
                                            className="flex-1"
                                        >
                                            Back to Camera
                                        </Button>
                                    </div>
                                </div>
                            ) : (
                                <div className="text-center p-6">
                                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
                                    <p className="text-sm text-muted-foreground">Starting camera...</p>
                                    <div className="space-y-2 mt-4">
                                        <Button
                                            onClick={() => setShowManual(true)}
                                            variant="outline"
                                            className="w-full"
                                        >
                                            <Keyboard className="h-4 w-4 mr-2" />
                                            Enter Manually Instead
                                        </Button>
                                        <Button
                                            onClick={() => {
                                                console.log("Testing camera access...")
                                                navigator.mediaDevices.getUserMedia({ video: true })
                                                    .then(stream => {
                                                        console.log("Camera access successful:", stream)
                                                        stream.getTracks().forEach(track => track.stop())
                                                        setError(null)
                                                        startScanning()
                                                    })
                                                    .catch(err => {
                                                        console.error("Camera test failed:", err)
                                                        setError(`Camera test failed: ${err.message}`)
                                                    })
                                            }}
                                            variant="outline"
                                            className="w-full"
                                        >
                                            <Camera className="h-4 w-4 mr-2" />
                                            Test Camera Access
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </>
                    )}

                    {!error && (
                        <Button
                            onClick={handleClose}
                            variant="outline"
                            className="w-full"
                        >
                            <X className="h-4 w-4 mr-2" />
                            Cancel
                        </Button>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    )
}
