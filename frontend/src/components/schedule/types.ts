import { invalidateClientCache } from '@/lib/clientCache'

export const VN_TIMEZONE = 'Asia/Ho_Chi_Minh'

export type ShiftType = 'SANG' | 'CHIEU' | 'TOI' | 'CUOI_TUAN'
export type ScheduleStatus = 'OPEN' | 'FULL' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'
export type ScheduleState = 'UNSCHEDULED' | 'DRAFT' | 'PUBLISHED'
export type PublishFilterValue =
  | 'ALL'
  | 'UNSCHEDULED'
  | 'DRAFT'
  | 'PUBLISHED'
  | 'OVERDUE'
  | 'OPEN'
  | 'FULL'
  | 'CANCELLED'
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'EXCUSED' | 'LATE'
export type SessionOverrideType = 'RESCHEDULED' | 'MAKEUP' | 'CANCELLED'
export type AssignmentStatus = 'NO_CLASS' | 'NO_SHIFT' | 'ASSIGNED'
export type AssignmentSubmissionDisplayStatus =
  | 'NOT_SUBMITTED'
  | 'SUBMITTED'
  | 'LATE'
  | 'OVERDUE'
  | 'GRADED'

export interface CourseBrief {
  id: string
  title: string
  instructor?: string
  instructorId?: string | null
  tag?: string | null
  status?: string
}

export interface AdminScheduleItem {
  id: string
  courseId: string
  code: string
  name: string
  semester: string
  shiftType: ShiftType
  days: string
  time: string
  startDate?: string | null
  endDate?: string | null
  room?: string | null
  meetLink?: string | null
  teacherId?: string | null
  instructorName?: string | null
  effectiveInstructor?: string | null
  maxStudents: number
  enrolledCount: number
  availableSlots: number
  status: ScheduleStatus
  isPublished: boolean
  publishedAt?: string | null
  scheduleState?: ScheduleState
  sessionCount?: number
  totalSessions?: number
  isOverduePublish?: boolean
  scheduleConfig?: string | null
  needsClassAssignment?: boolean
  note?: string | null
  course?: CourseBrief | null
}

export interface ScheduleSummary {
  total?: number
  open?: number
  full?: number
  inProgress?: number
  completed?: number
  cancelled?: number
  draft?: number
  published?: number
  needsClassAssignment?: number
  totalEnrolled?: number
  byShift?: Partial<Record<ShiftType, number>>
}

export interface ScheduleListResponse {
  items: AdminScheduleItem[]
  total: number
  summary?: ScheduleSummary
  semesters?: string[]
  courses?: CourseBrief[]
}

export interface ScheduleStudent {
  id?: string
  userId?: string
  enrollmentId?: string
  studentCode?: string | null
  name: string
  email: string
  phone?: string | null
  enrolledAt?: string | null
}

export interface AvailableStudent {
  id?: string
  userId?: string
  studentCode?: string | null
  name: string
  email: string
  phone?: string | null
}

export interface ScheduleStudentsResponse {
  schedule: AdminScheduleItem
  students: ScheduleStudent[]
  availableStudents: AvailableStudent[]
}

export interface EmailSummary {
  total: number
  sent: number
  failed: number
  skipped: number
  reason?: string | null
  smtpConfigured?: boolean
}

export interface AssignStudentsResponse {
  success: boolean
  assignedCount: number
  assigned: { userId: string; name: string; email: string }[]
  skipped: { userId: string; name: string; email: string; code?: string; reason: string }[]
  schedule?: AdminScheduleItem
  emailSummary?: EmailSummary
}

export interface TimetableDay {
  date: string
  weekday: string
  shortDate: string
}

export interface TimetableSession {
  id?: string
  key?: string
  sessionId?: string | null
  sessionNumber?: number | null
  sessionTitle?: string | null
  curriculumIndex?: number | null
  scheduleId: string
  courseId?: string
  courseTitle: string
  scheduleCode?: string
  code?: string
  scheduleName?: string
  name?: string
  semester?: string
  shiftType?: ShiftType
  date?: string
  sessionDate?: string
  weekday?: string
  time: string
  startTime?: string
  endTime?: string
  room?: string | null
  meetLink?: string | null
  instructorName?: string | null
  effectiveInstructor?: string | null
  instructor?: string | null
  status?: string | null
  overrideType?: SessionOverrideType | null
  overrideId?: string | null
  changeType?: SessionOverrideType | null
  changeLabel?: string | null
  changeNote?: string | null
  originalDate?: string | null
  isPublished?: boolean
  isDraft?: boolean
  isCancelled?: boolean
  needsClassAssignment?: boolean
  title?: string | null
  note?: string | null
  enrolledCount?: number
  maxStudents?: number
}

