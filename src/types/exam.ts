export type QuestionType = 'mcq' | 'true_false' | 'essay_mcq' | 'complete'

export interface QuestionOption {
  id: string
  text: string
}

export interface Question {
  id: string
  type: QuestionType
  prompt: string
  code?: string
  options?: QuestionOption[]
  correctOptionId?: string
  acceptedAnswers?: string[]
  points: number
  timerSeconds?: number
  explanation?: string
}

export interface Exam {
  id: string
  title: string
  subject: string
  description: string
  defaultQuestionTimerSeconds: number
  isActive: boolean
  shuffleQuestions: boolean
  shuffleOptions: boolean
  showReviewAfterSubmit: boolean
  questions: Question[]
  createdAt: number
  updatedAt: number
}

export interface ExamFormInput {
  title: string
  subject: string
  description: string
  defaultQuestionTimerSeconds: number
  isActive: boolean
  shuffleQuestions: boolean
  shuffleOptions: boolean
  showReviewAfterSubmit: boolean
}

export interface StudentAnswerRecord {
  questionId: string
  questionType: QuestionType
  prompt: string
  code?: string
  options?: QuestionOption[]
  correctOptionId?: string
  acceptedAnswers?: string[]
  explanation?: string
  selectedOptionId: string | null
  textAnswer: string
  isCorrect: boolean
  timedOut: boolean
  pointsPossible: number
  pointsEarned: number
  timeSpentSeconds: number
}

export interface Submission {
  id: string
  examId: string
  examTitle: string
  studentName: string
  studentClass?: string
  answers: StudentAnswerRecord[]
  totalPoints: number
  earnedPoints: number
  percentage: number
  correctCount: number
  wrongCount: number
  unansweredCount: number
  totalTimeSeconds: number
  submittedAt: number
}
