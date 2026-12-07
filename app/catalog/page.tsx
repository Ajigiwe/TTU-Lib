"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

export default function CatalogPage() {
  const router = useRouter()
  useEffect(() => {
    router.replace("/student")
  }, [router])
  return null
}
