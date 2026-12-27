import { describe, expect, it } from 'vitest'
import type { Exam, Question } from '../types/exam'
import {
  buildSessionId,
  buildSubmission,
  buildSubmissionsCsv,
  computeQuestionAnalytics,
  createTrueFalseOptions,
  FALSE_OPTION_ID,
  formatSeconds,
  gradeQuestion,
  normalizeClassName,
  parseBulkQuestionsJson,
  pickFiftyFiftyEliminations,
  prepareExamQuestions,
  rankSubmissions,
  shuffleArray,
  stripUndefined,
  TRUE_OPTION_ID,
} from './examUtils'

function makeExam(questions: Question[], overrides?: Partial<Exam>): Exam {
  return {
    id: 'exam-1',
    title: 'Python Midterm',
    subject: 'Programming',
    description: 'Unit 1',
    defaultQuestionTimerSeconds: 60,
    isActive: true,
    shuffleQuestions: true,
    shuffleOptions: true,
    showReviewAfterSubmit: true,
    questions,
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  }
}

describe('shuffleArray', () => {
  it('preserves all elements without mutating the original array', () => {
    const input = [1, 2, 3, 4, 5, 6]
    const output = shuffleArray(input)

    expect(output).toHaveLength(input.length)
    expect([...output].sort((a, b) => a - b)).toEqual(input)
    expect(input).toEqual([1, 2, 3, 4, 5, 6])
  })
})

describe('prepareExamQuestions', () => {
  it('keeps correctOptionId valid when shuffling mcq and essay_mcq options and never shuffles true_false', () => {
    const mcq: Question = {
      id: 'q-mcq',
      type: 'mcq',
      prompt: 'Pick 3',
      options: [
        { id: 'a', text: '1' },
        { id: 'b', text: '2' },
        { id: 'c', text: '3' },
        { id: 'd', text: '4' },
      ],
      correctOptionId: 'c',
      points: 2,
    }
    const tf: Question = {
      id: 'q-tf',
      type: 'true_false',
      prompt: 'Is HTML a markup language?',
      options: createTrueFalseOptions(),
      correctOptionId: TRUE_OPTION_ID,
      points: 1,
    }
    const essay: Question = {
      id: 'q-essay',
      type: 'essay_mcq',
      prompt: 'Explain recursion.',
      options: [
        { id: 'e1', text: 'Function calls itself' },
        { id: 'e2', text: 'Infinite loop only' },
      ],
      correctOptionId: 'e1',
      points: 3,
    }

    const exam = makeExam([mcq, tf, essay])
    for (let i = 0; i < 20; i++) {
      const prepared = prepareExamQuestions(exam)
      expect(prepared).toHaveLength(3)

      const pMcq = prepared.find((q) => q.id === 'q-mcq')!
      expect(pMcq.options!.find((o) => o.id === pMcq.correctOptionId)?.text).toBe('3')

      const pEssay = prepared.find((q) => q.id === 'q-essay')!
      expect(pEssay.options!.find((o) => o.id === pEssay.correctOptionId)?.text).toBe(
        'Function calls itself'
      )

      const pTf = prepared.find((q) => q.id === 'q-tf')!
      expect(pTf.options!.map((o) => o.id)).toEqual([TRUE_OPTION_ID, FALSE_OPTION_ID])
    }
  })

  it('respects shuffleQuestions=false and shuffleOptions=false', () => {
    const questions: Question[] = [
      { id: 'q1', type: 'complete', prompt: 'A', acceptedAnswers: ['x'], points: 1 },
      { id: 'q2', type: 'complete', prompt: 'B', acceptedAnswers: ['y'], points: 1 },
      { id: 'q3', type: 'complete', prompt: 'C', acceptedAnswers: ['z'], points: 1 },
    ]
    const exam = makeExam(questions, { shuffleQuestions: false, shuffleOptions: false })
    expect(prepareExamQuestions(exam).map((q) => q.id)).toEqual(['q1', 'q2', 'q3'])
  })
})

