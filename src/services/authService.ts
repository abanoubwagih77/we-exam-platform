import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth'
import { auth, isFirebaseConfigured } from '../lib/firebase'

const INTERNAL_AUTH_DOMAIN = 'we-exam-platform.app'

export interface AdminUser {
  id: string
  username: string
  email: string
}

type AuthListener = (user: AdminUser | null) => void

function mapFirebaseUser(user: User): AdminUser {
  const email = user.email || ''
  const suffix = `@${INTERNAL_AUTH_DOMAIN}`
  const username = email.toLowerCase().endsWith(suffix)
    ? email.slice(0, -suffix.length)
    : email || 'admin'

  return {
    id: user.uid,
    username,
    email,
  }
}

export function subscribeToAuth(callback: AuthListener): () => void {
  if (!isFirebaseConfigured || !auth) {
    callback(null)
    return () => {}
  }

  return onAuthStateChanged(auth, (fbUser) => {
    callback(fbUser ? mapFirebaseUser(fbUser) : null)
  })
}

export async function loginAdmin(credentials: {
  username: string
  password: string
}): Promise<AdminUser> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('إعدادات Firebase غير مكتملة. تواصل مع مسؤول الموقع.')
  }

  const normalized = credentials.username.trim().toLowerCase()
  if (!normalized || !credentials.password) {
    throw new Error('من فضلك أدخل اسم المستخدم وكلمة المرور.')
  }

  const email = normalized.includes('@') ? normalized : `${normalized}@${INTERNAL_AUTH_DOMAIN}`
  const result = await signInWithEmailAndPassword(auth, email, credentials.password)
  return mapFirebaseUser(result.user)
}

export async function logoutAdmin(): Promise<void> {
  if (!isFirebaseConfigured || !auth) return
  await signOut(auth)
}
