import type {
  Exam,
  Question,
  QuestionOption,
  QuestionType,
  StudentAnswerRecord,
  Submission,
} from '../types/exam'

export const TRUE_OPTION_ID = 'opt-true'
export const FALSE_OPTION_ID = 'opt-false'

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

export function prepareExamQuestions(exam: Exam): Question[] {
  const cloned = exam.questions.map((q) => {
    const base: Question = {
      ...q,
      options: q.options ? q.options.map((opt) => ({ ...opt })) : undefined,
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
    timedOut: boolean
    timeSpentSeconds: number
  }
): StudentAnswerRecord {
  const selectedOptionId = input.selectedOptionId ?? null
  const textAnswer = (input.textAnswer ?? '').trim()
  let isCorrect = false

  if (question.type === 'complete') {
    const normalizedInput = normalizeAnswerText(textAnswer)
    const accepted = (question.acceptedAnswers ?? []).map(normalizeAnswerText).filter(Boolean)
    isCorrect = normalizedInput.length > 0 && accepted.includes(normalizedInput)
  } else {
    isCorrect =
      Boolean(selectedOptionId) &&
      Boolean(question.correctOptionId) &&
      selectedOptionId === question.correctOptionId
  }

  const pointsPossible = Math.max(0, Number(question.points) || 0)
  const pointsEarned = isCorrect ? pointsPossible : 0

  return {
    questionId: question.id,
    questionType: question.type,
    prompt: question.prompt,
    code: question.code,
    options: question.options ? question.options.map((opt) => ({ ...opt })) : undefined,
    correctOptionId: question.correctOptionId,
    acceptedAnswers: question.acceptedAnswers ? [...question.acceptedAnswers] : undefined,
    explanation: question.explanation,
    selectedOptionId,
    textAnswer,
    isCorrect,
    timedOut: input.timedOut,
    pointsPossible,
    pointsEarned,
    timeSpentSeconds: Math.max(0, Math.round(input.timeSpentSeconds)),
  }
}

export function buildSubmission(
  exam: Exam,
  studentName: string,
  studentClass: string | undefined,
  answers: StudentAnswerRecord[]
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

    const isUnanswered =
      ans.questionType === 'complete' ? ans.textAnswer.trim().length === 0 : !ans.selectedOptionId

    if (isUnanswered) {
      unansweredCount += 1
    } else if (ans.isCorrect) {
      correctCount += 1
    } else {
      wrongCount += 1
    }
  }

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
    totalTimeSeconds,
    submittedAt: Date.now(),
  }
}

export function getExamTotalPoints(exam: Pick<Exam, 'questions'>): number {
  return exam.questions.reduce((sum, q) => sum + (Number(q.points) || 0), 0)
}

export function getQuestionTimerSeconds(exam: Pick<Exam, 'defaultQuestionTimerSeconds'>, question: Question): number {
  if (typeof question.timerSeconds === 'number' && question.timerSeconds >= 5) {
    return Math.round(question.timerSeconds)
  }
  return Math.max(5, Math.round(exam.defaultQuestionTimerSeconds || 60))
}

export function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function formatDateTimeAr(timestamp: number): string {
  return new Intl.DateTimeFormat('ar-EG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(timestamp))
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
    'اسم الطالب',
    'الفصل / المجموعة',
    'الامتحان',
    'الدرجة',
    'من',
    'النسبة المئوية',
    'إجابات صحيحة',
    'إجابات خاطئة',
    'بدون إجابة',
    'الوقت المستغرق (ثانية)',
    'تاريخ التسليم',
  ]

  const rows = submissions.map((s) => [
    s.studentName,
    s.studentClass ?? '',
    s.examTitle,
    s.earnedPoints,
    s.totalPoints,
    `${s.percentage}%`,
    s.correctCount,
    s.wrongCount,
    s.unansweredCount,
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

const VALID_TYPES: QuestionType[] = ['mcq', 'true_false', 'essay_mcq', 'complete']

interface RawImportedQuestion {
  type?: string
  prompt?: string
  code?: string
  options?: Array<string | { id?: string; text?: string }>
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
    return { questions: [], error: 'يجب أن يكون الملف عبارة عن مصفوفة (Array) تحتوي على سؤال واحد على الأقل.' }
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
        error: `${label}: نوع السؤال "${item.type ?? ''}" غير مدعوم. الأنواع المتاحة: mcq, true_false, essay_mcq, complete.`,
      }
    }

    const prompt = typeof item.prompt === 'string' ? item.prompt.trim() : ''
    if (!prompt) {
      return { questions: [], error: `${label}: نص السؤال (prompt) مطلوب.` }
    }

    const points =
      typeof item.points === 'number' && Number.isFinite(item.points) && item.points > 0
        ? item.points
        : 1

    const timerSeconds =
      typeof item.timerSeconds === 'number' && Number.isFinite(item.timerSeconds) && item.timerSeconds >= 5
        ? Math.round(item.timerSeconds)
        : undefined

    const code = typeof item.code === 'string' && item.code.trim() ? item.code : undefined
    const explanation =
      typeof item.explanation === 'string' && item.explanation.trim()
        ? item.explanation.trim()
        : undefined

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
        correctOptionId = item.correctIndex === 0 ? TRUE_OPTION_ID : item.correctIndex === 1 ? FALSE_OPTION_ID : undefined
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
        options.push({ id: rawOpt.id && typeof rawOpt.id === 'string' ? rawOpt.id : generateId(), text })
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
      timerSeconds: 45,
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
      timerSeconds: 60,
    },
    {
      type: 'complete',
      prompt: 'Complete the keyword used to define a function in Python: _____ my_func():',
      acceptedAnswers: ['def'],
      points: 2,
      timerSeconds: 30,
      explanation: 'Python functions are declared using the def keyword.',
    },
  ],
  null,
  2
)
