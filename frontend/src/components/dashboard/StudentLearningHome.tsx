'use client'

import Link from 'next/link'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { ROUTES } from '@/lib/constants'
import { deliveryModeLabel, type DeliveryMode } from '@/lib/courseDelivery'
import {
  addDaysIso,
  apiFetch,
  formatDateTimeVi,
  formatDateVi,
  getAssignmentStatusMeta,
  getSessionBadgeInfo,
  getSessionCode,
  getSessionDateIso,
  getSessionInstructor,
  getWeekdayViFromIso,
  invalidateAllScheduleCaches,
  parseTimeRange,
  type ClassAssignmentItem,
  type StudentMyAssignmentsResponse,
  type StudentPlacement,
  type StudentTimetableResponse,
  type TimetableSession,
} from '@/components/schedule/types'
import SurfaceLink from '@/components/SurfaceLink'
import DuotoneIcon from '@/components/ui/DuotoneIcon'
import { EmptyBlock, ErrorBlock, SkeletonBlock } from '@/components/ui/StateBlocks'
import MiniMonthCalendar, { WEEKDAY_FULL_LABELS } from './shared/MiniMonthCalendar'
import { fmtNumber, type CompetencyProfileItem, type LoadState } from './admin/types'

interface PracticeOverviewResponse {
  summary?: {
    totalSessions?: number
    completedSessions?: number
    totalAnswered?: number
    totalCorrect?: number
    overallAccuracyPercent?: number | null
    wrongPoolCount?: number
    activeRemindersCount?: number
    note?: string
  }
  recommendations?: Array<{
    id: string
    type: string
    title: string
    reason?: string
    courseId?: string | null
    questionCount?: number
    suggestedMode?: string
  }>
}

interface StudentCompetencyResponse {
  competencyProfile?: CompetencyProfileItem[]
  prePostComparison?: {
    preExam?: { id: string; title: string } | null
    postExam?: { id: string; title: string } | null
    matchedStudents?: number
    preAvgPercent?: number | null
    postAvgPercent?: number | null
    deltaPercent?: number | null
  } | null
  scoreHistory?: Array<{
    id?: string
    source?: 'EXAM' | 'ASSIGNMENT' | string
    title?: string
    action?: string
    previousScore?: number | null
    newScore?: number | null
    createdAt?: string
  }>
  appeals?: Array<{
    id: string
    status?: string
    exam?: { id?: string; title?: string } | null
    previousScore?: number | null
    revisedScore?: number | null
  }>
}

interface StudentExamAttemptSummary {
  id: string
  attemptNo: number
  status: string
  gradingStatus?: string
  released: boolean
  score: number | null
  passed: boolean | null
  submittedAt: string | null
}

interface StudentExamItem {
  id: string
  courseId: string
  courseTitle: string
  title: string
  durationMinutes: number
  maxAttempts: number
  passingScore: number
  questionCount: number
  totalPoints: number
  attemptsUsed: number
  activeAttemptId: string | null
  latestSubmittedAttemptId?: string | null
  bestScore: number | null
  passed: boolean
  availableFrom?: string | null
  availableUntil?: string | null
  attempts?: StudentExamAttemptSummary[]
}

interface StudentGradeItem {
  submissionId: string
  assignmentId: string
  assignmentTitle: string
  dueAt: string
  courseId: string
  courseTitle: string
  scheduleId: string
  scheduleCode: string
  scheduleName: string
  status: string
  score: number | null
  maxScore: number | null
  grade: string
  feedback: string
  gradedByName: string | null
  gradedAt: string | null
  submittedAt: string
  isDraftGrade?: boolean
}

interface StudentGradesResponse {
  items: StudentGradeItem[]
  summary: {
    totalSubmissions: number
    gradedCount: number
    pendingCount: number
    averageScore10: number | null
  }
}

interface StudentCertificatesResponse {
  items?: Array<{ id: string; code?: string; courseTitle?: string; issuedAt?: string }>
  courses?: Array<{ courseId: string; courseTitle: string; percent?: number; eligible?: boolean }>
}

interface PracticeReminderItem {
  id: string
  courseId?: string
  title: string
  status?: string
  frequency?: string
  remindAt?: string
  scheduledAt?: string
  targetQuestions?: number
  targetQuestionCount?: number
}

interface LearnLessonBrief {
  id: string
  title: string
  orderNo: number
  durationMinutes?: number | null
  myProgress?: {
    status?: string
    progress?: number
    lastPositionSec?: number
    watchedSeconds?: number
  }
}

interface LearnCourseOverview {
  courseId: string
  courseTitle: string
  deliveryMode?: DeliveryMode
  instructor: string
  totalLessons: number
  completedLessons: number
  percent: number | null
  resumeLesson: {
    id: string
    title: string
    orderNo: number
    status: 'IN_PROGRESS' | 'NOT_STARTED'
    lastPositionSec: number
  } | null
}

interface Props {
  user: any
  role?: string | null
  isLoaded: boolean
  coursesError?: boolean
  onRetryCourses?: () => void
  myEnrolledCourses: any[]
  enrollments: any[]
  studentProgress: { totalLessons: number; completedLessons: number; percent: number }
  progressByCourse: Record<string, { percent: number; completed?: number; total?: number }>
  notifications: any[]
}

const VN_TZ = 'Asia/Ho_Chi_Minh'
const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#086FB5] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0B1120]'
const BTN_BASE = `inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold no-underline transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] ${FOCUS}`
const BTN_PRIMARY = `${BTN_BASE} bg-[#086FB5] !text-white hover:bg-[#065A94]`
const BTN_ACCENT = `${BTN_BASE} bg-[#F05A28] !text-white hover:bg-[#D94B1C]`
const BTN_SECONDARY = `${BTN_BASE} border border-[#E4EAF2] dark:border-white/12 bg-white dark:bg-[#172130] text-[#182033] dark:text-slate-100 hover:border-[#086FB5]/45 hover:text-[#086FB5] dark:hover:text-[#8EC5FF]`

const vnDateFmt = new Intl.DateTimeFormat('sv-SE', {
  timeZone: VN_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const vnTimeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: VN_TZ,
  hourCycle: 'h23',
  hour: '2-digit',
  minute: '2-digit',
})

function formatTodayVn() {
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: VN_TZ,
  }).format(new Date())
}

function cleanTitle(raw?: string | null): string {
  return String(raw || '')
    .replace(/\s+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .trim()
}

function formatResumeSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}

function isValidHttpUrl(url?: string | null): url is string {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim())
}

function toMinutes(hhmm?: string | null): number | null {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm.trim())) return null
  const [h, m] = hhmm.trim().split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null
  return h * 60 + m
}

function evaluateSessionTiming(session: TimetableSession, now: Date) {
  const date = getSessionDateIso(session)
  const range = parseTimeRange(session.time || '')
  const start = session.startTime || range.start
  const end = session.endTime || range.end
  const today = vnDateFmt.format(now)
  const nowHm = vnTimeFmt.format(now)
  const nowMin = toMinutes(nowHm) ?? 0
  const startMin = toMinutes(start)
  const endMin = toMinutes(end)
  const cancelled = getSessionBadgeInfo(session).kind === 'CANCELLED'
  const draft = getSessionBadgeInfo(session).kind === 'DRAFT'

  const ongoing =
    !cancelled &&
    !draft &&
    date === today &&
    startMin !== null &&
    endMin !== null &&
    startMin <= nowMin &&
    nowMin < endMin

  const startingSoon =
    !cancelled &&
    !draft &&
    date === today &&
    startMin !== null &&
    startMin > nowMin &&
    startMin - nowMin <= 90

  const upcoming =
    !cancelled &&
    !draft &&
    (date > today || (date === today && startMin !== null && startMin > nowMin))

  const minsUntilStart = date === today && startMin !== null ? startMin - nowMin : null
  return { date, start, end, ongoing, startingSoon, upcoming, cancelled, draft, minsUntilStart }
}

const PLACEMENT_META: Record<
  StudentPlacement['placementState'],
  { label: string; badgeCls: string; hint: string }
> = {
  PUBLISHED: {
    label: 'Đã xếp lớp',
    badgeCls: 'bg-[#EAF2FF] text-[#086FB5] border border-[#C5DFF8] dark:bg-[#132A47] dark:text-[#8EC5FF] dark:border-[#244975]',
    hint: 'Lịch chính thức do trung tâm sắp xếp.',
  },
  SELF_PACED: {
    label: 'Tự học ngay',
    badgeCls: 'bg-[#E9F7F3] text-[#0E7A5F] border border-[#BCE6D9] dark:bg-[#0E2F27] dark:text-[#6EE7B7] dark:border-[#1E594A]',
    hint: 'Đã mở toàn quyền tự học theo tiến độ cá nhân.',
  },
  WAITING_PUBLISH: {
    label: 'Chờ công bố lịch',
    badgeCls: 'bg-[#FFF0E7] text-[#C2410C] border border-[#F8C9B0] dark:bg-[#F05A28]/15 dark:text-[#FF9C73] dark:border-[#F05A28]/35',
    hint: 'Trung tâm đã xếp lớp, lịch học chính thức sẽ sớm được công bố.',
  },
  WAITING_CLASS: {
    label: 'Chờ trung tâm xếp lớp',
    badgeCls: 'bg-[#FFF0E7] text-[#C2410C] border border-[#F8C9B0] dark:bg-[#F05A28]/15 dark:text-[#FF9C73] dark:border-[#F05A28]/35',
    hint: 'Trung tâm đang sắp xếp ca học phù hợp cho bạn.',
  },
}

