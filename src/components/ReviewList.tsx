import { ArrowRight, CheckCircle2, Clock, HelpCircle, XCircle } from 'lucide-react'
import { useState } from 'react'
import type { StudentAnswerRecord } from '../types/exam'
import { isRecordUnanswered } from '../utils/examUtils'
import { CodeBlock } from './CodeBlock'
import { QuestionTypeBadge } from './QuestionTypeBadge'

type ReviewFilter = 'all' | 'correct' | 'incorrect'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

export function ReviewList({ answers }: { answers: StudentAnswerRecord[] }) {
  const [filter, setFilter] = useState<ReviewFilter>('all')

  const correctCount = answers.filter((a) => a.isCorrect).length
  const incorrectCount = answers.length - correctCount

  const filtered = answers.filter((a) => {
    if (filter === 'correct') return a.isCorrect
    if (filter === 'incorrect') return !a.isCorrect
    return true
  })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`rounded-full px-4 py-2 text-sm font-bold transition ${
            filter === 'all'
              ? 'bg-violet-700 text-white shadow-sm'
              : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'
          }`}
        >
          الكل ({answers.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('correct')}
          className={`rounded-full px-4 py-2 text-sm font-bold transition ${
            filter === 'correct'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-white text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50'
          }`}
        >
          صحيح ({correctCount})
        </button>
        <button
          type="button"
          onClick={() => setFilter('incorrect')}
          className={`rounded-full px-4 py-2 text-sm font-bold transition ${
            filter === 'incorrect'
              ? 'bg-rose-600 text-white shadow-sm'
              : 'bg-white text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50'
          }`}
        >
          خاطئ / جزئي / بدون إجابة ({incorrectCount})
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm font-medium text-slate-500">
          لا توجد أسئلة في هذا القسم.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((record) => {
            const originalIndex = answers.findIndex((x) => x.questionId === record.questionId) + 1
            const isUnanswered = isRecordUnanswered(record)
            const isPartial = !record.isCorrect && record.pointsEarned > 0

            return (
              <div
                key={`${record.questionId}-${originalIndex}`}
                className={`rounded-2xl border bg-white p-5 shadow-xs ${
                  record.isCorrect
                    ? 'border-emerald-200'
                    : isPartial
                      ? 'border-amber-200'
                      : record.timedOut && isUnanswered
                        ? 'border-amber-200'
                        : 'border-rose-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-7 items-center rounded-lg bg-slate-900 px-2.5 text-xs font-extrabold text-white">
                      سؤال {originalIndex}
                    </span>
                    <QuestionTypeBadge type={record.questionType} />
                    <span className="text-xs font-bold text-slate-500">
                      ({record.pointsEarned} / {record.pointsPossible} درجة)
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {record.isCorrect ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        إجابة صحيحة
                      </span>
                    ) : isPartial ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 ring-1 ring-amber-200">
                        <HelpCircle className="h-3.5 w-3.5" />
                        صحيح جزئياً
                      </span>
                    ) : record.timedOut && isUnanswered ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 ring-1 ring-amber-200">
                        <Clock className="h-3.5 w-3.5" />
                        انتهى الوقت
                      </span>
                    ) : isUnanswered ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600 ring-1 ring-slate-200">
                        <HelpCircle className="h-3.5 w-3.5" />
                        بدون إجابة
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700 ring-1 ring-rose-200">
                        <XCircle className="h-3.5 w-3.5" />
                        إجابة خاطئة
                      </span>
                    )}
                  </div>
                </div>

                <p className="font-en mt-4 whitespace-pre-wrap text-base font-semibold leading-relaxed text-slate-900">
                  {record.prompt}
                </p>

                {record.code && <CodeBlock code={record.code} className="mt-3" />}

                {record.imageUrl && (
                  <div className="mt-3 flex justify-center">
                    <img
                      src={record.imageUrl}
                      alt="Exam diagram"
                      className="max-h-64 rounded-xl border border-slate-200 bg-white p-2 object-contain"
                    />
                  </div>
                )}

                {record.questionType === 'match' ? (
                  <div className="mt-4 space-y-2.5" dir="ltr">
                    {(record.pairs ?? []).map((pair, pairIdx) => {
                      const chosen = (record.matchSelections?.[pair.id] ?? '').trim()
                      const pairCorrect =
                        chosen.length > 0 &&
                        chosen.replace(/\s+/g, ' ').toLowerCase() ===
                          pair.right.trim().replace(/\s+/g, ' ').toLowerCase()

                      return (
                        <div
                          key={pair.id}
                          className={`rounded-xl border p-3.5 ${
                            pairCorrect
                              ? 'border-emerald-300 bg-emerald-50/70'
                              : 'border-rose-200 bg-rose-50/60'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white text-xs font-extrabold text-slate-700 ring-1 ring-slate-200">
                              {pairIdx + 1}
                            </span>
                            <span className="font-en text-slate-900">{pair.left}</span>
                            <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                            <span
                              className={`font-en rounded-lg px-2.5 py-0.5 font-bold ${
                                pairCorrect
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-rose-600 text-white'
                              }`}
                            >
                              {chosen || 'No answer'}
                            </span>
                          </div>
                          {!pairCorrect && (
                            <div className="font-en mt-2 pl-8 text-xs font-bold text-emerald-800">
                              Correct answer: <span className="underline">{pair.right}</span>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                ) : record.questionType === 'complete' ? (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div
                      className={`rounded-xl border p-3.5 ${
                        record.isCorrect
                          ? 'border-emerald-200 bg-emerald-50/70'
                          : 'border-rose-200 bg-rose-50/70'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-600">إجابتك:</div>
                      <div className="font-en mt-1 text-sm font-bold text-slate-900">
                        {record.textAnswer.trim() || '— (لم تتم الإجابة)'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                      <div className="text-xs font-bold text-emerald-800">الإجابة الصحيحة:</div>
                      <div className="font-en mt-1 text-sm font-bold text-emerald-900">
                        {(record.acceptedAnswers ?? []).join('  /  ')}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 space-y-2" dir="ltr">
                    {(record.options ?? []).map((opt, optIdx) => {
                      const isSelected = record.selectedOptionId === opt.id
                      const isCorrectOpt = record.correctOptionId === opt.id

                      let classes = 'border-slate-200 bg-slate-50/60 text-slate-700'
                      let tag: { text: string; className: string } | null = null

                      if (isCorrectOpt && isSelected) {
                        classes = 'border-emerald-500 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-400'
                        tag = { text: 'إجابتك (صحيحة)', className: 'bg-emerald-600 text-white' }
                      } else if (isCorrectOpt) {
                        classes = 'border-emerald-400 bg-emerald-50/80 text-emerald-900'
                        tag = { text: 'الإجابة الصحيحة', className: 'bg-emerald-600 text-white' }
                      } else if (isSelected) {
                        classes = 'border-rose-400 bg-rose-50 text-rose-900 ring-1 ring-rose-300'
                        tag = { text: 'إجابتك (خطأ)', className: 'bg-rose-600 text-white' }
                      }

                      return (
                        <div
                          key={opt.id}
                          className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-medium ${classes}`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                                isCorrectOpt
                                  ? 'bg-emerald-600 text-white'
                                  : isSelected
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-white text-slate-600 ring-1 ring-slate-200'
                              }`}
                            >
                              {LETTERS[optIdx] ?? optIdx + 1}
                            </span>
                            <span className="font-en break-words font-semibold">{opt.text}</span>
                          </div>
                          {tag && (
                            <span
                              dir="rtl"
                              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${tag.className}`}
                            >
                              {tag.text}
                            </span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}

                {record.explanation && (
                  <div className="mt-4 rounded-xl border border-violet-200 bg-violet-50/70 p-3.5">
                    <div className="text-xs font-extrabold text-violet-800">توضيح الإجابة:</div>
                    <p className="font-en mt-1 whitespace-pre-wrap text-sm leading-relaxed text-violet-950">
                      {record.explanation}
                    </p>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
