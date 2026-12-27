import {
  AlertTriangle,
  Eye,
  Medal,
  Search,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Submission } from '../types/exam'
import {
  formatDateTimeAr,
  formatSeconds,
  normalizeClassName,
  rankSubmissions,
} from '../utils/examUtils'

interface LeaderboardViewProps {
  submissions: Submission[]
  classes: string[]
  selectedClass: string
  onSelectClass: (cls: string) => void
  isAdmin?: boolean
  onInspect?: (submission: Submission) => void
  onDelete?: (submission: Submission) => void
}

const MEDAL_STYLES = [
  {
    label: 'المركز الأول',
    ring: 'border-amber-300 bg-gradient-to-b from-amber-50 to-white ring-2 ring-amber-200/70',
    badge: 'bg-amber-500 text-white',
    iconColor: 'text-amber-500',
    order: 'sm:order-2 sm:-mt-3',
  },
  {
    label: 'المركز الثاني',
    ring: 'border-slate-300 bg-gradient-to-b from-slate-50 to-white',
    badge: 'bg-slate-500 text-white',
    iconColor: 'text-slate-400',
    order: 'sm:order-1',
  },
  {
    label: 'المركز الثالث',
    ring: 'border-orange-300 bg-gradient-to-b from-orange-50 to-white',
    badge: 'bg-orange-500 text-white',
    iconColor: 'text-orange-500',
    order: 'sm:order-3',
  },
]

