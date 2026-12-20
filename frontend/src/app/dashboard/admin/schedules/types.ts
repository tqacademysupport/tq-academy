export type ShiftType = 'SANG' | 'CHIEU' | 'TOI' | 'CUOI_TUAN'
export type ScheduleStatus = 'OPEN' | 'FULL' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'
export type GroupViewMode = 'shift' | 'semester' | 'table'
export type AdminMainTab = 'classes' | 'timetable' | 'unassigned' | 'conflicts'
export type OverrideType = 'RESCHEDULED' | 'MAKEUP' | 'CANCELLED'

export interface CourseBrief {
  id: string
  title: string
  instructor: string
  instructorId?: string | null
  tag?: string | null
  status?: string
}

export interface ScheduleOverrideItem {
  id: string
  scheduleId: string
  type: OverrideType
  originalDate: string
  sessionDate: string
  time: string
  room: string
  meetLink: string
  note: string
  createdAt?: string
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
  room: string
  meetLink: string
  teacherId?: string | null
  instructorName: string
  effectiveInstructor: string
  maxStudents: number
  enrolledCount: number
  availableSlots: number
  status: ScheduleStatus
  note: string
  isPublished: boolean
  publishedAt?: string | null
  overrides?: ScheduleOverrideItem[]
  course: CourseBrief
}

export interface ScheduleSummary {
  total: number
  open: number
  full: number
  inProgress: number
  completed: number
  cancelled: number
  published: number
  draft: number
  unassignedStudentsCount: number
  totalEnrolled: number
  byShift: Record<ShiftType, number>
}

export interface ScheduleStudent {
  id: string
  enrollmentId: string
  name: string
  email: string
  phone: string
  enrolledAt: string
}

export interface AvailableStudent {
  id: string
  name: string
  email: string
  phone: string
}

export interface TimetableDay {
  date: string
  weekday: string
  shortDate: string
}

export interface TimetableSession {
  key: string
  scheduleId: string
  courseId: string
  courseTitle: string
  code: string
  name: string
  semester: string
  shiftType: ShiftType
  date: string
  weekday: string
  time: string
  room: string
  meetLink: string
  effectiveInstructor: string
  enrolledCount: number
  maxStudents: number
  isPublished: boolean
  status: ScheduleStatus
  isCancelled: boolean
  overrideId: string | null
  changeType: OverrideType | null
  changeLabel: string | null
  changeNote: string
  originalDate: string | null
}

export interface TimetableResponse {
  weekStart: string
  weekEnd: string
  days: TimetableDay[]
  sessions: TimetableSession[]
}

export interface OpenScheduleOption {
  id: string
  code: string
  name: string
  semester: string
  days: string
  time: string
  enrolledCount: number
  maxStudents: number
  availableSlots: number
  isPublished: boolean
}

export interface UnassignedStudentItem {
  enrollmentId: string
  userId: string
  name: string
  email: string
  phone: string
  courseId: string
  courseTitle: string
  instructor: string
  enrolledAt: string
  openSchedules: OpenScheduleOption[]
  deliveryMode?: string
  waitingDays?: number
}

export interface UnassignedStudentsResponse {
  students: UnassignedStudentItem[]
  total: number
  openSchedulesByCourse: Record<string, OpenScheduleOption[]>
}

export type ScheduleConflictStatus = 'OPEN' | 'RESOLVED_KEEP' | 'RESOLVED_TRANSFERRED'

export interface ConflictTargetSchedule {
  id: string
  code: string | null
  name: string
  days: string
  time: string
  maxStudents: number
  enrolledCount: number
  availableSlots: number
  isPublished: boolean
  instructorName?: string | null
}

