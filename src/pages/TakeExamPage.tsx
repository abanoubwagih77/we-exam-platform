import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Grid2x2,
  Loader2,
  Lock,
  RefreshCw,
  Send,
  User,
  XCircle,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CodeBlock } from '../components/CodeBlock'
import { ConfirmModal } from '../components/ConfirmModal'
import { QuestionTypeBadge } from '../components/QuestionTypeBadge'
import { ReviewList } from '../components/ReviewList'
import { getExamById, submitExamAttempt } from '../services/examService'
import type { Exam, Question, StudentAnswerRecord, Submission } from '../types/exam'
import {
  buildSubmission,
  formatSeconds,
  getExamDurationLabel,
  getExamTimerMode,
  getExamTotalPoints,
  getQuestionTimerSeconds,
  gradeQuestion,
  prepareExamQuestions,
} from '../utils/examUtils'

type ExamPhase = 'intro' | 'taking' | 'result'

interface DraftAnswer {
  selectedOptionId: string | null
  textAnswer: string
  matchSelections: Record<string, string>
}

const EMPTY_DRAFT: DraftAnswer = {
  selectedOptionId: null,
  textAnswer: '',
  matchSelections: {},
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

function isDraftAnswered(question: Question, draft?: DraftAnswer): boolean {
  if (!draft) return false
  if (question.type === 'complete') {
    return draft.textAnswer.trim().length > 0
  }
  if (question.type === 'match') {
    const totalPairs = question.pairs?.length ?? 0
    const answeredPairs = Object.values(draft.matchSelections).filter((v) => v.trim().length > 0).length
    return totalPairs > 0 && answeredPairs === totalPairs
  }
  return Boolean(draft.selectedOptionId)
}

function isDraftPartiallyAnswered(question: Question, draft?: DraftAnswer): boolean {
  if (!draft || question.type !== 'match') return false
  const totalPairs = question.pairs?.length ?? 0
  const answeredPairs = Object.values(draft.matchSelections).filter((v) => v.trim().length > 0).length
  return answeredPairs > 0 && answeredPairs < totalPairs
}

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

  // Used for exam-mode (free navigation) and mirrors current question for question-mode
  const [draftAnswers, setDraftAnswers] = useState<Record<string, DraftAnswer>>({})
  const [showNavigator, setShowNavigator] = useState(false)
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false)

  // Timer states
  const [remainingSeconds, setRemainingSeconds] = useState(60)
  const [questionDuration, setQuestionDuration] = useState(60)
  const [answers, setAnswers] = useState<StudentAnswerRecord[]>([])

  const [submissionDraft, setSubmissionDraft] = useState<Omit<Submission, 'id'> | null>(null)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [saveError, setSaveError] = useState<string | null>(null)

  const draftAnswersRef = useRef<Record<string, DraftAnswer>>({})
  const answersRef = useRef<StudentAnswerRecord[]>([])
  const advancedForIndexRef = useRef<number>(-1)
  const submittedRef = useRef<boolean>(false)
  const questionStartTimeRef = useRef<number>(Date.now())
  const examStartTimeRef = useRef<number>(Date.now())

  useEffect(() => {
    draftAnswersRef.current = draftAnswers
  }, [draftAnswers])

  const timerMode = exam ? getExamTimerMode(exam) : 'question'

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

  const submitFullExam = useCallback(
    (timedOut: boolean) => {
      if (!exam || questions.length === 0) return
      if (submittedRef.current) return
      submittedRef.current = true

      const allDrafts = draftAnswersRef.current
      const graded = questions.map((q) => {
        const draft = allDrafts[q.id] ?? EMPTY_DRAFT
        return gradeQuestion(q, {
          selectedOptionId: draft.selectedOptionId,
          textAnswer: draft.textAnswer,
          matchSelections: draft.matchSelections,
          timedOut,
          timeSpentSeconds: 0,
        })
      })

      const totalElapsed = Math.max(0, Math.round((Date.now() - examStartTimeRef.current) / 1000))
      const maxSeconds = Math.max(60, Math.round((exam.examDurationMinutes || 90) * 60))
      const clampedTotal = timedOut ? maxSeconds : Math.min(totalElapsed, maxSeconds)

      const draft = buildSubmission(exam, studentName, studentClass, graded, clampedTotal)
      setAnswers(graded)
      setSubmissionDraft(draft)
      setConfirmSubmitOpen(false)
      setShowNavigator(false)
      setPhase('result')
      void persistSubmission(draft)
    },
    [exam, persistSubmission, questions, studentClass, studentName]
  )

  const advanceQuestionMode = useCallback(
    (timedOut: boolean) => {
      if (!exam || questions.length === 0) return
      if (advancedForIndexRef.current === currentIndex) return
      advancedForIndexRef.current = currentIndex

      const currentQuestion = questions[currentIndex]
      const draft = draftAnswersRef.current[currentQuestion.id] ?? EMPTY_DRAFT
      const elapsedSeconds = Math.max(
        0,
        Math.round((Date.now() - questionStartTimeRef.current) / 1000)
      )
      const clampedSpent = Math.min(elapsedSeconds, questionDuration)

      const record = gradeQuestion(currentQuestion, {
        selectedOptionId: draft.selectedOptionId,
        textAnswer: draft.textAnswer,
        matchSelections: draft.matchSelections,
        timedOut,
        timeSpentSeconds: timedOut ? questionDuration : clampedSpent,
      })

      const updatedAnswers = [...answersRef.current, record]
      answersRef.current = updatedAnswers
      setAnswers(updatedAnswers)

      const nextIndex = currentIndex + 1
      if (nextIndex >= questions.length) {
        const submission = buildSubmission(exam, studentName, studentClass, updatedAnswers)
        setSubmissionDraft(submission)
        setPhase('result')
        void persistSubmission(submission)
        return
      }

      const nextDuration = getQuestionTimerSeconds(exam, questions[nextIndex])
      setCurrentIndex(nextIndex)
      setQuestionDuration(nextDuration)
      setRemainingSeconds(nextDuration)
      questionStartTimeRef.current = Date.now()
    },
    [currentIndex, exam, persistSubmission, questionDuration, questions, studentClass, studentName]
  )

  // Countdown timer effect for BOTH modes
  useEffect(() => {
    if (phase !== 'taking' || questions.length === 0) return

    const timerId = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(timerId)
          window.setTimeout(() => {
            if (timerMode === 'exam') {
              submitFullExam(true)
            } else {
              advanceQuestionMode(true)
            }
          }, 0)
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => window.clearInterval(timerId)
  }, [phase, timerMode, currentIndex, questions.length, advanceQuestionMode, submitFullExam])

  function updateDraft(questionId: string, patch: Partial<DraftAnswer>) {
    setDraftAnswers((prev) => {
      const current = prev[questionId] ?? EMPTY_DRAFT
      return {
        ...prev,
        [questionId]: {
          selectedOptionId:
            patch.selectedOptionId !== undefined ? patch.selectedOptionId : current.selectedOptionId,
          textAnswer: patch.textAnswer !== undefined ? patch.textAnswer : current.textAnswer,
          matchSelections:
            patch.matchSelections !== undefined ? patch.matchSelections : current.matchSelections,
        },
      }
    })
  }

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
    const mode = getExamTimerMode(exam)
    const initialSeconds =
      mode === 'exam'
        ? Math.max(60, Math.round((exam.examDurationMinutes || 90) * 60))
        : getQuestionTimerSeconds(exam, prepared[0])

    setQuestions(prepared)
    setCurrentIndex(0)
    setDraftAnswers({})
    draftAnswersRef.current = {}
    setAnswers([])
    answersRef.current = []
    advancedForIndexRef.current = -1
    submittedRef.current = false
    setQuestionDuration(initialSeconds)
    setRemainingSeconds(initialSeconds)
    setShowNavigator(false)
    setConfirmSubmitOpen(false)
    questionStartTimeRef.current = Date.now()
    examStartTimeRef.current = Date.now()
    setPhase('taking')
  }

  const unansweredCountForExamMode = useMemo(() => {
    if (timerMode !== 'exam') return 0
    return questions.filter((q) => !isDraftAnswered(q, draftAnswers[q.id])).length
  }, [draftAnswers, questions, timerMode])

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
          <p className="mt-2 text-sm text-slate-500">تأكد من صحة الرابط أو تواصل مع المعلم.</p>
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
    const isExamTimer = getExamTimerMode(exam) === 'exam'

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
                <div className="text-xs font-semibold text-slate-500">
                  {isExamTimer ? 'مدة الامتحان' : 'الزمن الافتراضي/سؤال'}
                </div>
                <div className="mt-1 text-lg font-extrabold text-slate-900">
                  {getExamDurationLabel(exam)}
                </div>
              </div>
            </div>

            <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-sm leading-relaxed text-amber-900">
              <div className="font-extrabold">تعليمات هامة قبل البدء:</div>
              <ul className="mt-2 list-disc space-y-1 pr-5 text-xs sm:text-sm">
                <li>الأسئلة تظهر سؤالاً بسؤال وبترتيب عشوائي مختلف لكل طالب.</li>
                {isExamTimer ? (
                  <>
                    <li>
                      مدة الامتحان الكلية <strong>{getExamDurationLabel(exam)}</strong>، ويمكنك
                      التنقل بين الأسئلة ومراجعة إجاباتك من خريطة الأسئلة قبل التسليم.
                    </li>
                    <li>عند انتهاء وقت الامتحان يتم تسليم جميع إجاباتك تلقائياً.</li>
                  </>
                ) : (
                  <>
                    <li>
                      لكل سؤال مؤقت زمني خاص به، وعند انتهاء الوقت ينتقل تلقائياً للسؤال التالي.
                    </li>
                    <li>لا يمكن الرجوع إلى الأسئلة السابقة بعد الانتقال منها.</li>
                  </>
                )}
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
                  الفصل / المجموعة{' '}
                  <span className="text-xs font-medium text-slate-400">(اختياري)</span>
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
    const currentDraft = draftAnswers[currentQuestion.id] ?? EMPTY_DRAFT
    const isLastQuestion = currentIndex === questions.length - 1
    const isExamTimer = timerMode === 'exam'

    const answeredTotal = isExamTimer
      ? questions.length - unansweredCountForExamMode
      : currentIndex + 1
    const progressPercent = (answeredTotal / questions.length) * 100
    const timerPercent = questionDuration > 0 ? (remainingSeconds / questionDuration) * 100 : 0

    const isCritical = isExamTimer ? remainingSeconds <= 180 : remainingSeconds <= 7
    const isWarning = isExamTimer ? remainingSeconds <= 600 : remainingSeconds <= 15

    const timerBadgeClass = isCritical
      ? 'bg-rose-600 text-white animate-pulse ring-2 ring-rose-300'
      : isWarning
        ? 'bg-amber-500 text-white'
        : 'bg-emerald-600 text-white'

    const hasCurrentAnswer = isDraftAnswered(currentQuestion, currentDraft)
    const matchOptions =
      currentQuestion.shuffledRightOptions ??
      (currentQuestion.pairs ?? []).map((p) => p.right)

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
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="text-base font-extrabold text-slate-900">
                  سؤال {currentIndex + 1} من {questions.length}
                </span>
                {isExamTimer && (
                  <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-bold text-violet-700">
                    تم حل {answeredTotal} / {questions.length}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {isExamTimer && (
                <button
                  type="button"
                  onClick={() => setShowNavigator((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-extrabold text-slate-700 transition hover:border-violet-300 hover:text-violet-700"
                >
                  <Grid2x2 className="h-4 w-4" />
                  <span className="hidden sm:inline">خريطة الأسئلة</span>
                </button>
              )}
              <div
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 font-code text-base font-bold shadow-xs transition-colors sm:text-lg ${timerBadgeClass}`}
              >
                <Clock className="h-4 w-4 sm:h-5 sm:w-5" />
                <span>{formatSeconds(remainingSeconds)}</span>
              </div>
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
                  isCritical ? 'bg-rose-500' : isWarning ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${timerPercent}%` }}
              />
            </div>
          </div>

          {/* Question Navigator Grid (Exam Mode) */}
          {isExamTimer && showNavigator && (
            <div className="mt-4 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-600">
                <span>اضغط على رقم السؤال للانتقال إليه مباشرة:</span>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> مجاب
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-sm bg-white ring-1 ring-slate-300" /> غير مجاب
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-10">
                {questions.map((q, idx) => {
                  const isCurrent = idx === currentIndex
                  const answered = isDraftAnswered(q, draftAnswers[q.id])
                  const partial = isDraftPartiallyAnswered(q, draftAnswers[q.id])

                  let btnClass = 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-violet-50'
                  if (isCurrent) {
                    btnClass = 'bg-violet-700 text-white ring-2 ring-violet-300'
                  } else if (answered) {
                    btnClass = 'bg-emerald-500 text-white hover:bg-emerald-600'
                  } else if (partial) {
                    btnClass = 'bg-amber-400 text-amber-950 hover:bg-amber-500'
                  }

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setCurrentIndex(idx)
                        setShowNavigator(false)
                      }}
                      className={`flex h-9 items-center justify-center rounded-lg font-code text-xs font-bold transition ${btnClass}`}
                    >
                      {idx + 1}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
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

          {currentQuestion.imageUrl && (
            <div className="mt-5 flex justify-center">
              <img
                src={currentQuestion.imageUrl}
                alt="Exam diagram"
                className="max-h-72 rounded-xl border border-slate-200 bg-white p-2 object-contain shadow-xs"
              />
            </div>
          )}

          <div className="mt-6">
            {currentQuestion.type === 'match' ? (
              <div className="space-y-3" dir="ltr">
                <p className="text-right text-xs font-bold text-slate-500" dir="rtl">
                  اختر الإجابة المناسبة من القائمة لكل عنصر في العمود A:
                </p>
                {(currentQuestion.pairs ?? []).map((pair, idx) => {
                  const chosen = currentDraft.matchSelections[pair.id] ?? ''
                  return (
                    <div
                      key={pair.id}
                      className={`flex flex-col gap-3 rounded-2xl border-2 p-4 transition sm:flex-row sm:items-center sm:justify-between ${
                        chosen
                          ? 'border-violet-400 bg-violet-50/40'
                          : 'border-slate-200 bg-slate-50/40'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-extrabold text-white">
                          {idx + 1}
                        </span>
                        <span className="font-en break-words text-sm font-bold text-slate-900 sm:text-base">
                          {pair.left}
                        </span>
                      </div>

                      <select
                        value={chosen}
                        onChange={(e) =>
                          updateDraft(currentQuestion.id, {
                            matchSelections: {
                              ...currentDraft.matchSelections,
                              [pair.id]: e.target.value,
                            },
                          })
                        }
                        className="font-en min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 outline-none transition focus:border-violet-600 focus:ring-2 focus:ring-violet-100 sm:w-72"
                      >
                        <option value="">-- Choose match --</option>
                        {matchOptions.map((optText, optIdx) => (
                          <option key={`${pair.id}-${optIdx}`} value={optText}>
                            {optText}
                          </option>
                        ))}
                      </select>
                    </div>
                  )
                })}
              </div>
            ) : currentQuestion.type === 'complete' ? (
              <div>
                <label className="mb-2 block text-sm font-bold text-slate-700">
                  اكتب إجابتك بالإنجليزية:
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={currentDraft.textAnswer}
                  onChange={(e) =>
                    updateDraft(currentQuestion.id, { textAnswer: e.target.value })
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !isExamTimer) {
                      e.preventDefault()
                      advanceQuestionMode(false)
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
                  const isSelected = currentDraft.selectedOptionId === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        updateDraft(currentQuestion.id, { selectedOptionId: opt.id })
                      }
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

          <div className="mt-8 flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
            {isExamTimer ? (
              <>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentIndex === 0}
                    onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                    className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-extrabold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ArrowRight className="h-4 w-4" />
                    <span>السابق</span>
                  </button>
                  {!isLastQuestion && (
                    <button
                      type="button"
                      onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                      className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-violet-700 px-6 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-violet-800"
                    >
                      <span>التالي</span>
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (unansweredCountForExamMode > 0) {
                      setConfirmSubmitOpen(true)
                    } else {
                      submitFullExam(false)
                    }
                  }}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700"
                >
                  <Send className="h-4 w-4" />
                  <span>تسليم الامتحان</span>
                </button>
              </>
            ) : (
              <>
                <p className="text-xs font-medium text-slate-400">
                  {hasCurrentAnswer
                    ? 'تم اختيار إجابتك — يمكنك المتابعة أو تعديلها قبل انتهاء الوقت.'
                    : 'اختر إجابة أو اضغط التالي للانتقال (يمكن ترك السؤال بدون إجابة).'}
                </p>
                <button
                  type="button"
                  onClick={() => advanceQuestionMode(false)}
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
              </>
            )}
          </div>
        </section>

        <ConfirmModal
          open={confirmSubmitOpen}
          title="تأكيد تسليم الامتحان"
          message={`لديك ${unansweredCountForExamMode} سؤال لم تكتمل إجابته بعد. هل أنت متأكد من تسليم الامتحان الآن؟`}
          confirmText="نعم، سلّم الامتحان"
          cancelText="رجوع للمراجعة"
          danger={false}
          onConfirm={() => submitFullExam(false)}
          onCancel={() => setConfirmSubmitOpen(false)}
        />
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
          <h1 className="mt-4 text-2xl font-extrabold sm:text-3xl">تم تسليم الامتحان بنجاح!</h1>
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
              <div className="text-xs font-bold text-rose-700">إجابات خاطئة / جزئية</div>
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