describe('gradeQuestion', () => {
  it('grades mcq, true_false, essay_mcq, and complete questions accurately', () => {
    const mcq: Question = {
      id: 'q1',
      type: 'mcq',
      prompt: '2+2=?',
      options: [
        { id: 'o1', text: '3' },
        { id: 'o2', text: '4' },
      ],
      correctOptionId: 'o2',
      points: 2,
    }
    const tf: Question = {
      id: 'q2',
      type: 'true_false',
      prompt: '1 > 2',
      options: createTrueFalseOptions(),
      correctOptionId: FALSE_OPTION_ID,
      points: 1,
    }
    const essay: Question = {
      id: 'q3',
      type: 'essay_mcq',
      prompt: 'What is OOP?',
      options: [
        { id: 'a', text: 'Object-Oriented Programming' },
        { id: 'b', text: 'Other' },
      ],
      correctOptionId: 'a',
      points: 3,
    }
    const complete: Question = {
      id: 'q4',
      type: 'complete',
      prompt: 'Keyword for loop?',
      acceptedAnswers: ['for', 'for loop'],
      points: 2,
    }

    expect(
      gradeQuestion(mcq, { selectedOptionId: 'o2', timedOut: false, timeSpentSeconds: 10 })
    ).toMatchObject({ isCorrect: true, pointsEarned: 2, pointsPossible: 2 })

    expect(
      gradeQuestion(mcq, { selectedOptionId: 'o1', timedOut: false, timeSpentSeconds: 10 })
    ).toMatchObject({ isCorrect: false, pointsEarned: 0 })

    expect(
      gradeQuestion(tf, { selectedOptionId: FALSE_OPTION_ID, timedOut: false, timeSpentSeconds: 5 })
    ).toMatchObject({ isCorrect: true, pointsEarned: 1 })

    expect(
      gradeQuestion(essay, { selectedOptionId: null, timedOut: true, timeSpentSeconds: 60 })
    ).toMatchObject({ isCorrect: false, timedOut: true, pointsEarned: 0 })

    expect(
      gradeQuestion(complete, { textAnswer: '  FOR   Loop  ', timedOut: false, timeSpentSeconds: 8 })
    ).toMatchObject({ isCorrect: true, pointsEarned: 2 })

    expect(
      gradeQuestion(complete, { textAnswer: 'while', timedOut: false, timeSpentSeconds: 8 })
    ).toMatchObject({ isCorrect: false, pointsEarned: 0 })
  })
})

describe('buildSubmission', () => {
  it('computes totals, percentages, and counts accurately', () => {
    const q1: Question = {
      id: 'q1',
      type: 'complete',
      prompt: 'Keyword?',
      acceptedAnswers: ['def'],
      points: 2,
    }
    const q2: Question = {
      id: 'q2',
      type: 'true_false',
      prompt: 'True?',
      options: createTrueFalseOptions(),
      correctOptionId: TRUE_OPTION_ID,
      points: 1,
    }
    const q3: Question = {
      id: 'q3',
      type: 'true_false',
      prompt: 'False?',
      options: createTrueFalseOptions(),
      correctOptionId: FALSE_OPTION_ID,
      points: 1,
    }
    const answers = [
      gradeQuestion(q1, { textAnswer: 'def', timedOut: false, timeSpentSeconds: 12 }),
      gradeQuestion(q2, { selectedOptionId: FALSE_OPTION_ID, timedOut: false, timeSpentSeconds: 8 }),
      gradeQuestion(q3, { selectedOptionId: null, timedOut: true, timeSpentSeconds: 30 }),
    ]

    const sub = buildSubmission(makeExam([q1, q2, q3]), '  Ali Ahmed ', ' 1/A ', answers)
    expect(sub.studentName).toBe('Ali Ahmed')
    expect(sub.studentClass).toBe('1/A')
    expect(sub.totalPoints).toBe(4)
    expect(sub.earnedPoints).toBe(2)
    expect(sub.percentage).toBe(50)
    expect(sub.correctCount).toBe(1)
    expect(sub.wrongCount).toBe(1)
    expect(sub.unansweredCount).toBe(1)
    expect(sub.totalTimeSeconds).toBe(50)
  })
})

