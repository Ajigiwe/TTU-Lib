// Authentication utilities and user management (PBKDF2 + Firebase RTDB sync)

import {
  pushAuthRecordToCloud,
  deleteAuthRecordFromCloud,
  fetchAuthRecordsFromCloud,
} from "./auth-sync"
import { db } from "./database"
import { pullSettingsFromCloud, pullTablesFromCloud, pushRecord } from "./firebase-sync"
import { getMembershipExpiry } from "./utils/library-utils"

export type UserRole = "superadmin" | "admin" | "librarian" | "student"

export interface User {
  id: string
  username: string
  email: string
  role: UserRole
  firstName: string
  lastName: string
  staffId: string
  memberId?: string
  membershipId?: string
  programme?: string
  gender: "Male" | "Female" | "Other" | "Unspecified"
  createdDate: string
  lastLogin?: string
  updatedAt?: number
  isActive: boolean
}

export interface LoginCredentials {
  username: string
  password: string
}

export interface StudentRegistrationInput {
  firstName: string
  lastName: string
  studentIndexNumber: string
  programme: string
  yearStarted?: number
  currentYear?: number
  phone: string
  password: string
}

const PBKDF2_PREFIX = "pbkdf2_sha256$"
const PBKDF2_ITERATIONS = 100_000

function toBase64(bytes: Uint8Array): string {
  let binary = ""
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i]
  }
  return diff === 0
}

export function isHashedPassword(stored: string | null): boolean {
  return !!stored && stored.startsWith(PBKDF2_PREFIX)
}

