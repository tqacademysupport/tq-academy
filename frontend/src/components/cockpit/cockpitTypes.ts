import { lmsFetch } from '@/lib/lmsFetch'

export type AttendanceStatus = 'PRESENT' | 'LATE' | 'EXCUSED' | 'ABSENT'

export const ATTENDANCE_META: Record<AttendanceStatus, { label: string; short: string; tone: 'ok' | 'info' | 'warn' | 'bad' }> = {
  PRESENT: { label: 'Có mặt', short: 'Có mặt', tone: 'ok' },
  LATE: { label: 'Đi muộn', short: 'Muộn', tone: 'warn' },
  EXCUSED: { label: 'Vắng có phép', short: 'Có phép', tone: 'info' },
  ABSENT: { label: 'Vắng không phép', short: 'Vắng', tone: 'bad' },
}

export const ATTENDANCE_ORDER: AttendanceStatus[] = ['PRESENT', 'LATE', 'EXCUSED', 'ABSENT']

export interface CockpitSchedule {
  id: string
  code?: string | null
  name?: string | null
  courseId?: string | null
  course?: { id?: string; title?: string } | null
  courseTitle?: string | null
  meetLink?: string | null
  room?: string | null
  days?: string | null
  time?: string | null
  [key: string]: any
}

export interface CockpitSessionInfo {
  title?: string | null
  sessionNumber?: number | null
  time?: string | null
  startTime?: string | null
  endTime?: string | null
  meetLink?: string | null
  room?: string | null
  [key: string]: any
}

export interface RosterEntry {
  userId: string
  name: string
  email?: string | null
  studentCode?: string | null
  status?: AttendanceStatus | null
  note?: string | null
  markedAt?: string | null
  attendance?: {
    status?: AttendanceStatus | 'UNMARKED' | null
    note?: string | null
    updatedAt?: string | null
  } | null
  attendanceRate?: number
  absentCount?: number
  pendingAssignments?: number
  avgScore?: number | null
  atRisk?: boolean
  atRiskReasons?: string[]
}

export interface AttendanceSummary {
  total?: number
  present?: number
  late?: number
  excused?: number
  absent?: number
  unmarked?: number
  rate?: number
  attendanceRate?: number
  [key: string]: any
}

export interface AttendanceAuditLog {
  id?: string
  userId?: string
  studentName?: string | null
  actorName?: string | null
  changedByName?: string | null
  actorId?: string | null
  fromStatus?: AttendanceStatus | '' | null
  previousStatus?: AttendanceStatus | '' | null
  toStatus?: AttendanceStatus | null
  newStatus?: AttendanceStatus | null
  note?: string | null
  newNote?: string | null
  previousNote?: string | null
  createdAt?: string | null
}

export interface LessonTopic {
  id: string
  title: string
  description?: string | null
  orderNo?: number
  completed?: boolean
}

export interface SessionNote {
  id?: string
  lessonPlanNotes?: string | null
  teachingNotes?: string | null
  summaryNotes?: string | null
  completedTopicIds?: string[]
  sharedWithStudents?: boolean
  archivedAt?: string | null
  [key: string]: any
}

export type PollType = 'QUICK_QUESTION' | 'POLL' | 'KNOWLEDGE_CHECK' | 'FEEDBACK'

export const POLL_TYPE_META: Record<PollType, { label: string; hint: string }> = {
  QUICK_QUESTION: { label: 'Câu hỏi nhanh', hint: 'Học viên trả lời ngắn bằng chữ' },
  POLL: { label: 'Khảo sát', hint: 'Chọn một hoặc nhiều phương án' },
  KNOWLEDGE_CHECK: { label: 'Kiểm tra kiến thức', hint: 'Có đáp án đúng, thống kê tỷ lệ đúng' },
  FEEDBACK: { label: 'Phản hồi', hint: 'Thu cảm nhận về buổi học' },
}

export interface PollOption {
  id: string
  label: string
}

export interface LivePollStats {
  totalResponses?: number
  responseRate?: number
  correctCount?: number | null
  optionCounts?: Record<string, number> | { optionId: string; count: number }[] | null
  textResponses?: { id?: string; userId?: string; text?: string; textResponse?: string; studentName?: string | null; submittedAt?: string }[] | null
}

