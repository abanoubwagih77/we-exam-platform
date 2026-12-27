import {
  BarChart3,
  BookOpen,
  Clock,
  Copy,
  Edit3,
  FilePlus2,
  FolderPlus,
  Link2,
  ListChecks,
  Loader2,
  LogOut,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ConfirmModal } from '../components/ConfirmModal'
import { useToast } from '../components/ToastContext'
import { logoutAdmin, type AdminUser } from '../services/authService'
import {
  createExam,
  deleteExam,
  getAllExams,
  getAllSubmissions,
  getPlatformSettings,
  savePlatformClasses,
  toggleExamActive,
  updateExam,
} from '../services/examService'
import type { Exam, ExamFormInput, Submission } from '../types/exam'
import {
  DEFAULT_CLASSES,
  formatDateTimeAr,
  getExamDurationLabel,
  getExamMaxHelpers,
  getExamMaxViolations,
  getExamTimerMode,
  getExamTotalPoints,
  normalizeClassName,
} from '../utils/examUtils'

const EMPTY_FORM: ExamFormInput = {
  title: '',
  subject: '',
  description: '',
  timerMode: 'exam',
  examDurationMinutes: 90,
  defaultQuestionTimerSeconds: 60,
  isActive: false,
  shuffleQuestions: true,
  shuffleOptions: true,
  showReviewAfterSubmit: true,
  maxHelpers: 5,
  maxTabSwitchViolations: 3,
  showAnswersPublic: false,
  showLeaderboardPublic: false,
}