export interface AdminTimetableResponse {
  weekStart: string
  weekEnd: string
  timezone?: string
  days: TimetableDay[]
  sessions: TimetableSession[]
}

export interface SessionStudentAttendance {
  userId: string
  name: string
  email: string
  studentCode?: string | null
  attendanceStatus?: AttendanceStatus | null
  attendanceNote?: string | null
  completionStatus: 'VERIFIED' | 'UNVERIFIED'
  verifiedByName?: string | null
  verifiedAt?: string | null
  completionNote?: string | null
}

export interface SessionCompletionResponse {
  success: true
  verifiedCount: number
  revokedCount: number
}

export interface SessionRecording {
  id: string
  courseId: string
  scheduleId?: string | null
  title: string
  sessionDate: string
  videoUrl: string
  duration?: string | null
  summary?: string | null
  instructorName?: string | null
  createdAt?: string
}

export interface SessionAbsenceRequest {
  id: string
  courseId: string
  scheduleId?: string | null
  userId: string
  studentName: string
  studentEmail?: string
  sessionDate: string
  reason: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  instructorNote?: string | null
  reviewedByName?: string | null
  reviewedAt?: string | null
  createdAt?: string
}

export interface SessionEmailLog {
  id?: string
  recipient?: string
  to?: string
  subject?: string
  status?: string
  sentAt?: string
  createdAt?: string
  error?: string | null
}

export interface SessionDetailResponse {
  schedule: AdminScheduleItem
  sessionDate: string
  session: TimetableSession
  students: SessionStudentAttendance[]
  recordings: SessionRecording[]
  absenceRequests: SessionAbsenceRequest[]
  recentEmailLogs?: SessionEmailLog[]
  documents?: SessionDocument[]
  assignments?: SessionAssignment[]
}

export interface SessionDocument {
  id: string
  title: string
  category?: string
  fileUrl: string
  fileType?: string
  scheduleId?: string | null
  scope?: 'CLASS' | 'COURSE'
  createdAt?: string
}

export interface SessionAssignment {
  id: string
  title: string
  description?: string
  dueAt: string
  allowLate?: boolean
  isPublished?: boolean
  attachmentUrl?: string | null
  submissionCount?: number
  gradedCount?: number
}

export interface OverridePayload {
  type: SessionOverrideType
  originalDate?: string
  sessionDate: string
  time: string
  room?: string
  meetLink?: string
  note?: string
  notifyEmail?: boolean
}

export interface QuickSessionConflict {
  scheduleId?: string
  code?: string
  name?: string
  date?: string
  time?: string
}

export interface QuickSessionSinglePayload {
  mode: 'single'
  sessionDate: string
  startTime: string
  endTime: string
  time?: string
  meetLink?: string
  title?: string
  note?: string
  notifyEmail?: boolean
}

export interface QuickSessionRecurringPayload {
  mode: 'recurring'
  days: string | string[]
  startDate: string
  endDate: string
  startTime: string
  endTime: string
  time?: string
  meetLink?: string
  note?: string
}

export type QuickSessionPayload = QuickSessionSinglePayload | QuickSessionRecurringPayload

export interface QuickSessionResponse {
  success: boolean
  mode: 'single' | 'recurring'
  createdCount: number
  override?: OverrideResponse['override']
  sessionsPreview?: TimetableSession[]
  schedule?: AdminScheduleItem
  emailSummary?: EmailSummary
}

export function isScheduleNeedingClassAssignment(
  schedule?: Pick<AdminScheduleItem, 'needsClassAssignment' | 'code' | 'days' | 'time'> | null
): boolean {
  if (!schedule) return false
  return Boolean(
    schedule.needsClassAssignment ||
      !schedule.code?.trim() ||
      !schedule.days?.trim() ||
      !schedule.time?.trim()
  )
}

