import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Loader2,
  Lock,
  Search,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CodeBlock } from '../components/CodeBlock'
import { QuestionTypeBadge } from '../components/QuestionTypeBadge'
import { getExamById } from '../services/examService'
import type { Exam, QuestionType } from '../types/exam'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

export function StudyExamPage() {
  const { examId } = useParams<{ examId: string }>()
  const [exam, setExam] = useState<Exam | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | QuestionType>('all')

  useEffect(() => {
    let active = true
    async function load() {
      if (!examId) {
        setError('رابط المراجعة غير صحيح.')
        setLoading(false)
        return
      }
      try {
        setLoading(true)
        const data = await getExamById(examId)
        if (active) setExam(data)
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'تعذّر تحميل نموذج الإجابة.')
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

  const filteredQuestions = useMemo(() => {
    if (!exam) return []
    const q = search.trim().toLowerCase()
    return exam.questions
      .map((item, idx) => ({ item, number: idx + 1 }))
      .filter(({ item }) => {
        if (typeFilter !== 'all' && item.type !== typeFilter) return false
        if (!q) return true
        return (
          item.prompt.toLowerCase().includes(q) ||
          (item.code ?? '').toLowerCase().includes(q) ||
          (item.explanation ?? '').toLowerCase().includes(q)
        )
      })
  }, [exam, search, typeFilter])

  if (loading) {
    return (
      <main className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-slate-500">
        <Loader2 className="h-8 w-8 animate-spin text-violet-700" />
        <p className="mt-3 text-sm font-bold">جارٍ تحميل الأسئلة والإجابات...</p>
      </main>
    )
  }

  if (error || !exam || !exam.showAnswersPublic) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-slate-200 bg-white p-10 shadow-sm">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Lock className="h-8 w-8" />
          </div>
          <h1 className="mt-5 text-xl font-extrabold text-slate-900">
            {error || 'نموذج الإجابة غير متاح حالياً'}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            انتظر حتى يقوم المعلم بتفعيل وضع المذاكرة لهذا الامتحان.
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
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 transition hover:text-violet-700"
      >
        <ArrowRight className="h-4 w-4" />
        <span>العودة لبوابة الطلبة</span>
      </Link>

      <section className="rounded-3xl bg-gradient-to-l from-teal-700 to-emerald-800 p-6 text-white shadow-md sm:p-8">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
          <BookOpen className="h-3.5 w-3.5" />
          <span>وضع المذاكرة — الأسئلة والإجابات النموذجية</span>
        </div>
        <h1 className="mt-3 text-2xl font-extrabold sm:text-3xl">{exam.title}</h1>
        <p className="mt-1.5 text-sm text-emerald-100">
          إجمالي {exam.questions.length} بند • الإجابات الصحيحة مظللة باللون الأخضر مع التوضيح.
        </p>
      </section>

      {/* Search & Filter */}
      <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث داخل الأسئلة..."
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 pr-10 pl-4 text-sm font-semibold outline-none focus:border-violet-600 focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'الكل' },
              { id: 'mcq', label: 'MCQ' },
              { id: 'true_false', label: 'T/F' },
              { id: 'essay_mcq', label: 'Essay' },
              { id: 'match', label: 'Match' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                typeFilter === tab.id
                  ? 'bg-violet-700 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Questions */}
      <section className="mt-6 space-y-4">
        {filteredQuestions.map(({ item: q, number }) => (
          <article
            key={q.id}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3">
              <span className="inline-flex h-7 items-center rounded-lg bg-slate-900 px-2.5 text-xs font-extrabold text-white">
                سؤال {number}
              </span>
              <QuestionTypeBadge type={q.type} />
            </div>

            <p className="font-en mt-4 whitespace-pre-wrap text-base font-bold leading-relaxed text-slate-900">
              {q.prompt}
            </p>

            {q.code && <CodeBlock code={q.code} className="mt-3" />}

            {q.imageUrl && (
              <div className="mt-3 flex justify-center">
                <img
                  src={q.imageUrl}
                  alt="Exam diagram"
                  className="max-h-64 rounded-xl border border-slate-200 bg-white p-2 object-contain"
                />
              </div>
            )}

            {q.type === 'match' ? (
              <div className="mt-4 space-y-2" dir="ltr">
                {(q.pairs ?? []).map((pair, idx) => (
                  <div
                    key={pair.id}
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50/70 px-3.5 py-2.5 text-sm font-semibold"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-emerald-600 text-xs font-extrabold text-white">
                      {idx + 1}
                    </span>
                    <span className="font-en text-slate-900">{pair.left}</span>
                    <span className="text-emerald-600">→</span>
                    <span className="font-en font-extrabold text-emerald-900">{pair.right}</span>
                  </div>
                ))}
              </div>
            ) : q.type === 'complete' ? (
              <div className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5">
                <div className="text-xs font-bold text-emerald-800">الإجابة الصحيحة:</div>
                <div className="font-en mt-1 text-sm font-extrabold text-emerald-950">
                  {(q.acceptedAnswers ?? []).join(' / ')}
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-2" dir="ltr">
                {(q.options ?? []).map((opt, idx) => {
                  const isCorrect = opt.id === q.correctOptionId
                  return (
                    <div
                      key={opt.id}
                      className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-semibold ${
                        isCorrect
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-300'
                          : 'border-slate-200 bg-slate-50/60 text-slate-600'
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                          isCorrect
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white text-slate-500 ring-1 ring-slate-200'
                        }`}
                      >
                        {LETTERS[idx] ?? idx + 1}
                      </span>
                      <span className="font-en flex-1 break-words">{opt.text}</span>
                      {isCorrect && (
                        <span
                          dir="rtl"
                          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          الإجابة الصحيحة
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            {q.explanation && (
              <div className="mt-4 rounded-xl border border-violet-200 bg-violet-50/70 p-3.5">
                <div className="text-xs font-extrabold text-violet-800">توضيح الإجابة:</div>
                <p className="font-en mt-1 whitespace-pre-wrap text-sm text-violet-950">
                  {q.explanation}
                </p>
              </div>
            )}
          </article>
        ))}
      </section>
    </main>
  )
}