export interface AdminScheduleConflict {
  id: string
  enrollmentId: string
  userId: string
  studentName: string
  studentEmail: string
  studentPhone: string | null
  studentCode: string | null
  courseId: string
  courseTitle: string
  currentSchedule: { id: string; code: string | null; name: string; days: string; time: string; isPublished: boolean } | null
  reason: string
  followUpNote: string
  status: ScheduleConflictStatus
  staffNote: string
  targetSchedule: { id: string; code: string | null; name: string; days: string; time: string } | null
  effectiveDate: string | null
  resolvedById: string | null
  resolvedAt: string | null
  createdAt: string
  updatedAt: string
  openTargetSchedules: ConflictTargetSchedule[]
}

export interface AdminScheduleConflictsResponse {
  items: AdminScheduleConflict[]
  openCount: number
  summary: { open: number; resolvedKeep: number; resolvedTransferred: number }
}

export interface PublishEmailSummary {
  total: number
  sent: number
  reason?: string
}

export interface PublishScheduleResult {
  success: boolean
  publishedCount: number
  publishedIds: string[]
  publishedAt: string
  emailSummary?: PublishEmailSummary
}

export interface ScheduleFormState {
  id?: string
  courseId: string
  code: string
  name: string
  semester: string
  shiftType: ShiftType
  days: string
  time: string
  room: string
  meetLink: string
  teacherId: string
  instructorName: string
  maxStudents: number
  status: ScheduleStatus
  note: string
}

export const EMPTY_SUMMARY: ScheduleSummary = {
  total: 0,
  open: 0,
  full: 0,
  inProgress: 0,
  completed: 0,
  cancelled: 0,
  published: 0,
  draft: 0,
  unassignedStudentsCount: 0,
  totalEnrolled: 0,
  byShift: { SANG: 0, CHIEU: 0, TOI: 0, CUOI_TUAN: 0 },
}

export const SHIFT_ORDER: ShiftType[] = ['SANG', 'CHIEU', 'TOI', 'CUOI_TUAN']

export const SHIFT_META: Record<
  ShiftType,
  {
    label: string
    shortLabel: string
    timeHint: string
    defaultTime: string
    icon: string
    badgeClass: string
    sectionAccent: string
  }
> = {
  SANG: {
    label: 'Ca Sáng',
    shortLabel: 'Sáng',
    timeHint: '07:30 – 11:30',
    defaultTime: '08:00 - 10:00',
    icon: 'wb_sunny',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    sectionAccent: 'border-l-amber-500',
  },
  CHIEU: {
    label: 'Ca Chiều',
    shortLabel: 'Chiều',
    timeHint: '13:30 – 17:30',
    defaultTime: '14:00 - 16:00',
    icon: 'wb_twilight',
    badgeClass:
      'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
    sectionAccent: 'border-l-sky-500',
  },
  TOI: {
    label: 'Ca Tối',
    shortLabel: 'Tối',
    timeHint: '18:00 – 22:00',
    defaultTime: '19:30 - 21:30',
    icon: 'dark_mode',
    badgeClass:
      'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
    sectionAccent: 'border-l-indigo-500',
  },
  CUOI_TUAN: {
    label: 'Cuối tuần',
    shortLabel: 'Cuối tuần',
    timeHint: 'Thứ 7 · Chủ nhật',
    defaultTime: '09:00 - 11:30',
    icon: 'weekend',
    badgeClass:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    sectionAccent: 'border-l-emerald-500',
  },
}

