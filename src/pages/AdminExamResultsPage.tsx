import {
  ArrowRight,
  Award,
  Download,
  Eye,
  Loader2,
  Search,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ConfirmModal } from '../components/ConfirmModal'
import { ReviewList } from '../components/ReviewList'
import { useToast } from '../components/ToastContext'
import { deleteSubmission, getExamById, getSubmissionsByExam } from '../services/examService'
import type { Exam, Submission } from '../types/exam'
import { exportSubmissionsToCsv, formatDateTimeAr, formatSeconds } from '../utils/examUtils'

export function AdminExamResultsPage() {
  const { examId } = useParams<{ examId: string }>()
  const { showToast } = useToast()

  const [exam, setExam] = useState<Exam | null>(null)
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  const [selectedSubmission, setSelectedSubmission] = useState<Submission | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Submission | null>(null)
  const [deleting, setDeleting] = useState(false)

  const loadData = useCallback(async () => {
    if (!examId) return
    try {
      setLoading(true)
      const [examData, subList] = await Promise.all([
        getExamById(examId),
        getSubmissionsByExam(examId),
      ])
      setExam(examData)
      setSubmissions(subList)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر تحميل النتائج', 'error')
    } finally {
      setLoading(false)
    }
  }, [examId, showToast])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return submissions
    return submissions.filter(
      (s) =>
        s.studentName.toLowerCase().includes(q) ||
        (s.studentClass ?? '').toLowerCase().includes(q)
    )
  }, [search, submissions])

  const stats = useMemo(() => {
    if (submissions.length === 0) {
      return { count: 0, avgPercent: 0, highestPercent: 0, passRate: 0 }
    }
    const sum = submissions.reduce((acc, s) => acc + s.percentage, 0)
    const highest = Math.max(...submissions.map((s) => s.percentage))
    const passed = submissions.filter((s) => s.percentage >= 50).length
    return {
      count: submissions.length,
      avgPercent: Math.round(sum / submissions.length),
      highestPercent: highest,
      passRate: Math.round((passed / submissions.length) * 100),
    }
  }, [submissions])

  function handleExport() {
    if (filtered.length === 0) return
    const safeTitle = (exam?.title ?? 'exam-results').replace(/[^\w\u0600-\u06FF-]+/g, '_')
    exportSubmissionsToCsv(filtered, `${safeTitle}-results.csv`)
    showToast('تم تصدير ملف Excel (CSV) بنجاح')
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteSubmission(deleteTarget.id)
      setSubmissions((prev) => prev.filter((s) => s.id !== deleteTarget.id))
      if (selectedSubmission?.id === deleteTarget.id) {
        setSelectedSubmission(null)
      }
      setDeleteTarget(null)
      showToast('تم حذف النتيجة')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'فشل حذف النتيجة', 'error')
    } finally {
      setDeleting(false)
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-slate-500">
        <Loader2 className="h-8 w-8 animate-spin text-violet-700" />
        <p className="mt-3 text-sm font-bold">جارٍ تحميل درجات الطلبة...</p>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link
        to="/admin"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 transition hover:text-violet-700"
      >
        <ArrowRight className="h-4 w-4" />
        <span>العودة للوحة الأدمن</span>
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            نتائج الطلبة: {exam?.title ?? 'امتحان'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            اضغط على أي طالب لعرض إجاباته كاملة، أو صدّر الجدول إلى Excel.
          </p>
        </div>

        <button
          type="button"
          disabled={filtered.length === 0}
          onClick={handleExport}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          <span>تصدير Excel (CSV)</span>
        </button>
      </div>

      {/* Stats Cards */}
      <section className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>عدد الطلبة</span>
            <Users className="h-4 w-4 text-violet-700" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-slate-900">{stats.count}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>متوسط الدرجات</span>
            <TrendingUp className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 font-code text-3xl font-extrabold text-slate-900">
            {stats.avgPercent}%
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-800">
            <span>أعلى درجة</span>
            <Award className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-code text-3xl font-extrabold text-emerald-900">
            {stats.highestPercent}%
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-bold text-slate-500">نسبة النجاح (≥ 50%)</div>
          <div className="mt-2 font-code text-3xl font-extrabold text-slate-900">
            {stats.passRate}%
          </div>
        </div>
      </section>

      {/* Search & Table */}
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-100 p-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث باسم الطالب أو الفصل..."
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 pr-10 pl-4 text-sm font-semibold outline-none transition focus:border-violet-600 focus:bg-white focus:ring-2 focus:ring-violet-100"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm font-medium text-slate-500">
            {submissions.length === 0
              ? 'لم يقم أي طالب بتسليم هذا الامتحان بعد.'
              : 'لا توجد نتائج مطابقة للبحث.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-right text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-xs font-extrabold text-slate-600">
                  <th className="px-4 py-3.5">اسم الطالب</th>
                  <th className="px-4 py-3.5">الفصل</th>
                  <th className="px-4 py-3.5">الدرجة</th>
                  <th className="px-4 py-3.5">النسبة</th>
                  <th className="px-4 py-3.5">صح / خطأ / فارغ</th>
                  <th className="px-4 py-3.5">الزمن</th>
                  <th className="px-4 py-3.5">تاريخ التسليم</th>
                  <th className="px-4 py-3.5 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => (
                  <tr key={s.id} className="transition hover:bg-violet-50/40">
                    <td className="px-4 py-3.5 font-extrabold text-slate-900">{s.studentName}</td>
                    <td className="px-4 py-3.5 font-medium text-slate-600">
                      {s.studentClass || '—'}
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
                    <td className="px-4 py-3.5 text-xs font-bold">
                      <span className="text-emerald-700">{s.correctCount}</span>
                      <span className="mx-1 text-slate-300">/</span>
                      <span className="text-rose-700">{s.wrongCount}</span>
                      <span className="mx-1 text-slate-300">/</span>
                      <span className="text-amber-700">{s.unansweredCount}</span>
                    </td>
                    <td className="px-4 py-3.5 font-code text-xs font-semibold text-slate-600">
                      {formatSeconds(s.totalTimeSeconds)}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-slate-500">
                      {formatDateTimeAr(s.submittedAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedSubmission(s)}
                          className="inline-flex items-center gap-1 rounded-lg bg-violet-50 px-2.5 py-1.5 text-xs font-bold text-violet-700 hover:bg-violet-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>عرض</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(s)}
                          className="rounded-lg bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                          title="حذف النتيجة"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Submission Details Modal */}
      {selectedSubmission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-slate-50 p-5 shadow-2xl sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  إجابات الطالب: {selectedSubmission.studentName}
                </h3>
                <p className="mt-1 text-xs font-bold text-slate-500">
                  {selectedSubmission.studentClass ? `${selectedSubmission.studentClass} • ` : ''}
                  الدرجة: {selectedSubmission.earnedPoints} / {selectedSubmission.totalPoints} (
                  {selectedSubmission.percentage}%) • الزمن:{' '}
                  {formatSeconds(selectedSubmission.totalTimeSeconds)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSubmission(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <ReviewList answers={selectedSubmission.answers} />
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="حذف نتيجة الطالب"
        message={`هل أنت متأكد من حذف تسليم الطالب "${deleteTarget?.studentName ?? ''}"؟`}
        confirmText="حذف"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </main>
  )
}
