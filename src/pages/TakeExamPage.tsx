import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  RefreshCw,
  Send,
  User,
  XCircle,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CodeBlock } from '../components/CodeBlock'
import { QuestionTypeBadge } from '../components/QuestionTypeBadge'
import { ReviewList } from '../components/ReviewList'
import { getExamById, submitExamAttempt } from '../services/examService'
import type { Exam, Question, StudentAnswerRecord, Submission } from '../types/exam'
import {
  buildSubmission,
  formatSeconds,
  getExamTotalPoints,
  getQuestionTimerSeconds,
  gradeQuestion,
  prepareExamQuestions,
} from '../utils/examUtils'

type ExamPhase = 'intro' | 'taking' | 'result'

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

export function TakeExamPage() {
  const { examId } = useParams<{ examId: string }>()

  const [exam, setExam] = useState<Exam | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [phase, setPhase] = useState<ExamPhase>('intro')
  const [studentName, setStudentName] = useState('')
  const [studentClass, setStudentClass] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)

  const [questions, setQuestions] = useState<Question[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null)
  const [textAnswer, setTextAnswer] = useState('')
  const [remainingSeconds, setRemainingSeconds] = useState(60)
  const [questionDuration, setQuestionDuration] = useState(60)
  const [answers, setAnswers] = useState<StudentAnswerRecord[]>([])

  const [submissionDraft, setSubmissionDraft] = useState<Omit<Submission, 'id'> | null>(null)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [saveError, setSaveError] = useState<string | null>(null)

  // Refs to avoid stale closures in countdown timer & prevent double-advancing in StrictMode
  const selectedOptionRef = useRef<string | null>(null)
  const textAnswerRef = useRef<string>('')
  const answersRef = useRef<StudentAnswerRecord[]>([])
  const advancedForIndexRef = useRef<number>(-1)
  const questionStartTimeRef = useRef<number>(Date.now())

  useEffect(() => {
    selectedOptionRef.current = selectedOptionId
  }, [selectedOptionId])

  useEffect(() => {
    textAnswerRef.current = textAnswer
  }, [textAnswer])

  useEffect(() => {
    let active = true
    async function load() {
      if (!examId) {
        setLoadError('رابط الامتحان غير صحيح.')
        setLoading(false)
        return
      }
      try {
        setLoading(true)
        setLoadError(null)
        const data = await getExamById(examId)
        if (active) setExam(data)
      } catch (err) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'تعذّر تحميل بيانات الامتحان.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [examId])

  useEffect(() => {
    if (phase !== 'taking') return
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [phase])

  const persistSubmission = useCallback(async (draft: Omit<Submission, 'id'>) => {
    setSaveState('saving')
    setSaveError(null)
    try {
      await submitExamAttempt(draft)
      setSaveState('saved')
    } catch (err) {
      setSaveState('error')
      setSaveError(err instanceof Error ? err.message : 'تعذّر حفظ النتيجة، حاول مرة أخرى.')
    }
  }, [])

  const advanceQuestion = useCallback(
    (timedOut: boolean) => {
      if (!exam || questions.length === 0) return
      if (advancedForIndexRef.current === currentIndex) return
      advancedForIndexRef.current = currentIndex

      const currentQuestion = questions[currentIndex]
      const elapsedSeconds = Math.max(
        0,
        Math.round((Date.now() - questionStartTimeRef.current) / 1000)
      )
      const clampedSpent = Math.min(elapsedSeconds, questionDuration)

      const record = gradeQuestion(currentQuestion, {
        selectedOptionId: selectedOptionRef.current,
        textAnswer: textAnswerRef.current,
        timedOut,
        timeSpentSeconds: timedOut ? questionDuration : clampedSpent,
      })

      const updatedAnswers = [...answersRef.current, record]
      answersRef.current = updatedAnswers
      setAnswers(updatedAnswers)

      const nextIndex = currentIndex + 1
      if (nextIndex >= questions.length) {
        const draft = buildSubmission(exam, studentName, studentClass, updatedAnswers)
        setSubmissionDraft(draft)
        setPhase('result')
        void persistSubmission(draft)
        return
      }

      const nextDuration = getQuestionTimerSeconds(exam, questions[nextIndex])
      setCurrentIndex(nextIndex)
      setSelectedOptionId(null)
      setTextAnswer('')
      selectedOptionRef.current = null
      textAnswerRef.current = ''
      setQuestionDuration(nextDuration)
      setRemainingSeconds(nextDuration)
      questionStartTimeRef.current = Date.now()
    },
    [currentIndex, exam, persistSubmission, questionDuration, questions, studentClass, studentName]
  )

  useEffect(() => {
    if (phase !== 'taking' || questions.length === 0) return

    const timerId = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(timerId)
          window.setTimeout(() => advanceQuestion(true), 0)
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => window.clearInterval(timerId)
  }, [phase, currentIndex, questions.length, advanceQuestion])

  function handleStartExam(e: FormEvent) {
    e.preventDefault()
    if (!exam) return

    const trimmed = studentName.trim()
    if (trimmed.length < 2) {
      setNameError('من فضلك أدخل اسمك بالكامل (حرفين على الأقل).')
      return
    }
    setNameError(null)

    const prepared = prepareExamQuestions(exam)
    const firstDuration = getQuestionTimerSeconds(exam, prepared[0])

    setQuestions(prepared)
    setCurrentIndex(0)
    setAnswers([])
    answersRef.current = []
    advancedForIndexRef.current = -1
    setSelectedOptionId(null)
    setTextAnswer('')
    selectedOptionRef.current = null
    textAnswerRef.current = ''
    setQuestionDuration(firstDuration)
    setRemainingSeconds(firstDuration)
    questionStartTimeRef.current = Date.now()
    setPhase('taking')
  }

  if (loading) {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-3xl flex-col items-center justify-center px-4">
        <Loader2 className="h-9 w-9 animate-spin text-violet-700" />
        <p className="mt-3 text-sm font-bold text-slate-600">جارٍ تجهيز الامتحان...</p>
      </main>
    )
  }

  if (loadError || !exam) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-slate-200 bg-white p-10 shadow-sm">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <AlertCircle className="h-8 w-8" />
          </div>
          <h1 className="mt-5 text-xl font-extrabold text-slate-900">
            {loadError || 'الامتحان غير موجود'}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            تأكد من صحة الرابط أو تواصل مع المعلم.
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-violet-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-violet-800"
          >
            <ArrowRight className="h-4 w-4" />
            <span>العودة للامتحانات المتاحة</span>
          </Link>
        </div>
      </main>
    )
  }

  if (!exam.isActive || exam.questions.length === 0) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-slate-200 bg-white p-10 shadow-sm">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Lock className="h-8 w-8" />
          </div>
          <h1 className="mt-5 text-xl font-extrabold text-slate-900">
            {!exam.isActive ? 'هذا الامتحان مغلق حالياً' : 'الامتحان قيد التجهيز'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            {!exam.isActive
              ? 'قام المعلم بإغلاق هذا الامتحان مؤقتاً. انتظر حتى يتم تفعيله مرة أخرى.'
              : 'لم تتم إضافة أسئلة إلى هذا الامتحان بعد.'}
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-violet-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-violet-800"
          >
            <ArrowRight className="h-4 w-4" />
            <span>العودة للامتحانات المتاحة</span>
          </Link>
        </div>
      </main>
    )
  }

  // PHASE 1: INTRO
  if (phase === 'intro') {
    const totalPoints = getExamTotalPoints(exam)
    return (
      <main className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
        <Link
          to="/"
          className="mb-5 inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 transition hover:text-violet-700"
        >
          <ArrowRight className="h-4 w-4" />
          <span>العودة لقائمة الامتحانات</span>
        </Link>

        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-gradient-to-l from-violet-800 to-purple-900 p-6 text-white sm:p-8">
            <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-violet-100">
              {exam.subject || 'امتحان عام'}
            </span>
            <h1 className="mt-3 text-2xl font-extrabold sm:text-3xl">{exam.title}</h1>
            {exam.description && (
              <p className="mt-2 text-sm leading-relaxed text-violet-100">{exam.description}</p>
            )}
          </div>

          <div className="p-6 sm:p-8">
            <div className="grid grid-cols-3 gap-3 rounded-2xl bg-slate-50 p-4 text-center">
              <div>
                <div className="text-xs font-semibold text-slate-500">عدد الأسئلة</div>
                <div className="mt-1 text-lg font-extrabold text-slate-900">
                  {exam.questions.length}
                </div>
              </div>
              <div className="border-x border-slate-200">
                <div className="text-xs font-semibold text-slate-500">إجمالي الدرجات</div>
                <div className="mt-1 text-lg font-extrabold text-slate-900">{totalPoints}</div>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500">الزمن الافتراضي/سؤال</div>
                <div className="mt-1 text-lg font-extrabold text-slate-900">
                  {exam.defaultQuestionTimerSeconds}ث
                </div>
              </div>
            </div>

            <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-sm leading-relaxed text-amber-900">
              <div className="font-extrabold">تعليمات هامة قبل البدء:</div>
              <ul className="mt-2 list-disc space-y-1 pr-5 text-xs sm:text-sm">
                <li>الأسئلة تظهر سؤالاً بسؤال وبترتيب عشوائي مختلف لكل طالب.</li>
                <li>لكل سؤال مؤقت زمني خاص به، وعند انتهاء الوقت ينتقل تلقائياً للسؤال التالي.</li>
                <li>لا يمكن الرجوع إلى الأسئلة السابقة بعد الانتقال منها.</li>
                <li>الأسئلة باللغة الإنجليزية وستظهر نتيجتك ومراجعة إجاباتك فور التسليم.</li>
              </ul>
            </div>

            <form onSubmit={handleStartExam} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="studentName"
                  className="mb-1.5 block text-sm font-extrabold text-slate-800"
                >
                  اسم الطالب بالكامل <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute right-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                  <input
                    id="studentName"
                    type="text"
                    required
                    value={studentName}
                    onChange={(e) => {
                      setStudentName(e.target.value)
                      if (nameError) setNameError(null)
                    }}
                    placeholder="اكتب اسمك الثلاثي أو الرباعي..."
                    className="min-h-[52px] w-full rounded-xl border border-slate-300 bg-white pr-11 pl-4 text-base font-semibold text-slate-900 outline-none transition focus:border-violet-600 focus:ring-2 focus:ring-violet-100"
                  />
                </div>
                {nameError && <p className="mt-1.5 text-xs font-bold text-rose-600">{nameError}</p>}
              </div>

              <div>
                <label
                  htmlFor="studentClass"
                  className="mb-1.5 block text-sm font-bold text-slate-700"
                >
                  الفصل / المجموعة <span className="text-xs font-medium text-slate-400">(اختياري)</span>
                </label>
                <input
                  id="studentClass"
                  type="text"
                  value={studentClass}
                  onChange={(e) => setStudentClass(e.target.value)}
                  placeholder="مثال: 1/A أو مجموعة 2"
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900 outline-none transition focus:border-violet-600 focus:ring-2 focus:ring-violet-100"
                />
              </div>

              <button
                type="submit"
                className="mt-2 flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl bg-violet-700 px-6 py-3.5 text-base font-extrabold text-white shadow-md transition hover:bg-violet-800 active:scale-[0.99]"
              >
                <span>ابدأ الامتحان الآن</span>
                <ArrowLeft className="h-5 w-5" />
              </button>
            </form>
          </div>
        </div>
      </main>
    )
  }

  // PHASE 2: TAKING EXAM
  if (phase === 'taking') {
    const currentQuestion = questions[currentIndex]
    const isLastQuestion = currentIndex === questions.length - 1
    const progressPercent = ((currentIndex + 1) / questions.length) * 100
    const timerPercent = questionDuration > 0 ? (remainingSeconds / questionDuration) * 100 : 0

    const timerBadgeClass =
      remainingSeconds <= 7
        ? 'bg-rose-600 text-white animate-pulse ring-2 ring-rose-300'
        : remainingSeconds <= 15
          ? 'bg-amber-500 text-white'
          : 'bg-emerald-600 text-white'

    const hasAnswer =
      currentQuestion.type === 'complete'
        ? textAnswer.trim().length > 0
        : Boolean(selectedOptionId)

    return (
      <main className="mx-auto max-w-3xl px-4 py-5 sm:py-8">
        {/* Sticky status bar */}
        <div className="sticky top-[72px] z-20 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                <User className="h-3.5 w-3.5" />
                <span className="truncate">{studentName}</span>
                {studentClass && <span className="text-slate-400">• {studentClass}</span>}
              </div>
              <div className="mt-1 text-base font-extrabold text-slate-900">
                سؤال {currentIndex + 1} من {questions.length}
              </div>
            </div>

            <div
              className={`flex items-center gap-2 rounded-xl px-4 py-2 font-code text-lg font-bold shadow-xs transition-colors ${timerBadgeClass}`}
            >
              <Clock className="h-5 w-5" />
              <span>{formatSeconds(remainingSeconds)}</span>
            </div>
          </div>

          <div className="mt-3 space-y-1.5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-violet-700 transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all duration-1000 linear ${
                  remainingSeconds <= 7
                    ? 'bg-rose-500'
                    : remainingSeconds <= 15
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                }`}
                style={{ width: `${timerPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Question Card */}
        <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <QuestionTypeBadge type={currentQuestion.type} />
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-extrabold text-slate-700">
              {currentQuestion.points} {currentQuestion.points === 1 ? 'درجة' : 'درجات'}
            </span>
          </div>

          <h2 className="font-en mt-6 whitespace-pre-wrap text-lg font-bold leading-relaxed text-slate-900 sm:text-xl">
            {currentQuestion.prompt}
          </h2>

          {currentQuestion.code && <CodeBlock code={currentQuestion.code} className="mt-5" />}

          <div className="mt-6">
            {currentQuestion.type === 'complete' ? (
              <div>
                <label className="mb-2 block text-sm font-bold text-slate-700">
                  اكتب إجابتك بالإنجليزية:
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={textAnswer}
                  onChange={(e) => setTextAnswer(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      advanceQuestion(false)
                    }
                  }}
                  placeholder="Type your answer here..."
                  className="font-en min-h-[58px] w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-5 text-base font-semibold text-slate-900 outline-none transition focus:border-violet-600 focus:bg-white focus:ring-4 focus:ring-violet-100"
                  autoFocus
                />
              </div>
            ) : (
              <div className="space-y-3" dir="ltr">
                {(currentQuestion.options ?? []).map((opt, idx) => {
                  const isSelected = selectedOptionId === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedOptionId(opt.id)}
                      className={`flex min-h-[60px] w-full items-center gap-4 rounded-2xl border-2 px-4 py-3.5 text-left transition active:scale-[0.99] ${
                        isSelected
                          ? 'border-violet-600 bg-violet-50 text-violet-950 shadow-xs ring-2 ring-violet-200'
                          : 'border-slate-200 bg-white text-slate-800 hover:border-violet-300 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold transition ${
                          isSelected
                            ? 'bg-violet-700 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {OPTION_LETTERS[idx] ?? idx + 1}
                      </span>
                      <span className="font-en flex-1 break-words text-base font-semibold">
                        {opt.text}
                      </span>
                      {isSelected && (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-violet-700" />
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className="mt-8 flex flex-col-reverse items-stretch justify-between gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center">
            <p className="text-xs font-medium text-slate-400">
              {hasAnswer
                ? 'تم اختيار إجابتك — يمكنك المتابعة أو تعديلها قبل انتهاء الوقت.'
                : 'اختر إجابة أو اضغط التالي للانتقال (يمكن ترك السؤال بدون إجابة).'}
            </p>
            <button
              type="button"
              onClick={() => advanceQuestion(false)}
              className={`inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl px-7 py-3 text-base font-extrabold text-white shadow-sm transition active:scale-[0.99] ${
                isLastQuestion
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-violet-700 hover:bg-violet-800'
              }`}
            >
              {isLastQuestion ? (
                <>
                  <Send className="h-5 w-5" />
                  <span>تسليم الامتحان</span>
                </>
              ) : (
                <>
                  <span>السؤال التالي</span>
                  <ArrowLeft className="h-5 w-5" />
                </>
              )}
            </button>
          </div>
        </section>
      </main>
    )
  }

  // PHASE 3: RESULT & REVIEW
  const result = submissionDraft
  if (!result) return null

  const passed = result.percentage >= 50

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:py-10">
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div
          className={`p-7 text-center text-white sm:p-10 ${
            passed
              ? 'bg-gradient-to-l from-emerald-600 to-teal-700'
              : 'bg-gradient-to-l from-rose-600 to-orange-600'
          }`}
        >
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
            <Award className="h-9 w-9 text-white" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold sm:text-3xl">
            تم تسليم الامتحان بنجاح!
          </h1>
          <p className="mt-1 text-sm font-semibold text-white/90">
            {result.studentName}
            {result.studentClass ? ` — ${result.studentClass}` : ''} • {result.examTitle}
          </p>

          <div className="mx-auto mt-6 flex max-w-sm items-center justify-center gap-6 rounded-2xl bg-white/15 px-6 py-4 backdrop-blur">
            <div>
              <div className="text-xs font-bold text-white/85">النسبة المئوية</div>
              <div className="mt-1 font-code text-4xl font-extrabold">{result.percentage}%</div>
            </div>
            <div className="h-12 w-px bg-white/30" />
            <div>
              <div className="text-xs font-bold text-white/85">الدرجة</div>
              <div className="mt-1 font-code text-3xl font-extrabold">
                {result.earnedPoints} / {result.totalPoints}
              </div>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          {/* Save status banner */}
          {saveState === 'saving' && (
            <div className="mb-5 flex items-center justify-center gap-2 rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>جارٍ حفظ درجتك في سجل المعلم...</span>
            </div>
          )}
          {saveState === 'saved' && (
            <div className="mb-5 flex items-center justify-center gap-2 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-700 ring-1 ring-emerald-200">
              <CheckCircle2 className="h-4 w-4" />
              <span>تم حفظ نتيجتك بنجاح لدى المعلم.</span>
            </div>
          )}
          {saveState === 'error' && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700 ring-1 ring-rose-200">
              <span>{saveError || 'لم يتم حفظ النتيجة على السيرفر.'}</span>
              <button
                type="button"
                onClick={() => void persistSubmission(result)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>إعادة المحاولة</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-center">
              <CheckCircle2 className="mx-auto h-5 w-5 text-emerald-600" />
              <div className="mt-1 text-2xl font-extrabold text-emerald-800">
                {result.correctCount}
              </div>
              <div className="text-xs font-bold text-emerald-700">إجابات صحيحة</div>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 text-center">
              <XCircle className="mx-auto h-5 w-5 text-rose-600" />
              <div className="mt-1 text-2xl font-extrabold text-rose-800">{result.wrongCount}</div>
              <div className="text-xs font-bold text-rose-700">إجابات خاطئة</div>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-center">
              <AlertCircle className="mx-auto h-5 w-5 text-amber-600" />
              <div className="mt-1 text-2xl font-extrabold text-amber-800">
                {result.unansweredCount}
              </div>
              <div className="text-xs font-bold text-amber-700">بدون إجابة</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center">
              <Clock className="mx-auto h-5 w-5 text-slate-600" />
              <div className="mt-1 font-code text-2xl font-extrabold text-slate-800">
                {formatSeconds(result.totalTimeSeconds)}
              </div>
              <div className="text-xs font-bold text-slate-600">الوقت المستغرق</div>
            </div>
          </div>

          <div className="mt-6 flex justify-center">
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-6 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-violet-800"
            >
              <ArrowRight className="h-4 w-4" />
              <span>العودة للامتحانات المتاحة</span>
            </Link>
          </div>
        </div>
      </section>

      {exam.showReviewAfterSubmit && (
        <section className="mt-8">
          <div className="mb-4">
            <h2 className="text-xl font-extrabold text-slate-900">مراجعة الامتحان والإجابات</h2>
            <p className="mt-1 text-sm text-slate-500">
              راجع كل سؤال، إجابتك، والإجابة الصحيحة في حالة الخطأ.
            </p>
          </div>
          <ReviewList answers={answers} />
        </section>
      )}
    </main>
  )
}
