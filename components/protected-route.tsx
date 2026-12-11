"use client"

import type React from "react"

import { useAuth } from "./auth-provider"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { parseStudentIndexInfo } from "@/lib/utils/library-utils"
import { ProgrammeInput } from "@/components/programme-input"
import { Lock, Home, Eye, EyeOff } from "lucide-react"
import { SchoolLogoLoader } from "./school-logo-loader"
import Link from "next/link"
import Image from "next/image"
import { useState } from "react"

interface ProtectedRouteProps {
  children: React.ReactNode
  requireAdmin?: boolean
  requireSuperAdmin?: boolean
  allowStudent?: boolean
  defaultAuthMode?: "login" | "activate"
}

export function ProtectedRoute({
  children,
  requireAdmin = false,
  requireSuperAdmin = false,
  allowStudent = false,
  defaultAuthMode = "login",
}: ProtectedRouteProps) {
  const { isAuthenticated, isAdmin, isSuperAdmin, isStudent, login, activateStudent, registerStudent, logout, loading, needsSetup, completeSetup } = useAuth()
  const [loginForm, setLoginForm] = useState({ username: "", password: "" })
  const [loginError, setLoginError] = useState("")
  const [isLoggingIn, setIsLoggingIn] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [authMode, setAuthMode] = useState<"login" | "activate">(defaultAuthMode)
  const [studentSubMode, setStudentSubMode] = useState<"register" | "activate">("register")
  const [activateForm, setActivateForm] = useState({ identifier: "", password: "", confirm: "" })
  const [registerForm, setRegisterForm] = useState({
    firstName: "",
    lastName: "",
    studentIndexNumber: "",
    programme: "",
    yearStarted: "",
    currentYear: "",
    phone: "",
    password: "",
    confirm: "",
  })
  const [activateError, setActivateError] = useState("")
  const [isActivating, setIsActivating] = useState(false)
  const [setupForm, setSetupForm] = useState({ password: "", confirm: "" })
  const [setupError, setSetupError] = useState("")
  const [isSettingUp, setIsSettingUp] = useState(false)

  if (loading) {
    return <SchoolLogoLoader />
  }

  if (!isAuthenticated) {
    const handleSetup = async (e: React.FormEvent) => {
      e.preventDefault()
      setSetupError("")

      if (setupForm.password.length < 6) {
        setSetupError("Password must be at least 6 characters long")
        return
      }
      if (setupForm.password !== setupForm.confirm) {
        setSetupError("Passwords do not match")
        return
      }

      setIsSettingUp(true)
      const result = await completeSetup(setupForm.password)
      if (!result.success) {
        setSetupError(result.message)
      }
      setIsSettingUp(false)
    }

    // No credentials ship with the app, so the first launch sets the administrator password
    if (needsSetup) {
      return (
        <div className="min-h-screen bg-background flex items-center justify-center p-4">
          <Card className="w-full max-w-md">
            <CardHeader className="text-center">
              <div className="flex items-center justify-center gap-2 mb-2">
                <Image src="/icon.png" alt="TTU Library" width={32} height={32} className="h-8 w-8 rounded" />
                <div>
                  <CardTitle className="text-2xl">TTU Library</CardTitle>
                  <CardDescription>Library Management System</CardDescription>
                </div>
              </div>
              <div className="flex items-center justify-center gap-2 mt-4">
                <Lock className="h-5 w-5 text-muted-foreground" />
                <CardTitle className="text-lg">Create Administrator Password</CardTitle>
              </div>
              <CardDescription>
                This app has no default password. Choose a password for the <strong>superadmin</strong> account to finish
                setting it up.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSetup} className="space-y-4">
                {setupError && (
                  <Alert variant="destructive">
                    <AlertDescription>{setupError}</AlertDescription>
                  </Alert>
                )}

                <div className="space-y-2">
                  <Label htmlFor="setup-password">New password</Label>
                  <Input
                    id="setup-password"
                    type="password"
                    value={setupForm.password}
                    onChange={(e) => setSetupForm({ ...setupForm, password: e.target.value })}
                    placeholder="At least 6 characters"
                    required
                    autoFocus
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="setup-confirm">Confirm password</Label>
                  <Input
                    id="setup-confirm"
                    type="password"
                    value={setupForm.confirm}
                    onChange={(e) => setSetupForm({ ...setupForm, confirm: e.target.value })}
                    placeholder="Repeat the password"
                    required
                  />
                </div>

                <Button type="submit" className="w-full" disabled={isSettingUp}>
                  {isSettingUp ? "Saving..." : "Save Password & Sign In"}
                </Button>
              </form>
              <p className="mt-4 text-center text-xs text-muted-foreground">
                Built by Emmanuel Ajigiwe Atio
              </p>
            </CardContent>
          </Card>
        </div>
      )
    }

    const handleLogin = async (e: React.FormEvent) => {
      e.preventDefault()
      setIsLoggingIn(true)
      setLoginError("")

      const result = await login(loginForm.username, loginForm.password)
      if (!result.success) {
        setLoginError(result.message)
      }
      setIsLoggingIn(false)
    }

    const handleActivate = async (e: React.FormEvent) => {
      e.preventDefault()
      setActivateError("")
      if (activateForm.password.length < 6) {
        setActivateError("Password must be at least 6 characters long")
        return
      }
      if (activateForm.password !== activateForm.confirm) {
        setActivateError("Passwords do not match")
        return
      }
      setIsActivating(true)
      const result = await activateStudent(activateForm.identifier, activateForm.password)
      if (!result.success) {
        setActivateError(result.message)
      }
      setIsActivating(false)
    }

    const handleStudentRegister = async (e: React.FormEvent) => {
      e.preventDefault()
      setActivateError("")
      if (registerForm.password.length < 6) {
        setActivateError("Password must be at least 6 characters long")
        return
      }
      if (registerForm.password !== registerForm.confirm) {
        setActivateError("Passwords do not match")
        return
      }
      setIsActivating(true)
      const yearStartedNum = registerForm.yearStarted.trim()
        ? Number.parseInt(registerForm.yearStarted, 10)
        : undefined
      const currentYearNum = registerForm.currentYear.trim()
        ? Number.parseInt(registerForm.currentYear, 10)
        : undefined
      const result = await registerStudent({
        firstName: registerForm.firstName,
        lastName: registerForm.lastName,
        studentIndexNumber: registerForm.studentIndexNumber,
        programme: registerForm.programme,
        yearStarted: Number.isFinite(yearStartedNum) ? yearStartedNum : undefined,
        currentYear: Number.isFinite(currentYearNum) ? currentYearNum : undefined,
        phone: registerForm.phone,
        password: registerForm.password,
      })
      if (!result.success) {
        setActivateError(result.message)
      }
      setIsActivating(false)
    }

    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="flex items-center justify-center gap-2 mb-2">
              <Image src="/icon.png" alt="TTU Library" width={32} height={32} className="h-8 w-8 rounded" />
              <div>
                <CardTitle className="text-2xl">TTU Library</CardTitle>
                <CardDescription>Library Management System</CardDescription>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1 p-1 bg-muted rounded-lg mt-4">
              <Button
                type="button"
                size="sm"
                variant={authMode === "login" ? "default" : "ghost"}
                onClick={() => {
                  setAuthMode("login")
                  setLoginError("")
                }}
              >
                Sign In
              </Button>
              <Button
                type="button"
                size="sm"
                variant={authMode === "activate" ? "default" : "ghost"}
                onClick={() => {
                  setAuthMode("activate")
                  setActivateError("")
                }}
              >
                Student Sign Up
              </Button>
            </div>
            <CardDescription className="pt-2">
              {authMode === "login"
                ? "Enter your credentials to access the system"
                : studentSubMode === "register"
                  ? "Register for a student library account"
                  : "Already registered at the desk? Activate your account with your ID"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {authMode === "login" ? (
              <form onSubmit={handleLogin} className="space-y-4">
                {loginError && (
                  <Alert variant="destructive">
                    <AlertDescription>{loginError}</AlertDescription>
                  </Alert>
                )}

                <div className="space-y-2">
                  <Label htmlFor="username">Username or Membership ID</Label>
                  <Input
                    id="username"
                    type="text"
                    value={loginForm.username}
                    onChange={(e) => setLoginForm({ ...loginForm, username: e.target.value })}
                    placeholder="Enter username, index number, or ID"
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={loginForm.password}
                      onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                      placeholder="Enter password"
                      required
                      className="pr-10"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4 text-muted-foreground" />
                      ) : (
                        <Eye className="h-4 w-4 text-muted-foreground" />
                      )}
                      <span className="sr-only">
                        {showPassword ? "Hide password" : "Show password"}
                      </span>
                    </Button>
                  </div>
                </div>

                <Button type="submit" className="w-full" disabled={isLoggingIn}>
                  {isLoggingIn ? "Signing in..." : "Sign In"}
                </Button>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="flex justify-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setStudentSubMode("register")
                      setActivateError("")
                    }}
                    className={`px-2.5 py-1 rounded-md border ${
                      studentSubMode === "register"
                        ? "bg-primary/10 border-primary text-primary font-medium"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    New Student
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStudentSubMode("activate")
                      setActivateError("")
                    }}
                    className={`px-2.5 py-1 rounded-md border ${
                      studentSubMode === "activate"
                        ? "bg-primary/10 border-primary text-primary font-medium"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Already registered at desk?
                  </button>
                </div>

                {studentSubMode === "register" ? (
                  <form onSubmit={handleStudentRegister} className="space-y-3">
                    {activateError && (
                      <Alert variant="destructive">
                        <AlertDescription>{activateError}</AlertDescription>
                      </Alert>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-first">First Name</Label>
                        <Input
                          id="reg-first"
                          value={registerForm.firstName}
                          onChange={(e) => setRegisterForm({ ...registerForm, firstName: e.target.value })}
                          placeholder="First name"
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-last">Last Name</Label>
                        <Input
                          id="reg-last"
                          value={registerForm.lastName}
                          onChange={(e) => setRegisterForm({ ...registerForm, lastName: e.target.value })}
                          placeholder="Last name"
                          required
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-index">Index Number</Label>
                        <Input
                          id="reg-index"
                          value={registerForm.studentIndexNumber}
                          onChange={(e) => {
                            const val = e.target.value
                            const info = parseStudentIndexInfo(val)
                            setRegisterForm((prev) => ({
                              ...prev,
                              studentIndexNumber: val,
                              programme: prev.programme.trim()
                                ? prev.programme
                                : info?.programme || "",
                              yearStarted: prev.yearStarted.trim()
                                ? prev.yearStarted
                                : info?.yearStarted
                                  ? String(info.yearStarted)
                                  : "",
                              currentYear: prev.currentYear.trim()
                                ? prev.currentYear
                                : info?.currentYear
                                  ? String(info.currentYear)
                                  : "",
                            }))
                          }}
                          placeholder="e.g. BC/ICT/22/030"
                          className="font-mono"
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-phone">Contact</Label>
                        <Input
                          id="reg-phone"
                          value={registerForm.phone}
                          onChange={(e) => setRegisterForm({ ...registerForm, phone: e.target.value })}
                          placeholder="024-000-0000"
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="reg-programme">Programme</Label>
                      <ProgrammeInput
                        id="reg-programme"
                        value={registerForm.programme}
                        onChange={(val) => setRegisterForm({ ...registerForm, programme: val })}
                        required
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-year-started">Year Started</Label>
                        <Input
                          id="reg-year-started"
                          type="number"
                          min={2000}
                          max={2100}
                          value={registerForm.yearStarted}
                          onChange={(e) => setRegisterForm({ ...registerForm, yearStarted: e.target.value })}
                          placeholder="e.g. 2024"
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-current-year">Current Year</Label>
                        <Select
                          value={registerForm.currentYear || undefined}
                          onValueChange={(v) => setRegisterForm({ ...registerForm, currentYear: v })}
                        >
                          <SelectTrigger id="reg-current-year">
                            <SelectValue placeholder="Year" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1">Year 1</SelectItem>
                            <SelectItem value="2">Year 2</SelectItem>
                            <SelectItem value="3">Year 3</SelectItem>
                            <SelectItem value="4">Year 4</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-password">Password</Label>
                        <Input
                          id="reg-password"
                          type="password"
                          value={registerForm.password}
                          onChange={(e) => setRegisterForm({ ...registerForm, password: e.target.value })}
                          placeholder="Min 6 chars"
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-confirm">Confirm</Label>
                        <Input
                          id="reg-confirm"
                          type="password"
                          value={registerForm.confirm}
                          onChange={(e) => setRegisterForm({ ...registerForm, confirm: e.target.value })}
                          placeholder="Repeat"
                          required
                        />
                      </div>
                    </div>

                    <Button type="submit" className="w-full" disabled={isActivating}>
                      {isActivating ? "Registering..." : "Register & Sign In"}
                    </Button>
                  </form>
                ) : (
                  <form onSubmit={handleActivate} className="space-y-4">
                    {activateError && (
                      <Alert variant="destructive">
                        <AlertDescription>{activateError}</AlertDescription>
                      </Alert>
                    )}

                    <div className="space-y-2">
                      <Label htmlFor="student-identifier">Membership ID or Index Number</Label>
                      <Input
                        id="student-identifier"
                        type="text"
                        value={activateForm.identifier}
                        onChange={(e) => setActivateForm({ ...activateForm, identifier: e.target.value })}
                        placeholder="e.g. 001-26 or PD/IT/24/001"
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="activate-password">Create Password</Label>
                      <Input
                        id="activate-password"
                        type="password"
                        value={activateForm.password}
                        onChange={(e) => setActivateForm({ ...activateForm, password: e.target.value })}
                        placeholder="At least 6 characters"
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="activate-confirm">Confirm Password</Label>
                      <Input
                        id="activate-confirm"
                        type="password"
                        value={activateForm.confirm}
                        onChange={(e) => setActivateForm({ ...activateForm, confirm: e.target.value })}
                        placeholder="Repeat password"
                        required
                      />
                    </div>

                    <Button type="submit" className="w-full" disabled={isActivating}>
                      {isActivating ? "Activating..." : "Activate & Sign In"}
                    </Button>
                  </form>
                )}
              </div>
            )}
            <p className="mt-4 text-center text-xs text-muted-foreground">
              Built by Emmanuel Ajigiwe Atio
            </p>
            <p className="mt-2 text-center text-xs">
              <Link href="/download" className="text-primary underline underline-offset-2">
                Install Web App or Android APK
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!allowStudent && isStudent) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <CardTitle className="text-xl text-destructive">Staff Access Required</CardTitle>
            <CardDescription>Student accounts cannot access library staff pages</CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center gap-2">
            <Button variant="outline" onClick={() => window.history.back()}>
              Go Back
            </Button>
            <Button variant="destructive" onClick={logout}>
              Sign Out
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (requireAdmin && !isAdmin) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <CardTitle className="text-xl text-destructive">Access Denied</CardTitle>
            <CardDescription>You don't have permission to access this page</CardDescription>
          </CardHeader>
          <CardContent className="text-center">
            <p className="text-sm text-muted-foreground mb-4">This page requires administrator privileges.</p>
            <Button variant="outline" onClick={() => window.history.back()}>
              Go Back
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (requireSuperAdmin && !isSuperAdmin) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <CardTitle className="text-xl text-destructive">Access Denied</CardTitle>
            <CardDescription>This page is restricted to the super administrator</CardDescription>
          </CardHeader>
          <CardContent className="text-center">
            <p className="text-sm text-muted-foreground mb-4">
              Only the super administrator can monitor connected devices.
            </p>
            <Button variant="outline" onClick={() => window.history.back()}>
              Go Back
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <>
      {children}
      {/* Global brand top bar */}
      <div className="fixed top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-primary to-accent z-40" />
    </>
  )
}
