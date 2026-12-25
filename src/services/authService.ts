import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth'
import { auth, isFirebaseConfigured } from '../lib/firebase'

export interface AdminUser {
  id: string
  email: string
}

type AuthListener = (user: AdminUser | null) => void

function mapFirebaseUser(user: User): AdminUser {
  return {
    id: user.uid,
    email: user.email || 'Admin',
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
  email: string
  password: string
}): Promise<AdminUser> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('إعدادات Firebase غير مكتملة. تواصل مع مسؤول الموقع.')
  }

  const email = credentials.email.trim()
  if (!email || !credentials.password) {
    throw new Error('من فضلك أدخل البريد الإلكتروني وكلمة المرور.')
  }

  const result = await signInWithEmailAndPassword(auth, email, credentials.password)
  return mapFirebaseUser(result.user)
}

export async function logoutAdmin(): Promise<void> {
  if (!isFirebaseConfigured || !auth) return
  await signOut(auth)
}
