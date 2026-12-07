import { initializeApp, getApps, FirebaseApp } from "firebase/app"
import { getDatabase, Database } from "firebase/database"
import { getAuth, signInAnonymously, Auth } from "firebase/auth"

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "",
}

let app: FirebaseApp | null = null
let db: Database | null = null
let authPromise: Promise<void> | null = null

export function getFirebaseApp(): FirebaseApp | null {
  if (!app && typeof window !== "undefined" && firebaseConfig.projectId) {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0]
  }
  return app
}

export function getFirebaseDb(): Database | null {
  if (!db && getFirebaseApp()) {
    db = getDatabase()
  }
  return db
}

export function isFirebaseConfigured(): boolean {
  return !!firebaseConfig.projectId
}

// Signs in anonymously (cached) so RTDB rules requiring `auth != null` pass.
// The session persists across app restarts via IndexedDB.
export function ensureFirebaseAuth(): Promise<void> {
  const firebaseApp = getFirebaseApp()
  if (!firebaseApp) return Promise.resolve()
  if (!authPromise) {
    const auth: Auth = getAuth(firebaseApp)
    authPromise = signInAnonymously(auth)
      .then(() => undefined)
      .catch((e) => {
        console.error("Anonymous sign-in failed:", e)
        authPromise = null
        throw e
      })
  }
  return authPromise
}
