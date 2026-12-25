import type { QuestionType } from '../types/exam'

const BADGE_STYLES: Record<QuestionType, { label: string; className: string }> = {
  mcq: {
    label: 'اختيار من متعدد (MCQ)',
    className: 'bg-blue-50 text-blue-700 ring-blue-200',
  },
  true_false: {
    label: 'صح أو خطأ (True / False)',
    className: 'bg-teal-50 text-teal-700 ring-teal-200',
  },
  essay_mcq: {
    label: 'مقالي باختيارات (Essay)',
    className: 'bg-purple-50 text-purple-700 ring-purple-200',
  },
  match: {
    label: 'توصيل (Match)',
    className: 'bg-pink-50 text-pink-700 ring-pink-200',
  },
  complete: {
    label: 'أكمل (Complete)',
    className: 'bg-amber-50 text-amber-800 ring-amber-200',
  },
}

export function getQuestionTypeLabel(type: QuestionType): string {
  return BADGE_STYLES[type]?.label ?? type
}

export function QuestionTypeBadge({ type }: { type: QuestionType }) {
  const style = BADGE_STYLES[type]
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset ${style.className}`}
    >
      {style.label}
    </span>
  )
}