export interface OverrideResponse {
  success: boolean
  override?: {
    id: string
    type: SessionOverrideType
    originalDate?: string | null
    sessionDate: string
    time: string
    room?: string | null
    meetLink?: string | null
    note?: string | null
  }
  emailSummary?: EmailSummary
}

export interface OpenScheduleBrief {
  id: string
  courseId?: string
  code?: string
  name: string
  semester?: string
  days?: string
  time?: string
  room?: string | null
  enrolledCount?: number
  maxStudents?: number
  availableSlots?: number
  status?: ScheduleStatus
  isPublished?: boolean
}

export interface UnassignedStudentRow {
  enrollmentId: string
  userId: string
  studentCode?: string | null
  name: string
  email: string
  phone?: string | null
  courseId: string
  courseTitle: string
  instructor?: string | null
  enrolledAt?: string | null
  assignmentStatus: AssignmentStatus
  assignedScheduleIds: string[]
  assignedSchedules: OpenScheduleBrief[]
  openSchedules: OpenScheduleBrief[]
}

export interface UnassignedStudentsResponse {
  students: UnassignedStudentRow[]
  summary: {
    noClass: number
    noShift: number
    totalWaiting: number
    assigned?: number
  }
  openSchedulesByCourse?: Record<string, OpenScheduleBrief[]>
}

export interface PublishPreviewIssue {
  scheduleId?: string
  code?: string
  severity: 'error' | 'warning'
  message: string
}

export interface PublishPreviewClass {
  id: string
  code?: string
  name: string
  courseTitle?: string
  course?: CourseBrief | null
  days?: string
  time?: string
  startDate?: string | null
  endDate?: string | null
  enrolledCount?: number
  maxStudents?: number
  sessionCount?: number
  isPublished?: boolean
  status?: ScheduleStatus
}

export interface PublishPreviewResponse {
  classCount: number
  draftCount: number
  publishedCount: number
  sessionCount: number
  studentCount: number
  issues: PublishPreviewIssue[]
  classes: PublishPreviewClass[]
}

export interface PublishResponse {
  success: boolean
  publishedCount: number
  publishedIds: string[]
  publishedAt?: string
  emailSummary?: EmailSummary
}

export interface UnassignedCourseNotice {
  enrollmentId: string
  courseId: string
  courseTitle: string
  instructor?: string | null
  status: 'WAITING_CLASS' | string
}

export interface UnpublishedCourseNotice {
  enrollmentId: string
  courseId: string
  courseTitle: string
  instructor?: string | null
  scheduleCode?: string | null
  scheduleName?: string | null
  status: 'UNPUBLISHED_SCHEDULE' | string
}

export interface StudentTimetableCourse {
  courseId: string
  courseTitle: string
  instructor?: string | null
}

export interface AssignmentDeadlineItem {
  id: string
  assignmentId: string
  scheduleId?: string
  courseId?: string
  scheduleCode?: string | null
  scheduleName?: string | null
  courseTitle?: string | null
  title: string
  dueAt: string
  dueDate: string
  dueTime: string
  submissionStatus: AssignmentSubmissionDisplayStatus | string
}

export interface VerifiedProgress {
  verifiedSessionsCount?: number
  totalProgressSessions?: number
  progressPercent?: number
  verifiedCurriculumIndexes?: number[]
  verifiedCompletions?: {
    sessionDate: string
    sessionNumber?: number | null
    curriculumIndex?: number | null
    verifiedByName?: string | null
    verifiedAt?: string | null
  }[]
}

export interface StudentMyClassItem extends VerifiedProgress {
  enrollmentId?: string
  courseId: string
  courseTitle: string
  instructor?: string | null
  scheduleId?: string | null
  scheduleCode?: string | null
  scheduleName?: string | null
  startDate?: string | null
  endDate?: string | null
  days?: string | null
  time?: string | null
  room?: string | null
  meetLink?: string | null
  isPublished?: boolean
  scheduleState?: ScheduleState
  sessionCount?: number
}

export interface StudentTimetableResponse {
  weekStart: string
  weekEnd: string
  startDate?: string
  endDate?: string
  today?: string
  timezone?: string
  studentCode?: string | null
  days: TimetableDay[]
  sessions: TimetableSession[]
  assignmentDeadlines?: AssignmentDeadlineItem[]
  myClasses?: StudentMyClassItem[]
  courses?: StudentTimetableCourse[]
  nextSession?: TimetableSession | null
  unassignedCourses: UnassignedCourseNotice[]
  unpublishedCourses: UnpublishedCourseNotice[]
  placements?: StudentPlacement[]
}

