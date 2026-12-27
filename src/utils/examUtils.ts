import type {
  Exam,
  MatchPair,
  Question,
  QuestionAnalyticsItem,
  QuestionOption,
  QuestionType,
  StudentAnswerRecord,
  Submission,
  TimerMode,
} from '../types/exam'

export const TRUE_OPTION_ID = 'opt-true'
export const FALSE_OPTION_ID = 'opt-false'
export const DEFAULT_CLASSES = ['A1', 'A2']

export function createTrueFalseOptions(): QuestionOption[] {
  return [
    { id: TRUE_OPTION_ID, text: 'True' },
    { id: FALSE_OPTION_ID, text: 'False' },
  ]
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function roundPoints(value: number): number {
  return Math.round(value * 100) / 100
}

export function normalizeClassName(value?: string): string {
  return (value ?? '').trim().replace(/\s+/g, '').toUpperCase()
}

export function getExamMaxHelpers(exam: Pick<Exam, 'maxHelpers'>): number {
  if (typeof exam.maxHelpers === 'number' && Number.isFinite(exam.maxHelpers)) {
    return Math.max(0, Math.round(exam.maxHelpers))
  }
  return 5
}

export function getExamMaxViolations(exam: Pick<Exam, 'maxTabSwitchViolations'>): number {
  if (
    typeof exam.maxTabSwitchViolations === 'number' &&
    Number.isFinite(exam.maxTabSwitchViolations)
  ) {
    return Math.max(0, Math.round(exam.maxTabSwitchViolations))
  }
  return 3
}

/**
 * Generates a deterministic, Firestore-safe document ID from examId + studentName + class.
 * Uses FNV-1a 32-bit hashing so Arabic names and spaces are safely encoded.
 */
export function buildSessionId(examId: string, studentName: string, studentClass: string): string {
  const safeExam = examId.replace(/[^a-zA-Z0-9_-]/g, '_')
  const key = `${examId}::${studentName.trim().replace(/\s+/g, ' ').toLowerCase()}::${normalizeClassName(studentClass)}`
  let hash = 0x811c9dc5
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0')
  return `${safeExam}__${hex}_${key.length}`
}

/**
 * Picks up to 2 random wrong option IDs for 50/50 lifeline elimination.
 * Only applies to mcq / essay_mcq questions with 3+ choices.
 */
export function pickFiftyFiftyEliminations(question: Question): string[] {
  if (question.type !== 'mcq' && question.type !== 'essay_mcq') return []
  const options = question.options ?? []
  if (options.length < 3 || !question.correctOptionId) return []
  const wrongIds = options.filter((o) => o.id !== question.correctOptionId).map((o) => o.id)
  if (wrongIds.length === 0) return []
  const countToEliminate = options.length >= 4 ? 2 : 1
  return shuffleArray(wrongIds).slice(0, countToEliminate)
}

export function rankSubmissions(submissions: Submission[]): Submission[] {
  return [...submissions].sort((a, b) => {
    if (b.percentage !== a.percentage) return b.percentage - a.percentage
    if (b.earnedPoints !== a.earnedPoints) return b.earnedPoints - a.earnedPoints
    if (a.totalTimeSeconds !== b.totalTimeSeconds) return a.totalTimeSeconds - b.totalTimeSeconds
    return a.submittedAt - b.submittedAt
  })
}

function getQuestionCorrectSummary(question: Question): string {
  if (question.type === 'complete') {
    return (question.acceptedAnswers ?? []).join(' / ')
  }
  if (question.type === 'match') {
    return (question.pairs ?? []).map((p) => `${p.left} → ${p.right}`).join(' | ')
  }
  const opt = (question.options ?? []).find((o) => o.id === question.correctOptionId)
  return opt?.text ?? ''
}

export function computeQuestionAnalytics(
  exam: Exam,
  submissions: Submission[]
): QuestionAnalyticsItem[] {
  const statsMap = new Map<
    string,
    { attempts: number; correctCount: number; incorrectCount: number }
  >()

  for (const sub of submissions) {
    for (const ans of sub.answers) {
      const entry = statsMap.get(ans.questionId) ?? {
        attempts: 0,
        correctCount: 0,
        incorrectCount: 0,
      }
      entry.attempts += 1
      if (ans.isCorrect) {
        entry.correctCount += 1
      } else {
        entry.incorrectCount += 1
      }
      statsMap.set(ans.questionId, entry)
    }
  }

  const items: QuestionAnalyticsItem[] = exam.questions.map((q, idx) => {
    const entry = statsMap.get(q.id) ?? { attempts: 0, correctCount: 0, incorrectCount: 0 }
    const errorRate =
      entry.attempts > 0 ? Math.round((entry.incorrectCount / entry.attempts) * 100) : 0
    return {
      questionId: q.id,
      index: idx + 1,
      prompt: q.prompt,
      questionType: q.type,
      code: q.code,
      imageUrl: q.imageUrl,
      attempts: entry.attempts,
      correctCount: entry.correctCount,
      incorrectCount: entry.incorrectCount,
      errorRate,
      correctSummary: getQuestionCorrectSummary(q),
    }
  })

  return items.sort((a, b) => {
    if (b.errorRate !== a.errorRate) return b.errorRate - a.errorRate
    if (b.incorrectCount !== a.incorrectCount) return b.incorrectCount - a.incorrectCount
    return a.index - b.index
  })
}

export function shuffleArray<T>(arr: T[]): T[] {
  const result = [...arr]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const temp = result[i]
    result[i] = result[j]
    result[j] = temp
  }
  return result
}

