import { GraduationCap, ShieldCheck, BookOpen } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'

export function Navbar() {
  const location = useLocation()
  const isAdminRoute = location.pathname.startsWith('/admin')

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-3 group">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-700 to-purple-900 text-white shadow-sm transition group-hover:scale-105">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div className="leading-tight">
            <div className="text-base font-extrabold text-slate-900 sm:text-lg">
              منصة امتحانات <span className="text-violet-700">WE</span>
            </div>
            <div className="hidden text-xs font-medium text-slate-500 sm:block">
              مدرسة WE للتكنولوجيا التطبيقية
            </div>
          </div>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-3">
          <Link
            to="/"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold transition ${
              !isAdminRoute
                ? 'bg-violet-50 text-violet-700'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>بوابة الطلبة</span>
          </Link>

          <Link
            to="/admin"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold transition ${
              isAdminRoute
                ? 'bg-violet-700 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:border-violet-300 hover:text-violet-700'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>لوحة الأدمن</span>
          </Link>
        </nav>
      </div>
    </header>
  )
}
