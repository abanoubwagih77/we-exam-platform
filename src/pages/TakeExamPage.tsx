import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Grid2x2,
  Loader2,
  Lock,
  Maximize2,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  User,
  XCircle,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CodeBlock } from '../components/CodeBlock'
import { QuestionTypeBadge } from '../components/QuestionTypeBadge'
import { ReviewList } from '../components/ReviewList'
import { useToast } from '../components/ToastContext'
import {
  getExamById,
  getPlatformSettings,
  markActiveSessionSubmitted,
  submitExamAttempt,
  upsertActiveSession,
} from '../services/examService'
import type { ActiveSession, Exam, Question, StudentAnswerRecord, Submission } from '../types/exam'
import {
  buildSessionId,
  buildSubmission,
  DEFAULT_CLASSES,
  formatSeconds,
  getExamDurationLabel,
  getExamMaxHelpers,
  getExamMaxViolations,
  getExamTimerMode,
  getExamTotalPoints,
  getQuestionTimerSeconds,
  gradeQuestion,
  pickFiftyFiftyEliminations,
  prepareExamQuestions,
} from '../utils/examUtils'

type ExamPhase = 'intro' | 'taking' | 'result'

interface DraftAnswer {
  selectedOptionId: string | null
  textAnswer: string
  matchSelections: Record<string, string>
}

interface SavedExamState {
  sessionId: string
  examId: string
  studentName: string
  studentClass: string
  questions: Question[]
  currentIndex: number
  draftAnswers: Record<string, DraftAnswer>
  eliminatedOptions: Record<string, string[]>
  helpersUsed: number
  violations: number
  startedAt: number
  expiresAt: number
  questionDuration: number
}

const EMPTY_DRAFT: DraftAnswer = {
  selectedOptionId: null,
  textAnswer: '',
  matchSelections: {},
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']
const HEARTBEAT_THROTTLE_MS = 12_000
const VIOLATION_DEBOUNCE_MS = 2_000

function getStorageKey(sessionId: string): string {
  return `we_exam_session_${sessionId}`
}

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

function safeRequestFullscreen() {
  const el = document.documentElement
  if (typeof el.requestFullscreen === 'function' && !document.fullscreenElement) {
    void el.requestFullscreen().catch(() => {})
  }
}

function safeExitFullscreen() {
  if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
    void document.exitFullscreen().catch(() => {})
  }
}