export function getExamTimerMode(exam: Pick<Exam, 'timerMode'>): TimerMode {
  return exam.timerMode ?? 'question'
}

export function getExamDurationLabel(
  exam: Pick<Exam, 'timerMode' | 'examDurationMinutes' | 'defaultQuestionTimerSeconds'>
): string {
  if (getExamTimerMode(exam) === 'exam') {
    const mins = Math.max(1, Math.round(exam.examDurationMinutes || 90))
    return `${mins} دقيقة`
  }
  return `${Math.max(5, Math.round(exam.defaultQuestionTimerSeconds || 60))}ث / سؤال`
}

export function prepareExamQuestions(exam: Exam): Question[] {
  const cloned = exam.questions.map((q) => {
    const base: Question = {
      ...q,
      options: q.options ? q.options.map((opt) => ({ ...opt })) : undefined,
      pairs: q.pairs ? q.pairs.map((p) => ({ ...p })) : undefined,
      acceptedAnswers: q.acceptedAnswers ? [...q.acceptedAnswers] : undefined,
    }
    if (
      exam.shuffleOptions &&
      (base.type === 'mcq' || base.type === 'essay_mcq') &&
      base.options &&
      base.options.length > 1
    ) {
      base.options = shuffleArray(base.options)
    }
    if (base.type === 'match' && base.pairs && base.pairs.length > 0) {
      const rightPool = [...base.pairs.map((p) => p.right), ...(base.distractors ?? [])]
      if (exam.shuffleOptions && base.pairs.length > 1) {
        base.pairs = shuffleArray(base.pairs)
      }
      base.shuffledRightOptions = shuffleArray(rightPool)
    }
    return base
  })

  return exam.shuffleQuestions ? shuffleArray(cloned) : cloned
}

function normalizeAnswerText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase()
}