export interface StudentConflictSummary {
  id: string
  status: string
  reason: string
  followUpNote: string
  staffNote: string
  effectiveDate?: string | null
  resolvedAt?: string | null
  createdAt: string
  updatedAt: string
}

export interface StudentPlacement {
  enrollmentId: string
  courseId: string
  courseTitle: string
  deliveryMode: string
  placementState: 'WAITING_CLASS' | 'WAITING_PUBLISH' | 'PUBLISHED' | 'SELF_PACED'
  currentSchedule: {
    id: string
    code: string | null
    name: string
    days: string
    time: string
    room: string | null
    instructorName: string | null
  } | null
  openConflictRequest: StudentConflictSummary | null
  latestConflictRequest: StudentConflictSummary | null
}

// ==================== V2 ACADEMIC CONTRACT TYPES ====================

export interface PreviewCodesResponse {
  coursePrefix: string
  nextCodes: string[]
  existingCount?: number
}

export interface BatchCreateClassesPayload {
  courseId: string
  count: number
  semester?: string
  shiftType?: ShiftType
  instructorName?: string
  maxStudents?: number
  startDate?: string
  room?: string
  meetLink?: string
  note?: string
}

export interface BatchCreateClassesResponse {
  success: boolean
  created: AdminScheduleItem[]
}

export interface PlanSessionsWeekdayInput {
  day: number
  startTime: string
  endTime: string
}

export interface PlannedSessionItem {
  id?: string
  sessionNumber: number
  title: string
  sessionDate: string
  weekday?: string
  startTime: string
  endTime: string
  time?: string
  meetLink?: string
  room?: string
  status?: string
  note?: string
  isCustomEdited?: boolean
}

export interface PlanSessionsPreviewPayload {
  startDate: string
  weekdays: PlanSessionsWeekdayInput[]
  totalSessions: number
  holidays: string[]
  meetLink?: string
  room?: string
}

export interface PlanSessionsPreviewResponse {
  sessions: PlannedSessionItem[]
  startDate?: string
  endDate?: string
  days?: string
  time?: string
  totalSessions?: number
  conflicts?: QuickSessionConflict[]
}

export interface PlanSessionsSavePayload extends PlanSessionsPreviewPayload {
  sessions: PlannedSessionItem[]
}

export interface PlanSessionsSaveResponse {
  success: boolean
  sessions: PlannedSessionItem[]
  schedule?: AdminScheduleItem
  conflicts?: QuickSessionConflict[]
}

export interface TransferStudentPayload {
  userId: string
  courseId: string
  fromScheduleId?: string
  toScheduleId: string
  reason?: string
  notifyEmail?: boolean
}

export interface TransferStudentResponse {
  success: boolean
  transferLog?: {
    id: string
    enrollmentId?: string
    userId: string
    courseId: string
    fromScheduleId?: string | null
    toScheduleId: string
    reason?: string
    createdAt?: string
  }
  enrollment?: any
  nextSession?: TimetableSession | null
  emailSummary?: EmailSummary
}

export interface StudentSubmissionRecord {
  id: string
  assignmentId: string
  userId: string
  scheduleId?: string
  studentCode?: string | null
  studentName?: string
  studentEmail?: string
  contentText?: string
  submissionUrl?: string
  status?: string
  displayStatus?: AssignmentSubmissionDisplayStatus | string
  grade?: string
  feedback?: string
  submittedAt?: string | null
  updatedAt?: string | null
  assignmentTitle?: string
  scheduleCode?: string
  scheduleName?: string
  courseTitle?: string
  dueAt?: string | null
  version?: number
  submissionHistory?: StudentSubmissionVersion[]
}

export interface StudentSubmissionVersion {
  id?: string
  version?: number
  contentText?: string
  submissionUrl?: string
  grade?: string
  feedback?: string
  submittedAt?: string | null
}

export interface AssignmentRubricCriterion {
  id?: string
  name?: string
  title?: string
  description?: string | null
  maxPoints?: number
  maxScore?: number
}

export interface AssignmentRubric {
  id?: string
  name?: string
  title?: string
  totalPoints?: number
  criteria?: AssignmentRubricCriterion[]
}

