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
  variantCode?: string | null
  extraMinutesApplied?: number | null
  examVersion?: number | null
  activeSessionId?: string | null
  sessionClaimCount?: number | null
  submitReason?: 'MANUAL' | 'AUTO_EXPIRED' | string | null
  flaggedQuestionIds?: string[]
  showExplanation?: boolean
  exam: { id: string; title: string; courseTitle: string; durationMinutes: number }
  questions: AttemptQuestion[]
}

export interface AnswerState { optionIds: string[]; text: string }
export type SyncState = 'saved' | 'saving' | 'offline' | 'superseded'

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

// ===== LMS 3.3 Wave 3: phiên thi theo tab, bản nháp cục bộ, đa tab =====
const TAB_SESSION_KEY = 'tq_exam_tab_session_id'
const ACTIVE_EXAM_KEY = 'tq_exam_active_attempt_exam_id'
const DRAFT_PREFIX = 'tq_exam_draft_v33:'
export const EXAM_CHANNEL = 'tq-exam-room'

export function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/** sessionId giữ nguyên khi F5 cùng tab; tab/trình duyệt mới sẽ có giá trị khác. */
export function getTabSessionId(): string {
  if (typeof window === 'undefined') return ''
  try {
    let id = window.sessionStorage.getItem(TAB_SESSION_KEY)
    if (!id) { id = newUuid(); window.sessionStorage.setItem(TAB_SESSION_KEY, id) }
    return id
  } catch { return newUuid() }
}

export function getActiveExamId(): string | null {
  if (typeof window === 'undefined') return null
  try { return window.sessionStorage.getItem(ACTIVE_EXAM_KEY) } catch { return null }
}
export function setActiveExamId(id: string | null) {
  if (typeof window === 'undefined') return
  try { if (id) window.sessionStorage.setItem(ACTIVE_EXAM_KEY, id); else window.sessionStorage.removeItem(ACTIVE_EXAM_KEY) } catch { /* bỏ qua */ }
}

export interface ExamDraft {
  answers: Record<string, AnswerState>
  flagged: string[]
  dirty: boolean
  updatedAt: string
}

export function loadDraft(attemptId: string): ExamDraft | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(DRAFT_PREFIX + attemptId)
    if (!raw) return null
    const d = JSON.parse(raw)
    if (!d || typeof d !== 'object' || typeof d.answers !== 'object') return null
    return { answers: d.answers, flagged: Array.isArray(d.flagged) ? d.flagged : [], dirty: Boolean(d.dirty), updatedAt: String(d.updatedAt || '') }
  } catch { return null }
}
export function saveDraft(attemptId: string, draft: ExamDraft) {
  if (typeof window === 'undefined') return
  try { window.localStorage.setItem(DRAFT_PREFIX + attemptId, JSON.stringify(draft)) } catch { /* đầy bộ nhớ: bỏ qua */ }
}
export function clearDraft(attemptId: string) {
  if (typeof window === 'undefined') return
  try { window.localStorage.removeItem(DRAFT_PREFIX + attemptId) } catch { /* bỏ qua */ }
}

/** Đáp án khởi tạo từ dữ liệu máy chủ. */
export function answersFromAttempt(a: ExamAttemptView): Record<string, AnswerState> {
  const out: Record<string, AnswerState> = {}
  for (const q of a.questions) {
    const ids = q.selectedOptionIds?.length ? q.selectedOptionIds : q.selectedOptionId ? [q.selectedOptionId] : []
    if (ids.length || q.textAnswer) out[q.questionId] = { optionIds: ids, text: q.textAnswer || '' }
  }
  return out
}

/** Trộn bản nháp chưa đồng bộ lên dữ liệu máy chủ: không xóa đáp án máy chủ đã xác nhận. */
export function mergeDraft(
  server: Record<string, AnswerState>, serverFlagged: string[], draft: ExamDraft | null,
): { answers: Record<string, AnswerState>; flagged: string[]; needsFlush: boolean } {
  if (!draft || !draft.dirty) return { answers: server, flagged: serverFlagged, needsFlush: false }
  const answers = { ...server }
  for (const [qid, st] of Object.entries(draft.answers)) {
    if (st && (st.optionIds?.length || (st.text ?? '').length)) answers[qid] = st
  }
  const flagged = Array.from(new Set([...serverFlagged, ...draft.flagged]))
  return { answers, flagged, needsFlush: true }
}