export function gradeQuestion(
  question: Question,
  input: {
    selectedOptionId?: string | null
    textAnswer?: string
    matchSelections?: Record<string, string>
    timedOut: boolean
    timeSpentSeconds: number
  }
): StudentAnswerRecord {
  const selectedOptionId = input.selectedOptionId ?? null
  const textAnswer = (input.textAnswer ?? '').trim()
  const matchSelections = input.matchSelections ? { ...input.matchSelections } : undefined
  const pointsPossible = Math.max(0, Number(question.points) || 0)

  let isCorrect = false
  let pointsEarned = 0

  if (question.type === 'complete') {
    const normalizedInput = normalizeAnswerText(textAnswer)
    const accepted = (question.acceptedAnswers ?? []).map(normalizeAnswerText).filter(Boolean)
    isCorrect = normalizedInput.length > 0 && accepted.includes(normalizedInput)
    pointsEarned = isCorrect ? pointsPossible : 0
  } else if (question.type === 'match') {
    const pairs = question.pairs ?? []
    if (pairs.length > 0) {
      let matched = 0
      for (const pair of pairs) {
        const chosen = (matchSelections?.[pair.id] ?? '').trim()
        if (chosen && normalizeAnswerText(chosen) === normalizeAnswerText(pair.right)) {
          matched += 1
        }
      }
      isCorrect = matched === pairs.length
      pointsEarned = roundPoints((matched / pairs.length) * pointsPossible)
    }
  } else {
    isCorrect =
      Boolean(selectedOptionId) &&
      Boolean(question.correctOptionId) &&
      selectedOptionId === question.correctOptionId
    pointsEarned = isCorrect ? pointsPossible : 0
  }

  return {
    questionId: question.id,
    questionType: question.type,
    prompt: question.prompt,
    code: question.code,
    imageUrl: question.imageUrl,
    options: question.options ? question.options.map((opt) => ({ ...opt })) : undefined,
    correctOptionId: question.correctOptionId,
    pairs: question.pairs ? question.pairs.map((p) => ({ ...p })) : undefined,
    acceptedAnswers: question.acceptedAnswers ? [...question.acceptedAnswers] : undefined,
    explanation: question.explanation,
    selectedOptionId,
    textAnswer,
    ...(question.type === 'match' ? { matchSelections: matchSelections ?? {} } : {}),
    isCorrect,
    timedOut: input.timedOut,
    pointsPossible,
    pointsEarned,
    timeSpentSeconds: Math.max(0, Math.round(input.timeSpentSeconds)),
  }
}

export function isRecordUnanswered(ans: StudentAnswerRecord): boolean {
  if (ans.questionType === 'complete') {
    return ans.textAnswer.trim().length === 0
  }
  if (ans.questionType === 'match') {
    return Object.values(ans.matchSelections ?? {}).filter((v) => v.trim().length > 0).length === 0
  }
  return !ans.selectedOptionId
}

export function buildSubmission(
  exam: Exam,
  studentName: string,
  studentClass: string | undefined,
  answers: StudentAnswerRecord[],
  overrideTotalTimeSeconds?: number,
  meta?: {
    helpersUsed?: number
    tabSwitchViolations?: number
    autoSubmittedForViolation?: boolean
  }
): Omit<Submission, 'id'> {
  let totalPoints = 0
  let earnedPoints = 0
  let correctCount = 0
  let wrongCount = 0
  let unansweredCount = 0
  let totalTimeSeconds = 0

  for (const ans of answers) {
    totalPoints += ans.pointsPossible
    earnedPoints += ans.pointsEarned
    totalTimeSeconds += ans.timeSpentSeconds

    if (isRecordUnanswered(ans)) {
      unansweredCount += 1
    } else if (ans.isCorrect) {
      correctCount += 1
    } else {
      wrongCount += 1
    }
  }

  totalPoints = roundPoints(totalPoints)
  earnedPoints = roundPoints(earnedPoints)
  const percentage = totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 100) : 0
  const trimmedClass = studentClass?.trim()

  return {
    examId: exam.id,
    examTitle: exam.title,
    studentName: studentName.trim(),
    ...(trimmedClass ? { studentClass: trimmedClass } : {}),
    answers,
    totalPoints,
    earnedPoints,
    percentage,
    correctCount,
    wrongCount,
    unansweredCount,
    totalTimeSeconds:
      typeof overrideTotalTimeSeconds === 'number'
        ? Math.max(0, Math.round(overrideTotalTimeSeconds))
        : totalTimeSeconds,
    ...(typeof meta?.helpersUsed === 'number' ? { helpersUsed: meta.helpersUsed } : {}),
    ...(typeof meta?.tabSwitchViolations === 'number'
      ? { tabSwitchViolations: meta.tabSwitchViolations }
      : {}),
    ...(meta?.autoSubmittedForViolation ? { autoSubmittedForViolation: true } : {}),
    submittedAt: Date.now(),
  }
}

export function getExamTotalPoints(exam: Pick<Exam, 'questions'>): number {
  return roundPoints(exam.questions.reduce((sum, q) => sum + (Number(q.points) || 0), 0))
}

export function getQuestionTimerSeconds(
  exam: Pick<Exam, 'defaultQuestionTimerSeconds'>,
  question: Question
): number {
  if (typeof question.timerSeconds === 'number' && question.timerSeconds >= 5) {
    return Math.round(question.timerSeconds)
  }
  return Math.max(5, Math.round(exam.defaultQuestionTimerSeconds || 60))
}