export const STATUS_OPTIONS: { value: ScheduleStatus; label: string; badgeClass: string }[] = [
  {
    value: 'OPEN',
    label: 'Đang mở',
    badgeClass:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  },
  {
    value: 'IN_PROGRESS',
    label: 'Đang học',
    badgeClass:
      'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
  },
  {
    value: 'FULL',
    label: 'Đã đầy',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  },
  {
    value: 'COMPLETED',
    label: 'Hoàn thành',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-700/40 dark:text-slate-300 dark:border-slate-600',
  },
  {
    value: 'CANCELLED',
    label: 'Đã hủy',
    badgeClass:
      'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  },
]

export const STATUS_MAP = Object.fromEntries(
  STATUS_OPTIONS.map((item) => [item.value, item])
) as Record<ScheduleStatus, (typeof STATUS_OPTIONS)[number]>

export const WEEKDAY_CHIPS = [
  'Thứ 2',
  'Thứ 3',
  'Thứ 4',
  'Thứ 5',
  'Thứ 6',
  'Thứ 7',
  'Chủ nhật',
]

export const SEMESTER_SUGGESTIONS = ['HK1-2026', 'HK2-2026', 'HE-2026', 'HK1-2027']

export const TIME_PRESETS = [
  '08:00 - 10:00',
  '09:00 - 11:30',
  '14:00 - 16:00',
  '18:30 - 20:30',
  '19:30 - 21:30',
  '20:00 - 22:00',
]

export const TIME_SLOTS_15M = Array.from({ length: 24 * 4 }, (_, idx) => {
  const h = Math.floor(idx / 4)
    .toString()
    .padStart(2, '0')
  const m = ((idx % 4) * 15).toString().padStart(2, '0')
  return `${h}:${m}`
})

export function parseTimeRange(value: string): { start: string; end: string } {
  const match = value.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/)
  if (!match) return { start: '', end: '' }
  const normalize = (t: string) => {
    const [hh, mm] = t.split(':')
    return `${hh.padStart(2, '0')}:${mm}`
  }
  return { start: normalize(match[1]), end: normalize(match[2]) }
}

export function formatDateVi(value?: string | null): string {
  if (!value) return '—'
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-')
    return `${d}/${m}/${y}`
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}

export function formatDateTimeVi(value?: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function formatIsoDateLocal(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`
}

export function getTodayIsoLocal(): string {
  return formatIsoDateLocal(new Date())
}

export function getCurrentWeekStartIso(): string {
  const now = new Date()
  const local = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const day = local.getDay() // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day
  local.setDate(local.getDate() + diff)
  return formatIsoDateLocal(local)
}

export function shiftWeekStartIso(weekStartIso: string, deltaWeeks: number): string {
  const [y, m, d] = weekStartIso.split('-').map(Number)
  if (!y || !m || !d) return getCurrentWeekStartIso()
  const base = new Date(y, m - 1, d)
  base.setDate(base.getDate() + deltaWeeks * 7)
  return formatIsoDateLocal(base)
}

export function getChangeBadgeStyle(changeLabel?: string | null, changeType?: OverrideType | null) {
  if (changeType === 'CANCELLED' || changeLabel === 'Nghỉ buổi') {
    return {
      badge:
        'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-500/40',
      card: 'border-rose-300/90 bg-rose-50/70 dark:border-rose-500/40 dark:bg-rose-950/25',
      icon: 'event_busy',
    }
  }
  if (changeType === 'MAKEUP' || changeLabel === 'Học bù') {
    return {
      badge:
        'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-500/40',
      card: 'border-sky-300/90 bg-sky-50/60 dark:border-sky-500/40 dark:bg-sky-950/25',
      icon: 'event_repeat',
    }
  }
  if (changeLabel === 'Dời buổi') {
    return {
      badge:
        'bg-violet-100 text-violet-800 border-violet-300 dark:bg-violet-500/20 dark:text-violet-200 dark:border-violet-500/40',
      card: 'border-violet-300/90 bg-violet-50/60 dark:border-violet-500/40 dark:bg-violet-950/25',
      icon: 'next_plan',
    }
  }
  if (changeType === 'RESCHEDULED' || changeLabel === 'Đổi giờ') {
    return {
      badge:
        'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-500/40',
      card: 'border-amber-300/90 bg-amber-50/60 dark:border-amber-500/40 dark:bg-amber-950/25',
      icon: 'schedule',
    }
  }
  return {
    badge:
      'bg-surface-container text-on-surface-variant border-outline-variant',
    card: 'border-outline-variant bg-surface hover:border-primary/60',
    icon: 'event',
  }
}
