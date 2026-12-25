import { AlertTriangle, Loader2, Lock, ShieldCheck, User } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { isFirebaseConfigured } from '../lib/firebase'
import { loginAdmin } from '../services/authService'

export function AdminLoginPage() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      await loginAdmin({ username, password })
    } catch (err) {
      if (err instanceof Error) {
        const msg = err.message
        if (
          msg.includes('invalid-credential') ||
          msg.includes('wrong-password') ||
          msg.includes('user-not-found')
        ) {
          setError('اسم المستخدم أو كلمة المرور غير صحيحة.')
        } else if (msg.includes('too-many-requests')) {
          setError('محاولات كثيرة خاطئة. انتظر قليلاً ثم حاول مرة أخرى.')
        } else {
          setError(msg)
        }
      } else {
        setError('تعذّر تسجيل الدخول.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-[75vh] max-w-md flex-col justify-center px-4 py-10">
      <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">
          <ShieldCheck className="h-8 w-8" />
        </div>
        <h1 className="mt-4 text-center text-2xl font-extrabold text-slate-900">
          دخول لوحة الأدمن
        </h1>
        <p className="mt-1.5 text-center text-sm text-slate-500">
          سجّل الدخول بحساب المعلم لإدارة الامتحانات والنتائج
        </p>

        {!isFirebaseConfigured ? (
          <div className="mt-6 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs leading-relaxed text-rose-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <div className="font-extrabold">خدمة تسجيل الدخول غير مفعّلة حالياً</div>
              <p className="mt-1">
                لم يتم ضبط متغيرات Firebase على هذا السيرفر. تواصل مع مسؤول الموقع لإتمام الربط.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="adminUsername"
                className="mb-1.5 block text-sm font-bold text-slate-700"
              >
                اسم المستخدم
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="adminUsername"
                  type="text"
                  dir="ltr"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className="font-en min-h-[48px] w-full rounded-xl border border-slate-300 bg-white pr-10 pl-4 text-sm font-medium text-slate-900 outline-none transition focus:border-violet-600 focus:ring-2 focus:ring-violet-100"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="adminPassword"
                className="mb-1.5 block text-sm font-bold text-slate-700"
              >
                كلمة المرور
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="adminPassword"
                  type="password"
                  dir="ltr"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="font-en min-h-[48px] w-full rounded-xl border border-slate-300 bg-white pr-10 pl-4 text-sm font-medium text-slate-900 outline-none transition focus:border-violet-600 focus:ring-2 focus:ring-violet-100"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-violet-700 px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-violet-800 disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>دخول للوحة التحكم</span>
            </button>
          </form>
        )}
      </div>
    </main>
  )
}