export function LeaderboardView({
  submissions,
  classes,
  selectedClass,
  onSelectClass,
  isAdmin = false,
  onInspect,
  onDelete,
}: LeaderboardViewProps) {
  const [search, setSearch] = useState('')

  const allClassOptions = useMemo(() => {
    const set = new Set<string>()
    classes.forEach((c) => {
      const norm = normalizeClassName(c)
      if (norm) set.add(norm)
    })
    submissions.forEach((s) => {
      const norm = normalizeClassName(s.studentClass)
      if (norm) set.add(norm)
    })
    return Array.from(set)
  }, [classes, submissions])

  const classFiltered = useMemo(() => {
    const target = normalizeClassName(selectedClass)
    if (!target || target === 'ALL') return submissions
    return submissions.filter((s) => normalizeClassName(s.studentClass) === target)
  }, [selectedClass, submissions])

  const ranked = useMemo(() => rankSubmissions(classFiltered), [classFiltered])

  const displayed = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return ranked
    return ranked.filter(
      (s) =>
        s.studentName.toLowerCase().includes(q) ||
        (s.studentClass ?? '').toLowerCase().includes(q)
    )
  }, [ranked, search])

  const topThree = ranked.slice(0, 3)

  return (
    <div className="space-y-6">
      {/* Class Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="ml-1 text-xs font-extrabold text-slate-500">تصفية حسب الفصل:</span>
        <button
          type="button"
          onClick={() => onSelectClass('ALL')}
          className={`rounded-full px-4 py-1.5 text-xs font-extrabold transition ${
            selectedClass === 'ALL'
              ? 'bg-violet-700 text-white shadow-sm'
              : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-violet-50'
          }`}
        >
          الكل ({submissions.length})
        </button>
        {allClassOptions.map((cls) => {
          const count = submissions.filter((s) => normalizeClassName(s.studentClass) === cls).length
          return (
            <button
              key={cls}
              type="button"
              onClick={() => onSelectClass(cls)}
              className={`rounded-full px-4 py-1.5 text-xs font-extrabold transition ${
                normalizeClassName(selectedClass) === cls
                  ? 'bg-violet-700 text-white shadow-sm'
                  : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-violet-50'
              }`}
            >
              {cls} ({count})
            </button>
          )
        })}
      </div>

      {/* Top 3 Podium */}
      {topThree.length > 0 && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="mb-5 flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-500" />
            <h2 className="text-lg font-extrabold text-slate-900">
              لوحة الأوائل
              {selectedClass !== 'ALL' ? ` — فصل ${selectedClass}` : ' (جميع الفصول)'}
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-3 sm:items-end">
            {topThree.map((student, idx) => {
              const style = MEDAL_STYLES[idx]
              return (
                <div
                  key={student.id}
                  className={`relative rounded-2xl border p-5 text-center shadow-xs transition hover:-translate-y-0.5 ${style.ring} ${style.order}`}
                >
                  <div className="flex flex-col items-center">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold ${style.badge}`}
                    >
                      <Medal className="h-3.5 w-3.5" />
                      <span>{style.label}</span>
                    </span>
                    <div className="mt-3 text-base font-extrabold text-slate-900">
                      {student.studentName}
                    </div>
                    <div className="mt-0.5 text-xs font-bold text-slate-500">
                      {normalizeClassName(student.studentClass) || '—'}
                    </div>
                    <div className="mt-3 flex items-baseline justify-center gap-2">
                      <span className="font-code text-3xl font-extrabold text-slate-900">
                        {student.percentage}%
                      </span>
                      <span className="font-code text-xs font-bold text-slate-500">
                        ({student.earnedPoints}/{student.totalPoints})
                      </span>
                    </div>
                    <div className="mt-1 font-code text-xs font-semibold text-slate-500">
                      الزمن: {formatSeconds(student.totalTimeSeconds)}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* Search + Ranked Table */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث باسم الطالب..."
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 pr-10 pl-4 text-sm font-semibold outline-none transition focus:border-violet-600 focus:bg-white focus:ring-2 focus:ring-violet-100"
            />
          </div>
          <span className="text-xs font-bold text-slate-500">
            إجمالي المعروض: {displayed.length} طالب
          </span>
        </div>

        {displayed.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm font-medium text-slate-500">
            {submissions.length === 0
              ? 'لم يقم أي طالب بتسليم هذا الامتحان بعد.'
              : 'لا توجد نتائج مطابقة للفلتر أو البحث.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className={`w-full text-right text-sm ${isAdmin ? 'min-w-[860px]' : 'min-w-[540px]'}`}>
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-xs font-extrabold text-slate-600">
                  <th className="px-4 py-3.5 text-center">#</th>
                  <th className="px-4 py-3.5">اسم الطالب</th>
                  <th className="px-4 py-3.5">الفصل</th>
                  <th className="px-4 py-3.5">الدرجة</th>
                  <th className="px-4 py-3.5">النسبة</th>
                  <th className="px-4 py-3.5">الزمن</th>
                  {isAdmin && (
                    <>
                      <th className="px-4 py-3.5 text-center">المساعدات</th>
                      <th className="px-4 py-3.5 text-center">الخروج</th>
                      <th className="px-4 py-3.5">التسليم</th>
                      <th className="px-4 py-3.5 text-center">إجراءات</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayed.map((s) => {
                  const rank = ranked.findIndex((r) => r.id === s.id) + 1
                  const violations = s.tabSwitchViolations ?? 0
                  const helpers = s.helpersUsed ?? 0

                  return (
                    <tr key={s.id} className="transition hover:bg-violet-50/40">
                      <td className="px-4 py-3.5 text-center">
                        <span
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-full font-code text-xs font-extrabold ${
                            rank === 1
                              ? 'bg-amber-100 text-amber-800 ring-1 ring-amber-300'
                              : rank === 2
                                ? 'bg-slate-200 text-slate-800'
                                : rank === 3
                                  ? 'bg-orange-100 text-orange-800 ring-1 ring-orange-200'
                                  : 'text-slate-500'
                          }`}
                        >
                          {rank}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-extrabold text-slate-900">{s.studentName}</td>
                      <td className="px-4 py-3.5">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                          {normalizeClassName(s.studentClass) || '—'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-code font-bold text-slate-900">
                        {s.earnedPoints} / {s.totalPoints}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 font-code text-xs font-extrabold ${
                            s.percentage >= 50
                              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                              : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                          }`}
                        >
                          {s.percentage}%
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-code text-xs font-semibold text-slate-600">
                        {formatSeconds(s.totalTimeSeconds)}
                      </td>
                      {isAdmin && (
                        <>
                          <td className="px-4 py-3.5 text-center">
                            <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 font-code text-xs font-bold text-violet-700">
                              <Sparkles className="h-3 w-3" />
                              {helpers}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-center">
                            {violations > 0 ? (
                              <span
                                className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 font-code text-xs font-extrabold text-rose-700 ring-1 ring-rose-200"
                                title={
                                  s.autoSubmittedForViolation
                                    ? 'تم التسليم تلقائياً بسبب تجاوز الحد'
                                    : 'عدد مرات الخروج/السواب'
                                }
                              >
                                <AlertTriangle className="h-3 w-3" />
                                {violations}
                                {s.autoSubmittedForViolation ? ' (تلقائي)' : ''}
                              </span>
                            ) : (
                              <span className="text-xs font-bold text-emerald-600">0</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs font-medium text-slate-500">
                            {formatDateTimeAr(s.submittedAt)}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center justify-center gap-1.5">
                              {onInspect && (
                                <button
                                  type="button"
                                  onClick={() => onInspect(s)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-violet-50 px-2.5 py-1.5 text-xs font-bold text-violet-700 hover:bg-violet-100"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  <span>عرض</span>
                                </button>
                              )}
                              {onDelete && (
                                <button
                                  type="button"
                                  onClick={() => onDelete(s)}
                                  className="rounded-lg bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                                  title="حذف النتيجة"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
