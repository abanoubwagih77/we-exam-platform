import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore'
import { db, isFirebaseConfigured } from '../lib/firebase'
import type { Exam, ExamFormInput, Submission } from '../types/exam'
import { stripUndefined } from '../utils/examUtils'

const EXAMS_COLLECTION = 'exams'
const SUBMISSIONS_COLLECTION = 'submissions'

function requireDb(): Firestore {
  if (!isFirebaseConfigured || !db) {
    throw new Error('قاعدة البيانات غير متصلة حالياً.')
  }
  return db
}

function sortByDesc<T>(items: T[], selector: (item: T) => number): T[] {
  return [...items].sort((a, b) => selector(b) - selector(a))
}

export async function getActiveExams(): Promise<Exam[]> {
  const firestore = requireDb()
  const q = query(collection(firestore, EXAMS_COLLECTION), where('isActive', '==', true))
  const snap = await getDocs(q)
  const exams = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Exam, 'id'>) }))
  return sortByDesc(exams, (e) => e.createdAt)
}

export async function getAllExams(): Promise<Exam[]> {
  const firestore = requireDb()
  const snap = await getDocs(collection(firestore, EXAMS_COLLECTION))
  const exams = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Exam, 'id'>) }))
  return sortByDesc(exams, (e) => e.createdAt)
}

export async function getExamById(examId: string): Promise<Exam | null> {
  const firestore = requireDb()
  const snap = await getDoc(doc(firestore, EXAMS_COLLECTION, examId))
  if (!snap.exists()) return null
  return { id: snap.id, ...(snap.data() as Omit<Exam, 'id'>) }
}

export async function createExam(input: ExamFormInput): Promise<Exam> {
  const firestore = requireDb()
  const now = Date.now()
  const payload = stripUndefined({
    title: input.title.trim(),
    subject: input.subject.trim(),
    description: input.description.trim(),
    timerMode: input.timerMode ?? 'exam',
    examDurationMinutes: Math.max(1, Math.round(input.examDurationMinutes || 90)),
    defaultQuestionTimerSeconds: Math.max(5, Math.round(input.defaultQuestionTimerSeconds || 60)),
    isActive: Boolean(input.isActive),
    shuffleQuestions: Boolean(input.shuffleQuestions),
    shuffleOptions: Boolean(input.shuffleOptions),
    showReviewAfterSubmit: Boolean(input.showReviewAfterSubmit),
    questions: [],
    createdAt: now,
    updatedAt: now,
  })

  const ref = await addDoc(collection(firestore, EXAMS_COLLECTION), payload)
  return { id: ref.id, ...payload }
}

export async function updateExam(
  examId: string,
  updates: Partial<Omit<Exam, 'id' | 'createdAt'>>
): Promise<void> {
  const firestore = requireDb()
  const payload = stripUndefined({
    ...updates,
    updatedAt: Date.now(),
  })

  await updateDoc(doc(firestore, EXAMS_COLLECTION, examId), payload)
}

export async function toggleExamActive(examId: string, isActive: boolean): Promise<void> {
  await updateExam(examId, { isActive })
}

export async function deleteExam(examId: string): Promise<void> {
  const firestore = requireDb()
  const subsQuery = query(
    collection(firestore, SUBMISSIONS_COLLECTION),
    where('examId', '==', examId)
  )
  const subsSnap = await getDocs(subsQuery)
  const batch = writeBatch(firestore)
  batch.delete(doc(firestore, EXAMS_COLLECTION, examId))
  subsSnap.docs.forEach((d) => batch.delete(d.ref))
  await batch.commit()
}

export async function submitExamAttempt(
  submission: Omit<Submission, 'id'>
): Promise<Submission> {
  const firestore = requireDb()
  const payload = stripUndefined(submission)
  const ref = await addDoc(collection(firestore, SUBMISSIONS_COLLECTION), payload)
  return { id: ref.id, ...payload }
}

export async function getSubmissionsByExam(examId: string): Promise<Submission[]> {
  const firestore = requireDb()
  const q = query(collection(firestore, SUBMISSIONS_COLLECTION), where('examId', '==', examId))
  const snap = await getDocs(q)
  const subs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Submission, 'id'>) }))
  return sortByDesc(subs, (s) => s.submittedAt)
}

export async function getAllSubmissions(): Promise<Submission[]> {
  const firestore = requireDb()
  const snap = await getDocs(collection(firestore, SUBMISSIONS_COLLECTION))
  const subs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Submission, 'id'>) }))
  return sortByDesc(subs, (s) => s.submittedAt)
}

export async function deleteSubmission(submissionId: string): Promise<void> {
  const firestore = requireDb()
  await deleteDoc(doc(firestore, SUBMISSIONS_COLLECTION, submissionId))
}