export interface ClassAssignmentItem {
  maxAttempts?: number | null
  rubric?: AssignmentRubric | null
  id: string
  scheduleId: string
  courseId?: string
  sessionId?: string | null
  sessionNumber?: number | null
  sessionTitle?: string | null
  scheduleCode?: string | null
  scheduleName?: string | null
  courseTitle?: string | null
  title: string
  description?: string
  attachmentUrl?: string
  dueAt: string
  dueDate?: string
  dueTime?: string
  allowLate?: boolean
  isPublished?: boolean
  createdAt?: string
  updatedAt?: string
  submissionCount?: number
  submittedCount?: number
  totalStudents?: number
  studentCount?: number
  lateCount?: number
  overdueCount?: number
  submissionStatus?: AssignmentSubmissionDisplayStatus | string
  mySubmission?: StudentSubmissionRecord | null
  submission?: StudentSubmissionRecord | null
}

export interface AssignmentSubmissionsRow {
  userId: string
  studentCode?: string | null
  name?: string
  studentName?: string
  email?: string
  studentEmail?: string
  status: AssignmentSubmissionDisplayStatus | string
  submission?: StudentSubmissionRecord | null
  contentText?: string
  submissionUrl?: string
  submittedAt?: string | null
  grade?: string
  feedback?: string
}

export interface AssignmentSubmissionsResponse {
  assignment: ClassAssignmentItem
  schedule?: AdminScheduleItem
  submissions: AssignmentSubmissionsRow[]
  summary?: {
    totalStudents?: number
    submitted?: number
    late?: number
    notSubmitted?: number
    overdue?: number
  }
}

export interface StudentMyAssignmentsResponse {
  studentCode?: string | null
  activeAssignments: ClassAssignmentItem[]
  pastSubmissions: StudentSubmissionRecord[]
}

export function resolveScheduleState(
  item?: Pick<AdminScheduleItem, 'scheduleState' | 'isPublished' | 'sessionCount' | 'days' | 'time'> | null
): ScheduleState {
  if (!item) return 'UNSCHEDULED'
  if (
    item.scheduleState === 'UNSCHEDULED' ||
    item.scheduleState === 'DRAFT' ||
    item.scheduleState === 'PUBLISHED'
  ) {
    return item.scheduleState
  }
  if (item.isPublished) return 'PUBLISHED'
  if ((item.sessionCount ?? 0) > 0 || (Boolean(item.days?.trim()) && Boolean(item.time?.trim()))) {
    return 'DRAFT'
  }
  return 'UNSCHEDULED'
}

export const SCHEDULE_STATE_META: Record<
  ScheduleState,
  { label: string; badgeClass: string; dotClass: string }
> = {
  UNSCHEDULED: {
    label: 'Chưa lập lịch',
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
    dotClass: 'bg-amber-500',
  },
  DRAFT: {
    label: 'Lịch nháp',
    badgeClass:
      'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    dotClass: 'bg-slate-400',
  },
  PUBLISHED: {
    label: 'Đã công bố',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300',
    dotClass: 'bg-emerald-500',
  },
}

