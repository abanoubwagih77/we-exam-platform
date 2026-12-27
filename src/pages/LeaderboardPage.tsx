import { ArrowRight, Loader2, Lock, Trophy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { LeaderboardView } from '../components/LeaderboardView'
import {
  getExamById,
  getPlatformSettings,
  getSubmissionsByExam,
} from '../services/examService'
import type { Exam, Submission } from '../types/exam'
import { DEFAULT_CLASSES } from '../utils/examUtils'

export function LeaderboardPage() {
  const { examId } = useParams<{ examId: string }>()
  const [exam, setExam] = useState<Exam | null>(null)
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [classes, setClasses] = useState<string[]>(DEFAULT_CLASSES)
  const [selectedClass, setSelectedClass] = useState('ALL')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    async function load() {
      if (!examId) {
        setError('رابط لوحة الأوائل غير صحيح.')
        setLoading(false)
        return
      }
      try {
        setLoading(true)
        const [examData, settings] = await Promise.all([
          getExamById(examId),
          getPlatformSettings(),
        ])
        if (!active) return
        setExam(examData)
        setClasses(settings.classes)
        if (examData?.showLeaderboardPublic) {
          const subs = await getSubmissionsByExam(examId)
          if (active) setSubmissions(subs)
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'تعذّر تحميل لوحة الأوائل.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [examId])

  if (loading) {
    return (
      <main className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-slate-500">
        <Loader2 className="h-8 w-8 animate-spin text-violet-700" />
        <p className="mt-3 text-sm font-bold">جارٍ تحميل لوحة الأوائل...</p>
      </main>
    )
  }

  if (error || !exam || !exam.showLeaderboardPublic) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-slate-200 bg-white p-10 shadow-sm">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Lock className="h-8 w-8" />
          </div>
          <h1 className="mt-5 text-xl font-extrabold text-slate-900">
            {error || 'لوحة الأوائل غير مفعّلة حالياً'}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            انتظر حتى يقوم المعلم بإتاحة ترتيب الدرجات لهذا الامتحان.
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-violet-700 px-5 py-3 text-sm font-bold text-white hover:bg-violet-800"
          >
            <ArrowRight className="h-4 w-4" />
            <span>العودة للصفحة الرئيسية</span>
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 transition hover:text-violet-700"
      >
        <ArrowRight className="h-4 w-4" />
        <span>العودة لبوابة الطلبة</span>
      </Link>

      <section className="mb-6 rounded-3xl bg-gradient-to-l from-amber-500 via-orange-500 to-violet-800 p-6 text-white shadow-md sm:p-8">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
          <Trophy className="h-3.5 w-3.5" />
          <span>ترتيب الطلبة ولوحة الأوائل</span>
        </div>
        <h1 className="mt-3 text-2xl font-extrabold sm:text-3xl">{exam.title}</h1>
        <p className="mt-1.5 text-sm text-white/90">
          اختر الفصل لمتابعة ترتيب الأوائل والدرجات (عند التساوي يسبق الأسرع وقتاً).
        </p>
      </section>

      <LeaderboardView
        submissions={submissions}
        classes={classes}
        selectedClass={selectedClass}
        onSelectClass={setSelectedClass}
        isAdmin={false}
      />
    </main>
  )
}
