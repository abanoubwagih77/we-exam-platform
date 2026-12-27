import {
  ArrowLeft,
  BookOpen,
  BookOpenCheck,
  Clock,
  FileQuestion,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trophy,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getStudentVisibleExams } from '../services/examService'
import type { Exam } from '../types/exam'
import { getExamDurationLabel, getExamTotalPoints } from '../utils/examUtils'

export function StudentHomePage() {
  const [exams, setExams] = useState<Exam[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        setLoading(true)
        setError(null)
        const data = await getStudentVisibleExams()
        if (active) setExams(data)
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'تعذّر تحميل الامتحانات المتاحة.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [])

  const activeExams = exams.filter((e) => e.isActive)
  const studyExams = exams.filter((e) => e.showAnswersPublic)
  const boardOnlyExams = exams.filter((e) => e.showLeaderboardPublic && !e.isActive)

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-l from-violet-800 via-purple-800 to-indigo-900 p-7 text-white shadow-xl sm:p-10">
        <div className="absolute -left-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-20 right-10 h-56 w-56 rounded-full bg-fuchsia-400/20 blur-3xl" />

        <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-bold text-violet-100 backdrop-blur">
              <Sparkles className="h-3.5 w-3.5" />
              <span>مدرسة WE للتكنولوجيا التطبيقية</span>
            </div>
            <h1 className="text-2xl font-extrabold leading-snug sm:text-4xl">
              منصة الامتحانات الإلكترونية
            </h1>
            <p className="text-sm leading-relaxed text-violet-100/95 sm:text-base">
              اختر الامتحان المفتوح بالأسفل، اكتب اسمك واختر فصلك، وابدأ الحل. تظهر الأسئلة بشكل
              عشوائي مع نتيجة فورية ومراجعة شاملة للإجابات بعد التسليم.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 backdrop-blur sm:h-20 sm:w-20">
              <BookOpenCheck className="h-9 w-9 text-white sm:h-11 sm:w-11" />
            </div>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="mt-10 flex flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white py-20 text-slate-500">
          <Loader2 className="h-8 w-8 animate-spin text-violet-700" />
          <p className="mt-3 text-sm font-bold">جارٍ تحميل الامتحانات...</p>
        </div>
      ) : error ? (
        <div className="mt-10 rounded-3xl border border-rose-200 bg-rose-50 p-8 text-center">
          <p className="text-sm font-bold text-rose-700">{error}</p>
        </div>
      ) : (
        <>
          {/* Active Exams */}
          <section className="mt-10">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900">الامتحانات المتاحة الآن</h2>
                <p className="mt-1 text-sm text-slate-500">
                  تظهر هنا فقط الامتحانات المفعّلة حالياً من قِبل المعلم.
                </p>
              </div>
              {activeExams.length > 0 && (
                <span className="rounded-full bg-emerald-50 px-3.5 py-1.5 text-xs font-extrabold text-emerald-700 ring-1 ring-emerald-200">
                  {activeExams.length} {activeExams.length === 1 ? 'امتحان مفتوح' : 'امتحانات مفتوحة'}
                </span>
              )}
            </div>

            {activeExams.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center shadow-xs">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-50 text-violet-700">
                  <FileQuestion className="h-7 w-7" />
                </div>
                <h3 className="mt-4 text-lg font-extrabold text-slate-900">
                  لا توجد امتحانات مفتوحة حالياً
                </h3>
                <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
                  انتظر حتى يقوم المعلم بتفعيل الامتحان. يمكنك استخدام أقسام المراجعة أو لوحة
                  الأوائل بالأسفل إن كانت متاحة.
                </p>
                {studyExams.length === 0 && boardOnlyExams.length === 0 && (
                  <div className="mt-5">
                    <Link
                      to="/admin"
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>الدخول كمعلم (لوحة الأدمن)</span>
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {activeExams.map((exam) => {
                  const totalPoints = getExamTotalPoints(exam)
                  const hasQuestions = exam.questions.length > 0

                  return (
                    <article
                      key={exam.id}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-md"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center rounded-full bg-violet-50 px-3 py-1 text-xs font-bold text-violet-700 ring-1 ring-violet-200">
                            {exam.subject || 'امتحان عام'}
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            مفتوح
                          </span>
                        </div>

                        <h3 className="mt-4 text-lg font-extrabold text-slate-900">{exam.title}</h3>
                        {exam.description && (
                          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-500">
                            {exam.description}
                          </p>
                        )}

                        <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
                          <div>
                            <div className="text-xs font-medium text-slate-500">الأسئلة</div>
                            <div className="mt-0.5 text-sm font-extrabold text-slate-900">
                              {exam.questions.length}
                            </div>
                          </div>
                          <div className="border-x border-slate-200">
                            <div className="text-xs font-medium text-slate-500">الدرجات</div>
                            <div className="mt-0.5 text-sm font-extrabold text-slate-900">
                              {totalPoints}
                            </div>
                          </div>
                          <div>
                            <div className="flex items-center justify-center gap-1 text-xs font-medium text-slate-500">
                              <Clock className="h-3 w-3" />
                              <span>المدة</span>
                            </div>
                            <div className="mt-0.5 text-sm font-extrabold text-slate-900">
                              {getExamDurationLabel(exam)}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="mt-5 space-y-2">
                        {hasQuestions ? (
                          <Link
                            to={`/exam/${exam.id}`}
                            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-violet-700 px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-violet-800 active:scale-[0.99]"
                          >
                            <span>ابدأ الامتحان</span>
                            <ArrowLeft className="h-4 w-4" />
                          </Link>
                        ) : (
                          <div className="rounded-xl bg-slate-100 py-3 text-center text-xs font-bold text-slate-500">
                            لم يتم إضافة أسئلة بعد
                          </div>
                        )}
                        {exam.showLeaderboardPublic && (
                          <Link
                            to={`/leaderboard/${exam.id}`}
                            className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-extrabold text-amber-800 transition hover:bg-amber-100"
                          >
                            <Trophy className="h-3.5 w-3.5" />
                            <span>لوحة الأوائل</span>
                          </Link>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>

          {/* Study Mode / Answer Keys */}
          {studyExams.length > 0 && (
            <section className="mt-12">
              <div className="mb-4">
                <h2 className="flex items-center gap-2 text-xl font-extrabold text-slate-900">
                  <BookOpen className="h-5 w-5 text-teal-600" />
                  <span>المراجعة ونماذج الإجابة</span>
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  امتحانات أتاحها المعلم للمذاكرة ومراجعة الإجابات النموذجية في المنزل.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {studyExams.map((exam) => (
                  <article
                    key={`study-${exam.id}`}
                    className="flex flex-col justify-between rounded-2xl border border-teal-200 bg-teal-50/40 p-5 shadow-xs"
                  >
                    <div>
                      <span className="inline-flex rounded-full bg-teal-100 px-3 py-1 text-xs font-bold text-teal-800">
                        وضع المذاكرة
                      </span>
                      <h3 className="mt-3 text-base font-extrabold text-slate-900">{exam.title}</h3>
                      <p className="mt-1 text-xs font-bold text-slate-500">
                        {exam.questions.length} بند • {getExamTotalPoints(exam)} درجة
                      </p>
                    </div>
                    <Link
                      to={`/study/${exam.id}`}
                      className="mt-4 flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-teal-800"
                    >
                      <BookOpen className="h-4 w-4" />
                      <span>عرض الأسئلة والإجابات</span>
                    </Link>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* Public Leaderboards */}
          {boardOnlyExams.length > 0 && (
            <section className="mt-12">
              <div className="mb-4">
                <h2 className="flex items-center gap-2 text-xl font-extrabold text-slate-900">
                  <Trophy className="h-5 w-5 text-amber-500" />
                  <span>لوحات الأوائل المتاحة</span>
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  شاهد ترتيب الطلبة والأوائل في كل فصل.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {boardOnlyExams.map((exam) => (
                  <article
                    key={`board-${exam.id}`}
                    className="flex flex-col justify-between rounded-2xl border border-amber-200 bg-amber-50/40 p-5 shadow-xs"
                  >
                    <div>
                      <span className="inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                        ترتيب الدرجات
                      </span>
                      <h3 className="mt-3 text-base font-extrabold text-slate-900">{exam.title}</h3>
                    </div>
                    <Link
                      to={`/leaderboard/${exam.id}`}
                      className="mt-4 flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-amber-600"
                    >
                      <Trophy className="h-4 w-4" />
                      <span>عرض لوحة الأوائل</span>
                    </Link>
                  </article>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </main>
  )
}