export async function hashPassword(password: string): Promise<string> {
  if (typeof window === "undefined" || !window.crypto?.subtle) {
    throw new Error("Web Crypto API is required for password hashing")
  }
  const salt = window.crypto.getRandomValues(new Uint8Array(16))
  const keyMaterial = await window.crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  )
  const derived = await window.crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    keyMaterial,
    256,
  )
  return `${PBKDF2_PREFIX}${PBKDF2_ITERATIONS}$${toBase64(salt)}$${toBase64(new Uint8Array(derived))}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (!stored.startsWith(PBKDF2_PREFIX)) {
    // Legacy plaintext fallback (auto-upgraded to PBKDF2 on successful login)
    return password === stored
  }
  const parts = stored.slice(PBKDF2_PREFIX.length).split("$")
  if (parts.length !== 3) return false
  const iterations = Number.parseInt(parts[0], 10)
  if (!Number.isFinite(iterations) || iterations < 1000) return false
  const salt = fromBase64(parts[1])
  const expected = fromBase64(parts[2])

  const keyMaterial = await window.crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  )
  const derived = await window.crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: salt as BufferSource, iterations, hash: "SHA-256" },
    keyMaterial,
    expected.length * 8,
  )
  return timingSafeEqual(new Uint8Array(derived), expected)
}

class AuthManager {
  private getStorageKey(key: string): string {
    return `librarymanapp_auth_${key}`
  }

  private getPasswordKey(userId: string): string {
    return this.getStorageKey(`pwd_${userId}`)
  }

  // Get all users
  getAllUsers(): User[] {
    if (typeof window === "undefined") return []
    const data = localStorage.getItem(this.getStorageKey("users"))
    return data ? JSON.parse(data) : []
  }

  // Save users
  private saveUsers(users: User[]): void {
    if (typeof window === "undefined") return
    localStorage.setItem(this.getStorageKey("users"), JSON.stringify(users))
  }

  // Initialize default admin user
  initializeDefaultUsers(): void {
    if (typeof window === "undefined") return
    const existingUsers = this.getAllUsers()
    if (existingUsers.length === 0) {
      const defaultUsers: User[] = [
        {
          id: "superadmin-001",
          username: "superadmin",
          email: "superadmin@library.com",
          role: "superadmin",
          firstName: "Super",
          lastName: "Administrator",
          staffId: "STAFF-SUPERADMIN-001",
          gender: "Unspecified",
          createdDate: new Date().toISOString(),
          isActive: true,
        },
        {
          id: "admin-001",
          username: "admin",
          email: "admin@library.com",
          role: "admin",
          firstName: "System",
          lastName: "Administrator",
          staffId: "STAFF-ADMIN-001",
          gender: "Unspecified",
          createdDate: new Date().toISOString(),
          isActive: true,
        },
        {
          id: "lib-001",
          username: "librarian",
          email: "librarian@library.com",
          role: "librarian",
          firstName: "Library",
          lastName: "Staff",
          staffId: "STAFF-LIB-001",
          gender: "Unspecified",
          createdDate: new Date().toISOString(),
          isActive: true,
        },
      ]
      this.saveUsers(defaultUsers)
    }

    // Ensure schema for any existing users (backfill staffId/gender)
    this.ensureUserSchema()

    // Backfill the superadmin account on existing installs (one-time).
    if (!this.getAllUsers().some((u) => u.role === "superadmin")) {
      this.saveUsers([...this.getAllUsers(), this.createSuperAdminRecord()])
    }
  }

  private ensureUserSchema(): void {
    const users = this.getAllUsers()
    let changed = false
    const migrated = users.map((u: any) => {
      const hasStaffId = typeof u.staffId === "string" && u.staffId.trim() !== ""
      const genderValues = ["Male", "Female", "Other", "Unspecified"]
      const hasValidGender = genderValues.includes(u.gender)
      if (!hasStaffId || !hasValidGender) changed = true
      return {
        ...u,
        staffId: hasStaffId ? u.staffId : "",
        gender: hasValidGender ? u.gender : "Unspecified",
      } as User
    })
    if (changed) this.saveUsers(migrated)
  }

  private createSuperAdminRecord(): User {
    return {
      id: "superadmin-001",
      username: "superadmin",
      email: "superadmin@library.com",
      role: "superadmin",
      firstName: "Super",
      lastName: "Administrator",
      staffId: "STAFF-SUPERADMIN-001",
      gender: "Unspecified",
      createdDate: new Date().toISOString(),
      isActive: true,
    }
  }

  // Pull cloud auth records and merge into localStorage
  async syncFromCloud(): Promise<void> {
    if (typeof window === "undefined") return
    const cloudRecords = await fetchAuthRecordsFromCloud()
    if (cloudRecords.length === 0) return

    const localUsers = this.getAllUsers()
    const mergedMap = new Map<string, User>()
    for (const u of localUsers) {
      mergedMap.set(u.id, u)
    }

    for (const rec of cloudRecords) {
      const cloudUser = rec.user
      const localUser = mergedMap.get(cloudUser.id)
      const localPwd = this.getPassword(cloudUser.id)

      const shouldAdoptCloud =
        !localUser ||
        (!localPwd && !!rec.passwordHash) ||
        (rec.updatedAt || 0) > (localUser.updatedAt || 0)

      if (shouldAdoptCloud) {
        mergedMap.set(cloudUser.id, { ...cloudUser, updatedAt: rec.updatedAt })
        if (rec.passwordHash) {
          localStorage.setItem(this.getPasswordKey(cloudUser.id), rec.passwordHash)
        } else if (rec.passwordHash === null && (rec.updatedAt || 0) > (localUser?.updatedAt || 0)) {
          localStorage.removeItem(this.getPasswordKey(cloudUser.id))
        }
      }
    }

    this.saveUsers(Array.from(mergedMap.values()))
  }

  // Retrieve a stored password hash (or legacy plaintext)
  getPassword(userId: string): string | null {
    if (typeof window === "undefined") return null
    return localStorage.getItem(this.getPasswordKey(userId))
  }

  // Hash and store a user's password, then sync to cloud
  async setPassword(userId: string, newPassword: string): Promise<void> {
    if (!newPassword || newPassword.length < 6) {
      throw new Error("Password must be at least 6 characters long")
    }
    const hashed = await hashPassword(newPassword)
    localStorage.setItem(this.getPasswordKey(userId), hashed)

    const user = this.getUserById(userId)
    if (user) {
      const updated: User = { ...user, updatedAt: Date.now() }
      this.updateUserLocal(updated)
      await pushAuthRecordToCloud(updated, hashed)
    }
  }

  // Remove a user's stored password. The account can no longer sign in until a new one is set.
  clearPassword(userId: string): void {
    const target = this.getUserById(userId)
    const current = this.getCurrentUser()
    if (target?.role === "superadmin" && current?.role !== "superadmin") {
      throw new Error("Only the super administrator can remove the super administrator password")
    }
    localStorage.removeItem(this.getPasswordKey(userId))
    if (target) {
      const updated: User = { ...target, updatedAt: Date.now() }
      this.updateUserLocal(updated)
      void pushAuthRecordToCloud(updated, null)
    }
  }

  // True until the super administrator has a password of their own.
  needsFirstRunSetup(): boolean {
    const superAdmin = this.getAllUsers().find((u) => u.role === "superadmin")
    if (!superAdmin) return true
    return !this.getPassword(superAdmin.id)
  }

  // Store the initial super administrator password chosen during setup
  async completeFirstRunSetup(newPassword: string): Promise<User> {
    let superAdmin = this.getAllUsers().find((u) => u.role === "superadmin")
    if (!superAdmin) {
      superAdmin = this.createSuperAdminRecord()
      this.saveUsers([...this.getAllUsers(), superAdmin])
    }
    await this.setPassword(superAdmin.id, newPassword)
    return this.getUserById(superAdmin.id) || superAdmin
  }

  // Login user (supports username or student membershipId)
  async login(credentials: LoginCredentials): Promise<{ success: boolean; user?: User; message: string }> {
    const identifier = credentials.username.trim()
    const findUser = (list: User[]) =>
      list.find(
        (u) =>
          u.isActive &&
          (u.username.toLowerCase() === identifier.toLowerCase() ||
            (u.membershipId && u.membershipId.toLowerCase() === identifier.toLowerCase())),
      )

    let users = this.getAllUsers()
    let user = findUser(users)

    // If not found locally (or missing password on a fresh device), pull from cloud first
    if (!user || !this.getPassword(user.id)) {
      await this.syncFromCloud()
      users = this.getAllUsers()
      user = findUser(users)
    }

    if (!user) {
      return { success: false, message: "Invalid username or password" }
    }

    const expected = this.getPassword(user.id)
    if (!expected) {
      return {
        success: false,
        message: "No password is set for this account. Ask an administrator to set one.",
      }
    }

    const valid = await verifyPassword(credentials.password, expected)
    if (!valid) {
      return { success: false, message: "Invalid username or password" }
    }

    // Auto-upgrade legacy plaintext password to PBKDF2 hash
    if (!isHashedPassword(expected)) {
      await this.setPassword(user.id, credentials.password)
    }

    // Update last login
    const nowIso = new Date().toISOString()
    user = this.updateUser(user.id, { lastLogin: nowIso }) || { ...user, lastLogin: nowIso }

    // Store current session
    localStorage.setItem(this.getStorageKey("currentUser"), JSON.stringify(user))
    localStorage.setItem(this.getStorageKey("sessionToken"), `token_${Date.now()}`)

    return { success: true, user, message: "Login successful" }
  }

  // Self-activate a student portal account from a registered library Member record
  async activateStudentAccount(
    identifier: string,
    password: string,
  ): Promise<{ success: boolean; user?: User; message: string }> {
    const cleanId = identifier.trim()
    if (!cleanId) {
      return { success: false, message: "Enter your Membership ID or Student Index Number." }
    }
    if (!password || password.length < 6) {
      return { success: false, message: "Password must be at least 6 characters long." }
    }

    await this.syncFromCloud()
    await pullTablesFromCloud(["members"], { mergeLocal: true })

    const lower = cleanId.toLowerCase()
    const member = db
      .getAllMembers()
      .find(
        (m) =>
          m.membershipId.toLowerCase() === lower ||
          (m.studentIndexNumber && m.studentIndexNumber.toLowerCase() === lower),
      )

    if (!member) {
      return {
        success: false,
        message: "No registered patron found with that Membership ID or Index Number. Register at the library desk first.",
      }
    }
    if (!member.isActive) {
      return {
        success: false,
        message: "This membership is currently inactive. Please contact the library desk.",
      }
    }

    const users = this.getAllUsers()
    let existing = users.find(
      (u) =>
        u.memberId === member.id ||
        (u.membershipId && u.membershipId.toLowerCase() === member.membershipId.toLowerCase()),
    )

    if (existing && this.getPassword(existing.id)) {
      return {
        success: false,
        message: "This student account is already activated. Please sign in with your password.",
      }
    }

    if (!existing) {
      const username = (member.studentIndexNumber || member.membershipId).trim()
      existing = this.addUser({
        username,
        email: member.email || "",
        role: "student",
        firstName: member.firstName,
        lastName: member.lastName,
        staffId: member.membershipId,
        memberId: member.id,
        membershipId: member.membershipId,
        gender: member.gender || "Unspecified",
        isActive: true,
      })
    }

    await this.setPassword(existing.id, password)
    return this.login({ username: member.membershipId, password })
  }

  // Self-register a new student (creates both Member and student User, respects autoApproveStudents setting)
  async registerStudentAccount(
    input: StudentRegistrationInput,
  ): Promise<{ success: boolean; user?: User; pendingApproval?: boolean; message: string }> {
    const firstName = input.firstName.trim()
    const lastName = input.lastName.trim()
    const cleanIndex = input.studentIndexNumber.trim()
    const programme = input.programme.trim()
    const phone = input.phone.trim()

    if (!firstName || !lastName || !cleanIndex || !phone) {
      return { success: false, message: "Please fill in your name, index number, and contact." }
    }
    if (!input.password || input.password.length < 6) {
      return { success: false, message: "Password must be at least 6 characters long." }
    }

    await this.syncFromCloud()
    await pullTablesFromCloud(["members"], { mergeLocal: true })
    await pullSettingsFromCloud()

    const lowerIndex = cleanIndex.toLowerCase()
    const existingMember = db
      .getAllMembers()
      .find((m) => m.studentIndexNumber && m.studentIndexNumber.toLowerCase() === lowerIndex)

    if (existingMember) {
      const existingUser = this.getAllUsers().find(
        (u) =>
          u.memberId === existingMember.id ||
          (u.membershipId && u.membershipId.toLowerCase() === existingMember.membershipId.toLowerCase()),
      )
      if (existingUser && this.getPassword(existingUser.id)) {
        return {
          success: false,
          message: "This index number is already registered. Please sign in instead.",
        }
      }
      return {
        success: false,
        message: "This index number is already registered at the desk. Switch to 'Activate with ID' to set your password.",
      }
    }

    const settings = db.getSettings()
    const autoApprove = !!settings?.autoApproveStudents
    const joinDate = new Date().toISOString().split("T")[0]
    const expiryDate = getMembershipExpiry(joinDate, cleanIndex)

    const newMember = db.addMember({
      firstName,
      lastName,
      phone,
      gender: "Unspecified",
      membershipType: "patron",
      studentIndexNumber: cleanIndex,
      programme: programme || undefined,
      yearStarted: input.yearStarted,
      currentYear: input.currentYear,
      registrationSource: "self",
      joinDate,
      expiryDate,
      isActive: autoApprove,
      maxBooksAllowed: settings?.maxBooksPerMember ?? 2,
      currentBooksCount: 0,
    })

    await pushRecord("members", newMember)

    const newUser = this.addUser({
      username: cleanIndex,
      email: "",
      role: "student",
      firstName,
      lastName,
      staffId: newMember.membershipId,
      memberId: newMember.id,
      membershipId: newMember.membershipId,
      gender: "Unspecified",
      isActive: true,
    })

    await this.setPassword(newUser.id, input.password)
    const loginResult = await this.login({ username: newMember.membershipId, password: input.password })
    return {
      ...loginResult,
      pendingApproval: !autoApprove,
    }
  }

  // Logout user
  logout(): void {
    if (typeof window === "undefined") return
    localStorage.removeItem(this.getStorageKey("currentUser"))
    localStorage.removeItem(this.getStorageKey("sessionToken"))
  }

  // Get current user
  getCurrentUser(): User | null {
    if (typeof window === "undefined") return null
    const userData = localStorage.getItem(this.getStorageKey("currentUser"))
    const sessionToken = localStorage.getItem(this.getStorageKey("sessionToken"))
    if (!userData || !sessionToken) return null
    return JSON.parse(userData)
  }

  isAuthenticated(): boolean {
    return this.getCurrentUser() !== null
  }

  isAdmin(): boolean {
    const user = this.getCurrentUser()
    return user?.role === "admin" || user?.role === "superadmin" || false
  }

  isStudent(): boolean {
    const user = this.getCurrentUser()
    return user?.role === "student" || false
  }

  private updateUserLocal(updated: User): void {
    const users = this.getAllUsers()
    const index = users.findIndex((u) => u.id === updated.id)
    if (index === -1) return
    users[index] = updated
    this.saveUsers(users)

    const currentUser = this.getCurrentUser()
    if (currentUser && currentUser.id === updated.id) {
      localStorage.setItem(this.getStorageKey("currentUser"), JSON.stringify(updated))
    }
  }

  // Add new user (admin only)
  addUser(userData: Omit<User, "id" | "createdDate">): User {
    const users = this.getAllUsers()

    // Staff require a unique Staff ID; students require a Membership ID or Staff/Student ID
    const staffId = (userData as any).staffId as string | undefined
    if (userData.role !== "student") {
      if (!staffId || staffId.trim() === "") {
        throw new Error("Staff ID is required")
      }
      if (users.some((u) => u.staffId === staffId)) {
        throw new Error("Staff ID already exists")
      }
    }

    const newUser: User = {
      ...userData,
      staffId: staffId || userData.membershipId || "",
      id: `user_${Date.now()}`,
      createdDate: new Date().toISOString(),
      updatedAt: Date.now(),
    }
    users.push(newUser)
    this.saveUsers(users)
    void pushAuthRecordToCloud(newUser, null)
    return newUser
  }

  // Update user
  updateUser(id: string, updates: Partial<User>): User | null {
    const users = this.getAllUsers()
    const index = users.findIndex((user) => user.id === id)
    if (index === -1) return null

    const target = users[index]
    if (updates.isActive === false && target.isActive && this.getPassword(target.id)) {
      const otherUsable = users.filter((u) => u.id !== target.id && u.isActive && this.getPassword(u.id))
      if (otherUsable.length === 0) {
        throw new Error("This is the last active account with a password. Set a password on another account first.")
      }
    }

    // Prevent staffId changes through updates
    const { staffId: _ignoredStaffId, ...safeUpdates } = updates as any

    const updated: User = { ...users[index], ...safeUpdates, updatedAt: Date.now() }
    users[index] = updated
    this.saveUsers(users)

    const currentUser = this.getCurrentUser()
    if (currentUser && currentUser.id === id) {
      localStorage.setItem(this.getStorageKey("currentUser"), JSON.stringify(updated))
    }

    void pushAuthRecordToCloud(updated, this.getPassword(id))
    return updated
  }

  // Delete user
  deleteUser(id: string): boolean {
    const users = this.getAllUsers()
    const filteredUsers = users.filter((user) => user.id !== id)
    if (filteredUsers.length === users.length) return false
    this.saveUsers(filteredUsers)
    localStorage.removeItem(this.getPasswordKey(id))
    void deleteAuthRecordFromCloud(id)
    return true
  }

  // Get user by ID
  getUserById(id: string): User | null {
    const users = this.getAllUsers()
    return users.find((user) => user.id === id) || null
  }
}

export const authManager = new AuthManager()
