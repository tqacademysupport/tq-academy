export interface MyExamItem {
  id: string
  courseId: string
  courseTitle: string
  title: string
  description: string | null
  durationMinutes: number
  maxAttempts: number
  passingScore: number
  questionCount: number
  totalPoints: number
  attemptsUsed: number
  activeAttemptId: string | null
  bestScore: number | null
  passed: boolean
  availableFrom?: string | null
  availableUntil?: string | null
  latestSubmittedAttemptId?: string | null
  attempts?: ExamAttemptSummary[]
}

export interface ExamAttemptSummary {
  id: string
  attemptNo: number
  status: string
  gradingStatus: string
  submittedAt: string | null
  released: boolean
  score: number | null
  passed: boolean | null
}

export type QType = 'SINGLE_CHOICE' | 'MULTI_CHOICE' | 'TRUE_FALSE' | 'SHORT_ANSWER' | 'ESSAY' | 'PRACTICAL'

export interface AttemptQuestion {
  questionId: string
  orderNo: number
  points: number
  prompt: string
  questionType?: QType
  type?: QType
  explanation: string | null
  selectedOptionId: string | null
  selectedOptionIds?: string[] | null
  textAnswer?: string | null
  isCorrect: boolean | null
  earnedScore: number | null
  manualFeedback?: string | null
  answerKey?: string | null
  options: { id: string; orderNo: number; content: string; isCorrect?: boolean }[]
}

export interface ExamAttemptView {
  id: string
  attemptNo: number
  status: string
  gradingStatus?: 'PENDING_MANUAL' | 'AUTO_GRADED' | 'GRADED' | 'RELEASED' | string
  released?: boolean
  startedAt: string
  expiresAt: string
  serverNow?: string
  submittedAt: string | null
  score: number | null
  totalPoints: number
  passingScore: number
  passed: boolean | null
  revision?: number
  flaggedQuestionIds?: string[]
  showExplanation?: boolean
  exam: { id: string; title: string; courseTitle: string; durationMinutes: number }
  questions: AttemptQuestion[]
}

export interface AnswerState { optionIds: string[]; text: string }
export type SyncState = 'saved' | 'saving' | 'offline'

export const qType = (q: AttemptQuestion): QType => {
  if (q.questionType) return q.questionType
  if (q.type) return q.type
  return 'SINGLE_CHOICE'
}
export const isTextType = (t: QType) => t === 'SHORT_ANSWER' || t === 'ESSAY' || t === 'PRACTICAL'
export const wordCount = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0)
export const isAnswered = (q: AttemptQuestion, a?: AnswerState) => {
  if (!a) return false
  return isTextType(qType(q)) ? a.text.trim().length > 0 : a.optionIds.length > 0
}

export function formatRemaining(ms: number) {
  const sec = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

export function serializeAnswers(questions: AttemptQuestion[], answers: Record<string, AnswerState>) {
  return questions
    .filter((q) => answers[q.questionId])
    .map((q) => {
      const a = answers[q.questionId]
      return isTextType(qType(q))
        ? { questionId: q.questionId, textAnswer: a.text }
        : { questionId: q.questionId, selectedOptionId: a.optionIds[0] ?? null, selectedOptionIds: a.optionIds }
    })
}