export function getAssignmentStatusMeta(rawStatus?: string | null): {
  key: AssignmentSubmissionDisplayStatus
  label: string
  badgeClass: string
} {
  const norm = (rawStatus || '').toUpperCase().trim()
  if (norm === 'LATE' || norm === 'SUBMITTED_LATE') {
    return {
      key: 'LATE',
      label: 'Nộp muộn',
      badgeClass:
        'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
    }
  }
  if (norm === 'OVERDUE' || norm === 'PAST_DUE' || norm === 'MISSING') {
    return {
      key: 'OVERDUE',
      label: 'Quá hạn',
      badgeClass:
        'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300',
    }
  }
  if (norm === 'GRADED') {
    return {
      key: 'GRADED',
      label: 'Đã chấm',
      badgeClass:
        'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300',
    }
  }
  if (norm === 'SUBMITTED' || norm === 'ON_TIME' || norm === 'DONE') {
    return {
      key: 'SUBMITTED',
      label: 'Đã nộp',
      badgeClass:
        'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300',
    }
  }
  return {
    key: 'NOT_SUBMITTED',
    label: 'Chưa nộp',
    badgeClass:
      'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  }
}

export const WEEKDAY_CHIPS = [
  'Thứ 2',
  'Thứ 3',
  'Thứ 4',
  'Thứ 5',
  'Thứ 6',
  'Thứ 7',
  'Chủ nhật',
] as const

export const SEMESTER_SUGGESTIONS = ['HK1-2026', 'HK2-2026', 'HE-2026', 'HK1-2027']

export const TIME_PRESETS = [
  { label: '08:00 - 10:00', start: '08:00', end: '10:00' },
  { label: '09:00 - 11:30', start: '09:00', end: '11:30' },
  { label: '14:00 - 16:00', start: '14:00', end: '16:00' },
  { label: '18:30 - 20:30', start: '18:30', end: '20:30' },
  { label: '19:30 - 21:30', start: '19:30', end: '21:30' },
  { label: '20:00 - 22:00', start: '20:00', end: '22:00' },
]

export const TIME_SLOTS_15M = Array.from({ length: 24 * 4 }, (_, idx) => {
  const h = Math.floor(idx / 4)
    .toString()
    .padStart(2, '0')
  const m = ((idx % 4) * 15).toString().padStart(2, '0')
  return `${h}:${m}`
})

export const SHIFT_META: Record<
  ShiftType,
  { label: string; shortLabel: string; defaultTime: string; timeHint: string }
> = {
  SANG: { label: 'Ca Sáng', shortLabel: 'Sáng', defaultTime: '08:00 - 10:00', timeHint: '07:30 – 11:30' },
  CHIEU: { label: 'Ca Chiều', shortLabel: 'Chiều', defaultTime: '14:00 - 16:00', timeHint: '13:30 – 17:30' },
  TOI: { label: 'Ca Tối', shortLabel: 'Tối', defaultTime: '19:30 - 21:30', timeHint: '18:00 – 22:00' },
  CUOI_TUAN: {
    label: 'Cuối tuần',
    shortLabel: 'Cuối tuần',
    defaultTime: '09:00 - 11:30',
    timeHint: 'Thứ 7 · Chủ nhật',
  },
}

export const SCHEDULE_STATUS_META: Record<
  ScheduleStatus,
  { label: string; badgeClass: string }
> = {
  OPEN: {
    label: 'Đang mở',
    badgeClass:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  },
  IN_PROGRESS: {
    label: 'Đang học',
    badgeClass:
      'bg-[#EAF3FD] text-[#2B71CC] border-[#BFDCFB] dark:bg-[#143560] dark:text-[#7DB1F5] dark:border-[#244E86]',
  },
  FULL: {
    label: 'Đã đầy',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  },
  COMPLETED: {
    label: 'Hoàn thành',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
  CANCELLED: {
    label: 'Đã hủy',
    badgeClass:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  },
}

export const ATTENDANCE_STATUS_OPTIONS: {
  value: AttendanceStatus
  label: string
  shortLabel: string
  activeClass: string
}[] = [
  {
    value: 'PRESENT',
    label: 'Có mặt',
    shortLabel: 'Có mặt',
    activeClass:
      'bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:border-emerald-500',
  },
  {
    value: 'LATE',
    label: 'Đi muộn',
    shortLabel: 'Đi muộn',
    activeClass:
      'bg-amber-500 text-white border-amber-500 dark:bg-amber-500 dark:border-amber-500',
  },
  {
    value: 'EXCUSED',
    label: 'Có phép',
    shortLabel: 'Có phép',
    activeClass:
      'bg-[#086fb5] text-white border-[#086fb5] dark:bg-[#58a6ff] dark:border-[#58a6ff]',
  },
  {
    value: 'ABSENT',
    label: 'Vắng',
    shortLabel: 'Vắng',
    activeClass:
      'bg-rose-600 text-white border-rose-600 dark:bg-rose-500 dark:border-rose-500',
  },
]

export function getToken(): string {
  if (typeof window === 'undefined') return ''
  return localStorage.getItem('tq_token') || ''
}

export class ApiError extends Error {
  status: number
  data: any
  constructor(message: string, status: number, data?: any) {
    super(message)
    this.status = status
    this.data = data
  }
}

export async function apiFetch<T>(
  url: string,
  options: {
    method?: string
    body?: any
    token?: string
  } = {}
): Promise<T> {
  const token = options.token ?? getToken()
  const headers: Record<string, string> = {}
  if (token) headers.Authorization = `Bearer ${token}`
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  const res = await fetch(url, { credentials: 'include',
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const message =
      (data && (data.error || data.message)) ||
      (res.status === 409
        ? 'Xung đột dữ liệu lịch học. Vui lòng kiểm tra lại.'
        : 'Không thể kết nối tới máy chủ. Vui lòng thử lại.')
    throw new ApiError(message, res.status, data)
  }
  return data as T
}

export function invalidateAllScheduleCaches() {
  invalidateClientCache('/api/admin/schedules')
  invalidateClientCache('/api/academic/students')
  invalidateClientCache('/api/academic/my-schedule')
  invalidateClientCache('/api/academic/my-timetable')
  invalidateClientCache('/api/academic/my-assignments')
  invalidateClientCache('/api/courses')
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('tq_local_sync'))
  }
}

// Date & Timezone helpers (strictly Asia/Ho_Chi_Minh)

export function getTodayVnIso(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: VN_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const year = parts.find((p) => p.type === 'year')?.value || '2026'
  const month = parts.find((p) => p.type === 'month')?.value || '01'
  const day = parts.find((p) => p.type === 'day')?.value || '01'
  return `${year}-${month}-${day}`
}

export function parseIsoDateUtc(iso: string): Date {
  const clean = iso.slice(0, 10)
  const [y, m, d] = clean.split('-').map((n) => parseInt(n, 10))
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0))
}

