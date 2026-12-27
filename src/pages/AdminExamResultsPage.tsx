import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  Download,
  Loader2,
  Sparkles,
  Trash2,
  TrendingUp,
  Trophy,
  Users,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CodeBlock } from '../components/CodeBlock'
import { ConfirmModal } from '../components/ConfirmModal'
import { LeaderboardView } from '../components/LeaderboardView'
import { QuestionTypeBadge } from '../components/QuestionTypeBadge'
import { ReviewList } from '../components/ReviewList'
import { useToast } from '../components/ToastContext'
import {
  clearStaleActiveSessions,
  deleteActiveSession,
  deleteSubmission,
  getExamById,
  getPlatformSettings,
  getSubmissionsByExam,
  subscribeToExamActiveSessions,
} from '../services/examService'
import type { ActiveSession, Exam, Submission } from '../types/exam'
import {
  computeQuestionAnalytics,
  DEFAULT_CLASSES,
  exportSubmissionsToCsv,
  formatRelativeTimeAr,
  normalizeClassName,
  rankSubmissions,
} from '../utils/examUtils'

type ResultsTab = 'leaderboard' | 'live' | 'analytics'

export function AdminExamResultsPage() {
  const { examId } = useParams<{ examId: string }>()
  const { showToast } = useToast()

  const [tab, setTab] = useState<ResultsTab>('leaderboard')
  const [exam, setExam] = useState<Exam | null>(null)
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [classes, setClasses] = useState<string[]>(DEFAULT_CLASSES)
  const [selectedClass, setSelectedClass] = useState('ALL')
  const [loading, setLoading] = useState(true)

  const [liveSessions, setLiveSessions] = useState<ActiveSession[]>([])
  const [clearingStale, setClearingStale] = useState(false)

  const [selectedSubmission, setSelectedSubmission] = useState<Submission | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Submission | null>(null)
  const [deleting, setDeleting] = useState(false)

  const loadData = useCallback(async () => {
    if (!examId) return
    try {
      setLoading(true)
      const [examData, subList, settings] = await Promise.all([
        getExamById(examId),
        getSubmissionsByExam(examId),
        getPlatformSettings(),
      ])
      setExam(examData)
      setSubmissions(subList)
      setClasses(settings.classes)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر تحميل النتائج', 'error')
    } finally {
      setLoading(false)
    }
  }, [examId, showToast])

  useEffect(() => {
    void loadData()
  }, [loadData])

  // Real-time subscription to live student sessions
  useEffect(() => {
    if (!examId) return
    const unsub = subscribeToExamActiveSessions(
      examId,
      (sessions) => setLiveSessions(sessions),
      () => {}
    )
    return unsub
  }, [examId])

  const classFilteredSubs = useMemo(() => {
    const target = normalizeClassName(selectedClass)
    if (!target || target === 'ALL') return submissions
    return submissions.filter((s) => normalizeClassName(s.studentClass) === target)
  }, [selectedClass, submissions])

  const stats = useMemo(() => {
    if (classFilteredSubs.length === 0) {
      return { count: 0, avgPercent: 0, highestPercent: 0, passRate: 0 }
    }
    const sum = classFilteredSubs.reduce((acc, s) => acc + s.percentage, 0)
    const highest = Math.max(...classFilteredSubs.map((s) => s.percentage))
    const passed = classFilteredSubs.filter((s) => s.percentage >= 50).length
    return {
      count: classFilteredSubs.length,
      avgPercent: Math.round(sum / classFilteredSubs.length),
      highestPercent: highest,
      passRate: Math.round((passed / classFilteredSubs.length) * 100),
    }
  }, [classFilteredSubs])

  const inProgressSessions = useMemo(() => {
    const filtered = liveSessions.filter((s) => s.status === 'in_progress')
    const target = normalizeClassName(selectedClass)
    if (!target || target === 'ALL') return filtered
    return filtered.filter((s) => normalizeClassName(s.studentClass) === target)
  }, [liveSessions, selectedClass])

  const analytics = useMemo(() => {
    if (!exam) return []
    return computeQuestionAnalytics(exam, classFilteredSubs)
  }, [classFilteredSubs, exam])

  function handleExport() {
    const ranked = rankSubmissions(classFilteredSubs)
    if (ranked.length === 0) return
    const safeTitle = (exam?.title ?? 'exam-results').replace(/[^\w\u0600-\u06FF-]+/g, '_')
    const classSuffix = selectedClass === 'ALL' ? 'all' : selectedClass
    exportSubmissionsToCsv(ranked, `${safeTitle}-${classSuffix}-results.csv`)
    showToast('تم تصدير ملف Excel (CSV) مرتباً بالدرجات')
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

  async function handleClearStale() {
    if (!examId) return
    setClearingStale(true)
    try {
      const removed = await clearStaleActiveSessions(examId)
      showToast(removed > 0 ? `تم مسح ${removed} جلسة منتهية` : 'لا توجد جلسات منتهية لمسحها', 'info')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'فشل مسح الجلسات', 'error')
    } finally {
      setClearingStale(false)
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-slate-500">
        <Loader2 className="h-8 w-8 animate-spin text-violet-700" />
        <p className="mt-3 text-sm font-bold">جارٍ تحميل النتائج والمراقبة...</p>
      </main>
    )
  }

  const activeCountAll = liveSessions.filter((s) => s.status === 'in_progress').length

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
            نتائج ومراقبة: {exam?.title ?? 'امتحان'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            فلترة بالفصل، لوحة الأوائل، مراقبة مباشرة أثناء الحل، وتحليل أصعب الأسئلة.
          </p>
        </div>

        <button
          type="button"
          disabled={classFilteredSubs.length === 0}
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
            <span>عدد الطلبة ({selectedClass === 'ALL' ? 'الكل' : selectedClass})</span>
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

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab('leaderboard')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold transition ${
            tab === 'leaderboard'
              ? 'bg-violet-700 text-white shadow-sm'
              : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'
          }`}
        >
          <Trophy className="h-4 w-4" />
          <span>الدرجات ولوحة الأوائل ({submissions.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('live')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold transition ${
            tab === 'live'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-emerald-50'
          }`}
        >
          <Activity className="h-4 w-4" />
          <span>المراقبة المباشرة</span>
          <span
            className={`rounded-full px-2 py-0.5 font-code text-xs ${
              activeCountAll > 0
                ? tab === 'live'
                  ? 'bg-white/25 text-white'
                  : 'bg-emerald-100 text-emerald-700 animate-pulse'
                : 'bg-slate-100 text-slate-500'
            }`}
          >
            {activeCountAll}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab('analytics')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold transition ${
            tab === 'analytics'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-indigo-50'
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          <span>تحليل أصعب الأسئلة</span>
        </button>
      </div>

      {/* TAB 1: LEADERBOARD & RESULTS */}
      {tab === 'leaderboard' && (
        <div className="mt-6">
          <LeaderboardView
            submissions={submissions}
            classes={classes}
            selectedClass={selectedClass}
            onSelectClass={setSelectedClass}
            isAdmin={true}
            onInspect={setSelectedSubmission}
            onDelete={setDeleteTarget}
          />
        </div>
      )}

      {/* TAB 2: LIVE MONITOR */}
      {tab === 'live' && (
        <section className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-sm font-extrabold text-slate-900">
                الطلبة الذين يحلّون الامتحان الآن: {inProgressSessions.length}
              </span>
              <span className="text-xs text-slate-500">(تحديث لحظي تلقائي)</span>
            </div>

            <button
              type="button"
              disabled={clearingStale || liveSessions.length === 0}
              onClick={() => void handleClearStale()}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-extrabold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              {clearingStale ? 'جارٍ المسح...' : 'مسح الجلسات المنتهية'}
            </button>
          </div>

          {inProgressSessions.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center text-sm font-medium text-slate-500">
              لا يوجد طلبة يحلون الامتحان في هذه اللحظة.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {inProgressSessions.map((session) => {
                const progress =
                  session.totalQuestions > 0
                    ? Math.round((session.answeredCount / session.totalQuestions) * 100)
                    : 0
                const remaining = Math.max(0, session.totalQuestions - session.answeredCount)

                return (
                  <article
                    key={session.id}
                    className={`rounded-2xl border bg-white p-5 shadow-xs ${
                      session.violations > 0 ? 'border-rose-300 ring-1 ring-rose-200' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-extrabold text-slate-900">
                          {session.studentName}
                        </h3>
                        <span className="mt-0.5 inline-block rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                          {session.studentClass || '—'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void deleteActiveSession(session.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="إزالة الجلسة من القائمة"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-4 space-y-2 text-xs font-bold text-slate-600">
                      <div className="flex items-center justify-between">
                        <span>واقف عند السؤال:</span>
                        <span className="font-code text-slate-900">
                          {session.currentQuestionIndex + 1} / {session.totalQuestions}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>حلّ / متبقي:</span>
                        <span className="font-code">
                          <span className="text-emerald-700">{session.answeredCount}</span>
                          <span className="mx-1 text-slate-300">/</span>
                          <span className="text-amber-700">{remaining}</span>
                        </span>
                      </div>

                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-violet-600 transition-all"
                          style={{ width: `${progress}%` }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-800">
                          <Sparkles className="h-3 w-3" />
                          مساعدات: {session.helpersUsed}
                        </span>
                        {session.violations > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 font-extrabold text-rose-700">
                            <AlertTriangle className="h-3 w-3" />
                            خروج: {session.violations}
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700">
                            ملتزم
                          </span>
                        )}
                      </div>

                      <div className="pt-1 text-[11px] font-medium text-slate-400">
                        آخر نشاط: {formatRelativeTimeAr(session.lastActiveAt)}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: QUESTION ANALYTICS */}
      {tab === 'analytics' && (
        <section className="mt-6 space-y-4">
          {classFilteredSubs.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center text-sm font-medium text-slate-500">
              لا توجد تسليمات كافية لتحليل الأسئلة بعد.
            </div>
          ) : (
            analytics.map((item) => {
              const barColor =
                item.errorRate >= 60
                  ? 'bg-rose-500'
                  : item.errorRate >= 30
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'

              return (
                <article
                  key={item.questionId}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-7 items-center rounded-lg bg-slate-900 px-2.5 text-xs font-extrabold text-white">
                        سؤال {item.index}
                      </span>
                      <QuestionTypeBadge type={item.questionType} />
                    </div>
                    <div className="flex items-center gap-3 text-xs font-extrabold">
                      <span className="text-rose-700">خطأ: {item.incorrectCount}</span>
                      <span className="text-emerald-700">صح: {item.correctCount}</span>
                      <span
                        className={`rounded-full px-3 py-1 font-code text-white ${barColor}`}
                      >
                        {item.errorRate}% أخطأوا
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${item.errorRate}%` }} />
                  </div>

                  <p className="font-en mt-4 whitespace-pre-wrap text-sm font-bold text-slate-900">
                    {item.prompt}
                  </p>
                  {item.code && <CodeBlock code={item.code} className="mt-3" />}
                  {item.correctSummary && (
                    <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs">
                      <span className="font-extrabold text-emerald-800">الإجابة الصحيحة: </span>
                      <span className="font-en font-bold text-emerald-950">{item.correctSummary}</span>
                    </div>
                  )}
                </article>
              )
            })
          )}
        </section>
      )}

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
                  {selectedSubmission.percentage}%) • مساعدات: {selectedSubmission.helpersUsed ?? 0}{' '}
                  • مخالفات خروج: {selectedSubmission.tabSwitchViolations ?? 0}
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
