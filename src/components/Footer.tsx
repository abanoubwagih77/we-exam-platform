import { Phone } from 'lucide-react'

export function Footer() {
  return (
    <footer className="mt-12 border-t border-slate-200/80 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-5 text-center text-sm sm:flex-row sm:px-6 sm:text-right">
        <p className="font-bold text-slate-600">
          جميع الحقوق محفوظة © {new Date().getFullYear()} — منصة امتحانات{' '}
          <span className="text-violet-700">WE</span> للتكنولوجيا التطبيقية
        </p>

        <div className="font-en flex flex-wrap items-center justify-center gap-2 text-sm font-semibold text-slate-700">
          <span>Eng/Abanoub Wagih</span>
          <span className="text-slate-300">-</span>
          <a
            href="tel:01012348828"
            className="inline-flex items-center gap-1.5 font-bold text-violet-700 transition hover:text-violet-900 hover:underline"
          >
            <Phone className="h-3.5 w-3.5" />
            <span>01012348828</span>
          </a>
        </div>
      </div>
    </footer>
  )
}
