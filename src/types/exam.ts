export type TimerMode = 'exam' | 'question'

export type QuestionType = 'mcq' | 'true_false' | 'essay_mcq' | 'match' | 'complete'

export interface QuestionOption {
  id: string
  text: string
}

export interface MatchPair {
  id: string
  left: string
  right: string
}

export interface Question {
  id: string
  type: QuestionType
  prompt: string
  code?: string
  imageUrl?: string
  options?: QuestionOption[]
  correctOptionId?: string
  pairs?: MatchPair[]
  distractors?: string[]
  shuffledRightOptions?: string[]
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
  timerMode?: TimerMode
  examDurationMinutes?: number
  defaultQuestionTimerSeconds: number
  isActive: boolean
  shuffleQuestions: boolean
  shuffleOptions: boolean
  showReviewAfterSubmit: boolean
  maxHelpers?: number
  maxTabSwitchViolations?: number
  showAnswersPublic?: boolean
  showLeaderboardPublic?: boolean
  questions: Question[]
  createdAt: number
  updatedAt: number
}

export interface ExamFormInput {
  title: string
  subject: string
  description: string
  timerMode?: TimerMode
  examDurationMinutes?: number
  defaultQuestionTimerSeconds: number
  isActive: boolean
  shuffleQuestions: boolean
  shuffleOptions: boolean
  showReviewAfterSubmit: boolean
  maxHelpers?: number
  maxTabSwitchViolations?: number
  showAnswersPublic?: boolean
  showLeaderboardPublic?: boolean
}

export interface StudentAnswerRecord {
  questionId: string
  questionType: QuestionType
  prompt: string
  code?: string
  imageUrl?: string
  options?: QuestionOption[]
  correctOptionId?: string
  pairs?: MatchPair[]
  acceptedAnswers?: string[]
  explanation?: string
  selectedOptionId: string | null
  textAnswer: string
  matchSelections?: Record<string, string>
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
  helpersUsed?: number
  tabSwitchViolations?: number
  autoSubmittedForViolation?: boolean
  submittedAt: number
}

export interface PlatformSettings {
  classes: string[]
  updatedAt: number
}

export interface ActiveSession {
  id: string
  examId: string
  examTitle: string
  studentName: string
  studentClass: string
  status: 'in_progress' | 'submitted'
  currentQuestionIndex: number
  totalQuestions: number
  answeredCount: number
  helpersUsed: number
  violations: number
  startedAt: number
  lastActiveAt: number
  expiresAt: number
}

export interface QuestionAnalyticsItem {
  questionId: string
  index: number
  prompt: string
  questionType: QuestionType
  code?: string
  imageUrl?: string
  attempts: number
  correctCount: number
  incorrectCount: number
  errorRate: number
  correctSummary: string
}