export function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function formatDateTimeAr(timestamp: number): string {
  return new Intl.DateTimeFormat('ar-EG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(timestamp))
}

export function formatRelativeTimeAr(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000))
  if (diffSec < 15) return 'الآن'
  if (diffSec < 60) return `منذ ${diffSec} ثانية`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `منذ ${diffMin} دقيقة`
  const diffHour = Math.floor(diffMin / 60)
  return `منذ ${diffHour} ساعة`
}

function escapeCsvCell(value: string | number | undefined): string {
  const str = value === undefined || value === null ? '' : String(value)
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function buildSubmissionsCsv(submissions: Submission[]): string {
  const headers = [
    'الترتيب',
    'اسم الطالب',
    'الفصل / المجموعة',
    'الامتحان',
    'الدرجة',
    'من',
    'النسبة المئوية',
    'إجابات صحيحة',
    'إجابات خاطئة',
    'بدون إجابة',
    'المساعدات المستخدمة',
    'محاولات الخروج',
    'الوقت المستغرق (ثانية)',
    'تاريخ التسليم',
  ]

  const rows = submissions.map((s, idx) => [
    idx + 1,
    s.studentName,
    s.studentClass ?? '',
    s.examTitle,
    s.earnedPoints,
    s.totalPoints,
    `${s.percentage}%`,
    s.correctCount,
    s.wrongCount,
    s.unansweredCount,
    s.helpersUsed ?? 0,
    s.tabSwitchViolations ?? 0,
    s.totalTimeSeconds,
    new Date(s.submittedAt).toLocaleString('en-GB'),
  ])

  const lines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(','))
  return `\uFEFF${lines.join('\r\n')}`
}

export function exportSubmissionsToCsv(submissions: Submission[], filename: string): void {
  const csv = buildSubmissionsCsv(submissions)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function stripUndefined<T>(obj: T): T {
  if (Array.isArray(obj)) {
    return obj.map((item) => stripUndefined(item)) as unknown as T
  }
  if (obj !== null && typeof obj === 'object') {
    const result: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
      if (value !== undefined) {
        result[key] = stripUndefined(value)
      }
    }
    return result as T
  }
  return obj
}

const VALID_TYPES: QuestionType[] = ['mcq', 'true_false', 'essay_mcq', 'match', 'complete']

interface RawImportedQuestion {
  type?: string
  prompt?: string
  code?: string
  imageUrl?: string
  options?: Array<string | { id?: string; text?: string }>
  pairs?: Array<{ id?: string; left?: string; right?: string }>
  distractors?: string[]
  correctIndex?: number
  correctAnswer?: string | boolean
  correctOptionId?: string
  acceptedAnswers?: string[] | string
  points?: number
  timerSeconds?: number
  explanation?: string
}

