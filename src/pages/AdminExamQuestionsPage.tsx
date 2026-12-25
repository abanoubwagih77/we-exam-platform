import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  FileJson,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CodeBlock } from '../components/CodeBlock'
import { ConfirmModal } from '../components/ConfirmModal'
import { QuestionTypeBadge } from '../components/QuestionTypeBadge'
import { useToast } from '../components/ToastContext'
import { getExamById, toggleExamActive, updateExam } from '../services/examService'
import type { Exam, MatchPair, Question, QuestionOption, QuestionType } from '../types/exam'
import {
  BULK_JSON_TEMPLATE,
  createTrueFalseOptions,
  FALSE_OPTION_ID,
  generateId,
  getExamDurationLabel,
  getExamTimerMode,
  getExamTotalPoints,
  parseBulkQuestionsJson,
  TRUE_OPTION_ID,
} from '../utils/examUtils'

const QUESTION_TYPES: Array<{ type: QuestionType; label: string; short: string }> = [
  { type: 'mcq', label: 'اختيار من متعدد (MCQ)', short: 'MCQ' },
  { type: 'true_false', label: 'صح أو خطأ (True / False)', short: 'T/F' },
  { type: 'essay_mcq', label: 'مقالي باختيارات (Essay)', short: 'Essay' },
  { type: 'match', label: 'توصيل (Match)', short: 'Match' },
  { type: 'complete', label: 'أكمل (Complete)', short: 'Complete' },
]

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

function createDefaultMcqOptions(): QuestionOption[] {
  return [
    { id: generateId(), text: '' },
    { id: generateId(), text: '' },
    { id: generateId(), text: '' },
    { id: generateId(), text: '' },
  ]
}

function createDefaultMatchPairs(): MatchPair[] {
  return [
    { id: generateId(), left: '', right: '' },
    { id: generateId(), left: '', right: '' },
    { id: generateId(), left: '', right: '' },
    { id: generateId(), left: '', right: '' },
  ]
}