function ScheduleConflictDialog({
  placement,
  onClose,
  onSubmitted,
}: {
  placement: StudentPlacement
  onClose: () => void
  onSubmitted: (updatedExisting: boolean) => void
}) {
  const modalRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const fieldId = useId()
  const [reason, setReason] = useState('')
  const [sending, setSending] = useState(false)
  const [err, setErr] = useState('')
  const openReq = placement.openConflictRequest
  const sched = placement.currentSchedule

  useEffect(() => {
    const dialog = modalRef.current
    if (!dialog) return
    const prev = document.activeElement
    dialog.showModal()
    return () => {
      dialog.close()
      if (prev instanceof HTMLElement && prev.isConnected) prev.focus()
    }
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!reason.trim() || sending) return
    setSending(true)
    setErr('')
    try {
      const res = await apiFetch<{ success: boolean; updatedExisting: boolean }>('/api/my/schedule-conflicts', {
        method: 'POST',
        body: {
          enrollmentId: placement.enrollmentId,
          courseId: placement.courseId,
          reason: reason.trim(),
        },
      })
      onSubmitted(Boolean(res.updatedExisting))
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Chưa gửi được yêu cầu. Vui lòng thử lại.')
      setSending(false)
    }
  }

  return (
    <dialog
      ref={modalRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#111A27] p-0 text-[#182033] dark:text-slate-100 shadow-2xl backdrop:bg-slate-950/55"
    >
      <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="mb-0 text-lg font-bold text-[#182033] dark:text-white">
              Báo lịch học không phù hợp
            </h2>
            <p className="mb-0 mt-1 text-xs text-[#5F6B7E] dark:text-slate-400">
              Trung tâm quản lý việc xếp lớp; học viên không tự đổi ca. Nếu chỉ vắng 1 buổi lẻ, hãy dùng{' '}
              <Link href={ROUTES.attendance} className="font-semibold text-[#086FB5] dark:text-[#8EC5FF] underline">
                đơn xin vắng mặt
              </Link>
              .
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className={`grid size-9 shrink-0 place-items-center rounded-xl border border-[#E4EAF2] dark:border-white/10 text-[#5F6B7E] hover:text-[#182033] dark:hover:text-white ${FOCUS}`}
          >
            <DuotoneIcon name="close" size={18} />
          </button>
        </div>

        <div className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#F7F9FC] dark:bg-white/[0.04] p-3 text-xs space-y-1">
          <div className="font-semibold text-[#5F6B7E] dark:text-slate-400">Lớp hiện tại do trung tâm xếp</div>
          <div className="font-bold text-sm text-[#182033] dark:text-white">{cleanTitle(placement.courseTitle)}</div>
          {sched && (
            <div className="text-[#182033] dark:text-slate-200">
              {[sched.code, sched.name, sched.days, sched.time].filter(Boolean).join(' · ')}
            </div>
          )}
        </div>

        {openReq && (
          <div className="rounded-xl border border-[#F8C9B0] dark:border-[#F05A28]/35 bg-[#FFF0E7] dark:bg-[#F05A28]/15 p-3 text-xs space-y-1 text-[#9A3412] dark:text-[#FFBDA3]">
            <div>
              <strong>Yêu cầu đang mở:</strong> {openReq.reason}
            </div>
            {openReq.followUpNote && (
              <div>
                <strong>Đã bổ sung:</strong> {openReq.followUpNote}
              </div>
            )}
            {openReq.staffNote && (
              <div>
                <strong>Phản hồi học vụ:</strong> {openReq.staffNote}
              </div>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor={fieldId} className="block text-xs font-bold text-[#182033] dark:text-slate-100">
            {openReq ? 'Bổ sung thông tin khung giờ bạn bị trùng' : 'Khung giờ nào bạn bị vướng cố định?'}
          </label>
          <textarea
            id={fieldId}
            required
            autoFocus
            rows={4}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ví dụ: Tối thứ 3 và thứ 5 mình tăng ca cố định đến 21:00, nhờ học vụ xem xét chuyển sang lớp cuối tuần."
            className="w-full rounded-xl border border-[#DCE6F2] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-sm text-[#182033] dark:text-white focus:border-[#086FB5] focus:outline-none"
          />
        </div>

        {err && (
          <p role="alert" className="mb-0 text-xs font-semibold text-rose-700 dark:text-rose-300">
            {err}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>
            Hủy
          </button>
          <button type="submit" disabled={sending || !reason.trim()} className={`${BTN_PRIMARY} disabled:opacity-50`}>
            {sending ? 'Đang gửi…' : 'Gửi bộ phận học vụ'}
          </button>
        </div>
      </form>
    </dialog>
  )
}

export default function StudentLearningHome({
  user,
  role,
  isLoaded,
  coursesError = false,
  onRetryCourses,
  myEnrolledCourses,
  enrollments,
  studentProgress,
  progressByCourse,
  notifications,
}: Props) {
  const [now, setNow] = useState(() => new Date())
  const [todayLabel, setTodayLabel] = useState('')
  const [selectedWeekday, setSelectedWeekday] = useState<number | null>(null)

  const [coreState, setCoreState] = useState<LoadState>('loading')
  const [coreError, setCoreError] = useState<string>('')
  const [timetable, setTimetable] = useState<StudentTimetableResponse | null>(null)
  const [assignmentsData, setAssignmentsData] = useState<StudentMyAssignmentsResponse | null>(null)
  const [gradesData, setGradesData] = useState<StudentGradesResponse | null>(null)
  const [exams, setExams] = useState<StudentExamItem[]>([])
  const [practice, setPractice] = useState<PracticeOverviewResponse | null>(null)
  const [competency, setCompetency] = useState<StudentCompetencyResponse | null>(null)
  const [certificates, setCertificates] = useState<StudentCertificatesResponse | null>(null)
  const [reminders, setReminders] = useState<PracticeReminderItem[]>([])
  const [learnMap, setLearnMap] = useState<Record<string, LearnCourseOverview>>({})
  const [learnLoaded, setLearnLoaded] = useState(false)

  const [conflictTarget, setConflictTarget] = useState<StudentPlacement | null>(null)
  const [conflictNotice, setConflictNotice] = useState<string>('')

  const isGuestOrRevoked = role === 'GUEST'

  useEffect(() => {
    setTodayLabel(formatTodayVn())
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const loadStudentWorkspace = useCallback(async () => {
    if (isGuestOrRevoked) {
      setCoreState('ok')
      return
    }
    setCoreState('loading')
    setCoreError('')
    const todayIso = vnDateFmt.format(new Date())
    const endIso = addDaysIso(todayIso, 21)

    const results = await Promise.allSettled([
      apiFetch<StudentTimetableResponse>(
        `/api/academic/my-timetable?startDate=${encodeURIComponent(todayIso)}&endDate=${encodeURIComponent(endIso)}`,
      ),
      apiFetch<StudentMyAssignmentsResponse>('/api/academic/my-assignments'),
      apiFetch<StudentGradesResponse>('/api/my/grades'),
      apiFetch<StudentExamItem[] | { items?: StudentExamItem[]; exams?: StudentExamItem[] }>('/api/my/exams'),
      apiFetch<PracticeOverviewResponse>('/api/practice/overview'),
      apiFetch<StudentCompetencyResponse>('/api/my/competency'),
      apiFetch<StudentCertificatesResponse>('/api/my/certificates'),
      apiFetch<PracticeReminderItem[] | { reminders?: PracticeReminderItem[]; items?: PracticeReminderItem[] }>(
        '/api/practice/reminders',
      ),
    ])

    const [ttRes, asgRes, grRes, exRes, prRes, compRes, certRes, remRes] = results
    const anyFulfilled = results.some((r) => r.status === 'fulfilled')

    if (!anyFulfilled) {
      const firstReason =
        results.find((r): r is PromiseRejectedResult => r.status === 'rejected')?.reason?.message ||
        'Không tải được dữ liệu học tập từ máy chủ.'
      setCoreError(firstReason)
      setCoreState('error')
      return
    }

    setTimetable(ttRes.status === 'fulfilled' ? ttRes.value : null)
    setAssignmentsData(asgRes.status === 'fulfilled' ? asgRes.value : null)
    setGradesData(grRes.status === 'fulfilled' ? grRes.value : null)

    if (exRes.status === 'fulfilled' && exRes.value) {
      const raw = exRes.value
      const list = Array.isArray(raw)
        ? raw
        : Array.isArray(raw.items)
        ? raw.items
        : Array.isArray(raw.exams)
        ? raw.exams
        : []
      setExams(list)
    } else {
      setExams([])
    }

    setPractice(prRes.status === 'fulfilled' ? prRes.value : null)
    setCompetency(compRes.status === 'fulfilled' ? compRes.value : null)
    setCertificates(certRes.status === 'fulfilled' ? certRes.value : null)

    if (remRes.status === 'fulfilled' && remRes.value) {
      const raw = remRes.value
      const rList = Array.isArray(raw)
        ? raw
        : Array.isArray(raw.reminders)
        ? raw.reminders
        : Array.isArray(raw.items)
        ? raw.items
        : []
      setReminders(rList.filter((r) => !r.status || r.status === 'ACTIVE' || r.status === 'PENDING'))
    } else {
      setReminders([])
    }

    setCoreState('ok')
  }, [isGuestOrRevoked])

  useEffect(() => {
    void loadStudentWorkspace()
  }, [loadStudentWorkspace])

  // Tải tiến độ bài học thực tế từ /api/learn/courses/:courseId cho các khóa học viên đang ghi danh
  const enrolledCourseIdsKey = useMemo(
    () =>
      myEnrolledCourses
        .map((c) => c.id)
        .filter(Boolean)
        .sort()
        .join(','),
    [myEnrolledCourses],
  )

  useEffect(() => {
    if (!isLoaded || isGuestOrRevoked) return
    const ids = myEnrolledCourses.map((c) => String(c.id)).filter(Boolean)
    if (ids.length === 0) {
      setLearnMap({})
      setLearnLoaded(true)
      return
    }
    let active = true
    setLearnLoaded(false)
    Promise.allSettled(
      ids.slice(0, 8).map(async (cid) => {
        const payload = await apiFetch<any>(`/api/learn/courses/${encodeURIComponent(cid)}`)
        const chapters = Array.isArray(payload?.chapters) ? payload.chapters : []
        const ungrouped = Array.isArray(payload?.ungroupedLessons) ? payload.ungroupedLessons : []
        const allLessons: LearnLessonBrief[] = [
          ...chapters.flatMap((ch: any) => (Array.isArray(ch?.lessons) ? ch.lessons : [])),
          ...ungrouped,
        ]
        const total = allLessons.length
        const completed = allLessons.filter((l) => l.myProgress?.status === 'COMPLETED').length
        const inProgressLesson = allLessons.find(
          (l) =>
            l.myProgress?.status !== 'COMPLETED' &&
            (l.myProgress?.status === 'IN_PROGRESS' || Number(l.myProgress?.lastPositionSec || 0) > 0),
        )
        const nextUnfinished = inProgressLesson || allLessons.find((l) => l.myProgress?.status !== 'COMPLETED') || null
        const overview: LearnCourseOverview = {
          courseId: cid,
          courseTitle: cleanTitle(payload?.course?.title),
          deliveryMode: payload?.course?.deliveryMode,
          instructor: payload?.course?.instructor || 'Đội ngũ TQ Academy',
          totalLessons: total,
          completedLessons: completed,
          percent: total > 0 ? Math.round((completed / total) * 100) : null,
          resumeLesson: nextUnfinished
            ? {
                id: nextUnfinished.id,
                title: cleanTitle(nextUnfinished.title),
                orderNo: nextUnfinished.orderNo,
                status: inProgressLesson ? 'IN_PROGRESS' : 'NOT_STARTED',
                lastPositionSec: Number(nextUnfinished.myProgress?.lastPositionSec || 0),
              }
            : null,
        }
        return overview
      }),
    ).then((settled) => {
      if (!active) return
      const nextMap: Record<string, LearnCourseOverview> = {}
      for (const item of settled) {
        if (item.status === 'fulfilled' && item.value) {
          nextMap[item.value.courseId] = item.value
        }
      }
      setLearnMap(nextMap)
      setLearnLoaded(true)
    })

    return () => {
      active = false
    }
  }, [enrolledCourseIdsKey, isLoaded, isGuestOrRevoked, myEnrolledCourses])

  // Hợp nhất placements từ my-timetable với danh sách enrollments để phủ đủ LIVE / BLENDED / SELF_PACED / WAITING_CLASS / WAITING_PUBLISH
  const placementByCourse = useMemo(() => {
    const map = new Map<string, StudentPlacement>()
    for (const p of timetable?.placements ?? []) {
      map.set(p.courseId, p)
    }
    return map
  }, [timetable])

  const upcomingSessions = useMemo(() => {
    const raw = [...(timetable?.sessions ?? []), ...(timetable?.nextSession ? [timetable.nextSession] : [])]
    const seen = new Set<string>()
    const valid: Array<{ session: TimetableSession; timing: ReturnType<typeof evaluateSessionTiming> }> = []
    for (const s of raw) {
      const timing = evaluateSessionTiming(s, now)
      if (timing.cancelled || timing.draft || (!timing.ongoing && !timing.upcoming)) continue
      const key = `${s.scheduleId}_${timing.date}_${timing.start}`
      if (seen.has(key)) continue
      seen.add(key)
      valid.push({ session: s, timing })
    }
    return valid.sort((a, b) =>
      `${a.timing.date} ${a.timing.start || '99:99'}`.localeCompare(`${b.timing.date} ${b.timing.start || '99:99'}`),
    )
  }, [timetable, now])

  const filteredUpcomingSessions = useMemo(() => {
    if (selectedWeekday === null) return upcomingSessions
    return upcomingSessions.filter(({ timing }) => {
      const dt = new Date(`${timing.date}T00:00:00Z`)
      if (Number.isNaN(dt.getTime())) return true
      const dow = (dt.getUTCDay() + 6) % 7
      return dow === selectedWeekday
    })
  }, [upcomingSessions, selectedWeekday])

  const activeAssignments = useMemo(() => assignmentsData?.activeAssignments ?? [], [assignmentsData])

  // Việc cần làm: bài tập chưa nộp / quá hạn còn cho nộp + bài thi đang làm dở hoặc chưa thi
  const actionableTasks = useMemo(() => {
    const items: Array<{
      id: string
      kind: 'EXAM_ACTIVE' | 'ASSIGNMENT_OVERDUE' | 'ASSIGNMENT_DUE' | 'EXAM_AVAILABLE'
      title: string
      courseTitle: string
      scheduleCode?: string
      dueLabel: string
      dueSort: number
      badgeLabel: string
      badgeTone: 'urgent' | 'warn' | 'info'
      ctaLabel: string
      href: string
    }> = []

    for (const ex of exams) {
      if (ex.activeAttemptId) {
        items.push({
          id: `exam-active-${ex.id}`,
          kind: 'EXAM_ACTIVE',
          title: cleanTitle(ex.title),
          courseTitle: cleanTitle(ex.courseTitle),
          dueLabel: `Thời lượng ${ex.durationMinutes} phút · Đang làm dở`,
          dueSort: -2_000_000_000_000,
          badgeLabel: 'Đang làm bài',
          badgeTone: 'urgent',
          ctaLabel: 'Tiếp tục làm bài',
          href: ROUTES.exams,
        })
      }
    }

    for (const asg of activeAssignments) {
      const statusKey = getAssignmentStatusMeta(asg.submissionStatus).key
      if (statusKey === 'NOT_SUBMITTED' || statusKey === 'OVERDUE') {
        if (statusKey === 'OVERDUE' && asg.allowLate === false) continue
        const dueMs = new Date(asg.dueAt).getTime()
        const isOverdue = statusKey === 'OVERDUE'
        items.push({
          id: `asg-${asg.id}`,
          kind: isOverdue ? 'ASSIGNMENT_OVERDUE' : 'ASSIGNMENT_DUE',
          title: cleanTitle(asg.title),
          courseTitle: cleanTitle(asg.courseTitle),
          scheduleCode: asg.scheduleCode || undefined,
          dueLabel: `Hạn nộp: ${formatDateTimeVi(asg.dueAt)}`,
          dueSort: Number.isFinite(dueMs) ? (isOverdue ? dueMs - 1_000_000_000_000 : dueMs) : Number.MAX_SAFE_INTEGER,
          badgeLabel: isOverdue ? 'Quá hạn · Cho nộp bù' : 'Cần nộp',
          badgeTone: isOverdue ? 'urgent' : 'warn',
          ctaLabel: 'Làm & Nộp bài',
          href: `${ROUTES.assignments}?id=${encodeURIComponent(asg.id)}`,
        })
      }
    }

    for (const ex of exams) {
      if (!ex.activeAttemptId && ex.attemptsUsed === 0 && ex.maxAttempts > 0) {
        const untilMs = ex.availableUntil ? new Date(ex.availableUntil).getTime() : Number.MAX_SAFE_INTEGER - 1000
        if (ex.availableUntil && Number.isFinite(untilMs) && untilMs < now.getTime()) continue
        items.push({
          id: `exam-avail-${ex.id}`,
          kind: 'EXAM_AVAILABLE',
          title: cleanTitle(ex.title),
          courseTitle: cleanTitle(ex.courseTitle),
          dueLabel: ex.availableUntil
            ? `Đóng lúc: ${formatDateTimeVi(ex.availableUntil)}`
            : `${ex.questionCount} câu · ${ex.durationMinutes} phút`,
          dueSort: Number.isFinite(untilMs) ? untilMs : Number.MAX_SAFE_INTEGER - 1000,
          badgeLabel: 'Đề thi mở',
          badgeTone: 'info',
          ctaLabel: 'Vào phòng thi',
          href: ROUTES.exams,
        })
      }
    }

    return items.sort((a, b) => a.dueSort - b.dueSort)
  }, [activeAssignments, exams, now])

  // Bài giảng ưu tiên học tiếp (ưu tiên bài đang xem dở có lastPositionSec > 0, sau đó bài chưa hoàn thành đầu tiên)
  const bestResumeCourse = useMemo(() => {
    const candidates = myEnrolledCourses
      .map((c) => learnMap[c.id])
      .filter((item): item is LearnCourseOverview => Boolean(item && item.resumeLesson))
    const inProg = candidates.find(
      (c) => c.resumeLesson?.status === 'IN_PROGRESS' || (c.resumeLesson?.lastPositionSec ?? 0) > 0,
    )
    return inProg || candidates[0] || null
  }, [myEnrolledCourses, learnMap])

  // Quyết định Hành động Học tập Tiếp theo (W63-02):
  // 1) Buổi trực tuyến đang diễn ra hoặc sắp bắt đầu trong 90 phút có quyền tham gia
  // 2) Lượt thi đang làm dở / Bài tập đến hạn cần nộp
  // 3) Bài giảng đang học dở hoặc bài tiếp theo chưa học
  // 4) Ôn tập câu sai / Luyện tập hoặc trạng thái chờ xếp lớp / chưa ghi danh
  const nextAction = useMemo(() => {
    const liveNowOrSoon = upcomingSessions.find(({ timing }) => timing.ongoing || timing.startingSoon)
    if (liveNowOrSoon) {
      const { session, timing } = liveNowOrSoon
      const meetUrl = isValidHttpUrl(session.meetLink) ? session.meetLink.trim() : null
      const learnHref = session.courseId
        ? `/dashboard/learn/${encodeURIComponent(session.courseId)}`
        : ROUTES.schedule
      return {
        kind: timing.ongoing ? 'LIVE_ONGOING' : 'LIVE_SOON',
        eyebrow: timing.ongoing
          ? 'Đang diễn ra trực tuyến · Ưu tiên số 1'
          : `Sắp vào lớp sau ${timing.minsUntilStart} phút`,
        tone: 'live' as const,
        title: cleanTitle(session.sessionTitle || session.title || session.courseTitle),
        subtitle: `${getSessionCode(session)} · ${cleanTitle(session.courseTitle)}`,
        meta: `${getWeekdayViFromIso(timing.date)}, ${formatDateVi(timing.date)} · ${timing.start}${
          timing.end ? `–${timing.end}` : ''
        } · GV: ${getSessionInstructor(session)}`,
        primaryLabel: meetUrl ? 'Vào lớp trực tuyến' : 'Xem chi tiết buổi học',
        primaryHref: meetUrl || ROUTES.schedule,
        primaryExternal: Boolean(meetUrl),
        primaryIcon: meetUrl ? 'videocam' : 'calendar_month',
        secondaryLabel: session.courseId ? 'Mở phòng học bài giảng' : 'Xem thời khóa biểu',
        secondaryHref: learnHref,
      }
    }

    const activeExamTask = actionableTasks.find((t) => t.kind === 'EXAM_ACTIVE')
    if (activeExamTask) {
      return {
        kind: 'EXAM_ACTIVE',
        eyebrow: 'Phòng thi đang mở phiên của bạn',
        tone: 'urgent' as const,
        title: activeExamTask.title,
        subtitle: activeExamTask.courseTitle,
        meta: activeExamTask.dueLabel,
        primaryLabel: 'Tiếp tục bài thi ngay',
        primaryHref: activeExamTask.href,
        primaryExternal: false,
        primaryIcon: 'quiz',
        secondaryLabel: 'Xem lịch học',
        secondaryHref: ROUTES.schedule,
      }
    }

    const urgentAssignment = actionableTasks.find(
      (t) => t.kind === 'ASSIGNMENT_OVERDUE' || t.kind === 'ASSIGNMENT_DUE',
    )
    if (urgentAssignment) {
      return {
        kind: 'DUE_ASSIGNMENT',
        eyebrow:
          urgentAssignment.kind === 'ASSIGNMENT_OVERDUE'
            ? 'Bài tập quá hạn · Vẫn mở nộp bù'
            : 'Việc cần hoàn thành tiếp theo',
        tone: urgentAssignment.kind === 'ASSIGNMENT_OVERDUE' ? ('urgent' as const) : ('focus' as const),
        title: urgentAssignment.title,
        subtitle: [urgentAssignment.scheduleCode, urgentAssignment.courseTitle].filter(Boolean).join(' · '),
        meta: urgentAssignment.dueLabel,
        primaryLabel: 'Làm & Nộp bài tập',
        primaryHref: urgentAssignment.href,
        primaryExternal: false,
        primaryIcon: 'assignment_turned_in',
        secondaryLabel: bestResumeCourse ? 'Học tiếp bài giảng' : 'Danh sách bài tập',
        secondaryHref: bestResumeCourse
          ? `/dashboard/learn/${encodeURIComponent(bestResumeCourse.courseId)}?lessonId=${encodeURIComponent(
              bestResumeCourse.resumeLesson!.id,
            )}`
          : ROUTES.assignments,
      }
    }

    if (bestResumeCourse && bestResumeCourse.resumeLesson) {
      const rl = bestResumeCourse.resumeLesson
      const resumePos = rl.lastPositionSec > 0 ? ` · Tiếp tục từ ${formatResumeSec(rl.lastPositionSec)}` : ''
      return {
        kind: 'RESUME_LESSON',
        eyebrow: rl.lastPositionSec > 0 ? 'Đang học dở · Tiếp tục ngay đúng mốc' : 'Bài học tiếp theo trong lộ trình',
        tone: 'focus' as const,
        title: `Bài ${rl.orderNo}: ${rl.title}`,
        subtitle: bestResumeCourse.courseTitle,
        meta: `Đã hoàn thành ${bestResumeCourse.completedLessons}/${bestResumeCourse.totalLessons} bài giảng (${
          bestResumeCourse.percent ?? 0
        }%)${resumePos}`,
        primaryLabel: rl.lastPositionSec > 0 ? `Học tiếp từ ${formatResumeSec(rl.lastPositionSec)}` : 'Bắt đầu bài học',
        primaryHref: `/dashboard/learn/${encodeURIComponent(bestResumeCourse.courseId)}?lessonId=${encodeURIComponent(
          rl.id,
        )}`,
        primaryExternal: false,
        primaryIcon: 'play_lesson',
        secondaryLabel: 'Luyện tập củng cố',
        secondaryHref: ROUTES.practice,
      }
    }

    const wrongCount = practice?.summary?.wrongPoolCount ?? 0
    if (wrongCount > 0) {
      return {
        kind: 'WRONG_REVIEW',
        eyebrow: 'Gợi ý củng cố kiến thức',
        tone: 'focus' as const,
        title: `Ôn lại ${fmtNumber(wrongCount)} câu trả lời chưa chính xác`,
        subtitle: 'Trung tâm luyện tập cá nhân · Không ảnh hưởng điểm chính thức',
        meta: 'Hệ thống lọc sẵn các câu bạn từng làm sai để ôn tập dứt điểm theo chủ đề.',
        primaryLabel: 'Ôn câu cần củng cố',
        primaryHref: ROUTES.practice,
        primaryExternal: false,
        primaryIcon: 'school',
        secondaryLabel: 'Xem hồ sơ năng lực',
        secondaryHref: ROUTES.competency,
      }
    }

    if (upcomingSessions.length > 0) {
      const { session, timing } = upcomingSessions[0]
      return {
        kind: 'NEXT_SESSION',
        eyebrow: 'Buổi học sắp tới trên lịch chính thức',
        tone: 'focus' as const,
        title: cleanTitle(session.sessionTitle || session.title || session.courseTitle),
        subtitle: `${getSessionCode(session)} · ${cleanTitle(session.courseTitle)}`,
        meta: `${getWeekdayViFromIso(timing.date)}, ${formatDateVi(timing.date)} · ${timing.start}${
          timing.end ? `–${timing.end}` : ''
        } · Phòng: ${session.room || 'Trực tuyến'}`,
        primaryLabel: 'Xem lịch học chi tiết',
        primaryHref: ROUTES.schedule,
        primaryExternal: false,
        primaryIcon: 'calendar_month',
        secondaryLabel: 'Luyện tập cá nhân',
        secondaryHref: ROUTES.practice,
      }
    }

    if (myEnrolledCourses.length > 0) {
      const placements = [...placementByCourse.values()]
      const waiting = placements.find(
        (p) => p.placementState === 'WAITING_CLASS' || p.placementState === 'WAITING_PUBLISH',
      )
      if (waiting) {
        return {
          kind: 'WAITING_PLACEMENT',
          eyebrow: PLACEMENT_META[waiting.placementState].label,
          tone: 'neutral' as const,
          title: cleanTitle(waiting.courseTitle),
          subtitle: PLACEMENT_META[waiting.placementState].hint,
          meta: 'Lịch học do trung tâm chủ động sắp xếp và thông báo qua hệ thống + email.',
          primaryLabel: 'Xem trạng thái lớp học',
          primaryHref: ROUTES.my_courses,
          primaryExternal: false,
          primaryIcon: 'local_library',
          secondaryLabel: 'Luyện tập cá nhân',
          secondaryHref: ROUTES.practice,
        }
      }
      const first = myEnrolledCourses[0]
      return {
        kind: 'OPEN_COURSE',
        eyebrow: 'Lộ trình học tập của bạn',
        tone: 'focus' as const,
        title: cleanTitle(first.title),
        subtitle: `Giảng viên: ${first.instructor || 'Đội ngũ TQ Academy'}`,
        meta: 'Bạn đã hoàn thành các đầu việc đến hạn. Có thể xem lại bài giảng hoặc ôn tập nâng cao.',
        primaryLabel: 'Vào phòng học bài giảng',
        primaryHref: `/dashboard/learn/${encodeURIComponent(first.id)}`,
        primaryExternal: false,
        primaryIcon: 'play_lesson',
        secondaryLabel: 'Thi thử & Kiểm tra',
        secondaryHref: ROUTES.exams,
      }
    }

    return {
      kind: 'EMPTY_ENROLLMENT',
      eyebrow: 'Bắt đầu hành trình tại TQ Academy',
      tone: 'neutral' as const,
      title: 'Bạn chưa có khóa học đang hoạt động',
      subtitle: 'Đăng ký khóa học trên cổng đào tạo; trung tâm sẽ sắp xếp ca học phù hợp cho bạn.',
      meta: 'Khóa tự học (Self-paced) sẽ mở quyền vào bài giảng ngay sau khi kích hoạt.',
      primaryLabel: 'Khám phá chương trình học',
      primaryHref: '/academy',
      primaryExternal: false,
      primaryStorefront: true,
      primaryIcon: 'explore',
      secondaryLabel: 'Xem đơn hàng của tôi',
      secondaryHref: ROUTES.orders,
    }
  }, [upcomingSessions, actionableTasks, bestResumeCourse, practice, myEnrolledCourses, placementByCourse])

  // Dữ liệu năng lực theo chủ đề (phân biệt rõ null = Chưa làm vs 0 = 0%)
  const topicBars = useMemo(() => {
    const raw = competency?.competencyProfile ?? []
    const byTopic = new Map<string, { label: string; attempts: number; correct: number }>()
    for (const item of raw) {
      const key = cleanTitle(item.topic || item.label || 'Chưa phân loại')
      const cur = byTopic.get(key) || { label: key, attempts: 0, correct: 0 }
      cur.attempts += item.attemptCount || 0
      cur.correct += item.correctCount || 0
      byTopic.set(key, cur)
    }
    return [...byTopic.values()].map((t) => ({
      label: t.label,
      attempts: t.attempts,
      pct: t.attempts > 0 ? Math.round((t.correct / t.attempts) * 100) : null,
    }))
  }, [competency])

  // Kết quả thi đã công bố từ /api/my/exams (hiển thị đúng điểm 0/total vs chưa chấm)
  const releasedExamResults = useMemo(() => {
    const rows: Array<{
      key: string
      examId: string
      examTitle: string
      courseTitle: string
      score: number | null
      totalPoints: number
      passed: boolean | null
      released: boolean
      statusLabel: string
      submittedAt: string | null
    }> = []

    for (const ex of exams) {
      const submittedAttempts = (ex.attempts ?? []).filter((a) => a.status === 'SUBMITTED')
      if (submittedAttempts.length > 0) {
        const latest = submittedAttempts[0]
        const released = Boolean(latest.released)
        rows.push({
          key: latest.id,
          examId: ex.id,
          examTitle: cleanTitle(ex.title),
          courseTitle: cleanTitle(ex.courseTitle),
          score: released && typeof latest.score === 'number' ? latest.score : null,
          totalPoints: ex.totalPoints,
          passed: released ? latest.passed : null,
          released,
          statusLabel: !released
            ? 'Đã nộp · Chờ công bố'
            : latest.passed === true
            ? 'Đạt yêu cầu'
            : latest.passed === false
            ? 'Chưa đạt · Cần ôn thêm'
            : 'Đã công bố',
          submittedAt: latest.submittedAt,
        })
      } else if (typeof ex.bestScore === 'number') {
        rows.push({
          key: `best-${ex.id}`,
          examId: ex.id,
          examTitle: cleanTitle(ex.title),
          courseTitle: cleanTitle(ex.courseTitle),
          score: ex.bestScore,
          totalPoints: ex.totalPoints,
          passed: ex.passed,
          released: true,
          statusLabel: ex.passed ? 'Đạt yêu cầu' : 'Chưa đạt · Cần ôn thêm',
          submittedAt: null,
        })
      }
    }

    return rows.sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''))
  }, [exams])

  // Danh sách điểm bài tập & trạng thái chờ chấm từ /api/my/grades (phân biệt rõ score === 0 với score === null)
  const recentAssignmentGrades = useMemo(() => {
    return (gradesData?.items ?? []).slice(0, 5).map((g) => {
      const isGraded = !g.isDraftGrade && g.status === 'GRADED' && typeof g.score === 'number'
      return {
        id: g.submissionId,
        assignmentId: g.assignmentId,
        title: cleanTitle(g.assignmentTitle),
        courseTitle: cleanTitle(g.courseTitle),
        scheduleCode: g.scheduleCode,
        isGraded,
        score: isGraded ? g.score : null,
        maxScore: g.maxScore ?? 10,
        feedback: isGraded ? g.feedback : '',
        submittedAt: g.submittedAt,
      }
    })
  }, [gradesData])

  const scheduleDayStrings = useMemo(() => {
    const fromTimetable = (timetable?.myClasses ?? [])
      .filter((c) => c.isPublished && c.days)
      .map((c) => c.days as string)
    if (fromTimetable.length > 0) return fromTimetable
    return myEnrolledCourses
      .flatMap((c) => (c.schedules || []).filter((s: any) => s.isPublished !== false).map((s: any) => s.days || ''))
      .filter(Boolean)
  }, [timetable, myEnrolledCourses])

  const effectiveStudentCode =
    timetable?.studentCode || assignmentsData?.studentCode || user?.studentCode || null
  const prePost = competency?.prePostComparison
  const prePostRelativePct =
    prePost &&
    typeof prePost.preAvgPercent === 'number' &&
    prePost.preAvgPercent > 0 &&
    typeof prePost.deltaPercent === 'number'
      ? Math.round((prePost.deltaPercent / prePost.preAvgPercent) * 100)
      : null

  const practiceAccuracy = practice?.summary?.overallAccuracyPercent
  const practiceAnswered = practice?.summary?.totalAnswered ?? 0
  const wrongPoolCount = practice?.summary?.wrongPoolCount ?? 0
  const avgGrade10 = gradesData?.summary?.averageScore10
  const gradedAssignmentsCount = gradesData?.summary?.gradedCount ?? 0
  const pendingAssignmentsGradeCount = gradesData?.summary?.pendingCount ?? 0
  const issuedCertsCount = certificates?.items?.length ?? 0

  if (isGuestOrRevoked) {
    return (
      <div className="space-y-5" data-student-learning-home="guest-state">
        <header className="tq-surface p-5 sm:p-6 space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F8C9B0] bg-[#FFF0E7] px-3 py-1 text-xs font-bold text-[#C2410C] dark:border-[#F05A28]/35 dark:bg-[#F05A28]/15 dark:text-[#FF9C73]">
            Tài khoản chưa có quyền học LMS đang hoạt động
          </span>
          <h1 className="academy-page-title mb-0 text-[#182033] dark:text-white">
            Không gian học tập của bạn
          </h1>
          <p className="mb-0 max-w-2xl text-sm text-[#5F6B7E] dark:text-slate-300">
            Tài khoản của bạn hiện chưa có khóa học đang kích hoạt hoặc quyền học đã kết thúc. Sau khi đăng ký khóa học hoặc được học vụ cấp quyền, lộ trình bài giảng và lịch lớp sẽ mở tự động tại đây.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <SurfaceLink surface="storefront" href="/academy" className={BTN_PRIMARY}>
              <DuotoneIcon name="explore" size={16} />
              Xem chương trình đào tạo
            </SurfaceLink>
            <Link href={ROUTES.orders} className={BTN_SECONDARY}>
              Kiểm tra đơn hàng của tôi
            </Link>
            <SurfaceLink surface="storefront" href="/contact" className={BTN_SECONDARY}>
              Liên hệ bộ phận học vụ
            </SurfaceLink>
          </div>
        </header>
      </div>
    )
  }

  return (
    <div className="space-y-5" data-student-learning-home="active">
      {/* 1. Băng nhận diện học viên gọn + Trung tâm Hành động Học tập Tiếp theo (Next Action Hero) */}
      <section
        aria-labelledby="student-home-heading"
        className="overflow-hidden rounded-2xl border border-[#DCE6F2] dark:border-white/12 bg-white dark:bg-[#111A27] shadow-[0_2px_10px_rgba(8,111,181,0.05)]"
      >
        {/* Dải định danh học viên */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF2F7] dark:border-white/[0.08] bg-[#F7F9FC] dark:bg-[#0E1623] px-5 py-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C5DFF8] dark:border-[#244975] bg-[#EAF2FF] dark:bg-[#132A47] px-2.5 py-0.5 text-[11px] font-bold text-[#086FB5] dark:text-[#8EC5FF]">
              <span className="size-1.5 rounded-full bg-[#086FB5] dark:bg-[#8EC5FF]" aria-hidden="true" />
              Cổng Học viên · Lộ trình cá nhân
            </span>
            <h1 id="student-home-heading" className="mb-0 text-sm sm:text-base font-bold text-[#182033] dark:text-white">
              Không gian học tập của bạn
            </h1>
            {effectiveStudentCode && (
              <span
                data-student-code={effectiveStudentCode}
                className="inline-flex items-center rounded-md border border-[#DCE6F2] dark:border-white/12 bg-white dark:bg-[#172130] px-2 py-0.5 font-mono text-[11px] font-bold text-[#182033] dark:text-slate-200 tabular-nums"
              >
                Mã HV: {effectiveStudentCode}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#5F6B7E] dark:text-slate-400">
            {todayLabel && <span className="capitalize tabular-nums">{todayLabel}</span>}
            {issuedCertsCount > 0 && (
              <Link
                href={ROUTES.certificates}
                className={`inline-flex items-center gap-1 font-semibold text-[#0E7A5F] dark:text-[#6EE7B7] hover:underline ${FOCUS}`}
              >
                <DuotoneIcon name="workspace_premium" size={15} />
                {fmtNumber(issuedCertsCount)} chứng nhận
              </Link>
            )}
          </div>
        </div>

        {/* Trọng tâm: Bước tiếp theo của học viên (W63-02) */}
        <div className="p-5 sm:p-6">
          {!isLoaded || (coreState === 'loading' && !learnLoaded) ? (
            <SkeletonBlock rows={2} className="h-24" />
          ) : (
            <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    data-next-action-kind={nextAction.kind}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      nextAction.tone === 'live'
                        ? 'bg-[#E9F7F3] text-[#0E7A5F] border border-[#BCE6D9] dark:bg-[#0E2F27] dark:text-[#6EE7B7] dark:border-[#1E594A]'
                        : nextAction.tone === 'urgent'
                        ? 'bg-[#FFF0E7] text-[#C2410C] border border-[#F8C9B0] dark:bg-[#F05A28]/20 dark:text-[#FF9C73] dark:border-[#F05A28]/40'
                        : 'bg-[#EAF2FF] text-[#086FB5] border border-[#C5DFF8] dark:bg-[#132A47] dark:text-[#8EC5FF] dark:border-[#244975]'
                    }`}
                  >
                    <DuotoneIcon name={nextAction.primaryIcon} size={14} />
                    {nextAction.eyebrow}
                  </span>
                </div>

                <h2 className="mb-0 break-words text-xl sm:text-2xl font-bold tracking-tight text-[#182033] dark:text-white">
                  {nextAction.title}
                </h2>
                <p className="mb-0 break-words text-xs sm:text-sm font-semibold text-[#086FB5] dark:text-[#8EC5FF]">
                  {nextAction.subtitle}
                </p>
                <p className="mb-0 break-words text-xs text-[#5F6B7E] dark:text-slate-300 tabular-nums">
                  {nextAction.meta}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {nextAction.primaryExternal ? (
                  <a
                    href={nextAction.primaryHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-student-cta="primary"
                    className={`${nextAction.tone === 'urgent' ? BTN_ACCENT : BTN_PRIMARY} h-10 px-4 text-xs sm:text-sm`}
                  >
                    <DuotoneIcon name={nextAction.primaryIcon} size={17} />
                    {nextAction.primaryLabel}
                  </a>
                ) : (nextAction as any).primaryStorefront ? (
                  <SurfaceLink
                    surface="storefront"
                    href={nextAction.primaryHref}
                    data-student-cta="primary"
                    className={`${BTN_PRIMARY} h-10 px-4 text-xs sm:text-sm`}
                  >
                    <DuotoneIcon name={nextAction.primaryIcon} size={17} />
                    {nextAction.primaryLabel}
                  </SurfaceLink>
                ) : (
                  <Link
                    href={nextAction.primaryHref}
                    data-student-cta="primary"
                    className={`${nextAction.tone === 'urgent' ? BTN_ACCENT : BTN_PRIMARY} h-10 px-4 text-xs sm:text-sm`}
                  >
                    <DuotoneIcon name={nextAction.primaryIcon} size={17} />
                    {nextAction.primaryLabel}
                  </Link>
                )}

                {nextAction.secondaryHref && nextAction.secondaryLabel && (
                  <Link
                    href={nextAction.secondaryHref}
                    data-student-cta="secondary"
                    className={`${BTN_SECONDARY} h-10 px-3.5 text-xs sm:text-sm`}
                  >
                    {nextAction.secondaryLabel}
                  </Link>
                )}
              </div>
            </div>
          )}

          {/* Thanh tóm tắt nhịp học cá nhân gọn (không sao chép 4 thẻ KPI điều hành của Admin/Teacher, không lặp số liệu) */}
          <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-[#EDF2F7] dark:border-white/[0.08] pt-4 sm:grid-cols-4">
            <div className="min-w-0">
              <dt className="text-[11px] font-semibold text-[#5F6B7E] dark:text-slate-400">Việc cần hoàn thành</dt>
              <dd className="mt-0.5 text-sm font-bold text-[#182033] dark:text-white tabular-nums">
                {coreState === 'loading'
                  ? 'Đang tải…'
                  : actionableTasks.length > 0
                  ? `${fmtNumber(actionableTasks.length)} đầu việc`
                  : 'Không có việc tồn'}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[11px] font-semibold text-[#5F6B7E] dark:text-slate-400">Buổi học đã xác nhận</dt>
              <dd className="mt-0.5 text-sm font-bold text-[#182033] dark:text-white tabular-nums">
                {!isLoaded
                  ? 'Đang tải…'
                  : studentProgress.totalLessons > 0
                  ? `${fmtNumber(studentProgress.completedLessons)}/${fmtNumber(studentProgress.totalLessons)} buổi`
                  : 'Chưa phát sinh buổi'}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[11px] font-semibold text-[#5F6B7E] dark:text-slate-400">Điểm TB bài tập</dt>
              <dd className="mt-0.5 text-sm font-bold text-[#182033] dark:text-white tabular-nums">
                {coreState === 'loading'
                  ? 'Đang tải…'
                  : typeof avgGrade10 === 'number'
                  ? `${avgGrade10.toFixed(2)}/10 (${gradedAssignmentsCount} bài)`
                  : pendingAssignmentsGradeCount > 0
                  ? `${pendingAssignmentsGradeCount} bài chờ chấm`
                  : 'Chưa có bài chấm'}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[11px] font-semibold text-[#5F6B7E] dark:text-slate-400">Độ chính xác luyện tập</dt>
              <dd className="mt-0.5 text-sm font-bold text-[#182033] dark:text-white tabular-nums">
                {coreState === 'loading'
                  ? 'Đang tải…'
                  : practiceAnswered > 0 && typeof practiceAccuracy === 'number'
                  ? `${Math.round(practiceAccuracy)}% (${fmtNumber(practiceAnswered)} câu)`
                  : 'Chưa có câu đã làm'}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {coursesError && (
        <ErrorBlock
          message="Không tải được danh sách khóa học đã ghi danh. Vui lòng thử lại."
          onRetry={() => {
            onRetryCourses?.()
            void loadStudentWorkspace()
          }}
        />
      )}

      {coreState === 'error' && (
        <ErrorBlock message={coreError || 'Không tải được dữ liệu học tập.'} onRetry={() => void loadStudentWorkspace()} />
      )}

      {conflictNotice && (
        <div
          role="status"
          className="rounded-xl border border-[#BCE6D9] dark:border-[#1E594A] bg-[#E9F7F3] dark:bg-[#0E2F27] px-4 py-3 text-xs font-semibold text-[#0E7A5F] dark:text-[#6EE7B7]"
        >
          {conflictNotice}
        </div>
      )}

      {/* 2. Bố cục học tập chuyên biệt 2 cột: Cột chính (Việc đến hạn -> Lộ trình khóa học -> Kết quả & Phản hồi) | Cột phải (Lịch sắp tới + Ôn tập + Bảng tin) */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.82fr)_minmax(320px,1fr)]">
        <div className="min-w-0 space-y-5">
          {/* A. Việc cần làm & Hạn nộp sắp tới (W63-03 / W63-06) */}
          <section aria-labelledby="student-tasks-heading" className="tq-surface p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="student-tasks-heading" className="tq-section-title mb-0">
                  Việc cần làm &amp; Hạn nộp
                </h2>
                <p className="mb-0 mt-0.5 text-xs text-[#5F6B7E] dark:text-slate-400">
                  Bài tập chưa nộp và kỳ thi đang mở của riêng các lớp bạn theo học.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                <Link href={ROUTES.assignments} className={`text-[#086FB5] dark:text-[#8EC5FF] hover:underline ${FOCUS}`}>
                  Tất cả bài tập →
                </Link>
                <Link href={ROUTES.exams} className={`text-[#086FB5] dark:text-[#8EC5FF] hover:underline ${FOCUS}`}>
                  Phòng thi →
                </Link>
              </div>
            </div>

            {coreState === 'loading' ? (
              <SkeletonBlock rows={2} className="h-16" />
            ) : actionableTasks.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE6F2] dark:border-white/10 bg-[#F7F9FC] dark:bg-white/[0.03] px-4 py-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#E9F7F3] text-[#0E7A5F] dark:bg-[#0E2F27] dark:text-[#6EE7B7]">
                    <DuotoneIcon name="task_alt" size={19} />
                  </span>
                  <div className="min-w-0">
                    <p className="mb-0 text-xs sm:text-sm font-bold text-[#182033] dark:text-white">
                      Bạn không còn bài tập hay bài thi tồn đọng trước hạn
                    </p>
                    <p className="mb-0 text-xs text-[#5F6B7E] dark:text-slate-400">
                      {pendingAssignmentsGradeCount > 0
                        ? `Bạn đã nộp đầy đủ (${pendingAssignmentsGradeCount} bài đang chờ giảng viên chấm).`
                        : 'Có thể chủ động học tiếp bài giảng mới hoặc luyện tập củng cố theo chủ đề.'}
                    </p>
                  </div>
                </div>
                <Link href={ROUTES.practice} className={BTN_SECONDARY}>
                  <DuotoneIcon name="school" size={15} />
                  Luyện tập thêm
                </Link>
              </div>
            ) : (
              <ul className="m-0 list-none space-y-2.5 p-0">
                {actionableTasks.slice(0, 5).map((task) => (
                  <li
                    key={task.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#FAFBFD] dark:bg-white/[0.03] p-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                            task.badgeTone === 'urgent'
                              ? 'bg-[#FFF0E7] text-[#C2410C] border border-[#F8C9B0] dark:bg-[#F05A28]/20 dark:text-[#FF9C73] dark:border-[#F05A28]/40'
                              : task.badgeTone === 'warn'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                              : 'bg-[#EAF2FF] text-[#086FB5] border border-[#C5DFF8] dark:bg-[#132A47] dark:text-[#8EC5FF] dark:border-[#244975]'
                          }`}
                        >
                          {task.badgeLabel}
                        </span>
                        {task.scheduleCode && (
                          <span className="rounded bg-[#EEF3F9] dark:bg-white/10 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#182033] dark:text-slate-200">
                            {task.scheduleCode}
                          </span>
                        )}
                        <span className="truncate text-xs text-[#5F6B7E] dark:text-slate-400">{task.courseTitle}</span>
                      </div>
                      <h3 className="mb-0 break-words text-sm font-bold text-[#182033] dark:text-white">{task.title}</h3>
                      <p className="mb-0 text-xs text-[#5F6B7E] dark:text-slate-400 tabular-nums">{task.dueLabel}</p>
                    </div>
                    <Link
                      href={task.href}
                      data-student-cta="task"
                      className={`${task.badgeTone === 'urgent' ? BTN_ACCENT : BTN_PRIMARY} shrink-0`}
                    >
                      {task.ctaLabel}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* B. Khóa đang theo học, Tiến độ bài giảng & Trạng thái trung tâm xếp lớp (W63-03 / W63-04 / W63-05) */}
          <section aria-labelledby="student-courses-heading" className="tq-surface p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="student-courses-heading" className="tq-section-title mb-0">
                  Khóa đang học &amp; Trạng thái xếp lớp
                </h2>
                <p className="mb-0 mt-0.5 text-xs text-[#5F6B7E] dark:text-slate-400">
                  Ca học trực tuyến do trung tâm sắp xếp; khóa tự học được vào phòng bài giảng ngay lập tức.
                </p>
              </div>
              <Link href={ROUTES.my_courses} className={`text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline ${FOCUS}`}>
                Quản lý khóa học →
              </Link>
            </div>

            {!isLoaded ? (
              <SkeletonBlock rows={2} className="h-28" />
            ) : myEnrolledCourses.length === 0 ? (
              <EmptyBlock
                icon="local_library"
                title="Bạn chưa ghi danh khóa học nào"
                hint="Chọn chương trình phù hợp trên TQ Academy; trung tâm sẽ chủ động sắp xếp lớp và gửi lịch học chính thức."
                action={
                  <SurfaceLink surface="storefront" href="/academy" className={BTN_PRIMARY}>
                    Khám phá khóa học trên TQ Academy
                  </SurfaceLink>
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {myEnrolledCourses.map((course) => {
                  const enr = enrollments.find((e) => e.courseId === course.id)
                  const placement = placementByCourse.get(course.id)
                  const mode: DeliveryMode =
                    (placement?.deliveryMode as DeliveryMode) || course.deliveryMode || 'LIVE'
                  const effectiveState: StudentPlacement['placementState'] =
                    placement?.placementState ||
                    (mode === 'SELF_PACED' ? 'SELF_PACED' : 'WAITING_CLASS')
                  const stateMeta = PLACEMENT_META[effectiveState]
                  const learnInfo = learnMap[course.id]

                  // Tách bạch tiến độ bài giảng tự học (LessonProgress) và buổi học xác nhận (VerifiedProgress), không bịa 0% khi null
                  const hasLessonCatalog = Boolean(learnInfo && learnInfo.totalLessons > 0)
                  const hasVerifiedSessionStats =
                    enr?.progressPercent != null &&
                    enr?.totalProgressSessions != null &&
                    enr.totalProgressSessions > 0
                  const displayPct: number | null = hasLessonCatalog
                    ? learnInfo.percent
                    : hasVerifiedSessionStats
                    ? enr.progressPercent
                    : null
                  const progressCaption = hasLessonCatalog
                    ? `${learnInfo.completedLessons}/${learnInfo.totalLessons} bài giảng hoàn thành`
                    : hasVerifiedSessionStats
                    ? `${enr.verifiedSessionsCount ?? 0}/${enr.totalProgressSessions} buổi đã xác nhận`
                    : effectiveState === 'WAITING_CLASS' || effectiveState === 'WAITING_PUBLISH'
                    ? 'Chưa mở buổi học chính thức'
                    : 'Chưa có bài giảng công bố'

                  const sched = placement?.currentSchedule
                  const openConflict = placement?.openConflictRequest
                  const courseTitle = cleanTitle(course.title)
                  const resumeLesson = learnInfo?.resumeLesson
                  const learnHref = resumeLesson
                    ? `/dashboard/learn/${encodeURIComponent(course.id)}?lessonId=${encodeURIComponent(resumeLesson.id)}`
                    : `/dashboard/learn/${encodeURIComponent(course.id)}`

                  return (
                    <article
                      key={course.id}
                      data-course-card={course.id}
                      data-placement-state={effectiveState}
                      className="flex flex-col justify-between gap-3.5 rounded-2xl border border-[#E4EAF2] dark:border-white/10 bg-[#FAFBFD] dark:bg-white/[0.03] p-4 transition-colors hover:border-[#086FB5]/40"
                    >
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${stateMeta.badgeCls}`}>
                              {stateMeta.label}
                            </span>
                            <span className="rounded-md border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#172130] px-2 py-0.5 text-[10.5px] font-semibold text-[#5F6B7E] dark:text-slate-300">
                              {deliveryModeLabel(mode)}
                            </span>
                          </div>
                          <span className="text-xs font-bold tabular-nums text-[#086FB5] dark:text-[#8EC5FF]">
                            {displayPct !== null ? `${displayPct}%` : 'Chưa tính %'}
                          </span>
                        </div>

                        <h3 className="mb-0 line-clamp-2 text-sm font-bold text-[#182033] dark:text-white">
                          {courseTitle}
                        </h3>

                        {effectiveState === 'PUBLISHED' && sched ? (
                          <div className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#141E2E] px-3 py-2 text-xs space-y-0.5">
                            <div className="font-semibold text-[#182033] dark:text-slate-100">
                              {[sched.code, sched.days, sched.time].filter(Boolean).join(' · ')}
                            </div>
                            <div className="text-[#5F6B7E] dark:text-slate-400">
                              GV: {sched.instructorName || course.instructor || 'Đội ngũ TQ Academy'}
                              {sched.room ? ` · ${sched.room}` : ''}
                            </div>
                          </div>
                        ) : (
                          <p className="mb-0 text-xs text-[#5F6B7E] dark:text-slate-400">{stateMeta.hint}</p>
                        )}

                        {resumeLesson && (
                          <p className="mb-0 truncate text-xs font-medium text-[#0E7A5F] dark:text-[#6EE7B7]">
                            Bài tiếp: Bài {resumeLesson.orderNo} — {resumeLesson.title}
                            {resumeLesson.lastPositionSec > 0
                              ? ` (${formatResumeSec(resumeLesson.lastPositionSec)})`
                              : ''}
                          </p>
                        )}

                        <div className="space-y-1 pt-0.5">
                          <div className="flex items-center justify-between text-[11px] text-[#5F6B7E] dark:text-slate-400">
                            <span>{progressCaption}</span>
                          </div>
                          <div
                            className="h-1.5 w-full overflow-hidden rounded-full bg-[#E6EEF6] dark:bg-white/10"
                            role="progressbar"
                            aria-valuenow={displayPct ?? undefined}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuetext={displayPct !== null ? `${displayPct}%` : progressCaption}
                            aria-label={`Tiến độ ${courseTitle}`}
                          >
                            {displayPct !== null && displayPct > 0 && (
                              <div
                                className="h-full rounded-full bg-[#086FB5] dark:bg-[#7DC1FF] transition-[width] duration-300"
                                style={{ width: `${Math.max(4, Math.min(100, displayPct))}%` }}
                              />
                            )}
                          </div>
                        </div>

                        {openConflict && (
                          <div className="rounded-lg border border-[#F8C9B0] dark:border-[#F05A28]/35 bg-[#FFF0E7] dark:bg-[#F05A28]/15 px-2.5 py-1.5 text-[11px] text-[#9A3412] dark:text-[#FFBDA3]">
                            <strong>Đang chờ học vụ xử lý báo trùng lịch:</strong>{' '}
                            {openConflict.staffNote || openConflict.followUpNote || openConflict.reason}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {effectiveState === 'SELF_PACED' || effectiveState === 'PUBLISHED' || hasLessonCatalog ? (
                          <Link href={learnHref} data-student-cta="course-learn" className={`${BTN_PRIMARY} flex-1`}>
                            <DuotoneIcon name="play_lesson" size={15} />
                            {resumeLesson && resumeLesson.lastPositionSec > 0
                              ? 'Tiếp tục bài dở'
                              : hasLessonCatalog && learnInfo.percent === 100
                              ? 'Ôn lại bài giảng'
                              : 'Vào phòng học'}
                          </Link>
                        ) : (
                          <Link href={ROUTES.my_courses} data-student-cta="course-status" className={`${BTN_SECONDARY} flex-1`}>
                            Xem trạng thái lớp
                          </Link>
                        )}

                        {placement && effectiveState === 'PUBLISHED' && (
                          <button
                            type="button"
                            onClick={() => {
                              setConflictNotice('')
                              setConflictTarget(placement)
                            }}
                            data-student-cta="report-conflict"
                            className={BTN_SECONDARY}
                          >
                            {openConflict ? 'Bổ sung báo lịch' : 'Báo lịch không phù hợp'}
                          </button>
                        )}

                        {(effectiveState === 'WAITING_CLASS' || effectiveState === 'WAITING_PUBLISH') && (
                          <SurfaceLink surface="storefront" href="/contact" className={BTN_SECONDARY}>
                            Liên hệ học vụ
                          </SurfaceLink>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>

          {/* C. Điểm số, Phản hồi & Hồ sơ Năng lực Cá nhân (W63-03 / W63-05: phân biệt rõ null vs 0, +25 điểm %) */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Điểm bài tập, Kết quả thi & Nhận xét */}
            <section aria-labelledby="student-grades-exams-heading" className="tq-surface p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="student-grades-exams-heading" className="tq-section-title mb-0">
                  Điểm số &amp; Kết quả khảo thí
                </h2>
                <div className="flex items-center gap-3 text-xs font-semibold">
                  <Link href={ROUTES.grades} className={`text-[#086FB5] dark:text-[#8EC5FF] hover:underline ${FOCUS}`}>
                    Bảng điểm →
                  </Link>
                  <Link href={ROUTES.exams} className={`text-[#086FB5] dark:text-[#8EC5FF] hover:underline ${FOCUS}`}>
                    Đề thi →
                  </Link>
                </div>
              </div>

              {coreState === 'loading' ? (
                <SkeletonBlock rows={3} className="h-12" />
              ) : recentAssignmentGrades.length === 0 && releasedExamResults.length === 0 ? (
                <EmptyBlock
                  icon="grading"
                  title="Chưa có bài nộp hoặc kết quả thi đã công bố"
                  hint="Điểm số và nhận xét chi tiết của giảng viên sẽ hiển thị ngay khi bài làm được chấm và công bố."
                />
              ) : (
                <div className="space-y-4">
                  {recentAssignmentGrades.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-[#5F6B7E] dark:text-slate-400">
                        Bài tập đã nộp
                      </div>
                      <ul className="m-0 list-none divide-y divide-[#EDF2F7] dark:divide-white/[0.08] p-0">
                        {recentAssignmentGrades.slice(0, 3).map((item) => (
                          <li key={item.id} className="flex items-start justify-between gap-3 py-2.5">
                            <div className="min-w-0">
                              <Link
                                href={`${ROUTES.assignments}?id=${encodeURIComponent(item.assignmentId)}`}
                                className={`block truncate text-xs font-bold text-[#182033] dark:text-white hover:text-[#086FB5] no-underline ${FOCUS}`}
                              >
                                {item.title}
                              </Link>
                              <p className="mb-0 truncate text-[11px] text-[#5F6B7E] dark:text-slate-400">
                                {[item.scheduleCode, item.courseTitle].filter(Boolean).join(' · ')}
                              </p>
                              {item.isGraded && item.feedback && (
                                <p className="mb-0 mt-1 line-clamp-1 text-[11px] italic text-[#5F6B7E] dark:text-slate-300">
                                  “{item.feedback}”
                                </p>
                              )}
                            </div>
                            <div className="shrink-0 text-right tabular-nums">
                              {item.isGraded && typeof item.score === 'number' ? (
                                <span
                                  data-grade-score={`${item.score}/${item.maxScore}`}
                                  className="inline-flex rounded-full bg-[#EAF2FF] dark:bg-[#132A47] px-2.5 py-0.5 text-xs font-bold text-[#086FB5] dark:text-[#8EC5FF]"
                                >
                                  {item.score}/{item.maxScore}
                                </span>
                              ) : (
                                <span
                                  data-grade-pending="true"
                                  className="inline-flex rounded-full bg-[#FFF0E7] dark:bg-[#F05A28]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#C2410C] dark:text-[#FF9C73]"
                                >
                                  Đã nộp · Chờ chấm
                                </span>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {releasedExamResults.length > 0 && (
                    <div className="space-y-2 border-t border-[#EDF2F7] dark:border-white/[0.08] pt-3">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-[#5F6B7E] dark:text-slate-400">
                        Kỳ thi &amp; Kiểm tra
                      </div>
                      <ul className="m-0 list-none divide-y divide-[#EDF2F7] dark:divide-white/[0.08] p-0">
                        {releasedExamResults.slice(0, 3).map((ex) => (
                          <li key={ex.key} className="flex items-center justify-between gap-3 py-2.5">
                            <div className="min-w-0">
                              <p className="mb-0 truncate text-xs font-bold text-[#182033] dark:text-white">
                                {ex.examTitle}
                              </p>
                              <span
                                className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  !ex.released
                                    ? 'tq-status-info'
                                    : ex.passed
                                    ? 'tq-status-ok'
                                    : 'tq-status-hot'
                                }`}
                              >
                                {ex.statusLabel}
                              </span>
                            </div>
                            <div className="shrink-0 text-right tabular-nums">
                              <div className="text-sm font-bold text-[#182033] dark:text-white">
                                {ex.released && typeof ex.score === 'number'
                                  ? `${ex.score}/${ex.totalPoints}`
                                  : 'Chờ chấm'}
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Hồ sơ năng lực & Luyện tập cá nhân */}
            <section aria-labelledby="student-competency-heading" className="tq-surface p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="student-competency-heading" className="tq-section-title mb-0">
                  Tiến bộ năng lực &amp; Luyện tập
                </h2>
                <div className="flex items-center gap-3 text-xs font-semibold">
                  <Link href={ROUTES.competency} className={`text-[#086FB5] dark:text-[#8EC5FF] hover:underline ${FOCUS}`}>
                    Năng lực →
                  </Link>
                  <Link
                    href={ROUTES.admin_analytics}
                    className={`text-[#086FB5] dark:text-[#8EC5FF] hover:underline ${FOCUS}`}
                  >
                    Phân tích →
                  </Link>
                </div>
              </div>

              {coreState === 'loading' ? (
                <SkeletonBlock rows={3} className="h-12" />
              ) : topicBars.length === 0 ? (
                <EmptyBlock
                  icon="analytics"
                  title="Chưa có dữ liệu đánh giá theo chủ đề"
                  hint="Hoàn thành bài kiểm tra hoặc phiên luyện tập cá nhân để hệ thống lập bản đồ mức độ thành thạo."
                  action={
                    <Link href={ROUTES.practice} className={BTN_PRIMARY}>
                      Bắt đầu luyện tập
                    </Link>
                  }
                />
              ) : (
                <div className="space-y-3.5">
                  {prePost && typeof prePost.deltaPercent === 'number' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#BCE6D9] dark:border-[#1E594A] bg-[#E9F7F3] dark:bg-[#0E2F27] px-3.5 py-2.5 text-xs">
                      <div className="space-y-0.5">
                        <div className="font-bold text-[#182033] dark:text-slate-100 tabular-nums">
                          Đầu vào {prePost.preAvgPercent}% → Đầu ra {prePost.postAvgPercent}%
                        </div>
                        {prePostRelativePct !== null && (
                          <div className="text-[11px] text-[#0E7A5F] dark:text-[#6EE7B7]">
                            {prePostRelativePct >= 0
                              ? `Tăng ${prePostRelativePct}% tương đối`
                              : `Giảm ${Math.abs(prePostRelativePct)}% tương đối`}
                          </div>
                        )}
                      </div>
                      <span
                        data-prepost-delta="points"
                        className="rounded-lg bg-white/80 dark:bg-black/25 px-2.5 py-1 text-xs font-bold text-[#0E7A5F] dark:text-[#6EE7B7] tabular-nums"
                      >
                        {prePost.deltaPercent >= 0 ? `+${prePost.deltaPercent}` : prePost.deltaPercent} điểm %
                      </span>
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {topicBars.slice(0, 5).map((t) => {
                      const barColor =
                        t.pct === null
                          ? '#94A3B8'
                          : t.pct >= 80
                          ? '#0E7A5F'
                          : t.pct >= 60
                          ? '#086FB5'
                          : '#F05A28'
                      const barWidth = t.pct === null ? 0 : t.pct === 0 ? 3 : Math.max(4, Math.min(100, t.pct))
                      return (
                        <div key={t.label} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="truncate font-semibold text-[#182033] dark:text-slate-100">
                              {t.label}
                            </span>
                            <span className="shrink-0 text-[11px] font-bold text-[#5F6B7E] dark:text-slate-300 tabular-nums">
                              {t.pct === null ? 'Chưa làm' : `${t.pct}%`}
                            </span>
                          </div>
                          <div
                            className="h-1.5 w-full overflow-hidden rounded-full bg-[#E9EFF6] dark:bg-white/10"
                            role="progressbar"
                            aria-label={`Mức thành thạo ${t.label}`}
                            aria-valuenow={t.pct ?? undefined}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuetext={t.pct === null ? 'Chưa làm' : `${t.pct}%`}
                          >
                            {t.pct !== null && (
                              <div
                                className="h-full rounded-full transition-[width] duration-300"
                                style={{ width: `${barWidth}%`, backgroundColor: barColor }}
                              />
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EDF2F7] dark:border-white/[0.08] pt-3">
                    <span className="text-[11px] text-[#5F6B7E] dark:text-slate-400">
                      {wrongPoolCount > 0
                        ? `Có ${fmtNumber(wrongPoolCount)} câu cần ôn củng cố.`
                        : 'Kết quả luyện tập độc lập với điểm chính thức.'}
                    </span>
                    <Link href={ROUTES.practice} className={BTN_SECONDARY}>
                      <DuotoneIcon name="school" size={15} />
                      {wrongPoolCount > 0 ? `Ôn ${wrongPoolCount} câu sai` : 'Luyện tập'}
                    </Link>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Cột phải: Lịch học sắp tới + Lịch tháng lọc thứ + Nhắc ôn tập + Bảng tin học vụ */}
        <aside aria-label="Lịch học sắp tới, nhắc ôn tập và bảng tin" className="min-w-0 space-y-5">
          {/* Lịch sắp tới của tôi */}
          <section aria-labelledby="student-upcoming-schedule-heading" className="tq-surface p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 id="student-upcoming-schedule-heading" className="tq-section-title mb-0">
                  Lịch học sắp tới
                </h2>
                <p className="mb-0 mt-0.5 text-[11.5px] text-[#5F6B7E] dark:text-slate-400">
                  {selectedWeekday !== null
                    ? `Đang lọc theo ${WEEKDAY_FULL_LABELS[selectedWeekday]}`
                    : 'Các buổi học chính thức gần nhất'}
                </p>
              </div>
              <Link
                href={ROUTES.schedule}
                className={`text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline ${FOCUS}`}
              >
                Lịch đầy đủ →
              </Link>
            </div>

            {coreState === 'loading' ? (
              <SkeletonBlock rows={2} className="h-16" />
            ) : filteredUpcomingSessions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#DCE6F2] dark:border-white/10 p-3.5 text-xs text-[#5F6B7E] dark:text-slate-400 space-y-2">
                <p className="mb-0">
                  {selectedWeekday !== null
                    ? `Không có buổi học nào vào ${WEEKDAY_FULL_LABELS[selectedWeekday]} trong 3 tuần tới.`
                    : 'Chưa có buổi học trực tuyến nào trong 3 tuần tới.'}
                </p>
                {selectedWeekday !== null && (
                  <button
                    type="button"
                    onClick={() => setSelectedWeekday(null)}
                    className="text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline"
                  >
                    Hiển thị tất cả các ngày
                  </button>
                )}
              </div>
            ) : (
              <ul className="m-0 list-none space-y-2.5 p-0">
                {filteredUpcomingSessions.slice(0, 4).map(({ session, timing }) => {
                  const meetOk = isValidHttpUrl(session.meetLink) && (timing.ongoing || timing.startingSoon)
                  const badge = getSessionBadgeInfo(session)
                  return (
                    <li
                      key={`${session.scheduleId}-${timing.date}-${timing.start}`}
                      className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#FAFBFD] dark:bg-white/[0.03] p-3 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                        <span className="font-bold text-[#086FB5] dark:text-[#8EC5FF] tabular-nums">
                          {getWeekdayViFromIso(timing.date)}, {formatDateVi(timing.date)} · {timing.start}
                          {timing.end ? `–${timing.end}` : ''}
                        </span>
                        {timing.ongoing ? (
                          <span className="rounded-full bg-[#E9F7F3] dark:bg-[#0E2F27] px-2 py-0.5 text-[10px] font-bold text-[#0E7A5F] dark:text-[#6EE7B7]">
                            Đang học
                          </span>
                        ) : badge.label ? (
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.badgeClass}`}>
                            {badge.label}
                          </span>
                        ) : null}
                      </div>
                      <div className="text-xs font-bold text-[#182033] dark:text-white break-words">
                        {cleanTitle(session.sessionTitle || session.title || session.courseTitle)}
                      </div>
                      <div className="text-[11px] text-[#5F6B7E] dark:text-slate-400 truncate">
                        {getSessionCode(session)} · {cleanTitle(session.courseTitle)}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {meetOk && (
                          <a
                            href={session.meetLink!.trim()}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={BTN_PRIMARY}
                          >
                            <DuotoneIcon name="videocam" size={14} />
                            Vào lớp
                          </a>
                        )}
                        <Link
                          href={`${ROUTES.attendance}?scheduleId=${encodeURIComponent(
                            session.scheduleId,
                          )}&date=${encodeURIComponent(timing.date)}`}
                          className="text-[11.5px] font-semibold text-[#5F6B7E] dark:text-slate-300 hover:text-[#086FB5] no-underline"
                        >
                          Xin vắng buổi này
                        </Link>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <MiniMonthCalendar
            scheduleDayStrings={scheduleDayStrings}
            accentColor="#086FB5"
            title="Lịch tháng học tập"
            selectedWeekday={selectedWeekday}
            onSelectWeekday={setSelectedWeekday}
          />

          {/* Nhắc lịch ôn tập cá nhân */}
          <section aria-labelledby="student-reminders-heading" className="tq-surface p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 id="student-reminders-heading" className="tq-section-title mb-0">
                  Nhắc lịch ôn tập
                </h2>
                {reminders.length > 0 && <span className="tq-badge">{fmtNumber(reminders.length)}</span>}
              </div>
              <Link
                href={ROUTES.practice}
                className={`text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline ${FOCUS}`}
              >
                Thiết lập
              </Link>
            </div>

            {reminders.length === 0 ? (
              <p className="mb-0 rounded-xl border border-dashed border-[#DCE6F2] dark:border-white/10 p-3 text-xs text-[#5F6B7E] dark:text-slate-400">
                Chưa có lịch nhắc ôn tập đang bật. Bạn có thể đặt lịch tự ôn trong mục Luyện tập cá nhân.
              </p>
            ) : (
              <ul className="m-0 list-none space-y-2 p-0">
                {reminders.slice(0, 4).map((rem) => (
                  <li
                    key={rem.id}
                    className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#FAFBFD] dark:bg-white/[0.03] p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-[#182033] dark:text-white">
                        {cleanTitle(rem.title)}
                      </span>
                      {rem.frequency && <span className="tq-badge shrink-0">{rem.frequency}</span>}
                    </div>
                    {(rem.remindAt || rem.scheduledAt) && (
                      <div className="text-[11px] text-[#5F6B7E] dark:text-slate-400 tabular-nums">
                        {formatDateTimeVi((rem.remindAt || rem.scheduledAt) as string)}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Bảng tin học vụ */}
          <section aria-labelledby="student-notice-heading" className="tq-surface p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 id="student-notice-heading" className="tq-section-title mb-0">
                Bảng tin học vụ
              </h2>
              <Link
                href={ROUTES.notifications}
                className={`text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline ${FOCUS}`}
              >
                Tất cả
              </Link>
            </div>
            {notifications.length === 0 ? (
              <p className="mb-0 rounded-xl border border-dashed border-[#DCE6F2] dark:border-white/10 p-3 text-xs text-[#5F6B7E] dark:text-slate-400">
                Hiện chưa có thông báo học vụ mới.
              </p>
            ) : (
              <div className="divide-y divide-[#EDF2F7] dark:divide-white/[0.08]">
                {notifications.slice(0, 3).map((n) => (
                  <div key={n.id} className="py-2.5 space-y-1">
                    <h3 className="mb-0 text-xs font-bold text-[#182033] dark:text-white">{cleanTitle(n.title)}</h3>
                    <p className="mb-0 line-clamp-2 text-[11.5px] text-[#5F6B7E] dark:text-slate-400">{n.content}</p>
                    <div className="text-[10.5px] text-[#7A899D] dark:text-slate-500 tabular-nums">
                      {formatDateVi(String(n.createdAt || '').slice(0, 10))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>

      {/* Hộp thoại Báo lịch không phù hợp (W63-04: học viên không tự đổi ca học) */}
      {conflictTarget && (
        <ScheduleConflictDialog
          placement={conflictTarget}
          onClose={() => setConflictTarget(null)}
          onSubmitted={(updatedExisting) => {
            setConflictTarget(null)
            setConflictNotice(
              updatedExisting
                ? 'Đã cập nhật bổ sung vào yêu cầu báo trùng lịch đang mở.'
                : 'Đã gửi yêu cầu tới bộ phận học vụ. Lịch lớp hiện tại vẫn giữ nguyên trong khi chờ xử lý.',
            )
            invalidateAllScheduleCaches()
            void loadStudentWorkspace()
          }}
        />
      )}
    </div>
  )
}