export function TakeExamPage() {
  const { examId } = useParams<{ examId: string }>()
  const { showToast } = useToast()

  const [exam, setExam] = useState<Exam | null>(null)
  const [availableClasses, setAvailableClasses] = useState<string[]>(DEFAULT_CLASSES)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [phase, setPhase] = useState<ExamPhase>('intro')
  const [studentName, setStudentName] = useState('')
  const [studentClass, setStudentClass] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  const [questions, setQuestions] = useState<Question[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [draftAnswers, setDraftAnswers] = useState<Record<string, DraftAnswer>>({})
  const [eliminatedOptions, setEliminatedOptions] = useState<Record<string, string[]>>({})
  const [helpersUsed, setHelpersUsed] = useState(0)
  const [violations, setViolations] = useState(0)

  const [showNavigator, setShowNavigator] = useState(false)
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false)
  const [fullscreenBlocked, setFullscreenBlocked] = useState(false)
  const [violationWarningOpen, setViolationWarningOpen] = useState(false)

  const [remainingSeconds, setRemainingSeconds] = useState(60)
  const [questionDuration, setQuestionDuration] = useState(60)
  const [answers, setAnswers] = useState<StudentAnswerRecord[]>([])

  const [submissionDraft, setSubmissionDraft] = useState<Omit<Submission, 'id'> | null>(null)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [saveError, setSaveError] = useState<string | null>(null)

  // Refs to prevent stale closures & duplicate actions
  const sessionIdRef = useRef<string>('')
  const startedAtRef = useRef<number>(Date.now())
  const expiresAtRef = useRef<number>(Date.now())
  const questionStartTimeRef = useRef<number>(Date.now())
  const draftAnswersRef = useRef<Record<string, DraftAnswer>>({})
  const eliminatedRef = useRef<Record<string, string[]>>({})
  const helpersUsedRef = useRef<number>(0)
  const violationsRef = useRef<number>(0)
  const currentIndexRef = useRef<number>(0)
  const answersRef = useRef<StudentAnswerRecord[]>([])
  const advancedForIndexRef = useRef<number>(-1)
  const submittedRef = useRef<boolean>(false)
  const wasInFullscreenRef = useRef<boolean>(false)
  const lastViolationAtRef = useRef<number>(0)
  const lastHeartbeatAtRef = useRef<number>(0)

  useEffect(() => {
    draftAnswersRef.current = draftAnswers
  }, [draftAnswers])
  useEffect(() => {
    eliminatedRef.current = eliminatedOptions
  }, [eliminatedOptions])
  useEffect(() => {
    helpersUsedRef.current = helpersUsed
  }, [helpersUsed])
  useEffect(() => {
    violationsRef.current = violations
  }, [violations])
  useEffect(() => {
    currentIndexRef.current = currentIndex
  }, [currentIndex])

  const timerMode = exam ? getExamTimerMode(exam) : 'question'
  const maxHelpers = exam ? getExamMaxHelpers(exam) : 5
  const maxViolations = exam ? getExamMaxViolations(exam) : 3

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
        const [examData, settings] = await Promise.all([
          getExamById(examId),
          getPlatformSettings().catch(() => ({ classes: [...DEFAULT_CLASSES], updatedAt: 0 })),
        ])
        if (active) {
          setExam(examData)
          setAvailableClasses(settings.classes)
          if (settings.classes.length > 0) {
            setStudentClass((prev) => prev || settings.classes[0])
          }
        }
      } catch (err) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'تعذّر تحميل بيانات الامتحان.')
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

  const saveLocalSession = useCallback(
    (overrides?: Partial<SavedExamState>) => {
      const sid = sessionIdRef.current
      if (!sid || !exam || submittedRef.current) return
      const payload: SavedExamState = {
        sessionId: sid,
        examId: exam.id,
        studentName: studentName.trim(),
        studentClass,
        questions,
        currentIndex: overrides?.currentIndex ?? currentIndexRef.current,
        draftAnswers: overrides?.draftAnswers ?? draftAnswersRef.current,
        eliminatedOptions: overrides?.eliminatedOptions ?? eliminatedRef.current,
        helpersUsed: overrides?.helpersUsed ?? helpersUsedRef.current,
        violations: overrides?.violations ?? violationsRef.current,
        startedAt: startedAtRef.current,
        expiresAt: expiresAtRef.current,
        questionDuration,
      }
      try {
        localStorage.setItem(getStorageKey(sid), JSON.stringify(payload))
      } catch {
        // Ignore quota errors
      }
    },
    [exam, questionDuration, questions, studentClass, studentName]
  )

  const sendHeartbeat = useCallback(
    (force = false, override?: { violations?: number; helpersUsed?: number; currentIndex?: number; answeredCount?: number }) => {
      const sid = sessionIdRef.current
      if (!sid || !exam || submittedRef.current) return
      const now = Date.now()
      if (!force && now - lastHeartbeatAtRef.current < HEARTBEAT_THROTTLE_MS) return
      lastHeartbeatAtRef.current = now

      const allDrafts = draftAnswersRef.current
      const computedAnswered =
        override?.answeredCount ??
        questions.filter((q) => isDraftAnswered(q, allDrafts[q.id])).length

      const session: ActiveSession = {
        id: sid,
        examId: exam.id,
        examTitle: exam.title,
        studentName: studentName.trim(),
        studentClass,
        status: 'in_progress',
        currentQuestionIndex: override?.currentIndex ?? currentIndexRef.current,
        totalQuestions: questions.length,
        answeredCount: computedAnswered,
        helpersUsed: override?.helpersUsed ?? helpersUsedRef.current,
        violations: override?.violations ?? violationsRef.current,
        startedAt: startedAtRef.current,
        lastActiveAt: now,
        expiresAt: expiresAtRef.current,
      }
      void upsertActiveSession(session).catch(() => {})
    },
    [exam, questions, studentClass, studentName]
  )

  const clearLocalSession = useCallback(() => {
    if (!sessionIdRef.current) return
    try {
      localStorage.removeItem(getStorageKey(sessionIdRef.current))
    } catch {
      // Ignore
    }
  }, [])

  const persistSubmission = useCallback(async (draft: Omit<Submission, 'id'>) => {
    setSaveState('saving')
    setSaveError(null)
    try {
      await submitExamAttempt(draft)
      setSaveState('saved')
      if (sessionIdRef.current) {
        void markActiveSessionSubmitted(sessionIdRef.current).catch(() => {})
      }
    } catch (err) {
      setSaveState('error')
      setSaveError(err instanceof Error ? err.message : 'تعذّر حفظ النتيجة، حاول مرة أخرى.')
    }
  }, [])

  const submitFullExam = useCallback(
    (
      timedOut: boolean,
      options?: {
        questionsOverride?: Question[]
        draftsOverride?: Record<string, DraftAnswer>
        autoSubmittedForViolation?: boolean
        violationsOverride?: number
        helpersOverride?: number
      }
    ) => {
      if (!exam) return
      const targetQuestions = options?.questionsOverride ?? questions
      if (targetQuestions.length === 0) return
      if (submittedRef.current) return
      submittedRef.current = true

      const allDrafts = options?.draftsOverride ?? draftAnswersRef.current
      const graded = targetQuestions.map((q) => {
        const draft = allDrafts[q.id] ?? EMPTY_DRAFT
        return gradeQuestion(q, {
          selectedOptionId: draft.selectedOptionId,
          textAnswer: draft.textAnswer,
          matchSelections: draft.matchSelections,
          timedOut,
          timeSpentSeconds: 0,
        })
      })

      const totalElapsed = Math.max(0, Math.round((Date.now() - startedAtRef.current) / 1000))
      const maxSeconds = Math.max(60, Math.round((exam.examDurationMinutes || 90) * 60))
      const clampedTotal = timedOut ? maxSeconds : Math.min(totalElapsed, maxSeconds)

      const finalHelpers = options?.helpersOverride ?? helpersUsedRef.current
      const finalViolations = options?.violationsOverride ?? violationsRef.current

      const submission = buildSubmission(
        exam,
        studentName,
        studentClass,
        graded,
        clampedTotal,
        {
          helpersUsed: finalHelpers,
          tabSwitchViolations: finalViolations,
          autoSubmittedForViolation: options?.autoSubmittedForViolation,
        }
      )

      clearLocalSession()
      safeExitFullscreen()
      setFullscreenBlocked(false)
      setViolationWarningOpen(false)
      setConfirmSubmitOpen(false)
      setShowNavigator(false)
      setAnswers(graded)
      setSubmissionDraft(submission)
      setPhase('result')
      void persistSubmission(submission)
    },
    [clearLocalSession, exam, persistSubmission, questions, studentClass, studentName]
  )

  const advanceQuestionMode = useCallback(
    (timedOut: boolean, extraMeta?: { autoSubmittedForViolation?: boolean; violationsOverride?: number }) => {
      if (!exam || questions.length === 0) return
      if (extraMeta?.autoSubmittedForViolation) {
        submitFullExam(false, {
          autoSubmittedForViolation: true,
          violationsOverride: extraMeta.violationsOverride,
        })
        return
      }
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
        submittedRef.current = true
        const submission = buildSubmission(exam, studentName, studentClass, updatedAnswers, undefined, {
          helpersUsed: helpersUsedRef.current,
          tabSwitchViolations: violationsRef.current,
        })
        clearLocalSession()
        safeExitFullscreen()
        setFullscreenBlocked(false)
        setViolationWarningOpen(false)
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
      saveLocalSession({ currentIndex: nextIndex })
      sendHeartbeat(false, { currentIndex: nextIndex })
    },
    [
      clearLocalSession,
      currentIndex,
      exam,
      persistSubmission,
      questionDuration,
      questions,
      saveLocalSession,
      sendHeartbeat,
      studentClass,
      studentName,
      submitFullExam,
    ]
  )

  // Countdown timer effect for BOTH modes
  useEffect(() => {
    if (phase !== 'taking' || questions.length === 0) return

    const timerId = window.setInterval(() => {
      if (timerMode === 'exam') {
        const left = Math.max(0, Math.round((expiresAtRef.current - Date.now()) / 1000))
        setRemainingSeconds(left)
        if (left <= 0) {
          window.clearInterval(timerId)
          submitFullExam(true)
        }
      } else {
        setRemainingSeconds((prev) => {
          if (prev <= 1) {
            window.clearInterval(timerId)
            window.setTimeout(() => advanceQuestionMode(true), 0)
            return 0
          }
          return prev - 1
        })
      }
    }, 1000)

    return () => window.clearInterval(timerId)
  }, [phase, timerMode, currentIndex, questions.length, advanceQuestionMode, submitFullExam])

  // Auto-save to localStorage + throttled heartbeat on state change
  useEffect(() => {
    if (phase !== 'taking' || submittedRef.current) return
    saveLocalSession()
    sendHeartbeat(false)
  }, [phase, currentIndex, draftAnswers, eliminatedOptions, helpersUsed, saveLocalSession, sendHeartbeat])

  // Proctoring: beforeunload, copy/paste/contextmenu, fullscreenchange, visibilitychange & blur
  useEffect(() => {
    if (phase !== 'taking') return

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (submittedRef.current) return
      e.preventDefault()
      e.returnValue = ''
    }

    const handleBlockCopy = (e: ClipboardEvent) => {
      e.preventDefault()
    }

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault()
    }

    const handlePaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      e.preventDefault()
    }

    const recordViolation = () => {
      if (submittedRef.current) return
      const now = Date.now()
      if (now - lastViolationAtRef.current < VIOLATION_DEBOUNCE_MS) return
      lastViolationAtRef.current = now

      const nextCount = violationsRef.current + 1
      violationsRef.current = nextCount
      setViolations(nextCount)
      saveLocalSession({ violations: nextCount })
      sendHeartbeat(true, { violations: nextCount })

      if (maxViolations > 0 && nextCount >= maxViolations) {
        if (timerMode === 'exam') {
          submitFullExam(false, {
            autoSubmittedForViolation: true,
            violationsOverride: nextCount,
          })
        } else {
          advanceQuestionMode(false, {
            autoSubmittedForViolation: true,
            violationsOverride: nextCount,
          })
        }
      } else {
        setViolationWarningOpen(true)
      }
    }

    const handleVisibilityChange = () => {
      if (document.hidden) {
        recordViolation()
      }
    }

    const handleWindowBlur = () => {
      recordViolation()
    }

    const handleFullscreenChange = () => {
      if (document.fullscreenElement) {
        wasInFullscreenRef.current = true
        setFullscreenBlocked(false)
      } else if (wasInFullscreenRef.current && !submittedRef.current) {
        setFullscreenBlocked(true)
        recordViolation()
      }
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    document.addEventListener('copy', handleBlockCopy)
    document.addEventListener('cut', handleBlockCopy)
    document.addEventListener('paste', handlePaste)
    document.addEventListener('contextmenu', handleContextMenu)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('blur', handleWindowBlur)
    document.addEventListener('fullscreenchange', handleFullscreenChange)

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
      document.removeEventListener('copy', handleBlockCopy)
      document.removeEventListener('cut', handleBlockCopy)
      document.removeEventListener('paste', handlePaste)
      document.removeEventListener('contextmenu', handleContextMenu)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('blur', handleWindowBlur)
      document.removeEventListener('fullscreenchange', handleFullscreenChange)
    }
  }, [advanceQuestionMode, maxViolations, phase, saveLocalSession, sendHeartbeat, submitFullExam, timerMode])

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

  function handleUseHelper(question: Question) {
    if (helpersUsed >= maxHelpers) return
    if (eliminatedOptions[question.id]?.length) return
    const toEliminate = pickFiftyFiftyEliminations(question)
    if (toEliminate.length === 0) return

    const nextHelpers = helpersUsed + 1
    setHelpersUsed(nextHelpers)
    setEliminatedOptions((prev) => ({ ...prev, [question.id]: toEliminate }))

    const currentSelected = draftAnswers[question.id]?.selectedOptionId
    if (currentSelected && toEliminate.includes(currentSelected)) {
      updateDraft(question.id, { selectedOptionId: null })
    }
    showToast('تم حذف إجابتين خاطئتين! اختر الإجابة الصحيحة من المتبقي.', 'info')
  }

  function handleStartExam(e: FormEvent) {
    e.preventDefault()
    if (!exam) return

    const trimmedName = studentName.trim()
    if (trimmedName.length < 2) {
      setFormError('من فضلك أدخل اسمك بالكامل (حرفين على الأقل).')
      return
    }
    if (!studentClass.trim()) {
      setFormError('من فضلك اختر الفصل.')
      return
    }
    setFormError(null)

    const sid = buildSessionId(exam.id, trimmedName, studentClass)
    sessionIdRef.current = sid
    submittedRef.current = false
    advancedForIndexRef.current = -1
    wasInFullscreenRef.current = false
    lastViolationAtRef.current = 0
    lastHeartbeatAtRef.current = 0

    // Attempt to enter fullscreen immediately on user gesture
    safeRequestFullscreen()

    // Check for saved resumable session in localStorage
    let saved: SavedExamState | null = null
    try {
      const raw = localStorage.getItem(getStorageKey(sid))
      if (raw) {
        const parsed = JSON.parse(raw) as SavedExamState
        if (parsed && parsed.examId === exam.id && Array.isArray(parsed.questions) && parsed.questions.length > 0) {
          saved = parsed
        }
      }
    } catch {
      saved = null
    }

    const mode = getExamTimerMode(exam)

    if (saved) {
      const now = Date.now()
      const leftSeconds = mode === 'exam' ? Math.max(0, Math.round((saved.expiresAt - now) / 1000)) : saved.questionDuration

      if (mode === 'exam' && leftSeconds <= 0) {
        startedAtRef.current = saved.startedAt
        expiresAtRef.current = saved.expiresAt
        setQuestions(saved.questions)
        draftAnswersRef.current = saved.draftAnswers
        helpersUsedRef.current = saved.helpersUsed ?? 0
        violationsRef.current = saved.violations ?? 0
        submitFullExam(true, {
          questionsOverride: saved.questions,
          draftsOverride: saved.draftAnswers,
          helpersOverride: saved.helpersUsed ?? 0,
          violationsOverride: saved.violations ?? 0,
        })
        return
      }

      startedAtRef.current = saved.startedAt
      expiresAtRef.current = saved.expiresAt
      draftAnswersRef.current = saved.draftAnswers ?? {}
      eliminatedRef.current = saved.eliminatedOptions ?? {}
      helpersUsedRef.current = saved.helpersUsed ?? 0
      violationsRef.current = saved.violations ?? 0
      currentIndexRef.current = Math.min(saved.currentIndex ?? 0, saved.questions.length - 1)
      questionStartTimeRef.current = Date.now()

      setQuestions(saved.questions)
      setCurrentIndex(currentIndexRef.current)
      setDraftAnswers(saved.draftAnswers ?? {})
      setEliminatedOptions(saved.eliminatedOptions ?? {})
      setHelpersUsed(saved.helpersUsed ?? 0)
      setViolations(saved.violations ?? 0)
      setQuestionDuration(saved.questionDuration)
      setRemainingSeconds(leftSeconds)
      setPhase('taking')
      showToast('تم استكمال امتحانك تلقائياً من حيث توقفت!', 'info')
      window.setTimeout(() => sendHeartbeat(true), 0)
      return
    }

    // Fresh exam attempt
    const prepared = prepareExamQuestions(exam)
    const initialSeconds =
      mode === 'exam'
        ? Math.max(60, Math.round((exam.examDurationMinutes || 90) * 60))
        : getQuestionTimerSeconds(exam, prepared[0])
    const now = Date.now()

    startedAtRef.current = now
    expiresAtRef.current = now + initialSeconds * 1000
    questionStartTimeRef.current = now
    draftAnswersRef.current = {}
    eliminatedRef.current = {}
    helpersUsedRef.current = 0
    violationsRef.current = 0
    currentIndexRef.current = 0

    setQuestions(prepared)
    setCurrentIndex(0)
    setDraftAnswers({})
    setEliminatedOptions({})
    setHelpersUsed(0)
    setViolations(0)
    setAnswers([])
    answersRef.current = []
    setQuestionDuration(initialSeconds)
    setRemainingSeconds(initialSeconds)
    setShowNavigator(false)
    setConfirmSubmitOpen(false)
    setFullscreenBlocked(false)
    setViolationWarningOpen(false)
    setPhase('taking')

    // Save initial state immediately
    try {
      const initialSaved: SavedExamState = {
        sessionId: sid,
        examId: exam.id,
        studentName: trimmedName,
        studentClass,
        questions: prepared,
        currentIndex: 0,
        draftAnswers: {},
        eliminatedOptions: {},
        helpersUsed: 0,
        violations: 0,
        startedAt: now,
        expiresAt: now + initialSeconds * 1000,
        questionDuration: initialSeconds,
      }
      localStorage.setItem(getStorageKey(sid), JSON.stringify(initialSaved))
    } catch {
      // Ignore
    }

    void upsertActiveSession({
      id: sid,
      examId: exam.id,
      examTitle: exam.title,
      studentName: trimmedName,
      studentClass,
      status: 'in_progress',
      currentQuestionIndex: 0,
      totalQuestions: prepared.length,
      answeredCount: 0,
      helpersUsed: 0,
      violations: 0,
      startedAt: now,
      lastActiveAt: now,
      expiresAt: now + initialSeconds * 1000,
    }).catch(() => {})
  }

  const unansweredIndices = useMemo(() => {
    if (timerMode !== 'exam') return []
    const list: number[] = []
    questions.forEach((q, idx) => {
      if (!isDraftAnswered(q, draftAnswers[q.id])) list.push(idx)
    })
    return list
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
                <li>الأسئلة تظهر بترتيب عشوائي مختلف لكل طالب، ويتم حفظ إجاباتك تلقائياً أولاً بأول.</li>
                {maxHelpers > 0 && (
                  <li>
                    لديك <strong>{maxHelpers} مساعدات (50/50)</strong> لحذف إجابتين خاطئتين في
                    أسئلة الاختيار من متعدد.
                  </li>
                )}
                <li>
                  سيعمل الامتحان في وضع <strong>الشاشة الكاملة (Fullscreen)</strong>، ويمنع الخروج
                  أو تبديل التطبيقات —
                  {maxViolations > 0
                    ? ` الخروج ${maxViolations} مرات يؤدي لتسليم الامتحان تلقائياً وتسجيل المخالفة للمعلم.`
                    : ' وأي محاولة خروج يتم تسجيلها مباشرة لدى المعلم.'}
                </li>
                {isExamTimer && (
                  <li>
                    يمكنك التنقل بين الأسئلة ومراجعة إجاباتك من خريطة الأسئلة خلال مدة{' '}
                    <strong>{getExamDurationLabel(exam)}</strong>.
                  </li>
                )}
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
                      if (formError) setFormError(null)
                    }}
                    placeholder="اكتب اسمك الثلاثي أو الرباعي..."
                    className="min-h-[52px] w-full rounded-xl border border-slate-300 bg-white pr-11 pl-4 text-base font-semibold text-slate-900 outline-none transition focus:border-violet-600 focus:ring-2 focus:ring-violet-100"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="studentClass"
                  className="mb-1.5 block text-sm font-extrabold text-slate-800"
                >
                  الفصل <span className="text-rose-600">*</span>
                </label>
                <select
                  id="studentClass"
                  required
                  value={studentClass}
                  onChange={(e) => {
                    setStudentClass(e.target.value)
                    if (formError) setFormError(null)
                  }}
                  className="min-h-[50px] w-full rounded-xl border border-slate-300 bg-white px-4 text-base font-bold text-slate-900 outline-none transition focus:border-violet-600 focus:ring-2 focus:ring-violet-100"
                >
                  {availableClasses.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>

              {formError && <p className="text-xs font-bold text-rose-600">{formError}</p>}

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
    const eliminatedForCurrent = eliminatedOptions[currentQuestion.id] ?? []
    const isLastQuestion = currentIndex === questions.length - 1
    const isExamTimer = timerMode === 'exam'

    const answeredTotal = isExamTimer
      ? questions.length - unansweredIndices.length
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

    const canUseFiftyFifty =
      maxHelpers > 0 &&
      (currentQuestion.type === 'mcq' || currentQuestion.type === 'essay_mcq') &&
      (currentQuestion.options?.length ?? 0) >= 3
    const alreadyUsedOnCurrent = eliminatedForCurrent.length > 0
    const helpersLeft = Math.max(0, maxHelpers - helpersUsed)

    const matchOptions =
      currentQuestion.shuffledRightOptions ?? (currentQuestion.pairs ?? []).map((p) => p.right)

    return (
      <main className="mx-auto max-w-3xl select-none px-4 py-5 sm:py-8">
        {/* Sticky status bar */}
        <div className="sticky top-[72px] z-20 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-500">
                <User className="h-3.5 w-3.5" />
                <span className="truncate">{studentName}</span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
                  {studentClass}
                </span>
                {violations > 0 && (
                  <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 text-rose-700">
                    <ShieldAlert className="h-3 w-3" />
                    مخالفات: {violations}
                    {maxViolations > 0 ? `/${maxViolations}` : ''}
                  </span>
                )}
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
              {maxHelpers > 0 && (
                <span
                  className="hidden items-center gap-1 rounded-xl bg-amber-50 px-3 py-2 text-xs font-extrabold text-amber-800 ring-1 ring-amber-200 sm:inline-flex"
                  title="المساعدات المتبقية (50/50)"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{helpersLeft}/{maxHelpers}</span>
                </span>
              )}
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

          {/* Question Navigator Grid */}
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
            <div className="flex flex-wrap items-center gap-2">
              <QuestionTypeBadge type={currentQuestion.type} />
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-extrabold text-slate-700">
                {currentQuestion.points} {currentQuestion.points === 1 ? 'درجة' : 'درجات'}
              </span>
            </div>

            {canUseFiftyFifty && (
              <button
                type="button"
                disabled={alreadyUsedOnCurrent || helpersLeft <= 0}
                onClick={() => handleUseHelper(currentQuestion)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                  alreadyUsedOnCurrent
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                    : helpersLeft <= 0
                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      : 'bg-amber-400 text-amber-950 shadow-xs hover:bg-amber-500 active:scale-[0.98]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {alreadyUsedOnCurrent
                    ? 'تم استخدام المساعدة'
                    : helpersLeft <= 0
                      ? 'انتهت المساعدات'
                      : `مساعدة 50/50 (${helpersLeft})`}
                </span>
              </button>
            )}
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
                  className="font-en min-h-[58px] w-full select-text rounded-2xl border-2 border-slate-200 bg-slate-50 px-5 text-base font-semibold text-slate-900 outline-none transition focus:border-violet-600 focus:bg-white focus:ring-4 focus:ring-violet-100"
                  autoFocus
                />
              </div>
            ) : (
              <div className="space-y-3" dir="ltr">
                {(currentQuestion.options ?? []).map((opt, idx) => {
                  const isEliminated = eliminatedForCurrent.includes(opt.id)
                  const isSelected = !isEliminated && currentDraft.selectedOptionId === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isEliminated}
                      onClick={() =>
                        updateDraft(currentQuestion.id, { selectedOptionId: opt.id })
                      }
                      className={`flex min-h-[60px] w-full items-center gap-4 rounded-2xl border-2 px-4 py-3.5 text-left transition ${
                        isEliminated
                          ? 'pointer-events-none border-slate-100 bg-slate-100 text-slate-400 line-through opacity-45'
                          : isSelected
                            ? 'border-violet-600 bg-violet-50 text-violet-950 shadow-xs ring-2 ring-violet-200 active:scale-[0.99]'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-violet-300 hover:bg-slate-50 active:scale-[0.99]'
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
                    if (unansweredIndices.length > 0) {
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
                  {isDraftAnswered(currentQuestion, currentDraft)
                    ? 'تم اختيار إجابتك — يمكنك المتابعة أو تعديلها قبل انتهاء الوقت.'
                    : 'اختر إجابة أو اضغط التالي للانتقال.'}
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

        {/* Enhanced Unanswered Questions Warning Modal */}
        {confirmSubmitOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-slate-200">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <AlertTriangle className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900">
                    انتبه! لديك {unansweredIndices.length} سؤال لم تكتمل إجابته
                  </h3>
                  <p className="text-xs font-medium text-slate-500">
                    اضغط على رقم أي سؤال للرجوع إليه وحله قبل التسليم:
                  </p>
                </div>
              </div>

              <div className="mt-4 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex flex-wrap gap-2">
                  {unansweredIndices.map((idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setCurrentIndex(idx)
                        setConfirmSubmitOpen(false)
                      }}
                      className="flex h-10 min-w-[44px] items-center justify-center rounded-lg border border-amber-300 bg-amber-50 px-2.5 font-code text-sm font-extrabold text-amber-900 transition hover:bg-amber-200"
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmSubmitOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
                >
                  رجوع للحل
                </button>
                <button
                  type="button"
                  onClick={() => submitFullExam(false)}
                  className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-emerald-700"
                >
                  تسليم الامتحان رغم ذلك
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Fullscreen Lock Overlay */}
        {fullscreenBlocked && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/95 p-6 text-center text-white backdrop-blur-md">
            <div className="max-w-md rounded-3xl border border-rose-500/40 bg-slate-900 p-8 shadow-2xl">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-400">
                <Maximize2 className="h-8 w-8" />
              </div>
              <h2 className="mt-5 text-2xl font-extrabold">
                ممنوع الخروج من الشاشة الكاملة!
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                أنت حالياً داخل امتحان فعلي. تم تسجيل محاولة الخروج لدى المعلم (
                <strong className="text-rose-400">{violations}</strong>
                {maxViolations > 0 ? ` من ${maxViolations}` : ''}). اضغط بالأسفل للعودة فوراً.
              </p>
              <button
                type="button"
                onClick={() => {
                  safeRequestFullscreen()
                  setFullscreenBlocked(false)
                }}
                className="mt-6 inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 py-3 text-base font-extrabold text-white transition hover:bg-violet-500"
              >
                <Maximize2 className="h-5 w-5" />
                <span>العودة لوضع الشاشة الكاملة</span>
              </button>
            </div>
          </div>
        )}

        {/* Violation Warning Modal */}
        {violationWarningOpen && !fullscreenBlocked && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-rose-950/85 p-6 text-center backdrop-blur-sm">
            <div className="max-w-md rounded-3xl border-2 border-rose-400 bg-white p-7 shadow-2xl">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
                <ShieldAlert className="h-9 w-9" />
              </div>
              <h2 className="mt-4 text-xl font-extrabold text-rose-700">
                تحذير! تم رصد خروجك من الامتحان
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
                ممنوع التبديل إلى تطبيق أو نافذة أخرى أثناء الامتحان. تم تسجيل هذه المحاولة لدى
                المعلم فوراً.
              </p>
              <div className="mt-4 rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-extrabold text-rose-800 ring-1 ring-rose-200">
                عدد المخالفات: {violations}
                {maxViolations > 0 ? ` من ${maxViolations} (بعدها يتم التسليم تلقائياً!)` : ''}
              </div>
              <button
                type="button"
                onClick={() => {
                  safeRequestFullscreen()
                  setViolationWarningOpen(false)
                }}
                className="mt-5 min-h-[48px] w-full rounded-xl bg-rose-600 px-5 py-3 text-sm font-extrabold text-white hover:bg-rose-700"
              >
                العودة للامتحان الآن
              </button>
            </div>
          </div>
        )}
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
            {result.autoSubmittedForViolation
              ? 'تم تسليم الامتحان تلقائياً لتجاوز حد الخروج'
              : 'تم تسليم الامتحان بنجاح!'}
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

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-6 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-violet-800"
            >
              <ArrowRight className="h-4 w-4" />
              <span>العودة للامتحانات المتاحة</span>
            </Link>
            {exam.showLeaderboardPublic && (
              <Link
                to={`/leaderboard/${exam.id}`}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-amber-600"
              >
                <Award className="h-4 w-4" />
                <span>عرض لوحة الأوائل</span>
              </Link>
            )}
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
