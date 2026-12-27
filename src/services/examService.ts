import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore'
import { db, isFirebaseConfigured } from '../lib/firebase'
import type {
  ActiveSession,
  Exam,
  ExamFormInput,
  PlatformSettings,
  Submission,
} from '../types/exam'
import { DEFAULT_CLASSES, normalizeClassName, stripUndefined } from '../utils/examUtils'

const EXAMS_COLLECTION = 'exams'
const SUBMISSIONS_COLLECTION = 'submissions'
const ACTIVE_SESSIONS_COLLECTION = 'active_sessions'
const SETTINGS_COLLECTION = 'settings'
const PLATFORM_SETTINGS_DOC = 'platform'

function requireDb(): Firestore {
  if (!isFirebaseConfigured || !db) {
    throw new Error('قاعدة البيانات غير متصلة حالياً.')
  }
  return db
}

function sortByDesc<T>(items: T[], selector: (item: T) => number): T[] {
  return [...items].sort((a, b) => selector(b) - selector(a))
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const firestore = requireDb()
  const snap = await getDoc(doc(firestore, SETTINGS_COLLECTION, PLATFORM_SETTINGS_DOC))
  if (!snap.exists()) {
    return { classes: [...DEFAULT_CLASSES], updatedAt: 0 }
  }
  const data = snap.data() as Partial<PlatformSettings>
  const classes = Array.isArray(data.classes) && data.classes.length > 0
    ? data.classes.map(normalizeClassName).filter(Boolean)
    : [...DEFAULT_CLASSES]
  return {
    classes: Array.from(new Set(classes)),
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : 0,
  }
}

export async function savePlatformClasses(rawClasses: string[]): Promise<string[]> {
  const firestore = requireDb()
  const cleaned = Array.from(
    new Set(rawClasses.map(normalizeClassName).filter(Boolean))
  )
  const finalClasses = cleaned.length > 0 ? cleaned : [...DEFAULT_CLASSES]
  await setDoc(
    doc(firestore, SETTINGS_COLLECTION, PLATFORM_SETTINGS_DOC),
    { classes: finalClasses, updatedAt: Date.now() },
    { merge: true }
  )
  return finalClasses
}

export async function getActiveExams(): Promise<Exam[]> {
  const firestore = requireDb()
  const q = query(collection(firestore, EXAMS_COLLECTION), where('isActive', '==', true))
  const snap = await getDocs(q)
  const exams = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Exam, 'id'>) }))
  return sortByDesc(exams, (e) => e.createdAt)
}

export async function getStudentVisibleExams(): Promise<Exam[]> {
  const firestore = requireDb()
  const examsRef = collection(firestore, EXAMS_COLLECTION)
  const [activeSnap, studySnap, boardSnap] = await Promise.all([
    getDocs(query(examsRef, where('isActive', '==', true))),
    getDocs(query(examsRef, where('showAnswersPublic', '==', true))),
    getDocs(query(examsRef, where('showLeaderboardPublic', '==', true))),
  ])

  const map = new Map<string, Exam>()
  for (const snap of [activeSnap, studySnap, boardSnap]) {
    for (const d of snap.docs) {
      if (!map.has(d.id)) {
        map.set(d.id, { id: d.id, ...(d.data() as Omit<Exam, 'id'>) })
      }
    }
  }
  return sortByDesc(Array.from(map.values()), (e) => e.createdAt)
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
    maxHelpers: Math.max(0, Math.round(input.maxHelpers ?? 5)),
    maxTabSwitchViolations: Math.max(0, Math.round(input.maxTabSwitchViolations ?? 3)),
    showAnswersPublic: Boolean(input.showAnswersPublic),
    showLeaderboardPublic: Boolean(input.showLeaderboardPublic),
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
  const sessionsQuery = query(
    collection(firestore, ACTIVE_SESSIONS_COLLECTION),
    where('examId', '==', examId)
  )
  const [subsSnap, sessionsSnap] = await Promise.all([
    getDocs(subsQuery),
    getDocs(sessionsQuery),
  ])
  const batch = writeBatch(firestore)
  batch.delete(doc(firestore, EXAMS_COLLECTION, examId))
  subsSnap.docs.forEach((d) => batch.delete(d.ref))
  sessionsSnap.docs.forEach((d) => batch.delete(d.ref))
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

// ===== Live Active Sessions (Admin Monitor) =====

export async function upsertActiveSession(session: ActiveSession): Promise<void> {
  const firestore = requireDb()
  await setDoc(
    doc(firestore, ACTIVE_SESSIONS_COLLECTION, session.id),
    stripUndefined(session),
    { merge: true }
  )
}

export async function markActiveSessionSubmitted(sessionId: string): Promise<void> {
  const firestore = requireDb()
  await setDoc(
    doc(firestore, ACTIVE_SESSIONS_COLLECTION, sessionId),
    { status: 'submitted', lastActiveAt: Date.now() },
    { merge: true }
  )
}

export function subscribeToExamActiveSessions(
  examId: string,
  onUpdate: (sessions: ActiveSession[]) => void,
  onError?: (err: Error) => void
): () => void {
  const firestore = requireDb()
  const q = query(
    collection(firestore, ACTIVE_SESSIONS_COLLECTION),
    where('examId', '==', examId)
  )
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ActiveSession, 'id'>),
      }))
      onUpdate(sortByDesc(list, (s) => s.lastActiveAt))
    },
    (err) => {
      onError?.(err)
    }
  )
}

export async function deleteActiveSession(sessionId: string): Promise<void> {
  const firestore = requireDb()
  await deleteDoc(doc(firestore, ACTIVE_SESSIONS_COLLECTION, sessionId))
}

export async function clearStaleActiveSessions(
  examId: string,
  olderThanMs = 30 * 60 * 1000
): Promise<number> {
  const firestore = requireDb()
  const q = query(
    collection(firestore, ACTIVE_SESSIONS_COLLECTION),
    where('examId', '==', examId)
  )
  const snap = await getDocs(q)
  const cutoff = Date.now() - olderThanMs
  const batch = writeBatch(firestore)
  let deleted = 0
  for (const d of snap.docs) {
    const data = d.data() as Partial<ActiveSession>
    if (data.status === 'submitted' || (typeof data.lastActiveAt === 'number' && data.lastActiveAt < cutoff)) {
      batch.delete(d.ref)
      deleted += 1
    }
  }
  if (deleted > 0) await batch.commit()
  return deleted
}
