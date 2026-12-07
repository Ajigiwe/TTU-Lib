"use client"

import type React from "react"

import { createContext, useContext, useEffect, useState } from "react"
import type { StudentRegistrationInput, User } from "@/lib/auth"
import { authManager } from "@/lib/auth"

interface AuthContextType {
  user: User | null
  isAuthenticated: boolean
  isAdmin: boolean
  isSuperAdmin: boolean
  isStudent: boolean
  isStaff: boolean
  login: (username: string, password: string) => Promise<{ success: boolean; message: string }>
  activateStudent: (identifier: string, password: string) => Promise<{ success: boolean; message: string }>
  registerStudent: (
    input: StudentRegistrationInput,
  ) => Promise<{ success: boolean; pendingApproval?: boolean; message: string }>
  logout: () => void
  loading: boolean
  needsSetup: boolean
  completeSetup: (password: string) => Promise<{ success: boolean; message: string }>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [needsSetup, setNeedsSetup] = useState(false)

  useEffect(() => {
    let active = true
    ;(async () => {
      authManager.initializeDefaultUsers()
      try {
        await authManager.syncFromCloud()
      } catch (err) {
        console.warn("Cloud auth sync skipped:", err)
      }
      if (!active) return
      const currentUser = authManager.getCurrentUser()
      setUser(currentUser)
      setNeedsSetup(authManager.needsFirstRunSetup())
      setLoading(false)
    })()
    return () => {
      active = false
    }
  }, [])

  const completeSetup = async (password: string) => {
    try {
      const superAdmin = await authManager.completeFirstRunSetup(password)
      const result = await authManager.login({ username: superAdmin.username, password })
      setNeedsSetup(authManager.needsFirstRunSetup())
      if (result.success && result.user) {
        setUser(result.user)
      }
      return { success: result.success, message: result.message }
    } catch (err: any) {
      return { success: false, message: err?.message || "Failed to set password" }
    }
  }

  const login = async (username: string, password: string) => {
    const result = await authManager.login({ username, password })
    if (result.success && result.user) {
      setUser(result.user)
    }
    return { success: result.success, message: result.message }
  }

  const activateStudent = async (identifier: string, password: string) => {
    const result = await authManager.activateStudentAccount(identifier, password)
    if (result.success && result.user) {
      setUser(result.user)
    }
    return { success: result.success, message: result.message }
  }

  const registerStudent = async (input: StudentRegistrationInput) => {
    const result = await authManager.registerStudentAccount(input)
    if (result.success && result.user) {
      setUser(result.user)
    }
    return {
      success: result.success,
      pendingApproval: result.pendingApproval,
      message: result.message,
    }
  }

  const logout = () => {
    authManager.logout()
    setUser(null)
  }

  const value: AuthContextType = {
    user,
    isAuthenticated: !!user,
    isAdmin: user?.role === "admin" || user?.role === "superadmin" || false,
    isSuperAdmin: user?.role === "superadmin" || false,
    isStudent: user?.role === "student" || false,
    isStaff: !!user && user.role !== "student",
    login,
    activateStudent,
    registerStudent,
    logout,
    loading,
    needsSetup,
    completeSetup,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}