export function parseBulkQuestionsJson(rawJson: string): {
  questions: Question[]
  error?: string
} {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    return { questions: [], error: 'صيغة JSON غير صحيحة. تأكد من الأقواس وعلامات التنصيص.' }
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    return {
      questions: [],
      error: 'يجب أن يكون الملف عبارة عن مصفوفة (Array) تحتوي على سؤال واحد على الأقل.',
    }
  }

  const normalized: Question[] = []

  for (let i = 0; i < parsed.length; i++) {
    const item = parsed[i] as RawImportedQuestion
    const label = `سؤال رقم ${i + 1}`

    if (!item || typeof item !== 'object') {
      return { questions: [], error: `${label}: بيانات السؤال غير صالحة.` }
    }

    const type = item.type as QuestionType
    if (!VALID_TYPES.includes(type)) {
      return {
        questions: [],
        error: `${label}: نوع السؤال "${item.type ?? ''}" غير مدعوم. الأنواع المتاحة: mcq, true_false, essay_mcq, match, complete.`,
      }
    }

    const prompt = typeof item.prompt === 'string' ? item.prompt.trim() : ''
    if (!prompt) {
      return { questions: [], error: `${label}: نص السؤال (prompt) مطلوب.` }
    }

    const timerSeconds =
      typeof item.timerSeconds === 'number' &&
      Number.isFinite(item.timerSeconds) &&
      item.timerSeconds >= 5
        ? Math.round(item.timerSeconds)
        : undefined

    const code = typeof item.code === 'string' && item.code.trim() ? item.code : undefined
    const imageUrl =
      typeof item.imageUrl === 'string' && item.imageUrl.trim() ? item.imageUrl.trim() : undefined
    const explanation =
      typeof item.explanation === 'string' && item.explanation.trim()
        ? item.explanation.trim()
        : undefined

    if (type === 'match') {
      if (!Array.isArray(item.pairs) || item.pairs.length < 2) {
        return {
          questions: [],
          error: `${label}: سؤال match يحتاج pairs فيها عنصران على الأقل (كل عنصر فيه left و right).`,
        }
      }
      const pairs: MatchPair[] = []
      for (let j = 0; j < item.pairs.length; j++) {
        const rawPair = item.pairs[j]
        const left = typeof rawPair?.left === 'string' ? rawPair.left.trim() : ''
        const right = typeof rawPair?.right === 'string' ? rawPair.right.trim() : ''
        if (!left || !right) {
          return {
            questions: [],
            error: `${label}: العنصر رقم ${j + 1} في pairs يحتاج قيمتين غير فارغتين لـ left و right.`,
          }
        }
        pairs.push({
          id: typeof rawPair.id === 'string' && rawPair.id.trim() ? rawPair.id.trim() : generateId(),
          left,
          right,
        })
      }
      const points =
        typeof item.points === 'number' && Number.isFinite(item.points) && item.points > 0
          ? item.points
          : pairs.length

      const distractors = Array.isArray(item.distractors)
        ? item.distractors
            .filter((d): d is string => typeof d === 'string')
            .map((d) => d.trim())
            .filter(Boolean)
        : undefined

      normalized.push({
        id: generateId(),
        type,
        prompt,
        code,
        imageUrl,
        pairs,
        ...(distractors && distractors.length > 0 ? { distractors } : {}),
        points,
        timerSeconds,
        explanation,
      })
      continue
    }

    const points =
      typeof item.points === 'number' && Number.isFinite(item.points) && item.points > 0
        ? item.points
        : 1

    if (type === 'true_false') {
      const options = createTrueFalseOptions()
      let correctOptionId: string | undefined

      if (typeof item.correctAnswer === 'boolean') {
        correctOptionId = item.correctAnswer ? TRUE_OPTION_ID : FALSE_OPTION_ID
      } else if (typeof item.correctAnswer === 'string') {
        const lower = item.correctAnswer.trim().toLowerCase()
        if (lower === 'true' || lower === 't' || lower === '1') {
          correctOptionId = TRUE_OPTION_ID
        } else if (lower === 'false' || lower === 'f' || lower === '0') {
          correctOptionId = FALSE_OPTION_ID
        }
      } else if (typeof item.correctIndex === 'number') {
        correctOptionId =
          item.correctIndex === 0
            ? TRUE_OPTION_ID
            : item.correctIndex === 1
              ? FALSE_OPTION_ID
              : undefined
      } else if (item.correctOptionId === TRUE_OPTION_ID || item.correctOptionId === FALSE_OPTION_ID) {
        correctOptionId = item.correctOptionId
      }

      if (!correctOptionId) {
        return {
          questions: [],
          error: `${label}: سؤال True/False يحتاج correctAnswer بقيمة true أو false.`,
        }
      }

      normalized.push({
        id: generateId(),
        type,
        prompt,
        code,
        imageUrl,
        options,
        correctOptionId,
        points,
        timerSeconds,
        explanation,
      })
      continue
    }

    if (type === 'complete') {
      let acceptedAnswers: string[] = []
      if (Array.isArray(item.acceptedAnswers)) {
        acceptedAnswers = item.acceptedAnswers
          .filter((v): v is string => typeof v === 'string')
          .map((v) => v.trim())
          .filter(Boolean)
      } else if (typeof item.acceptedAnswers === 'string') {
        acceptedAnswers = item.acceptedAnswers
          .split('|')
          .map((v) => v.trim())
          .filter(Boolean)
      } else if (typeof item.correctAnswer === 'string' && item.correctAnswer.trim()) {
        acceptedAnswers = item.correctAnswer
          .split('|')
          .map((v) => v.trim())
          .filter(Boolean)
      }

      if (acceptedAnswers.length === 0) {
        return {
          questions: [],
          error: `${label}: سؤال complete يحتاج acceptedAnswers (مثال: ["for", "for loop"]).`,
        }
      }

      normalized.push({
        id: generateId(),
        type,
        prompt,
        code,
        imageUrl,
        acceptedAnswers,
        points,
        timerSeconds,
        explanation,
      })
      continue
    }

    // mcq or essay_mcq
    if (!Array.isArray(item.options) || item.options.length < 2 || item.options.length > 6) {
      return {
        questions: [],
        error: `${label}: سؤال ${type} يحتاج من 2 إلى 6 اختيارات في options.`,
      }
    }

    const options: QuestionOption[] = []
    for (let j = 0; j < item.options.length; j++) {
      const rawOpt = item.options[j]
      if (typeof rawOpt === 'string') {
        const text = rawOpt.trim()
        if (!text) return { questions: [], error: `${label}: الاختيار رقم ${j + 1} فارغ.` }
        options.push({ id: generateId(), text })
      } else if (rawOpt && typeof rawOpt === 'object' && typeof rawOpt.text === 'string') {
        const text = rawOpt.text.trim()
        if (!text) return { questions: [], error: `${label}: الاختيار رقم ${j + 1} فارغ.` }
        options.push({
          id: rawOpt.id && typeof rawOpt.id === 'string' ? rawOpt.id : generateId(),
          text,
        })
      } else {
        return { questions: [], error: `${label}: الاختيار رقم ${j + 1} غير صالح.` }
      }
    }

    let correctOptionId: string | undefined
    if (
      typeof item.correctIndex === 'number' &&
      item.correctIndex >= 0 &&
      item.correctIndex < options.length
    ) {
      correctOptionId = options[item.correctIndex].id
    } else if (
      typeof item.correctOptionId === 'string' &&
      options.some((o) => o.id === item.correctOptionId)
    ) {
      correctOptionId = item.correctOptionId
    } else if (typeof item.correctAnswer === 'string') {
      const target = normalizeAnswerText(item.correctAnswer)
      const matched = options.find((o) => normalizeAnswerText(o.text) === target)
      correctOptionId = matched?.id
    }

    if (!correctOptionId) {
      return {
        questions: [],
        error: `${label}: حدد الإجابة الصحيحة باستخدام correctIndex (يبدأ من 0) أو correctAnswer.`,
      }
    }

    normalized.push({
      id: generateId(),
      type,
      prompt,
      code,
      imageUrl,
      options,
      correctOptionId,
      points,
      timerSeconds,
      explanation,
    })
  }

  return { questions: normalized }
}