describe('parseBulkQuestionsJson', () => {
  it('parses all four question types cleanly', () => {
    const raw = JSON.stringify([
      {
        type: 'mcq',
        prompt: 'Output of 1+1?',
        options: ['1', '2', '3'],
        correctIndex: 1,
        points: 2,
      },
      {
        type: 'true_false',
        prompt: 'JS runs in browser.',
        correctAnswer: true,
        points: 1,
      },
      {
        type: 'essay_mcq',
        prompt: 'Explain DNS.',
        options: ['Domain Name System', 'Data Node Service'],
        correctAnswer: 'Domain Name System',
      },
      {
        type: 'complete',
        prompt: 'Python print keyword?',
        acceptedAnswers: ['print', 'print()'],
      },
    ])

    const result = parseBulkQuestionsJson(raw)
    expect(result.error).toBeUndefined()
    expect(result.questions).toHaveLength(4)
    expect(result.questions[1].correctOptionId).toBe(TRUE_OPTION_ID)
    expect(result.questions[2].correctOptionId).toBe(result.questions[2].options![0].id)
    expect(result.questions[3].acceptedAnswers).toEqual(['print', 'print()'])
  })

  it('returns an Arabic error for invalid JSON or missing fields', () => {
    expect(parseBulkQuestionsJson('{bad json').error).toBeTruthy()
    expect(parseBulkQuestionsJson('[]').error).toBeTruthy()
    expect(
      parseBulkQuestionsJson(JSON.stringify([{ type: 'mcq', prompt: 'Q', options: ['only one'] }]))
        .error
    ).toBeTruthy()
  })

  it('parses and grades match questions with full, partial, and empty credit', () => {
    const raw = JSON.stringify([
      {
        type: 'match',
        prompt: 'Match HTML tags',
        pairs: [
          { left: '<h1>', right: 'Heading' },
          { left: '<a>', right: 'Link' },
          { left: '<img>', right: 'Image' },
          { left: '<p>', right: 'Paragraph' },
        ],
        distractors: ['Table'],
      },
    ])
    const parsed = parseBulkQuestionsJson(raw)
    expect(parsed.error).toBeUndefined()
    expect(parsed.questions[0].type).toBe('match')
    expect(parsed.questions[0].points).toBe(4)
    expect(parsed.questions[0].distractors).toEqual(['Table'])

    const prepared = prepareExamQuestions(makeExam(parsed.questions))
    const q = prepared[0]
    expect(q.shuffledRightOptions).toHaveLength(5)
    expect(q.shuffledRightOptions).toContain('Table')

    const [p1, p2, p3, p4] = q.pairs!
    const full = gradeQuestion(q, {
      matchSelections: {
        [p1.id]: p1.right,
        [p2.id]: p2.right,
        [p3.id]: p3.right,
        [p4.id]: p4.right,
      },
      timedOut: false,
      timeSpentSeconds: 20,
    })
    expect(full.isCorrect).toBe(true)
    expect(full.pointsEarned).toBe(4)

    const partial = gradeQuestion(q, {
      matchSelections: {
        [p1.id]: p1.right,
        [p2.id]: p2.right,
        [p3.id]: 'Wrong',
        [p4.id]: '',
      },
      timedOut: false,
      timeSpentSeconds: 20,
    })
    expect(partial.isCorrect).toBe(false)
    expect(partial.pointsEarned).toBe(2)

    const empty = gradeQuestion(q, {
      matchSelections: {},
      timedOut: true,
      timeSpentSeconds: 0,
    })
    expect(empty.isCorrect).toBe(false)
    expect(empty.pointsEarned).toBe(0)
  })
})

