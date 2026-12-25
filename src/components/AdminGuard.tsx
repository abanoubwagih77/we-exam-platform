import { Loader2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { AdminLoginPage } from '../pages/AdminLoginPage'
import { subscribeToAuth, type AdminUser } from '../services/authService'

export function AdminGuard({ children }: { children: (user: AdminUser) => ReactNode }) {
  const [user, setUser] = useState<AdminUser | null>(null)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    const unsubscribe = subscribeToAuth((nextUser) => {
      setUser(nextUser)
      setChecking(false)
    })
    return unsubscribe
  }, [])

  if (checking) {
    return (
      <main className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-slate-500">
        <Loader2 className="h-8 w-8 animate-spin text-violet-700" />
        <p className="mt-3 text-sm font-bold">جارٍ التحقق من صلاحية الدخول...</p>
      </main>
    )
  }

  if (!user) {
    return <AdminLoginPage />
  }

  return <>{children(user)}</>
}
