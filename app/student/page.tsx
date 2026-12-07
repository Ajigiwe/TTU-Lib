"use client"

import { ProtectedRoute } from "@/components/protected-route"
import { StudentPortal } from "@/components/student-portal"

export default function StudentPage() {
  return (
    <ProtectedRoute allowStudent={true}>
      <StudentPortal />
    </ProtectedRoute>
  )
}