export const BULK_JSON_TEMPLATE = JSON.stringify(
  [
    {
      type: 'mcq',
      prompt: 'What is the output of the following Python code?',
      code: 'x = [1, 2, 3]\nprint(len(x))',
      options: ['2', '3', '4', 'Error'],
      correctIndex: 1,
      points: 2,
      explanation: 'The list contains 3 elements, so len(x) returns 3.',
    },
    {
      type: 'true_false',
      prompt: 'In HTML, the <p> tag is used to define a paragraph.',
      correctAnswer: true,
      points: 1,
      explanation: 'The <p> element represents a paragraph in HTML.',
    },
    {
      type: 'essay_mcq',
      prompt: 'Explain the difference between == and === in JavaScript. Choose the most accurate statement.',
      options: [
        '== checks value only with type coercion, while === checks both value and type.',
        'Both operators behave identically in all cases.',
        '=== converts strings to numbers before comparing.',
        '== is used only for objects and arrays.',
      ],
      correctIndex: 0,
      points: 3,
    },
    {
      type: 'match',
      prompt: 'Match each HTML tag in Column A with its correct description in Column B.',
      pairs: [
        { left: '<h1>', right: 'Main heading' },
        { left: '<a>', right: 'Hyperlink' },
        { left: '<img>', right: 'Display image' },
        { left: '<table>', right: 'Structured tabular data' },
      ],
      distractors: ['Ordered list'],
      points: 4,
    },
    {
      type: 'complete',
      prompt: 'Complete the keyword used to define a function in Python: _____ my_func():',
      acceptedAnswers: ['def'],
      points: 2,
    },
  ],
  null,
  2
)
