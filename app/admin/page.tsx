"use client"

import type React from "react"

import { useState, useEffect, useRef } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Settings, Users, Plus, Edit, Trash2, ArrowLeft, Shield, UserCheck, BookOpen } from "lucide-react"
import { db } from "@/lib/database"
import { idbWriteArray } from "@/lib/idb"
import { authManager } from "@/lib/auth"
import { ProgrammeInput } from "@/components/programme-input"
import type { User } from "@/lib/auth"
import { useAuth } from "@/components/auth-provider"
import { ProtectedRoute } from "@/components/protected-route"
import { StaffPageHeader } from "@/components/staff-page-header"
import Link from "next/link"
import Image from "next/image"

function AdminPanelContent() {
  const { user: currentUser } = useAuth()
  const [users, setUsers] = useState<User[]>([])
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [isPasswordDialogOpen, setIsPasswordDialogOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<User | null>(null)
  const [passwordUser, setPasswordUser] = useState<User | null>(null)
  const [passwordForm, setPasswordForm] = useState({ password: "", confirm: "" })
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null)

  // Form state
  const [formData, setFormData] = useState({
    username: "",
    email: "",
    firstName: "",
    lastName: "",
    role: "librarian" as "admin" | "librarian" | "student",
    gender: "Unspecified" as "Male" | "Female" | "Other" | "Unspecified",
    isActive: true,
    staffId: "",
    programme: "",
  })

  useEffect(() => {
    loadUsers()
  }, [])

  const loadUsers = () => {
    const allUsers = authManager.getAllUsers()
    setUsers(allUsers)
  }


  const resetForm = () => {
    setFormData({
      username: "",
      email: "",
      firstName: "",
      lastName: "",
      role: "librarian",
      gender: "Unspecified",
      isActive: true,
      staffId: "",
      programme: "",
    })
  }

  const showMessage = (type: "success" | "error", text: string) => {
    setMessage({ type, text })
    setTimeout(() => setMessage(null), 5000)
  }

  const openPasswordDialog = (user: User) => {
    setPasswordUser(user)
    setPasswordForm({ password: "", confirm: "" })
    setIsPasswordDialogOpen(true)
  }

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!passwordUser) return
    const { password, confirm } = passwordForm
    if (!password || password.length < 6) {
      showMessage("error", "Password must be at least 6 characters")
      return
    }
    if (password !== confirm) {
      showMessage("error", "Passwords do not match")
      return
    }
    try {
      await authManager.setPassword(passwordUser.id, password)
      setIsPasswordDialogOpen(false)
      setPasswordUser(null)
      setPasswordForm({ password: "", confirm: "" })
      showMessage("success", "Password updated successfully")
    } catch (err: any) {
      showMessage("error", err?.message || "Failed to set password")
    }
  }

  const handleClearPassword = () => {
    if (!passwordUser) return
    if (!confirm("Remove this user's password? They will not be able to sign in until a new password is set."))
      return
    try {
      authManager.clearPassword(passwordUser.id)
      setIsPasswordDialogOpen(false)
      setPasswordUser(null)
      setPasswordForm({ password: "", confirm: "" })
      showMessage("success", "Password removed. This user cannot sign in until a new password is set.")
    } catch (err: any) {
      showMessage("error", err?.message || "Failed to clear password")
    }
  }


  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault()

    // Check if username already exists
    const existingUser = users.find((u) => u.username === formData.username)
    if (existingUser) {
      showMessage("error", "Username already exists")
      return
    }

    // Validate Staff ID (staff) or Membership ID (student)
    if (!formData.staffId || !formData.staffId.trim()) {
      showMessage("error", formData.role === "student" ? "Membership ID is required" : "Staff ID is required")
      return
    }
    const existingStaff = users.find((u: any) => (u as any).staffId === formData.staffId)
    if (existingStaff) {
      showMessage("error", formData.role === "student" ? "Membership ID already exists" : "Staff ID already exists")
      return
    }

    try {
      authManager.addUser({
        username: formData.username,
        email: formData.email,
        firstName: formData.firstName,
        lastName: formData.lastName,
        role: formData.role,
        isActive: formData.isActive,
        gender: formData.gender,
        staffId: formData.staffId,
        ...(formData.role === "student"
          ? {
              membershipId: formData.staffId.trim(),
              ...(formData.programme.trim() ? { programme: formData.programme.trim() } : {}),
            }
          : {}),
      } as any)
      loadUsers()
      setIsAddDialogOpen(false)
      resetForm()
      showMessage("success", "User added successfully")
    } catch (error: any) {
      showMessage("error", error?.message || "Failed to add user")
    }
  }

  const handleEditUser = (e: React.FormEvent) => {
    e.preventDefault()

    if (!editingUser) return

    // Check if username already exists (excluding current user)
    const existingUser = users.find((u) => u.username === formData.username && u.id !== editingUser.id)
    if (existingUser) {
      showMessage("error", "Username already exists")
      return
    }

    try {
      authManager.updateUser(editingUser.id, {
        username: formData.username,
        email: formData.email,
        firstName: formData.firstName,
        lastName: formData.lastName,
        role: formData.role,
        isActive: formData.isActive,
        gender: formData.gender,
        ...(formData.role === "student" ? { programme: formData.programme.trim() } : {}),
      } as any)
      loadUsers()
      setIsEditDialogOpen(false)
      setEditingUser(null)
      resetForm()
      showMessage("success", "User updated successfully")
    } catch (error: any) {
      showMessage("error", error?.message || "Failed to update user")
    }
  }

  const handleDeleteUser = (userId: string) => {
    if (userId === currentUser?.id) {
      showMessage("error", "Cannot delete your own account")
      return
    }

    const target = authManager.getUserById(userId)
    if (target?.role === "superadmin") {
      showMessage("error", "The super admin account cannot be deleted")
      return
    }

    if (confirm("Are you sure you want to delete this user?")) {
      try {
        authManager.deleteUser(userId)
        loadUsers()
        showMessage("success", "User deleted successfully")
      } catch (error) {
        showMessage("error", "Failed to delete user")
      }
    }
  }

  const toggleUserStatus = (userId: string) => {
    if (userId === currentUser?.id) {
      showMessage("error", "Cannot deactivate your own account")
      return
    }

    const user = authManager.getUserById(userId)
    if (!user) return
    if (user.role === "superadmin") {
      showMessage("error", "The super admin account cannot be deactivated")
      return
    }

    try {
      authManager.updateUser(userId, { isActive: !user.isActive })
      loadUsers()
      showMessage("success", `User ${user.isActive ? "deactivated" : "activated"} successfully`)
    } catch (error) {
      showMessage("error", "Failed to update user status")
    }
  }

  const openEditDialog = (user: User) => {
    setEditingUser(user)
    setFormData({
      username: user.username,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: (user.role === "superadmin" ? "admin" : user.role) as "admin" | "librarian" | "student",
      isActive: user.isActive,
      gender: ((user as any).gender as any) || "Unspecified",
      staffId: (user as any).staffId || "",
      programme: (user as any).programme || "",
    })
    setIsEditDialogOpen(true)
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString()
  }

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      <StaffPageHeader
        title="Admin Panel"
        subtitle="System administration and user management"
        actions={
          <div className="flex items-center gap-2">
            <Badge variant="secondary">
              <Shield className="h-3 w-3 mr-1" />
              {currentUser?.role}
            </Badge>
            <span className="text-sm text-muted-foreground hidden sm:inline">
              {currentUser?.firstName} {currentUser?.lastName}
            </span>
          </div>
        }
      />

      <div className="container mx-auto px-4 py-6">
        {message && (
          <Alert variant={message.type === "error" ? "destructive" : "default"} className="mb-6">
            <AlertDescription>{message.text}</AlertDescription>
          </Alert>
        )}

        {/* User Management */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  User Management
                </CardTitle>
                <CardDescription>Manage system users and their permissions</CardDescription>
              </div>
              <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
                <DialogTrigger asChild>
                  <Button>
                    <Plus className="h-4 w-4 mr-2" />
                    Add User
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Add New User</DialogTitle>
                    <DialogDescription>Create a new user account for the library system.</DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleAddUser} className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="firstName">First Name</Label>
                        <Input
                          id="firstName"
                          value={formData.firstName}
                          onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="lastName">Last Name</Label>
                        <Input
                          id="lastName"
                          value={formData.lastName}
                          onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                          required
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="username">Username</Label>
                        <Input
                          id="username"
                          value={formData.username}
                          onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="email">Email</Label>
                        <Input
                          id="email"
                          type="email"
                          value={formData.email}
                          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="staffId">
                        {formData.role === "student" ? "Membership ID" : "Staff ID"}
                      </Label>
                      <Input
                        id="staffId"
                        value={formData.staffId}
                        onChange={(e) => setFormData({ ...formData, staffId: e.target.value })}
                        placeholder={formData.role === "student" ? "e.g., 001-26" : "e.g., STAFF-001"}
                        required
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="gender">Gender</Label>
                        <Select
                          value={formData.gender}
                          onValueChange={(value: "Male" | "Female" | "Other" | "Unspecified") =>
                            setFormData({ ...formData, gender: value })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select gender" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Unspecified">Unspecified</SelectItem>
                            <SelectItem value="Male">Male</SelectItem>
                            <SelectItem value="Female">Female</SelectItem>
                            <SelectItem value="Other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="role">Role</Label>
                        <Select
                          value={formData.role}
                          onValueChange={(value: "admin" | "librarian" | "student") => setFormData({ ...formData, role: value })}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select role" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="librarian">Librarian</SelectItem>
                            <SelectItem value="admin">Administrator</SelectItem>
                            <SelectItem value="student">Student</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {formData.role === "student" && (
                      <div className="space-y-2">
                        <Label htmlFor="add-programme">Programme</Label>
                        <ProgrammeInput
                          id="add-programme"
                          value={formData.programme}
                          onChange={(value) => setFormData({ ...formData, programme: value })}
                          placeholder="Type to search TTU programme..."
                        />
                      </div>
                    )}

                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="outline" onClick={() => setIsAddDialogOpen(false)}>
                        Cancel
                      </Button>
                      <Button type="submit">Add User</Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>

              {/* Set Password Dialog */}
              <Dialog open={isPasswordDialogOpen} onOpenChange={setIsPasswordDialogOpen}>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Set Password</DialogTitle>
                    <DialogDescription>
                      {passwordUser ? `Update password for ${passwordUser.firstName} ${passwordUser.lastName}` : ""}
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleSetPassword} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="new-password">New Password</Label>
                      <Input
                        id="new-password"
                        type="password"
                        value={passwordForm.password}
                        onChange={(e) => setPasswordForm((f) => ({ ...f, password: e.target.value }))}
                        placeholder="At least 6 characters"
                        required
                        minLength={6}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="confirm-password">Confirm Password</Label>
                      <Input
                        id="confirm-password"
                        type="password"
                        value={passwordForm.confirm}
                        onChange={(e) => setPasswordForm((f) => ({ ...f, confirm: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="flex justify-between">
                      <Button type="button" variant="outline" onClick={handleClearPassword} disabled={!passwordUser}>
                        Remove Password
                      </Button>
                      <div className="flex gap-2">
                        <Button type="button" variant="outline" onClick={() => setIsPasswordDialogOpen(false)}>
                          Cancel
                        </Button>
                        <Button type="submit">Save Password</Button>
                      </div>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Username</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Staff ID</TableHead>
                  <TableHead>Gender</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead>Last Login</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>
                      <div>
                        <p className="font-medium">
                          {user.firstName} {user.lastName}
                        </p>
                        <p className="text-sm text-muted-foreground">{user.email}</p>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-sm">{user.username}</TableCell>
                    <TableCell>
                      <Badge variant={user.role === "admin" || user.role === "superadmin" ? "default" : "secondary"}>{user.role}</Badge>
                    </TableCell>
                    <TableCell className="font-mono text-sm">{(user as any).staffId || "-"}</TableCell>
                    <TableCell>{((user as any).gender as any) || "Unspecified"}</TableCell>
                    <TableCell>
                      <Badge variant={user.isActive ? "default" : "destructive"}>
                        {user.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">{formatDate(user.createdDate)}</TableCell>
                    <TableCell className="text-sm">{user.lastLogin ? formatDate(user.lastLogin) : "Never"}</TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => openPasswordDialog(user)}>
                          Set Password
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => openEditDialog(user)} disabled={user.role === "superadmin"}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => toggleUserStatus(user.id)}
                          disabled={user.id === currentUser?.id || user.role === "superadmin"}
                          className={user.isActive ? "text-orange-600" : "text-primary"}
                        >
                          <UserCheck className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDeleteUser(user.id)}
                          disabled={user.id === currentUser?.id || user.role === "superadmin"}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>


        {/* Edit User Dialog */}
        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit User</DialogTitle>
              <DialogDescription>Update user account details.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleEditUser} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="edit-firstName">First Name</Label>
                  <Input
                    id="edit-firstName"
                    value={formData.firstName}
                    onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-lastName">Last Name</Label>
                  <Input
                    id="edit-lastName"
                    value={formData.lastName}
                    onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="edit-username">Username</Label>
                  <Input
                    id="edit-username"
                    value={formData.username}
                    onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-email">Email</Label>
                  <Input
                    id="edit-email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-staffId">Staff ID</Label>
                <Input id="edit-staffId" value={formData.staffId} readOnly disabled />
                <p className="text-xs text-muted-foreground">Staff ID is set at creation time and cannot be changed.</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="edit-gender">Gender</Label>
                  <Select
                    value={formData.gender}
                    onValueChange={(value: "Male" | "Female" | "Other" | "Unspecified") =>
                      setFormData({ ...formData, gender: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select gender" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Unspecified">Unspecified</SelectItem>
                      <SelectItem value="Male">Male</SelectItem>
                      <SelectItem value="Female">Female</SelectItem>
                      <SelectItem value="Other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-role">Role</Label>
                  <Select
                    value={formData.role}
                    onValueChange={(value: "admin" | "librarian" | "student") => setFormData({ ...formData, role: value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select role" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="librarian">Librarian</SelectItem>
                      <SelectItem value="admin">Administrator</SelectItem>
                      <SelectItem value="student">Student</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {formData.role === "student" && (
                <div className="space-y-2">
                  <Label htmlFor="edit-programme">Programme</Label>
                  <ProgrammeInput
                    id="edit-programme"
                    value={formData.programme}
                    onChange={(value) => setFormData({ ...formData, programme: value })}
                    placeholder="Type to search TTU programme..."
                  />
                </div>
              )}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit">Update User</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}

export default function AdminPage() {
  return (
    <ProtectedRoute requireAdmin={true}>
      <AdminPanelContent />
    </ProtectedRoute>
  )
}