export function AdminExamQuestionsPage() {
  const { examId } = useParams<{ examId: string }>()
  const { showToast } = useToast()

  const [exam, setExam] = useState<Exam | null>(null)
  const [loading, setLoading] = useState(true)
  const [savingList, setSavingList] = useState(false)

  // Question editor modal state
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null)
  const [qType, setQType] = useState<QuestionType>('mcq')
  const [prompt, setPrompt] = useState('')
  const [code, setCode] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [options, setOptions] = useState<QuestionOption[]>(createDefaultMcqOptions())
  const [correctOptionId, setCorrectOptionId] = useState<string>('')
  const [pairs, setPairs] = useState<MatchPair[]>(createDefaultMatchPairs())
  const [acceptedAnswersText, setAcceptedAnswersText] = useState('')
  const [points, setPoints] = useState(1)
  const [timerOverride, setTimerOverride] = useState<string>('')
  const [explanation, setExplanation] = useState('')
  const [editorError, setEditorError] = useState<string | null>(null)

  // Bulk JSON modal state
  const [importOpen, setImportOpen] = useState(false)
  const [rawJson, setRawJson] = useState('')
  const [importError, setImportError] = useState<string | null>(null)

  // Delete question confirm
  const [deleteTarget, setDeleteTarget] = useState<Question | null>(null)

  const loadExam = useCallback(async () => {
    if (!examId) return
    try {
      setLoading(true)
      const data = await getExamById(examId)
      setExam(data)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر تحميل الامتحان', 'error')
    } finally {
      setLoading(false)
    }
  }, [examId, showToast])

  useEffect(() => {
    void loadExam()
  }, [loadExam])

  async function saveQuestions(nextQuestions: Question[], successMessage: string) {
    if (!exam) return
    setSavingList(true)
    try {
      await updateExam(exam.id, { questions: nextQuestions })
      setExam({ ...exam, questions: nextQuestions, updatedAt: Date.now() })
      showToast(successMessage)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'فشل حفظ الأسئلة', 'error')
      throw err
    } finally {
      setSavingList(false)
    }
  }

  function resetEditorForNew() {
    const initialOptions = createDefaultMcqOptions()
    setEditingQuestionId(null)
    setQType('mcq')
    setPrompt('')
    setCode('')
    setImageUrl('')
    setOptions(initialOptions)
    setCorrectOptionId(initialOptions[0].id)
    setPairs(createDefaultMatchPairs())
    setAcceptedAnswersText('')
    setPoints(1)
    setTimerOverride('')
    setExplanation('')
    setEditorError(null)
  }

  function openAddQuestion() {
    resetEditorForNew()
    setEditorOpen(true)
  }

  function openEditQuestion(q: Question) {
    setEditingQuestionId(q.id)
    setQType(q.type)
    setPrompt(q.prompt)
    setCode(q.code ?? '')
    setImageUrl(q.imageUrl ?? '')
    if (q.type === 'true_false') {
      setOptions(createTrueFalseOptions())
      setCorrectOptionId(q.correctOptionId ?? TRUE_OPTION_ID)
      setPairs(createDefaultMatchPairs())
    } else if (q.type === 'mcq' || q.type === 'essay_mcq') {
      const cloned = q.options?.map((o) => ({ ...o })) ?? createDefaultMcqOptions()
      setOptions(cloned)
      setCorrectOptionId(q.correctOptionId ?? cloned[0]?.id ?? '')
      setPairs(createDefaultMatchPairs())
    } else if (q.type === 'match') {
      setOptions(createDefaultMcqOptions())
      setCorrectOptionId('')
      setPairs(q.pairs?.map((p) => ({ ...p })) ?? createDefaultMatchPairs())
    } else {
      setOptions(createDefaultMcqOptions())
      setCorrectOptionId('')
      setPairs(createDefaultMatchPairs())
    }
    setAcceptedAnswersText((q.acceptedAnswers ?? []).join(' | '))
    setPoints(q.points)
    setTimerOverride(q.timerSeconds ? String(q.timerSeconds) : '')
    setExplanation(q.explanation ?? '')
    setEditorError(null)
    setEditorOpen(true)
  }

  function handleTypeSwitch(nextType: QuestionType) {
    setQType(nextType)
    setEditorError(null)
    if (nextType === 'true_false') {
      setOptions(createTrueFalseOptions())
      setCorrectOptionId(TRUE_OPTION_ID)
    } else if (nextType === 'match') {
      if (pairs.length < 2) setPairs(createDefaultMatchPairs())
      setPoints((prev) => (prev === 1 ? pairs.length : prev))
    } else if (nextType === 'mcq' || nextType === 'essay_mcq') {
      const isCurrentlyTf = options.length === 2 && options[0].id === TRUE_OPTION_ID
      if (isCurrentlyTf || options.length < 2) {
        const fresh = createDefaultMcqOptions()
        setOptions(fresh)
        setCorrectOptionId(fresh[0].id)
      } else if (!options.some((o) => o.id === correctOptionId)) {
        setCorrectOptionId(options[0].id)
      }
    }
  }

  function addOptionRow() {
    if (options.length >= 6) return
    setOptions([...options, { id: generateId(), text: '' }])
  }

  function removeOptionRow(id: string) {
    if (options.length <= 2) return
    const next = options.filter((o) => o.id !== id)
    setOptions(next)
    if (correctOptionId === id) {
      setCorrectOptionId(next[0].id)
    }
  }

  function addPairRow() {
    if (pairs.length >= 10) return
    setPairs([...pairs, { id: generateId(), left: '', right: '' }])
  }

  function removePairRow(id: string) {
    if (pairs.length <= 2) return
    setPairs(pairs.filter((p) => p.id !== id))
  }

  async function handleSaveQuestion(e: FormEvent) {
    e.preventDefault()
    if (!exam) return

    const trimmedPrompt = prompt.trim()
    if (!trimmedPrompt) {
      setEditorError('نص السؤال (Question Prompt) مطلوب.')
      return
    }

    const parsedPoints = Number(points)
    if (!Number.isFinite(parsedPoints) || parsedPoints <= 0) {
      setEditorError('درجة السؤال يجب أن تكون أكبر من صفر.')
      return
    }

    const isExamTimer = getExamTimerMode(exam) === 'exam'
    const parsedTimer = !isExamTimer && timerOverride.trim() ? Number(timerOverride) : undefined
    if (parsedTimer !== undefined && (!Number.isFinite(parsedTimer) || parsedTimer < 5)) {
      setEditorError(
        'المؤقت الخاص بالسؤال يجب ألا يقل عن 5 ثوانٍ (أو اتركه فارغاً لاستخدام الافتراضي).'
      )
      return
    }

    let questionPayload: Question

    if (qType === 'true_false') {
      questionPayload = {
        id: editingQuestionId ?? generateId(),
        type: 'true_false',
        prompt: trimmedPrompt,
        code: code.trim() ? code : undefined,
        imageUrl: imageUrl.trim() || undefined,
        options: createTrueFalseOptions(),
        correctOptionId: correctOptionId === FALSE_OPTION_ID ? FALSE_OPTION_ID : TRUE_OPTION_ID,
        points: parsedPoints,
        timerSeconds: parsedTimer ? Math.round(parsedTimer) : undefined,
        explanation: explanation.trim() || undefined,
      }
    } else if (qType === 'match') {
      const cleanedPairs = pairs.map((p) => ({
        ...p,
        left: p.left.trim(),
        right: p.right.trim(),
      }))
      if (cleanedPairs.some((p) => !p.left || !p.right)) {
        setEditorError('من فضلك املأ جميع عناصر العمود A والعمود B أو احذف الصف الفارغ.')
        return
      }
      questionPayload = {
        id: editingQuestionId ?? generateId(),
        type: 'match',
        prompt: trimmedPrompt,
        code: code.trim() ? code : undefined,
        imageUrl: imageUrl.trim() || undefined,
        pairs: cleanedPairs,
        points: parsedPoints,
        timerSeconds: parsedTimer ? Math.round(parsedTimer) : undefined,
        explanation: explanation.trim() || undefined,
      }
    } else if (qType === 'complete') {
      const accepted = acceptedAnswersText
        .split('|')
        .map((v) => v.trim())
        .filter(Boolean)
      if (accepted.length === 0) {
        setEditorError('اكتب إجابة صحيحة واحدة على الأقل (افصل بين الإجابات البديلة بعلامة |).')
        return
      }
      questionPayload = {
        id: editingQuestionId ?? generateId(),
        type: 'complete',
        prompt: trimmedPrompt,
        code: code.trim() ? code : undefined,
        imageUrl: imageUrl.trim() || undefined,
        acceptedAnswers: accepted,
        points: parsedPoints,
        timerSeconds: parsedTimer ? Math.round(parsedTimer) : undefined,
        explanation: explanation.trim() || undefined,
      }
    } else {
      const cleanedOptions = options.map((o) => ({ ...o, text: o.text.trim() }))
      if (cleanedOptions.some((o) => !o.text)) {
        setEditorError('من فضلك املأ نص جميع الاختيارات أو احذف الاختيار الفارغ.')
        return
      }
      if (!cleanedOptions.some((o) => o.id === correctOptionId)) {
        setEditorError('اختر الإجابة الصحيحة.')
        return
      }
      questionPayload = {
        id: editingQuestionId ?? generateId(),
        type: qType,
        prompt: trimmedPrompt,
        code: code.trim() ? code : undefined,
        imageUrl: imageUrl.trim() || undefined,
        options: cleanedOptions,
        correctOptionId,
        points: parsedPoints,
        timerSeconds: parsedTimer ? Math.round(parsedTimer) : undefined,
        explanation: explanation.trim() || undefined,
      }
    }

    const nextQuestions = editingQuestionId
      ? exam.questions.map((q) => (q.id === editingQuestionId ? questionPayload : q))
      : [...exam.questions, questionPayload]

    await saveQuestions(
      nextQuestions,
      editingQuestionId ? 'تم تعديل السؤال بنجاح' : 'تمت إضافة السؤال بنجاح'
    )
    setEditorOpen(false)
  }

  async function handleDuplicateQuestion(q: Question) {
    if (!exam) return
    if (q.type === 'true_false') {
      const duplicate: Question = {
        ...q,
        id: generateId(),
        options: createTrueFalseOptions(),
        correctOptionId: q.correctOptionId,
      }
      await saveQuestions([...exam.questions, duplicate], 'تم نسخ السؤال')
      return
    }
    if (q.type === 'match') {
      const duplicate: Question = {
        ...q,
        id: generateId(),
        pairs: q.pairs?.map((p) => ({ ...p, id: generateId() })),
      }
      await saveQuestions([...exam.questions, duplicate], 'تم نسخ السؤال')
      return
    }
    const clonedOptions = q.options?.map((o) => ({ ...o, id: generateId() }))
    let newCorrectId = q.correctOptionId
    if (q.options && clonedOptions && q.correctOptionId) {
      const oldIdx = q.options.findIndex((o) => o.id === q.correctOptionId)
      if (oldIdx >= 0) newCorrectId = clonedOptions[oldIdx].id
    }
    const duplicate: Question = {
      ...q,
      id: generateId(),
      options: clonedOptions,
      correctOptionId: newCorrectId,
      acceptedAnswers: q.acceptedAnswers ? [...q.acceptedAnswers] : undefined,
    }
    await saveQuestions([...exam.questions, duplicate], 'تم نسخ السؤال')
  }

  async function handleDeleteConfirm() {
    if (!exam || !deleteTarget) return
    const next = exam.questions.filter((q) => q.id !== deleteTarget.id)
    await saveQuestions(next, 'تم حذف السؤال')
    setDeleteTarget(null)
  }

  async function handleToggleActive() {
    if (!exam) return
    const next = !exam.isActive
    try {
      await toggleExamActive(exam.id, next)
      setExam({ ...exam, isActive: next })
      showToast(next ? 'تم فتح الامتحان للطلبة' : 'تم إغلاق الامتحان', 'info')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'فشل تغيير الحالة', 'error')
    }
  }

  function handleDownloadTemplate() {
    const blob = new Blob([BULK_JSON_TEMPLATE], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'we-exam-questions-template.json'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  function handleJsonFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      setRawJson(typeof reader.result === 'string' ? reader.result : '')
      setImportError(null)
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  async function handleConfirmImport() {
    if (!exam) return
    const { questions: imported, error } = parseBulkQuestionsJson(rawJson)
    if (error) {
      setImportError(error)
      return
    }
    await saveQuestions(
      [...exam.questions, ...imported],
      `تم استيراد ${imported.length} سؤال بنجاح`
    )
    setRawJson('')
    setImportError(null)
    setImportOpen(false)
  }

  if (loading) {
    return (
      <main className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-slate-500">
        <Loader2 className="h-8 w-8 animate-spin text-violet-700" />
        <p className="mt-3 text-sm font-bold">جارٍ تحميل الأسئلة...</p>
      </main>
    )
  }

  if (!exam) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="text-xl font-extrabold text-slate-900">الامتحان غير موجود</h1>
        <Link
          to="/admin"
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-violet-700 px-5 py-2.5 text-sm font-bold text-white"
        >
          <ArrowRight className="h-4 w-4" />
          <span>العودة للوحة الأدمن</span>
        </Link>
      </main>
    )
  }

  const totalPoints = getExamTotalPoints(exam)
  const isExamTimer = getExamTimerMode(exam) === 'exam'

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link
        to="/admin"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 transition hover:text-violet-700"
      >
        <ArrowRight className="h-4 w-4" />
        <span>العودة لإدارة الامتحانات</span>
      </Link>

      {/* Header Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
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
            </div>
            <h1 className="mt-2.5 text-2xl font-extrabold text-slate-900">{exam.title}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs font-bold text-slate-500">
              <span>{exam.questions.length} سؤال</span>
              <span>{totalPoints} درجة إجمالية</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {getExamDurationLabel(exam)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleToggleActive()}
              className={`rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
                exam.isActive
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
              }`}
            >
              {exam.isActive ? 'إغلاق الامتحان' : 'فتح الامتحان'}
            </button>
            <Link
              to={`/admin/exams/${exam.id}/results`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs font-extrabold text-indigo-700 hover:bg-indigo-100"
            >
              <BarChart3 className="h-4 w-4" />
              <span>النتائج</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setImportError(null)
                setImportOpen(true)
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-extrabold text-slate-700 hover:border-violet-300 hover:text-violet-700"
            >
              <FileJson className="h-4 w-4" />
              <span>استيراد JSON</span>
            </button>
            <button
              type="button"
              onClick={openAddQuestion}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-700 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-violet-800"
            >
              <Plus className="h-4 w-4" />
              <span>إضافة سؤال</span>
            </button>
          </div>
        </div>
      </section>

      {/* Questions List */}
      <section className="mt-6 space-y-4">
        {exam.questions.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <h2 className="text-lg font-extrabold text-slate-900">لم تتم إضافة أسئلة بعد</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
              اضغط &quot;إضافة سؤال&quot; لكتابة الأسئلة بالإنجليزية، أو استخدم &quot;استيراد
              JSON&quot; لإضافة مجموعة أسئلة دفعة واحدة.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={openAddQuestion}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-5 py-3 text-sm font-extrabold text-white hover:bg-violet-800"
              >
                <Plus className="h-4 w-4" />
                <span>إضافة أول سؤال</span>
              </button>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                <FileJson className="h-4 w-4" />
                <span>استيراد ملف JSON</span>
              </button>
            </div>
          </div>
        ) : (
          exam.questions.map((q, index) => (
            <article
              key={q.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-violet-200"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex h-7 items-center rounded-lg bg-slate-900 px-2.5 text-xs font-extrabold text-white">
                    #{index + 1}
                  </span>
                  <QuestionTypeBadge type={q.type} />
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                    {q.points} {q.points === 1 ? 'درجة' : 'درجات'}
                  </span>
                  {!isExamTimer && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
                      <Clock className="h-3 w-3" />
                      {q.timerSeconds ?? exam.defaultQuestionTimerSeconds}ث
                      {q.timerSeconds ? ' (مخصص)' : ' (افتراضي)'}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={savingList}
                    onClick={() => openEditQuestion(q)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-violet-300 hover:text-violet-700"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>تعديل</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingList}
                    onClick={() => void handleDuplicateQuestion(q)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    title="تكرار السؤال"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>تكرار</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingList}
                    onClick={() => setDeleteTarget(q)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>حذف</span>
                  </button>
                </div>
              </div>

              <p className="font-en mt-4 whitespace-pre-wrap text-base font-semibold leading-relaxed text-slate-900">
                {q.prompt}
              </p>

              {q.code && <CodeBlock code={q.code} className="mt-3" />}

              {q.imageUrl && (
                <div className="mt-3 flex justify-center">
                  <img
                    src={q.imageUrl}
                    alt="Exam diagram"
                    className="max-h-60 rounded-xl border border-slate-200 bg-white p-2 object-contain"
                  />
                </div>
              )}

              {q.type === 'match' ? (
                <div className="mt-4 space-y-2" dir="ltr">
                  {(q.pairs ?? []).map((pair, pairIdx) => (
                    <div
                      key={pair.id}
                      className="flex flex-wrap items-center gap-2 rounded-xl border border-pink-200 bg-pink-50/50 px-3 py-2 text-sm font-semibold"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white text-xs font-extrabold text-pink-700 ring-1 ring-pink-200">
                        {pairIdx + 1}
                      </span>
                      <span className="font-en text-slate-900">{pair.left}</span>
                      <span className="text-pink-400">→</span>
                      <span className="font-en rounded-lg bg-emerald-50 px-2.5 py-0.5 text-emerald-800 ring-1 ring-emerald-200">
                        {pair.right}
                      </span>
                    </div>
                  ))}
                </div>
              ) : q.type === 'complete' ? (
                <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                  <div className="text-xs font-bold text-emerald-800">الإجابات المقبولة:</div>
                  <div className="font-en mt-1 flex flex-wrap gap-2">
                    {(q.acceptedAnswers ?? []).map((ans, idx) => (
                      <span
                        key={idx}
                        className="rounded-lg bg-white px-2.5 py-1 text-sm font-bold text-emerald-900 ring-1 ring-emerald-300"
                      >
                        {ans}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mt-4 grid gap-2 sm:grid-cols-2" dir="ltr">
                  {(q.options ?? []).map((opt, optIdx) => {
                    const isCorrect = opt.id === q.correctOptionId
                    return (
                      <div
                        key={opt.id}
                        className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-sm font-semibold ${
                          isCorrect
                            ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                            : 'border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-extrabold ${
                            isCorrect
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white text-slate-500 ring-1 ring-slate-200'
                          }`}
                        >
                          {LETTERS[optIdx] ?? optIdx + 1}
                        </span>
                        <span className="font-en flex-1 break-words">{opt.text}</span>
                        {isCorrect && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
                      </div>
                    )
                  })}
                </div>
              )}

              {q.explanation && (
                <div className="mt-3 rounded-xl bg-violet-50/70 px-3.5 py-2.5 text-xs">
                  <span className="font-extrabold text-violet-800">توضيح: </span>
                  <span className="font-en font-medium text-violet-950">{q.explanation}</span>
                </div>
              )}
            </article>
          ))
        )}
      </section>

      {/* Question Editor Modal */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h3 className="text-lg font-extrabold text-slate-900">
                {editingQuestionId ? 'تعديل السؤال' : 'إضافة سؤال جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQuestion} className="mt-5 space-y-5">
              {/* Type Tabs */}
              <div>
                <label className="mb-2 block text-sm font-bold text-slate-700">نوع السؤال</label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {QUESTION_TYPES.map((item) => (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => handleTypeSwitch(item.type)}
                      className={`rounded-xl border px-2.5 py-2.5 text-xs font-extrabold transition ${
                        qType === item.type
                          ? 'border-violet-600 bg-violet-700 text-white shadow-xs'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Prompt */}
              <div>
                <label className="mb-1.5 block text-sm font-bold text-slate-700">
                  نص السؤال (بالإنجليزية) <span className="text-rose-600">*</span>
                </label>
                <textarea
                  rows={3}
                  dir="ltr"
                  required
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Write your English question here..."
                  className="font-en w-full rounded-xl border border-slate-300 p-3 text-sm font-semibold outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-100"
                />
              </div>

              {/* Optional Code Snippet */}
              <div>
                <label className="mb-1.5 block text-sm font-bold text-slate-700">
                  كود برمجي <span className="text-xs font-normal text-slate-400">(اختياري)</span>
                </label>
                <textarea
                  rows={4}
                  dir="ltr"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="// Paste code snippet here (optional)..."
                  className="font-code w-full rounded-xl border border-slate-300 bg-slate-950 p-3 text-sm text-emerald-100 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
                />
              </div>

              {/* Optional Image URL */}
              <div>
                <label className="mb-1.5 block text-sm font-bold text-slate-700">
                  رابط صورة / شكل توضيحي{' '}
                  <span className="text-xs font-normal text-slate-400">(اختياري)</span>
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="/exam-figures/diagram.png or https://..."
                  className="font-en min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-sm outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-100"
                />
              </div>

              {/* Points & Optional Timer override */}
              <div className={`grid gap-4 ${isExamTimer ? '' : 'sm:grid-cols-2'}`}>
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-slate-700">
                    درجة السؤال
                  </label>
                  <input
                    type="number"
                    min={0.5}
                    step="0.5"
                    required
                    value={points}
                    onChange={(e) => setPoints(Number(e.target.value))}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-sm font-semibold outline-none focus:border-violet-600"
                  />
                  {isExamTimer && (
                    <p className="mt-1 text-xs text-slate-500">
                      هذا الامتحان يعمل بنظام المدة الكلية ({getExamDurationLabel(exam)}).
                    </p>
                  )}
                </div>
                {!isExamTimer && (
                  <div>
                    <label className="mb-1.5 block text-sm font-bold text-slate-700">
                      مؤقت مخصص للسؤال (ثانية){' '}
                      <span className="text-xs font-normal text-slate-400">(اختياري)</span>
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={600}
                      value={timerOverride}
                      onChange={(e) => setTimerOverride(e.target.value)}
                      placeholder={`الافتراضي: ${exam.defaultQuestionTimerSeconds} ثانية`}
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-sm font-semibold outline-none focus:border-violet-600"
                    />
                  </div>
                )}
              </div>

              {/* Answer Section based on type */}
              {qType === 'true_false' ? (
                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-700">
                    اختر الإجابة الصحيحة
                  </label>
                  <div className="grid grid-cols-2 gap-3" dir="ltr">
                    {[
                      { id: TRUE_OPTION_ID, label: 'True' },
                      { id: FALSE_OPTION_ID, label: 'False' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setCorrectOptionId(opt.id)}
                        className={`font-en flex min-h-[52px] items-center justify-center gap-2 rounded-xl border-2 text-base font-extrabold transition ${
                          correctOptionId === opt.id
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {correctOptionId === opt.id && (
                          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                        )}
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : qType === 'match' ? (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="text-sm font-bold text-slate-700">
                      أزواج التوصيل (العمود A مع إجابته الصحيحة في العمود B)
                    </label>
                    {pairs.length < 10 && (
                      <button
                        type="button"
                        onClick={addPairRow}
                        className="inline-flex items-center gap-1 rounded-lg bg-pink-50 px-2.5 py-1 text-xs font-bold text-pink-700 hover:bg-pink-100"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>إضافة صف</span>
                      </button>
                    )}
                  </div>
                  <div className="space-y-2.5" dir="ltr">
                    {pairs.map((pair, idx) => (
                      <div key={pair.id} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <span className="hidden h-9 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-extrabold text-slate-600 sm:flex">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          dir="ltr"
                          value={pair.left}
                          onChange={(e) =>
                            setPairs((prev) =>
                              prev.map((p) => (p.id === pair.id ? { ...p, left: e.target.value } : p))
                            )
                          }
                          placeholder={`Column A item ${idx + 1}...`}
                          className="font-en min-h-[44px] flex-1 rounded-xl border border-slate-300 px-3 text-sm font-semibold outline-none focus:border-violet-600"
                        />
                        <span className="hidden text-slate-400 sm:inline">→</span>
                        <input
                          type="text"
                          dir="ltr"
                          value={pair.right}
                          onChange={(e) =>
                            setPairs((prev) =>
                              prev.map((p) =>
                                p.id === pair.id ? { ...p, right: e.target.value } : p
                              )
                            )
                          }
                          placeholder={`Correct match ${idx + 1}...`}
                          className="font-en min-h-[44px] flex-1 rounded-xl border border-emerald-300 bg-emerald-50/40 px-3 text-sm font-semibold outline-none focus:border-emerald-500"
                        />
                        {pairs.length > 2 && (
                          <button
                            type="button"
                            onClick={() => removePairRow(pair.id)}
                            className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="حذف الصف"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    يتم خلط إجابات العمود B عشوائياً للطالب وتصحيح كل صف تلقائياً مع احتساب درجة
                    جزئية.
                  </p>
                </div>
              ) : qType === 'complete' ? (
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-slate-700">
                    الإجابات الصحيحة المقبولة (بالإنجليزية){' '}
                    <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={acceptedAnswersText}
                    onChange={(e) => setAcceptedAnswersText(e.target.value)}
                    placeholder="for | for loop"
                    className="font-en min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-sm font-semibold outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-100"
                  />
                  <p className="mt-1.5 text-xs text-slate-500">
                    التصحيح غير حساس لحالة الأحرف والمسافات الزائدة. لقبول أكثر من إجابة افصل بينها
                    بعلامة <code className="rounded bg-slate-100 px-1 font-code font-bold">|</code>
                  </p>
                </div>
              ) : (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="text-sm font-bold text-slate-700">
                      الاختيارات (اضغط على الدائرة لتحديد الإجابة الصحيحة)
                    </label>
                    {options.length < 6 && (
                      <button
                        type="button"
                        onClick={addOptionRow}
                        className="inline-flex items-center gap-1 rounded-lg bg-violet-50 px-2.5 py-1 text-xs font-bold text-violet-700 hover:bg-violet-100"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>إضافة اختيار</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-2.5" dir="ltr">
                    {options.map((opt, idx) => {
                      const isCorrect = correctOptionId === opt.id
                      return (
                        <div key={opt.id} className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setCorrectOptionId(opt.id)}
                            title="Mark as correct answer"
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 text-xs font-extrabold transition ${
                              isCorrect
                                ? 'border-emerald-500 bg-emerald-600 text-white'
                                : 'border-slate-300 bg-white text-slate-600 hover:border-emerald-400'
                            }`}
                          >
                            {isCorrect ? <CheckCircle2 className="h-5 w-5" /> : LETTERS[idx]}
                          </button>
                          <input
                            type="text"
                            dir="ltr"
                            value={opt.text}
                            onChange={(e) =>
                              setOptions((prev) =>
                                prev.map((o) =>
                                  o.id === opt.id ? { ...o, text: e.target.value } : o
                                )
                              )
                            }
                            placeholder={`Option ${LETTERS[idx] ?? idx + 1}...`}
                            className={`font-en min-h-[44px] flex-1 rounded-xl border px-3.5 text-sm font-semibold outline-none transition ${
                              isCorrect
                                ? 'border-emerald-400 bg-emerald-50/40 focus:border-emerald-500'
                                : 'border-slate-300 focus:border-violet-600'
                            }`}
                          />
                          {options.length > 2 && (
                            <button
                              type="button"
                              onClick={() => removeOptionRow(opt.id)}
                              className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="حذف الاختيار"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Explanation */}
              <div>
                <label className="mb-1.5 block text-sm font-bold text-slate-700">
                  توضيح الإجابة (يظهر عند المراجعة){' '}
                  <span className="text-xs font-normal text-slate-400">(اختياري)</span>
                </label>
                <textarea
                  rows={2}
                  dir="ltr"
                  value={explanation}
                  onChange={(e) => setExplanation(e.target.value)}
                  placeholder="Optional explanation shown to students after submission..."
                  className="font-en w-full rounded-xl border border-slate-300 p-3 text-sm outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-100"
                />
              </div>

              {editorError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
                  {editorError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingList}
                  className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-violet-800 disabled:opacity-60"
                >
                  {savingList && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{editingQuestionId ? 'حفظ التعديل' : 'إضافة السؤال'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk JSON Import Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h3 className="text-lg font-extrabold text-slate-900">
                استيراد أسئلة دفعة واحدة (JSON)
              </h3>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              يمكنك تحميل القالب الجاهز لمعرفة شكل كل نوع سؤال (MCQ, True/False, Essay, Match,
              Complete)، ثم رفع ملف <code className="font-code font-bold">.json</code> أو لصق
              المحتوى هنا لإضافة الأسئلة دفعة واحدة.
            </p>

            <div className="mt-4 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2 text-xs font-extrabold text-violet-700 hover:bg-violet-100"
              >
                <Download className="h-4 w-4" />
                <span>تحميل قالب JSON جاهز</span>
              </button>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-700 hover:bg-slate-50">
                <Upload className="h-4 w-4" />
                <span>رفع ملف .json</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={handleJsonFileUpload}
                />
              </label>
            </div>

            <textarea
              rows={10}
              dir="ltr"
              value={rawJson}
              onChange={(e) => {
                setRawJson(e.target.value)
                if (importError) setImportError(null)
              }}
              placeholder='[ { "type": "mcq", "prompt": "...", "options": [...], "correctIndex": 0, "points": 1 } ]'
              className="font-code mt-4 w-full rounded-xl border border-slate-300 bg-slate-950 p-3.5 text-xs text-emerald-100 outline-none focus:border-violet-500"
            />

            {importError && (
              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
                {importError}
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={savingList || !rawJson.trim()}
                onClick={() => void handleConfirmImport()}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-violet-800 disabled:opacity-50"
              >
                {savingList && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>استيراد وإضافة للامتحان</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="حذف السؤال"
        message="هل أنت متأكد من حذف هذا السؤال من الامتحان؟"
        confirmText="حذف"
        loading={savingList}
        onConfirm={() => void handleDeleteConfirm()}
        onCancel={() => setDeleteTarget(null)}
      />
    </main>
  )
}
