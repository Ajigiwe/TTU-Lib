"use client"

import Image from "next/image"

interface SchoolLogoLoaderProps {
  label?: string
}

/** Full-screen loading indicator featuring the TTU school logo. */
export function SchoolLogoLoader({ label = "Loading..." }: SchoolLogoLoaderProps) {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="relative flex items-center justify-center">
          <div className="absolute h-20 w-20 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
          <Image
            src="/icon.jpeg"
            alt="TTU Library"
            width={56}
            height={56}
            priority
            className="h-14 w-14 rounded-xl object-contain animate-pulse"
          />
        </div>
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
      </div>
    </div>
  )
}
