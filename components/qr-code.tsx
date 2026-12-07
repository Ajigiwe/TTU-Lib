"use client"

import { QRCodeSVG } from "qrcode.react"

interface QRCodeProps {
  value: string
  size?: number
}

// Real QR Code generator using qrcode.react library
// Generates proper, scannable QR codes that are unique for each value
export function QRCode({ value, size = 200 }: QRCodeProps) {
  return (
    <QRCodeSVG
      value={value}
      size={size}
      level="H" // High error correction level
      includeMargin={true}
      bgColor="#ffffff"
      fgColor="#000000"
    />
  )
}