export function formatIsoUtc(date: Date): string {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDaysIso(iso: string, days: number): string {
  const dt = parseIsoDateUtc(iso)
  dt.setUTCDate(dt.getUTCDate() + days)
  return formatIsoUtc(dt)
}

export function getMondayOfWeekIso(iso: string): string {
  const dt = parseIsoDateUtc(iso)
  const dayOfWeek = dt.getUTCDay() // 0 = Sun, 1 = Mon, ... 6 = Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek
  dt.setUTCDate(dt.getUTCDate() + diffToMonday)
  return formatIsoUtc(dt)
}

export function buildWeekDays(weekStartIso: string): TimetableDay[] {
  const monday = getMondayOfWeekIso(weekStartIso)
  const labels = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật']
  return labels.map((weekday, idx) => {
    const date = addDaysIso(monday, idx)
    const [, mm, dd] = date.split('-')
    return {
      date,
      weekday,
      shortDate: `${dd}/${mm}`,
    }
  })
}

export function formatDateVi(iso?: string | null): string {
  if (!iso) return '—'
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`
  }
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return iso
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: VN_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(dt)
}

export function formatDateTimeVi(iso?: string | null): string {
  if (!iso) return '—'
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return iso
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: VN_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(dt)
}

export function getWeekdayViFromIso(iso: string): string {
  const dt = parseIsoDateUtc(iso)
  const names = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']
  return names[dt.getUTCDay()] || ''
}

export function parseTimeRange(value: string): { start: string; end: string } {
  const match = (value || '').match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/)
  if (!match) return { start: '19:30', end: '21:30' }
  const norm = (s: string) => {
    const [h, m] = s.split(':')
    return `${h.padStart(2, '0')}:${m}`
  }
  return { start: norm(match[1]), end: norm(match[2]) }
}

const WEEKDAY_TOKEN_TO_JS_DAY: Record<string, number> = {
  'chu nhat': 0,
  cn: 0,
  'thu 2': 1,
  t2: 1,
  'thu 3': 2,
  t3: 2,
  'thu 4': 3,
  t4: 3,
  'thu 5': 4,
  t5: 4,
  'thu 6': 5,
  t6: 5,
  'thu 7': 6,
  t7: 6,
}

function stripDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
}

export function parseDaysToJsWeekdays(daysStr: string): number[] {
  if (!daysStr) return []
  const tokens = daysStr
    .split(/[,/·;|]+/)
    .map((t) => stripDiacritics(t))
    .filter(Boolean)
  const set = new Set<number>()
  for (const tok of tokens) {
    if (WEEKDAY_TOKEN_TO_JS_DAY[tok] !== undefined) {
      set.add(WEEKDAY_TOKEN_TO_JS_DAY[tok])
      continue
    }
    for (const [key, dayNum] of Object.entries(WEEKDAY_TOKEN_TO_JS_DAY)) {
      if (key.length >= 2 && tok.includes(key)) {
        set.add(dayNum)
      }
    }
  }
  return Array.from(set).sort((a, b) => a - b)
}

export interface PreviewSessionItem {
  date: string
  weekday: string
  displayDate: string
  time: string
}

export function generatePreviewSessions(
  daysStr: string,
  timeStr: string,
  startDate?: string,
  endDate?: string,
  maxItems = 120
): { sessions: PreviewSessionItem[]; totalCount: number; truncated: boolean } {
  const weekdays = parseDaysToJsWeekdays(daysStr)
  if (!startDate || !endDate || weekdays.length === 0) {
    return { sessions: [], totalCount: 0, truncated: false }
  }
  if (endDate < startDate) {
    return { sessions: [], totalCount: 0, truncated: false }
  }

  const weekdaySet = new Set(weekdays)
  const sessions: PreviewSessionItem[] = []
  let totalCount = 0
  let cursor = startDate.slice(0, 10)
  const endIso = endDate.slice(0, 10)
  let guard = 0

  while (cursor <= endIso && guard < 400) {
    guard += 1
    const dt = parseIsoDateUtc(cursor)
    if (weekdaySet.has(dt.getUTCDay())) {
      totalCount += 1
      if (sessions.length < maxItems) {
        sessions.push({
          date: cursor,
          weekday: getWeekdayViFromIso(cursor),
          displayDate: formatDateVi(cursor),
          time: timeStr || '—',
        })
      }
    }
    cursor = addDaysIso(cursor, 1)
  }

  return {
    sessions,
    totalCount,
    truncated: totalCount > sessions.length,
  }
}

export function getSessionDateIso(session: TimetableSession): string {
  return (session.sessionDate || session.date || '').slice(0, 10)
}

export function getSessionCode(session: TimetableSession): string {
  return session.scheduleCode || session.code || session.scheduleName || session.name || 'Lớp'
}

export function getSessionInstructor(session: TimetableSession): string {
  return (
    session.effectiveInstructor ||
    session.instructorName ||
    session.instructor ||
    'Giảng viên TQ Academy'
  )
}

export function getSessionBadgeInfo(session: TimetableSession): {
  kind: 'CANCELLED' | 'RESCHEDULED' | 'MAKEUP' | 'DRAFT' | 'NORMAL'
  label: string
  badgeClass: string
  cardAccentClass: string
} {
  const rawStatus = (session.overrideType || session.status || '').toUpperCase()
  if (session.isCancelled || rawStatus === 'CANCELLED') {
    return {
      kind: 'CANCELLED',
      label: 'Đã hủy',
      badgeClass:
        'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
      cardAccentClass:
        'border-rose-200 dark:border-rose-500/30 bg-rose-50/40 dark:bg-rose-950/20 opacity-80',
    }
  }
  if (rawStatus === 'RESCHEDULED') {
    return {
      kind: 'RESCHEDULED',
      label: 'Dời lịch',
      badgeClass:
        'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
      cardAccentClass:
        'border-l-4 border-l-amber-500 border-outline-variant bg-surface',
    }
  }
  if (rawStatus === 'MAKEUP') {
    return {
      kind: 'MAKEUP',
      label: 'Học bù',
      badgeClass:
        'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
      cardAccentClass:
        'border-l-4 border-l-violet-500 border-outline-variant bg-surface',
    }
  }
  if (session.isDraft || session.isPublished === false || rawStatus === 'DRAFT') {
    return {
      kind: 'DRAFT',
      label: 'Bản nháp',
      badgeClass:
        'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-600',
      cardAccentClass:
        'border-dashed border-slate-300 dark:border-slate-700 bg-surface-container/40',
    }
  }
  return {
    kind: 'NORMAL',
    label: '',
    badgeClass: '',
    cardAccentClass:
      'border-l-4 border-l-[#086fb5] border-outline-variant bg-surface',
  }
}

export function formatEmailSummaryText(summary?: EmailSummary | null): string {
  if (!summary) return ''
  const parts = [
    `Đã gửi: ${summary.sent ?? 0}/${summary.total ?? 0}`,
    summary.failed ? `Thất bại: ${summary.failed}` : null,
    summary.skipped ? `Bỏ qua: ${summary.skipped}` : null,
  ].filter(Boolean)
  const base = parts.join(' · ')
  return summary.reason ? `${base} (${summary.reason})` : base
}