export interface LivePoll {
  id: string
  type: PollType
  prompt: string
  status: 'OPEN' | 'CLOSED'
  options?: PollOption[] | null
  correctOptionIds?: string[] | null
  allowMultiple?: boolean
  createdAt?: string | null
  stats?: LivePollStats | null
  totalResponses?: number
  optionCounts?: Record<string, number> | { optionId: string; count: number }[] | null
  correctRate?: number | null
  textResponses?: { id?: string; text?: string; textResponse?: string; studentName?: string | null }[] | null
  myResponse?: { selectedOptionIds?: string[]; textResponse?: string | null; isCorrect?: boolean | null } | null
  [key: string]: any
}

export interface CockpitAssignment {
  id: string
  title: string
  dueAt?: string | null
  submittedCount?: number
  pendingCount?: number
  gradedCount?: number
  totalStudents?: number
  [key: string]: any
}

export interface GradingQueueItem {
  id?: string
  submissionId?: string
  assignmentId?: string
  assignmentTitle?: string | null
  studentName?: string | null
  submittedAt?: string | null
  isLate?: boolean
  [key: string]: any
}

export interface AtRiskStudent {
  userId?: string
  name: string
  studentCode?: string | null
  reasons?: string[] | string | null
  reason?: string | null
  [key: string]: any
}

export interface CockpitData {
  schedule: CockpitSchedule
  sessionDate: string
  sessionInfo?: CockpitSessionInfo | null
  availableSessionDates?: Array<string | { sessionDate: string; sessionNumber?: number; title?: string; status?: string }>
  roster: RosterEntry[]
  attendanceSummary?: AttendanceSummary | null
  attendanceAuditLogs?: AttendanceAuditLog[]
  lessonPlanTopics?: LessonTopic[]
  sessionNote?: SessionNote | null
  polls?: LivePoll[]
  assignments?: CockpitAssignment[]
  gradingQueue?: GradingQueueItem[]
  atRiskStudents?: AtRiskStudent[]
}

export interface RubricComment {
  id: string
  content: string
  tag?: string | null
  courseId?: string | null
  isStarter?: boolean
  usageCount?: number
  isOwn?: boolean
  [key: string]: any
}

export interface SessionReport {
  schedule?: CockpitSchedule
  sessionDate?: string
  attendanceSummary?: AttendanceSummary | null
  attendanceRate?: number | null
  topicCompletion?: { completed?: number; total?: number; percent?: number } | null
  topics?: LessonTopic[]
  interactionStats?: { totalPolls?: number; totalResponses?: number; averageParticipation?: number; correctRate?: number | null } | null
  polls?: LivePoll[]
  atRiskStudents?: AtRiskStudent[]
  assignments?: CockpitAssignment[]
  summaryNotes?: string | null
  sessionNote?: SessionNote | null
  sharedWithStudents?: boolean
  archivedAt?: string | null
  [key: string]: any
}

export const todayIso = () => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function cockpitFetch<T = any>(url: string, init: Omit<RequestInit, 'body'> & { json?: unknown } = {}): Promise<T> {
  return lmsFetch<T>(url, init)
}

export function optionCountOf(poll: LivePoll, optionId: string): number {
  const oc = poll.stats?.optionCounts ?? poll.optionCounts
  if (!oc) return 0
  if (Array.isArray(oc)) return oc.find((x) => x.optionId === optionId)?.count ?? 0
  return Number(oc[optionId] ?? 0)
}

export const pct = (n: number | null | undefined) =>
  typeof n === 'number' && Number.isFinite(n) ? `${Math.round(n <= 1 && n > 0 && !Number.isInteger(n) ? n * 100 : n)}%` : '—'

export const initials = (name?: string | null) => {
  const cleaned = (name || '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim()
  const parts = (cleaned || '?').split(/\s+/).filter(Boolean)
  return ((parts[parts.length - 1]?.[0] || '?') + (parts.length > 1 ? parts[0][0] : '')).toUpperCase().slice(0, 2)
}

export const fmtDate = (iso?: string | null) => {
  if (!iso) return '—'
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso)
  if (Number.isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d)
}

export function reasonsOf(s: AtRiskStudent): string[] {
  if (Array.isArray(s.reasons)) return s.reasons.filter(Boolean) as string[]
  if (typeof s.reasons === 'string' && s.reasons) return [s.reasons]
  return s.reason ? [s.reason] : []
}