export function AdminDashboardPage({ user }: { user: AdminUser }) {
  const { showToast } = useToast()

  const [exams, setExams] = useState<Exam[]>([])
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [classes, setClasses] = useState<string[]>(DEFAULT_CLASSES)
  const [loading, setLoading] = useState(true)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingExam, setEditingExam] = useState<Exam | null>(null)
  const [form, setForm] = useState<ExamFormInput>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [classesModalOpen, setClassesModalOpen] = useState(false)
  const [draftClasses, setDraftClasses] = useState<string[]>(DEFAULT_CLASSES)
  const [newClassInput, setNewClassInput] = useState('')
  const [savingClasses, setSavingClasses] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<Exam | null>(null)
  const [deleting, setDeleting] = useState(false)

  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      const [examList, subList, settings] = await Promise.all([
        getAllExams(),
        getAllSubmissions(),
        getPlatformSettings(),
      ])
      setExams(examList)
      setSubmissions(subList)
      setClasses(settings.classes)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر تحميل البيانات', 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const submissionCounts = useMemo(() => {
    const map = new Map<string, number>()
    for (const s of submissions) {
      map.set(s.examId, (map.get(s.examId) ?? 0) + 1)
    }
    return map
  }, [submissions])

  const activeCount = exams.filter((e) => e.isActive).length

  function openCreateModal() {
    setEditingExam(null)
    setForm(EMPTY_FORM)
    setFormError(null)
    setModalOpen(true)
  }

  function openEditModal(exam: Exam) {
    setEditingExam(exam)
    setForm({
      title: exam.title,
      subject: exam.subject,
      description: exam.description,
      timerMode: getExamTimerMode(exam),
      examDurationMinutes: exam.examDurationMinutes ?? 90,
      defaultQuestionTimerSeconds: exam.defaultQuestionTimerSeconds,
      isActive: exam.isActive,
      shuffleQuestions: exam.shuffleQuestions,
      shuffleOptions: exam.shuffleOptions,
      showReviewAfterSubmit: exam.showReviewAfterSubmit,
      maxHelpers: getExamMaxHelpers(exam),
      maxTabSwitchViolations: getExamMaxViolations(exam),
      showAnswersPublic: Boolean(exam.showAnswersPublic),
      showLeaderboardPublic: Boolean(exam.showLeaderboardPublic),
    })
    setFormError(null)
    setModalOpen(true)
  }

  async function handleSaveExam(e: FormEvent) {
    e.preventDefault()
    if (!form.title.trim()) {
      setFormError('عنوان الامتحان مطلوب.')
      return
    }
    if (form.timerMode === 'exam' && (form.examDurationMinutes ?? 0) < 1) {
      setFormError('مدة الامتحان يجب ألا تقل عن دقيقة واحدة.')
      return
    }
    if (form.timerMode === 'question' && form.defaultQuestionTimerSeconds < 5) {
      setFormError('المؤقت الافتراضي للسؤال يجب ألا يقل عن 5 ثوانٍ.')
      return
    }

    setSaving(true)
    setFormError(null)
    try {
      if (editingExam) {
        await updateExam(editingExam.id, {
          title: form.title.trim(),
          subject: form.subject.trim(),
          description: form.description.trim(),
          timerMode: form.timerMode ?? 'exam',
          examDurationMinutes: Math.max(1, Math.round(form.examDurationMinutes || 90)),
          defaultQuestionTimerSeconds: Math.max(5, Math.round(form.defaultQuestionTimerSeconds || 60)),
          isActive: form.isActive,
          shuffleQuestions: form.shuffleQuestions,
          shuffleOptions: form.shuffleOptions,
          showReviewAfterSubmit: form.showReviewAfterSubmit,
          maxHelpers: Math.max(0, Math.round(form.maxHelpers ?? 5)),
          maxTabSwitchViolations: Math.max(0, Math.round(form.maxTabSwitchViolations ?? 3)),
          showAnswersPublic: Boolean(form.showAnswersPublic),
          showLeaderboardPublic: Boolean(form.showLeaderboardPublic),
        })
        showToast('تم تحديث إعدادات الامتحان بنجاح')
      } else {
        await createExam(form)
        showToast('تم إنشاء الامتحان بنجاح! أضف الأسئلة الآن.')
      }
      setModalOpen(false)
      await loadData()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'حدث خطأ أثناء الحفظ.')
    } finally {
      setSaving(false)
    }
  }

  async function handleToggleField(
    exam: Exam,
    field: 'isActive' | 'showAnswersPublic' | 'showLeaderboardPublic'
  ) {
    const nextValue = !Boolean(exam[field])
    setTogglingId(`${exam.id}-${field}`)
    try {
      if (field === 'isActive') {
        await toggleExamActive(exam.id, nextValue)
      } else {
        await updateExam(exam.id, { [field]: nextValue })
      }
      setExams((prev) => prev.map((e) => (e.id === exam.id ? { ...e, [field]: nextValue } : e)))
      if (field === 'isActive') {
        showToast(nextValue ? 'تم فتح الامتحان للطلبة' : 'تم إغلاق الامتحان', 'info')
      } else if (field === 'showAnswersPublic') {
        showToast(
          nextValue ? 'تم تفعيل وضع المذاكرة (إظهار الإجابات للطلبة)' : 'تم إخفاء الإجابات عن الطلبة',
          'info'
        )
      } else {
        showToast(
          nextValue ? 'تم إظهار لوحة الأوائل للطلبة' : 'تم إخفاء لوحة الأوائل عن الطلبة',
          'info'
        )
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'فشل تحديث الإعداد', 'error')
    } finally {
      setTogglingId(null)
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteExam(deleteTarget.id)
      setExams((prev) => prev.filter((e) => e.id !== deleteTarget.id))
      setSubmissions((prev) => prev.filter((s) => s.examId !== deleteTarget.id))
      showToast('تم حذف الامتحان وجميع نتائجه')
      setDeleteTarget(null)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر حذف الامتحان', 'error')
    } finally {
      setDeleting(false)
    }
  }

  function handleAddDraftClass() {
    const norm = normalizeClassName(newClassInput)
    if (!norm) return
    if (draftClasses.includes(norm)) {
      setNewClassInput('')
      return
    }
    setDraftClasses((prev) => [...prev, norm])
    setNewClassInput('')
  }

  async function handleSaveClasses() {
    if (draftClasses.length === 0) return
    setSavingClasses(true)
    try {
      const saved = await savePlatformClasses(draftClasses)
      setClasses(saved)
      setClassesModalOpen(false)
      showToast('تم حفظ قائمة الفصول بنجاح')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر حفظ الفصول', 'error')
    } finally {
      setSavingClasses(false)
    }
  }

  async function copyText(text: string, message: string) {
    try {
      await navigator.clipboard.writeText(text)
      showToast(message)
    } catch {
      showToast('تعذّر النسخ تلقائياً، انسخ الرابط يدوياً.', 'error')
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 sm:text-3xl">لوحة تحكم المعلم</h1>
          <p className="mt-1 text-sm text-slate-500">
            مسجل الدخول كـ <span className="font-bold text-slate-700">{user.username}</span> •
            الفصول: <span className="font-bold text-violet-700">{classes.join(', ')}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setDraftClasses(classes)
              setNewClassInput('')
              setClassesModalOpen(true)
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-700 transition hover:border-violet-300 hover:text-violet-700"
          >
            <Users className="h-4 w-4" />
            <span>إدارة الفصول</span>
          </button>

          <button
            type="button"
            onClick={() => copyText(window.location.origin, 'تم نسخ لينك بوابة الطلبة')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-700 transition hover:border-violet-300 hover:text-violet-700"
          >
            <Copy className="h-4 w-4" />
            <span>نسخ لينك الطلبة</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-violet-800"
          >
            <Plus className="h-4 w-4" />
            <span>إنشاء امتحان جديد</span>
          </button>

          <button
            type="button"
            onClick={() => void logoutAdmin()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-bold text-rose-700 transition hover:bg-rose-100"
          >
            <LogOut className="h-4 w-4" />
            <span>خروج</span>
          </button>
        </div>
      </div>

      {/* Stats */}
      <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-slate-500">إجمالي الامتحانات</span>
            <ListChecks className="h-5 w-5 text-violet-700" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-slate-900">{exams.length}</div>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-emerald-800">الامتحانات المفتوحة الآن</span>
            <span className="h-3 w-3 rounded-full bg-emerald-500" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-emerald-900">{activeCount}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-slate-500">إجمالي تسليمات الطلبة</span>
            <Users className="h-5 w-5 text-indigo-600" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-slate-900">{submissions.length}</div>
        </div>
      </section>

      {/* Exams list */}
      <section className="mt-8">
        <h2 className="mb-4 text-lg font-extrabold text-slate-900">إدارة الامتحانات</h2>

        {loading ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white py-20 text-slate-500">
            <Loader2 className="h-8 w-8 animate-spin text-violet-700" />
            <p className="mt-3 text-sm font-bold">جارٍ تحميل الامتحانات...</p>
          </div>
        ) : exams.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-50 text-violet-700">
              <FolderPlus className="h-8 w-8" />
            </div>
            <h3 className="mt-5 text-lg font-extrabold text-slate-900">لا توجد امتحانات بعد</h3>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-violet-700 px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-violet-800"
            >
              <Plus className="h-4 w-4" />
              <span>إنشاء أول امتحان</span>
            </button>
          </div>
        ) : (
          <div className="grid gap-4">
            {exams.map((exam) => {
              const totalPoints = getExamTotalPoints(exam)
              const subCount = submissionCounts.get(exam.id) ?? 0
              const directUrl = `${window.location.origin}/exam/${exam.id}`

              return (
                <article
                  key={exam.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-violet-200"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-bold text-violet-700 ring-1 ring-violet-200">
                          {exam.subject || 'عام'}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
                            exam.isActive
                              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                              : 'bg-slate-100 text-slate-600 ring-1 ring-slate-200'
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              exam.isActive ? 'bg-emerald-500' : 'bg-slate-400'
                            }`}
                          />
                          {exam.isActive ? 'مفتوح للطلبة' : 'مقفول'}
                        </span>
                        <span className="text-xs font-medium text-slate-400">
                          {formatDateTimeAr(exam.createdAt)}
                        </span>
                      </div>

                      <h3 className="mt-2.5 text-lg font-extrabold text-slate-900">{exam.title}</h3>
                      {exam.description && (
                        <p className="mt-1 text-sm text-slate-500">{exam.description}</p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-bold text-slate-600">
                        <span>{exam.questions.length} بند</span>
                        <span>{totalPoints} درجة</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          {getExamDurationLabel(exam)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <Sparkles className="h-3.5 w-3.5" />
                          {getExamMaxHelpers(exam)} مساعدات
                        </span>
                        <span className="inline-flex items-center gap-1 text-rose-700">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          {getExamMaxViolations(exam) > 0
                            ? `حد الخروج: ${getExamMaxViolations(exam)}`
                            : 'مراقبة فقط'}
                        </span>
                        <span className="text-indigo-700">{subCount} تسليم</span>
                      </div>

                      {/* Quick visibility toggles row */}
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={togglingId === `${exam.id}-isActive`}
                          onClick={() => void handleToggleField(exam, 'isActive')}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition disabled:opacity-60 ${
                            exam.isActive
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                          }`}
                        >
                          <span>{exam.isActive ? 'إغلاق الامتحان' : 'فتح الامتحان للحل'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={togglingId === `${exam.id}-showAnswersPublic`}
                          onClick={() => void handleToggleField(exam, 'showAnswersPublic')}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition disabled:opacity-60 ${
                            exam.showAnswersPublic
                              ? 'bg-teal-600 text-white hover:bg-teal-700'
                              : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-teal-50 hover:text-teal-700'
                          }`}
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>
                            {exam.showAnswersPublic ? 'إجابات المذاكرة: مفعّلة' : 'تفعيل المذاكرة (الإجابات)'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={togglingId === `${exam.id}-showLeaderboardPublic`}
                          onClick={() => void handleToggleField(exam, 'showLeaderboardPublic')}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition disabled:opacity-60 ${
                            exam.showLeaderboardPublic
                              ? 'bg-amber-500 text-white hover:bg-amber-600'
                              : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-amber-50 hover:text-amber-800'
                          }`}
                        >
                          <Trophy className="h-3.5 w-3.5" />
                          <span>
                            {exam.showLeaderboardPublic ? 'لوحة الأوائل: ظاهرة للطلبة' : 'إظهار الأوائل للطلبة'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                      <Link
                        to={`/admin/exams/${exam.id}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-violet-700 px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-violet-800"
                      >
                        <FilePlus2 className="h-4 w-4" />
                        <span>إدارة الأسئلة</span>
                      </Link>

                      <Link
                        to={`/admin/exams/${exam.id}/results`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-extrabold text-indigo-700 transition hover:bg-indigo-100"
                      >
                        <BarChart3 className="h-4 w-4" />
                        <span>النتائج والمراقبة ({subCount})</span>
                      </Link>

                      <button
                        type="button"
                        onClick={() => copyText(directUrl, 'تم نسخ رابط الامتحان المباشر')}
                        className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:border-violet-300 hover:text-violet-700"
                        title="نسخ الرابط المباشر للامتحان"
                      >
                        <Link2 className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditModal(exam)}
                        className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:border-violet-300 hover:text-violet-700"
                        title="تعديل إعدادات الامتحان"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(exam)}
                        className="inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 p-2 text-rose-600 transition hover:bg-rose-100"
                        title="حذف الامتحان"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* Manage Classes Modal */}
      {classesModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h3 className="text-lg font-extrabold text-slate-900">إدارة الفصول</h3>
              <button
                type="button"
                onClick={() => setClassesModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              تظهر هذه الفصول في قائمة اختيار الطالب قبل بدء الامتحان، وتُستخدم لتصفية النتائج وترتيب
              الأوائل.
            </p>

            <div className="mt-4 flex gap-2">
              <input
                type="text"
                dir="ltr"
                value={newClassInput}
                onChange={(e) => setNewClassInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddDraftClass()
                  }
                }}
                placeholder="e.g. A3 or B1"
                className="font-en min-h-[44px] flex-1 rounded-xl border border-slate-300 px-3.5 text-sm font-bold uppercase outline-none focus:border-violet-600"
              />
              <button
                type="button"
                onClick={handleAddDraftClass}
                className="rounded-xl bg-violet-700 px-4 py-2 text-sm font-extrabold text-white hover:bg-violet-800"
              >
                إضافة
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {draftClasses.map((cls) => (
                <span
                  key={cls}
                  className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-3 py-1.5 font-code text-sm font-extrabold text-violet-800 ring-1 ring-violet-200"
                >
                  <span>{cls}</span>
                  {draftClasses.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setDraftClasses((prev) => prev.filter((c) => c !== cls))}
                      className="rounded-full p-0.5 text-violet-500 hover:bg-violet-200 hover:text-rose-700"
                      title="حذف الفصل"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </span>
              ))}
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setClassesModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={savingClasses || draftClasses.length === 0}
                onClick={() => void handleSaveClasses()}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-violet-800 disabled:opacity-60"
              >
                {savingClasses && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>حفظ الفصول</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Exam Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h3 className="text-lg font-extrabold text-slate-900">
                {editingExam ? 'تعديل إعدادات الامتحان' : 'إنشاء امتحان جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveExam} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-bold text-slate-700">
                  اسم الامتحان <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="مثال: Mock Exam 1 — ICT Specialization"
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 text-sm font-semibold outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold text-slate-700">
                  المادة / القسم
                </label>
                <input
                  type="text"
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  placeholder="مثال: ICT Specialization"
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 text-sm font-semibold outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-100"
                />
              </div>

              <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-sm font-bold text-slate-800">نظام المؤقت</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, timerMode: 'exam' })}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-extrabold transition ${
                      (form.timerMode ?? 'exam') === 'exam'
                        ? 'border-violet-600 bg-violet-700 text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    مدة كاملة للامتحان
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, timerMode: 'question' })}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-extrabold transition ${
                      form.timerMode === 'question'
                        ? 'border-violet-600 bg-violet-700 text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    مؤقت لكل سؤال
                  </button>
                </div>

                {(form.timerMode ?? 'exam') === 'exam' ? (
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      مدة الامتحان بالدقائق (مثلاً 90 = ساعة ونصف)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={600}
                      required
                      value={form.examDurationMinutes ?? 90}
                      onChange={(e) =>
                        setForm({ ...form, examDurationMinutes: Number(e.target.value) })
                      }
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold outline-none focus:border-violet-600"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      المؤقت الافتراضي لكل سؤال (ثانية)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={600}
                      required
                      value={form.defaultQuestionTimerSeconds}
                      onChange={(e) =>
                        setForm({ ...form, defaultQuestionTimerSeconds: Number(e.target.value) })
                      }
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold outline-none focus:border-violet-600"
                    />
                  </div>
                )}
              </div>

              {/* Lifelines & Anti-cheat settings */}
              <div className="grid gap-3 rounded-2xl border border-amber-200 bg-amber-50/50 p-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-extrabold text-amber-950">
                    عدد المساعدات 50/50
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={form.maxHelpers ?? 5}
                    onChange={(e) => setForm({ ...form, maxHelpers: Number(e.target.value) })}
                    className="min-h-[42px] w-full rounded-xl border border-amber-300 bg-white px-3 text-sm font-bold outline-none focus:border-violet-600"
                  />
                  <p className="mt-1 text-[11px] text-amber-800">0 = بدون مساعدات</p>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-extrabold text-rose-950">
                    حد الخروج قبل التسليم التلقائي
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={form.maxTabSwitchViolations ?? 3}
                    onChange={(e) =>
                      setForm({ ...form, maxTabSwitchViolations: Number(e.target.value) })
                    }
                    className="min-h-[42px] w-full rounded-xl border border-rose-300 bg-white px-3 text-sm font-bold outline-none focus:border-rose-600"
                  />
                  <p className="mt-1 text-[11px] text-rose-800">0 = تسجيل وتحذير فقط</p>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold text-slate-700">
                  وصف قصير <span className="text-xs font-normal text-slate-400">(اختياري)</span>
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="ملاحظات أو تعليمات بسيطة تظهر للطالب..."
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm font-medium outline-none focus:border-violet-600"
                />
              </div>

              <div className="space-y-2.5 rounded-2xl bg-slate-50 p-4">
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-slate-800">ترتيب الأسئلة عشوائياً</div>
                    <div className="text-xs text-slate-500">كل طالب يظهر له ترتيب مختلف للأسئلة</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={form.shuffleQuestions}
                    onChange={(e) => setForm({ ...form, shuffleQuestions: e.target.checked })}
                    className="h-5 w-5 accent-violet-700"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-slate-200 pt-2.5">
                  <div>
                    <div className="text-sm font-bold text-slate-800">ترتيب الاختيارات عشوائياً</div>
                    <div className="text-xs text-slate-500">لأسئلة MCQ و Essay و Match</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={form.shuffleOptions}
                    onChange={(e) => setForm({ ...form, shuffleOptions: e.target.checked })}
                    className="h-5 w-5 accent-violet-700"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-slate-200 pt-2.5">
                  <div>
                    <div className="text-sm font-bold text-slate-800">
                      مراجعة الطالب لإجاباته بعد التسليم
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={form.showReviewAfterSubmit}
                    onChange={(e) => setForm({ ...form, showReviewAfterSubmit: e.target.checked })}
                    className="h-5 w-5 accent-violet-700"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-slate-200 pt-2.5">
                  <div>
                    <div className="text-sm font-bold text-slate-800">
                      إتاحة نموذج الإجابة للمذاكرة في البيت
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(form.showAnswersPublic)}
                    onChange={(e) => setForm({ ...form, showAnswersPublic: e.target.checked })}
                    className="h-5 w-5 accent-teal-600"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-slate-200 pt-2.5">
                  <div>
                    <div className="text-sm font-bold text-slate-800">إظهار لوحة الأوائل للطلبة</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(form.showLeaderboardPublic)}
                    onChange={(e) => setForm({ ...form, showLeaderboardPublic: e.target.checked })}
                    className="h-5 w-5 accent-amber-500"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-slate-200 pt-2.5">
                  <div>
                    <div className="text-sm font-bold text-slate-800">فتح الامتحان للطلبة الآن</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="h-5 w-5 accent-emerald-600"
                  />
                </label>
              </div>

              {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-violet-800 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{editingExam ? 'حفظ التعديلات' : 'إنشاء الامتحان'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="حذف الامتحان نهائياً"
        message={`هل أنت متأكد من حذف امتحان "${deleteTarget?.title ?? ''}"؟ سيتم حذف جميع أسئلته وجميع نتائج الطلبة المسجلة فيه ولا يمكن التراجع عن ذلك.`}
        confirmText="نعم، احذف الامتحان"
        loading={deleting}
        onConfirm={() => void handleDeleteConfirm()}
        onCancel={() => setDeleteTarget(null)}
      />
    </main>
  )
}