describe('helpers', () => {
  it('formats seconds as MM:SS and HH:MM:SS for >= 1 hour', () => {
    expect(formatSeconds(0)).toBe('00:00')
    expect(formatSeconds(7)).toBe('00:07')
    expect(formatSeconds(125)).toBe('02:05')
    expect(formatSeconds(5400)).toBe('01:30:00')
  })

  it('strips undefined values recursively', () => {
    const cleaned = stripUndefined({
      a: 1,
      b: undefined,
      c: { x: 'hi', y: undefined },
      d: [{ k: 2, m: undefined }],
    })
    expect(cleaned).toEqual({
      a: 1,
      c: { x: 'hi' },
      d: [{ k: 2 }],
    })
    expect('b' in cleaned).toBe(false)
  })

  it('includes UTF-8 BOM in exported CSV', () => {
    const csv = buildSubmissionsCsv([])
    expect(csv.startsWith('\uFEFF')).toBe(true)
  })

  it('normalizes class names consistently', () => {
    expect(normalizeClassName('  a 1 ')).toBe('A1')
    expect(normalizeClassName('a2')).toBe('A2')
    expect(normalizeClassName('')).toBe('')
  })

  it('builds deterministic Firestore-safe session IDs including Arabic names', () => {
    const id1 = buildSessionId('mock-exam-1', 'أحمد محمد علي', 'a1')
    const id2 = buildSessionId('mock-exam-1', '  أحمد   محمد علي ', ' A 1 ')
    const id3 = buildSessionId('mock-exam-1', 'سارة خالد', 'A1')
    expect(id1).toBe(id2)
    expect(id1).not.toBe(id3)
    expect(id1.includes('/')).toBe(false)
  })

  it('picks 2 wrong options for 50/50 lifeline without ever eliminating the correct answer', () => {
    const mcq: Question = {
      id: 'q-5050',
      type: 'mcq',
      prompt: 'Pick B',
      options: [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
        { id: 'c', text: 'C' },
        { id: 'd', text: 'D' },
      ],
      correctOptionId: 'b',
      points: 1,
    }
    for (let i = 0; i < 20; i++) {
      const removed = pickFiftyFiftyEliminations(mcq)
      expect(removed).toHaveLength(2)
      expect(removed).not.toContain('b')
      expect(new Set(removed).size).toBe(2)
    }

    const tf: Question = {
      id: 'q-tf',
      type: 'true_false',
      prompt: 'TF?',
      options: createTrueFalseOptions(),
      correctOptionId: TRUE_OPTION_ID,
      points: 1,
    }
    expect(pickFiftyFiftyEliminations(tf)).toEqual([])
  })

  it('ranks submissions by percentage desc, points desc, then faster time asc', () => {
    const makeSub = (id: string, percentage: number, earnedPoints: number, totalTimeSeconds: number) => ({
      id,
      examId: 'e1',
      examTitle: 'Exam',
      studentName: id,
      answers: [],
      totalPoints: 10,
      earnedPoints,
      percentage,
      correctCount: earnedPoints,
      wrongCount: 10 - earnedPoints,
      unansweredCount: 0,
      totalTimeSeconds,
      submittedAt: 1000,
    })

    const ranked = rankSubmissions([
      makeSub('slow-90', 90, 9, 500),
      makeSub('mid-70', 70, 7, 100),
      makeSub('fast-90', 90, 9, 300),
      makeSub('top-100', 100, 10, 600),
    ])

    expect(ranked.map((s) => s.id)).toEqual(['top-100', 'fast-90', 'slow-90', 'mid-70'])
  })

  it('computes question analytics sorted by highest error rate first', () => {
    const q1: Question = {
      id: 'q1',
      type: 'true_false',
      prompt: 'Easy',
      options: createTrueFalseOptions(),
      correctOptionId: TRUE_OPTION_ID,
      points: 1,
    }
    const q2: Question = {
      id: 'q2',
      type: 'true_false',
      prompt: 'Hard',
      options: createTrueFalseOptions(),
      correctOptionId: FALSE_OPTION_ID,
      points: 1,
    }
    const exam = makeExam([q1, q2])
    const subs = [
      {
        id: 's1',
        ...buildSubmission(exam, 'Ali', 'A1', [
          gradeQuestion(q1, { selectedOptionId: TRUE_OPTION_ID, timedOut: false, timeSpentSeconds: 5 }),
          gradeQuestion(q2, { selectedOptionId: TRUE_OPTION_ID, timedOut: false, timeSpentSeconds: 5 }),
        ]),
      },
      {
        id: 's2',
        ...buildSubmission(exam, 'Mona', 'A1', [
          gradeQuestion(q1, { selectedOptionId: TRUE_OPTION_ID, timedOut: false, timeSpentSeconds: 5 }),
          gradeQuestion(q2, { selectedOptionId: TRUE_OPTION_ID, timedOut: false, timeSpentSeconds: 5 }),
        ]),
      },
    ]

    const analytics = computeQuestionAnalytics(exam, subs)
    expect(analytics[0].questionId).toBe('q2')
    expect(analytics[0].errorRate).toBe(100)
    expect(analytics[1].questionId).toBe('q1')
    expect(analytics[1].errorRate).toBe(0)
  })
})
