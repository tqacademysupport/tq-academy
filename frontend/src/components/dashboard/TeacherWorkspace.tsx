'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ROUTES } from '@/lib/constants'
import { apiFetch } from '@/components/schedule/types'
import DuotoneIcon from '@/components/ui/DuotoneIcon'
import { EmptyBlock, ErrorBlock, SkeletonBlock, inputCls } from '@/components/ui/StateBlocks'
import MiniMonthCalendar, { WEEKDAY_FULL_LABELS, parseActiveWeekdays } from './shared/MiniMonthCalendar'
import {
  fmtNumber,
  type AdminScheduleCapacityItem,
  type CompetencyOverviewResponse,
  type GradingQueueResponse,
  type LoadState,
} from './admin/types'

interface TeacherScheduleItem extends AdminScheduleCapacityItem {
  meetLink?: string | null
}

interface TeacherExamItem {
  id: string
  title: string
  status?: string
  durationMinutes?: number
  questionCount?: number
  _count?: { questions?: number; attempts?: number }
  course?: { id: string; title: string }
}

interface TeacherLessonItem {
  id: string
  title: string
  chapterTitle: string
  courseId: string
  courseTitle: string
  status?: string
  durationMinutes?: number | null
}

interface QuestionBankSummary {
  totalQuestions: number
  topics: Array<{ name: string; count: number | null }>
  categoriesCount: number
}

type TeacherWorkbenchTab = 'grading' | 'classes' | 'lessons' | 'exams'

interface Props {
  user: any
  teachingState: LoadState
  teaching: {
    todayClassesCount?: number
    pendingGradingCount?: number
    unresolvedQuestionsCount?: number
  } | null
  onRetrySummary: () => void
  instructorCourses: any[]
  todaySchedules: Array<{ course: any; schedule: any }>
  notifications: any[]
}

const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#086FB5] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0B111A]'

const isValidMeetUrl = (url?: string | null): url is string =>
  typeof url === 'string' && /^https?:\/\//i.test(url.trim())

function formatTodayVn() {
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date())
}

function defaultDueAtLocal() {
  const d = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T23:59`
}

function getLevelColor(pct: number | null) {
  if (pct === null) return { bar: '#94A3B8', text: 'text-[#5F6B7E] dark:text-slate-400' }
  if (pct >= 80) return { bar: '#0E7A5F', text: 'text-[#0E7A5F] dark:text-[#6EE7B7]' }
  if (pct >= 60) return { bar: '#086FB5', text: 'text-[#086FB5] dark:text-[#8EC5FF]' }
  return { bar: '#F05A28', text: 'text-[#C2410C] dark:text-[#FF9C73]' }
}

function QuickAssignDialog({
  schedules,
  initialScheduleId,
  onClose,
  onCreated,
}: {
  schedules: TeacherScheduleItem[]
  initialScheduleId: string
  onClose: () => void
  onCreated: (title: string) => void
}) {
  const [scheduleId, setScheduleId] = useState(initialScheduleId || schedules[0]?.id || '')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [dueAt, setDueAt] = useState(defaultDueAtLocal)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault()
    if (!scheduleId) {
      setError('Vui lòng chọn lớp cần giao bài.')
      return
    }
    if (!title.trim()) {
      setError('Vui lòng nhập tiêu đề bài tập.')
      return
    }
    if (!dueAt) {
      setError('Vui lòng chọn hạn nộp bài.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('tq_token') : null
      const res = await fetch(`/api/admin/schedules/${encodeURIComponent(scheduleId)}/assignments`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          dueAt: new Date(dueAt).toISOString(),
          allowLate: true,
          isPublished: true,
          maxScore: 10,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(body?.error || body?.message || `Không thể giao bài (HTTP ${res.status}).`)
      }
      onCreated(title.trim())
      onClose()
    } catch (e: any) {
      setError(e?.message || 'Không thể giao bài lúc này.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="teacher-quick-assign-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-[#E4EAF2] dark:border-white/12 bg-white dark:bg-[#111A27] p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="teacher-quick-assign-title" className="mb-0 text-base font-bold text-[#182033] dark:text-white">
              Giao bài tập nhanh
            </h2>
            <p className="mb-0 mt-0.5 text-xs text-[#5F6B7E] dark:text-slate-400">
              Công bố ngay cho lớp học · thang điểm 10 · cho phép nộp muộn.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại giao bài"
            className={`grid size-9 min-h-[36px] shrink-0 place-items-center rounded-xl border border-[#E4EAF2] dark:border-white/12 text-[#5F6B7E] dark:text-slate-300 hover:text-[#182033] dark:hover:text-white ${FOCUS}`}
          >
            <DuotoneIcon name="close" size={18} />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <label className="block text-xs font-semibold text-[#182033] dark:text-slate-200">
            Lớp học áp dụng
            <select
              value={scheduleId}
              onChange={(e) => setScheduleId(e.target.value)}
              className={`${inputCls} mt-1`}
            >
              {schedules.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.code ? `[${sc.code}] ` : ''}
                  {sc.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-semibold text-[#182033] dark:text-slate-200">
            Tiêu đề bài tập
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Bài tập thực hành tuần này"
              className={`${inputCls} mt-1`}
            />
          </label>

          <label className="block text-xs font-semibold text-[#182033] dark:text-slate-200">
            Hướng dẫn / Yêu cầu
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Mô tả yêu cầu nộp bài hoặc tiêu chí chấm..."
              className={`${inputCls} mt-1`}
            />
          </label>

          <label className="block text-xs font-semibold text-[#182033] dark:text-slate-200">
            Hạn nộp
            <input
              type="datetime-local"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              className={`${inputCls} mt-1`}
            />
          </label>

          {error && (
            <p role="alert" className="mb-0 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className={`inline-flex h-9 min-h-[36px] items-center rounded-xl border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-3.5 text-xs font-semibold text-[#182033] dark:text-slate-200 ${FOCUS}`}
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy}
              className={`inline-flex h-9 min-h-[36px] items-center gap-1.5 rounded-xl bg-[#086FB5] px-4 text-xs font-semibold text-white hover:bg-[#065A94] disabled:opacity-60 ${FOCUS}`}
            >
              <DuotoneIcon name="assignment" size={16} />
              {busy ? 'Đang giao bài…' : 'Giao bài ngay'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function TeacherWorkspace({
  user,
  teachingState,
  teaching,
  onRetrySummary,
  instructorCourses,
  todaySchedules,
  notifications,
}: Props) {
  const [todayLabel, setTodayLabel] = useState('')
  const [activeTab, setActiveTab] = useState<TeacherWorkbenchTab>('grading')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedWeekday, setSelectedWeekday] = useState<number | null>(null)
  const [dataState, setDataState] = useState<LoadState>('loading')
  const [gradingQueue, setGradingQueue] = useState<GradingQueueResponse | null>(null)
  const [exams, setExams] = useState<TeacherExamItem[]>([])
  const [schedules, setSchedules] = useState<TeacherScheduleItem[]>([])
  const [competency, setCompetency] = useState<CompetencyOverviewResponse | null>(null)
  const [lessons, setLessons] = useState<TeacherLessonItem[]>([])
  const [questionBank, setQuestionBank] = useState<QuestionBankSummary | null>(null)
  const [assignModalScheduleId, setAssignModalScheduleId] = useState<string | null>(null)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  useEffect(() => {
    setTodayLabel(formatTodayVn())
  }, [])

  const instructorCourseIdsKey = useMemo(
    () => instructorCourses.map((c) => c.id).filter(Boolean).slice(0, 5).join(','),
    [instructorCourses]
  )

  const loadWorkspaceData = useCallback(async () => {
    setDataState('loading')
    try {
      const [gRes, eRes, sRes, cRes, qbTaxRes, qbListRes] = await Promise.all([
        apiFetch<GradingQueueResponse>('/api/admin/grading-queue').catch(() => null),
        apiFetch<TeacherExamItem[] | { exams?: TeacherExamItem[] }>('/api/admin/exams').catch(() => null),
        apiFetch<TeacherScheduleItem[] | { schedules?: TeacherScheduleItem[] }>('/api/admin/schedules').catch(
          () => null
        ),
        apiFetch<CompetencyOverviewResponse>('/api/admin/competency/overview').catch(() => null),
        apiFetch<any>('/api/admin/question-bank/taxonomy').catch(() => null),
        apiFetch<any>('/api/admin/question-bank?page=1&limit=1').catch(() => null),
      ])

      if (!gRes && !eRes && !sRes && !cRes) {
        setDataState('error')
        return
      }

      setGradingQueue(gRes)
      const examList = Array.isArray(eRes) ? eRes : Array.isArray(eRes?.exams) ? eRes.exams : []
      setExams(examList)
      const schedList = Array.isArray(sRes) ? sRes : Array.isArray(sRes?.schedules) ? sRes.schedules : []
      setSchedules(schedList)
      setCompetency(cRes)

      const rawTopics = Array.isArray(qbTaxRes?.topics) ? qbTaxRes.topics : []
      const normalizedTopics = rawTopics
        .map((t: any) =>
          typeof t === 'string'
            ? { name: t, count: null }
            : { name: String(t?.name ?? t?.topic ?? ''), count: typeof t?.count === 'number' ? t.count : null }
        )
        .filter((t: { name: string }) => Boolean(t.name))
      const totalFromList =
        typeof qbListRes?.total === 'number'
          ? qbListRes.total
          : Array.isArray(qbListRes?.questions)
          ? qbListRes.questions.length
          : Array.isArray(qbListRes)
          ? qbListRes.length
          : 0
      setQuestionBank({
        totalQuestions: totalFromList,
        topics: normalizedTopics,
        categoriesCount: Array.isArray(qbTaxRes?.categories) ? qbTaxRes.categories.length : 0,
      })

      setDataState('ok')

      const openTasks =
        (gRes?.summary?.pendingManualCount ?? 0) +
        (gRes?.summary?.openAppealsCount ?? 0) +
        (gRes?.summary?.pendingAssignmentCount ?? 0)
      if (openTasks === 0 && schedList.length > 0) {
        setActiveTab((prev) => (prev === 'grading' ? 'classes' : prev))
      }
    } catch {
      setDataState('error')
    }
  }, [])

  useEffect(() => {
    void loadWorkspaceData()
  }, [loadWorkspaceData])

  // Tải danh sách bài giảng thật (có lessonId) từ các khóa giảng viên phụ trách để mở thẳng Lesson Builder.
  useEffect(() => {
    const targetCourses = instructorCourses.filter((c) => c?.id).slice(0, 5)
    if (targetCourses.length === 0) {
      setLessons([])
      return
    }
    let active = true
    Promise.all(
      targetCourses.map(async (course) => {
        const res = await apiFetch<any>(`/api/courses/${encodeURIComponent(course.id)}/curriculum`).catch(() => null)
        if (!res) return [] as TeacherLessonItem[]
        const items: TeacherLessonItem[] = []
        const chapters = Array.isArray(res.chapters) ? res.chapters : []
        for (const ch of chapters) {
          const chLessons = Array.isArray(ch.lessons) ? ch.lessons : []
          for (const l of chLessons) {
            if (!l?.id) continue
            items.push({
              id: l.id,
              title: l.title || 'Bài giảng',
              chapterTitle: ch.title || 'Chương học',
              courseId: course.id,
              courseTitle: course.title || 'Khóa học',
              status: l.status,
              durationMinutes: l.durationMinutes ?? null,
            })
          }
        }
        const ungrouped = Array.isArray(res.ungroupedLessons) ? res.ungroupedLessons : []
        for (const l of ungrouped) {
          if (!l?.id) continue
          items.push({
            id: l.id,
            title: l.title || 'Bài giảng',
            chapterTitle: 'Bài giảng chung',
            courseId: course.id,
            courseTitle: course.title || 'Khóa học',
            status: l.status,
            durationMinutes: l.durationMinutes ?? null,
          })
        }
        return items
      })
    ).then((nested) => {
      if (!active) return
      setLessons(nested.flat())
    })
    return () => {
      active = false
    }
  }, [instructorCourseIdsKey, instructorCourses])

  const openAppeals = useMemo(
    () => (gradingQueue?.appeals || []).filter((a) => a.status === 'PENDING'),
    [gradingQueue]
  )
  const examQueue = gradingQueue?.examQueue || []
  const assignmentQueue = gradingQueue?.assignmentQueue || []
  const totalGradingBacklog =
    (gradingQueue?.summary?.pendingManualCount ?? examQueue.length) +
    (gradingQueue?.summary?.openAppealsCount ?? openAppeals.length) +
    (gradingQueue?.summary?.pendingAssignmentCount ?? assignmentQueue.length)

  const primarySchedule = todaySchedules[0]?.schedule || schedules[0] || null
  const primaryCockpitHref = primarySchedule?.id
    ? `/dashboard/instructor/cockpit/${encodeURIComponent(primarySchedule.id)}`
    : ROUTES.instructor_schedule

  const atRiskStudents = competency?.atRiskStudents || []
  const prePost = competency?.prePostComparison
  const prePostDeltaPoints =
    prePost && typeof prePost.preAvgPercent === 'number' && typeof prePost.postAvgPercent === 'number'
      ? Math.round((prePost.postAvgPercent - prePost.preAvgPercent) * 10) / 10
      : null
  const prePostRelativePct =
    prePost &&
    typeof prePost.preAvgPercent === 'number' &&
    typeof prePost.postAvgPercent === 'number' &&
    prePost.preAvgPercent > 0
      ? Math.round(((prePost.postAvgPercent - prePost.preAvgPercent) / prePost.preAvgPercent) * 100)
      : null

  const topicBars = useMemo(() => {
    const raw = competency?.competencyProfile || []
    const map = new Map<string, { label: string; attempts: number; correct: number }>()
    for (const item of raw) {
      const k = item.topic || item.label
      const cur = map.get(k) || { label: k, attempts: 0, correct: 0 }
      cur.attempts += item.attemptCount || 0
      cur.correct += item.correctCount || 0
      map.set(k, cur)
    }
    return [...map.values()].map((t) => ({
      label: t.label,
      attempts: t.attempts,
      pct: t.attempts > 0 ? Math.round((t.correct / t.attempts) * 100) : null,
    }))
  }, [competency])

  const scheduleDayStrings = useMemo(() => {
    const fromApi = schedules.map((s) => s.days || '')
    const fromCourses = instructorCourses.flatMap((c) => (c.schedules || []).map((s: any) => s.days || ''))
    return [...fromApi, ...fromCourses].filter(Boolean)
  }, [schedules, instructorCourses])

  const normalizedQuery = searchQuery.trim().toLowerCase()

  const filteredAppeals = useMemo(() => {
    if (!normalizedQuery) return openAppeals
    return openAppeals.filter((a) =>
      `${a.user?.name || ''} ${a.user?.studentCode || ''} ${a.exam?.title || ''} ${a.reason || ''}`
        .toLowerCase()
        .includes(normalizedQuery)
    )
  }, [openAppeals, normalizedQuery])

  const filteredExamQueue = useMemo(() => {
    if (!normalizedQuery) return examQueue
    return examQueue.filter((i) =>
      `${i.studentName || ''} ${i.studentCode || ''} ${i.examTitle || ''} ${i.courseTitle || ''}`
        .toLowerCase()
        .includes(normalizedQuery)
    )
  }, [examQueue, normalizedQuery])

  const filteredAssignmentQueue = useMemo(() => {
    if (!normalizedQuery) return assignmentQueue
    return assignmentQueue.filter((i: any) =>
      `${i.user?.name || i.studentName || ''} ${i.user?.studentCode || ''} ${i.assignment?.title || i.assignmentTitle || ''} ${i.courseTitle || ''}`
        .toLowerCase()
        .includes(normalizedQuery)
    )
  }, [assignmentQueue, normalizedQuery])

  const filteredSchedules = useMemo(() => {
    return schedules.filter((sc) => {
      if (selectedWeekday !== null) {
        const daysSet = parseActiveWeekdays([sc.days || ''])
        if (!daysSet.has(selectedWeekday)) return false
      }
      if (!normalizedQuery) return true
      return `${sc.code || ''} ${sc.name || ''} ${sc.days || ''} ${sc.time || ''} ${sc.course?.title || ''}`
        .toLowerCase()
        .includes(normalizedQuery)
    })
  }, [schedules, selectedWeekday, normalizedQuery])

  const filteredLessons = useMemo(() => {
    if (!normalizedQuery) return lessons
    return lessons.filter((l) =>
      `${l.title} ${l.chapterTitle} ${l.courseTitle}`.toLowerCase().includes(normalizedQuery)
    )
  }, [lessons, normalizedQuery])

  const filteredExams = useMemo(() => {
    if (!normalizedQuery) return exams
    return exams.filter((ex) =>
      `${ex.title} ${ex.course?.title || ''} ${ex.status || ''}`.toLowerCase().includes(normalizedQuery)
    )
  }, [exams, normalizedQuery])

  const kpis: Array<{
    id: string
    label: string
    value: number | null
    icon: string
    subline: string
    hot: boolean
    tab?: TeacherWorkbenchTab
    href?: string
  }> = [
    {
      id: 'today',
      label: 'Ca dạy hôm nay',
      value: teachingState === 'ok' ? (teaching?.todayClassesCount ?? todaySchedules.length) : null,
      icon: 'event_note',
      subline: `${fmtNumber(schedules.length)} lớp đang phụ trách`,
      hot: false,
      tab: 'classes',
    },
    {
      id: 'grading',
      label: 'Chấm điểm & Phúc khảo',
      value: dataState === 'ok' ? totalGradingBacklog : teaching?.pendingGradingCount ?? null,
      icon: 'pending_actions',
      subline: `Phúc khảo: ${fmtNumber(openAppeals.length)} · Tự luận: ${fmtNumber(examQueue.length)} · Bài tập: ${fmtNumber(assignmentQueue.length)}`,
      hot: totalGradingBacklog > 0,
      tab: 'grading',
    },
    {
      id: 'questions',
      label: 'Hỏi đáp học viên',
      value: teachingState === 'ok' ? (teaching?.unresolvedQuestionsCount ?? 0) : null,
      icon: 'forum',
      subline: 'Câu hỏi học thuật chưa phản hồi',
      hot: (teaching?.unresolvedQuestionsCount ?? 0) > 0,
      href: ROUTES.questions,
    },
    {
      id: 'atRisk',
      label: 'Cần hỗ trợ học tập',
      value: dataState === 'ok' ? atRiskStudents.length : null,
      icon: 'analytics',
      subline: `${fmtNumber(exams.length)} đề thi · ${fmtNumber(questionBank?.totalQuestions ?? 0)} câu hỏi`,
      hot: atRiskStudents.length > 0,
      href: ROUTES.competency,
    },
  ]

  const workbenchTabs: Array<{ id: TeacherWorkbenchTab; label: string; icon: string; count: number }> = [
    { id: 'grading', label: 'Chấm bài', icon: 'grading', count: totalGradingBacklog },
    { id: 'classes', label: 'Lớp & Lịch', icon: 'event_note', count: schedules.length },
    { id: 'lessons', label: 'Giáo án', icon: 'menu_book', count: lessons.length },
    { id: 'exams', label: 'Đề & Câu hỏi', icon: 'quiz', count: exams.length },
  ]

  const handleSelectWeekday = (dow: number | null) => {
    setSelectedWeekday(dow)
    if (dow !== null) {
      setActiveTab('classes')
    }
  }

  return (
    <div className="space-y-5">
      {/* Executive Teaching Header Strip — chung DS Admin 829e285, 100% tiếng Việt */}
      <header className="flex flex-col justify-between gap-3.5 lg:flex-row lg:items-end">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="tq-status-ok inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold">
              <span className="size-1.5 rounded-full bg-[#0E7A5F] dark:bg-[#6EE7B7]" aria-hidden="true" />
              Cổng Giảng viên · Không gian giảng dạy
            </span>
            {todayLabel && (
              <span className="text-xs font-medium capitalize text-[#5F6B7E] dark:text-slate-400 tabular-nums">
                {todayLabel}
              </span>
            )}
          </div>
          <h1 className="academy-page-title mb-0 text-[#182033] dark:text-white">
            Xin chào, {user?.name || 'Giảng viên'}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5F6B7E] dark:text-slate-400 tabular-nums">
            <span>
              <strong className="font-semibold text-[#182033] dark:text-slate-100">{fmtNumber(instructorCourses.length)}</strong> khóa phụ trách
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-semibold text-[#182033] dark:text-slate-100">{fmtNumber(schedules.length)}</strong> lớp học
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-semibold text-[#182033] dark:text-slate-100">{fmtNumber(lessons.length)}</strong> bài giảng
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-semibold text-[#182033] dark:text-slate-100">{fmtNumber(exams.length)}</strong> đề thi
            </span>
          </div>
        </div>

        <div className="flex flex-wrap shrink-0 items-center gap-2">
          <Link
            href={primaryCockpitHref}
            data-teacher-cta="cockpit"
            className={`inline-flex h-9 min-h-[36px] items-center gap-1.5 rounded-xl bg-[#0E7A5F] px-3.5 text-xs font-semibold !text-white no-underline hover:bg-[#0B634D] active:scale-[0.98] transition-[background-color,transform] duration-150 ${FOCUS}`}
          >
            <DuotoneIcon name="cast_for_education" size={16} />
            Buồng lái &amp; Điểm danh
          </Link>
          <button
            type="button"
            disabled={schedules.length === 0}
            onClick={() => setAssignModalScheduleId(primarySchedule?.id || schedules[0]?.id || null)}
            data-teacher-cta="quick-assign"
            className={`inline-flex h-9 min-h-[36px] items-center gap-1.5 rounded-xl bg-[#086FB5] px-3.5 text-xs font-semibold !text-white hover:bg-[#065A94] disabled:opacity-50 active:scale-[0.98] transition-[background-color,transform] duration-150 ${FOCUS}`}
          >
            <DuotoneIcon name="assignment" size={16} />
            Giao bài nhanh
          </button>
          <Link
            href={`${ROUTES.instructor_exams}?tab=exams&action=new`}
            data-teacher-cta="create-exam"
            className={`inline-flex h-9 min-h-[36px] items-center gap-1.5 rounded-xl border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-3.5 text-xs font-semibold text-[#182033] dark:text-slate-100 no-underline hover:border-[#086FB5]/45 hover:text-[#086FB5] active:scale-[0.98] transition-[color,border-color,transform] duration-150 ${FOCUS}`}
          >
            <DuotoneIcon name="quiz" size={16} />
            Tạo đề thi
          </Link>
        </div>
      </header>

      {toastMsg && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#BCE6D9] dark:border-[#1E594A] bg-[#E9F7F3] dark:bg-[#0E2F27] px-4 py-2.5 text-xs font-semibold text-[#0E7A5F] dark:text-[#6EE7B7]"
        >
          <span>{toastMsg}</span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-xs font-bold underline"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Row 1: Priority Teaching KPI Strip — AdminKpiStrip unwrapped pattern, zero truncation */}
      <section aria-label="Chỉ số giảng dạy ưu tiên" className="space-y-2.5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((card) => {
            const isSelected = Boolean(card.tab && activeTab === card.tab)
            const inner = (
              <div className="flex h-full flex-col justify-between gap-2.5">
                <div className="flex items-start justify-between gap-2">
                  <span
                    data-kpi-label={card.id}
                    className="min-w-0 flex-1 whitespace-normal break-words text-[13px] font-semibold leading-snug text-[#475569] dark:text-slate-300"
                  >
                    {card.label}
                  </span>
                  <DuotoneIcon
                    name={card.icon}
                    size={18}
                    active={card.hot || isSelected}
                    className={
                      card.hot
                        ? 'shrink-0 text-[#F05A28] dark:text-[#FF9C73]'
                        : 'shrink-0 text-[#0E7A5F] dark:text-[#6EE7B7]'
                    }
                  />
                </div>

                <div className="flex items-baseline gap-2">
                  <span
                    className={`text-[28px] font-bold leading-none tracking-tight tabular-nums ${
                      card.hot ? 'text-[#C2410C] dark:text-[#FF8A5C]' : 'text-[#182033] dark:text-white'
                    }`}
                  >
                    {card.value === null ? '—' : fmtNumber(card.value)}
                  </span>
                  {card.hot && (
                    <span className="rounded-md bg-[#FFF0E7] dark:bg-[#F05A28]/20 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#C2410C] dark:text-[#FF9C73]">
                      Cần xử lý
                    </span>
                  )}
                </div>

                <p className="mb-0 truncate text-[11.5px] text-[#64748B] dark:text-slate-400">
                  {card.subline}
                </p>
              </div>
            )

            const cls = `group block min-w-0 rounded-2xl border p-4 text-left no-underline transition-[border-color,background-color] duration-150 ${FOCUS} ${
              card.hot
                ? 'border-[#F05A28]/40 bg-white dark:bg-[#111A27] hover:border-[#F05A28]'
                : isSelected
                ? 'border-[#0E7A5F]/50 bg-white dark:bg-[#111A27]'
                : 'border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#111A27] hover:border-[#0E7A5F]/45'
            }`

            if (card.tab) {
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setActiveTab(card.tab!)}
                  className={cls}
                >
                  {inner}
                </button>
              )
            }

            return (
              <Link key={card.id} href={card.href || ROUTES.dashboard} className={cls}>
                {inner}
              </Link>
            )
          })}
        </div>

        {teachingState === 'error' && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2 text-xs text-rose-800 dark:text-rose-200">
            <span>Chưa tải được thống kê giảng dạy — hiển thị “—” thay vì số giả.</span>
            <button
              type="button"
              onClick={onRetrySummary}
              className="font-bold text-[#086FB5] dark:text-[#8EC5FF] hover:underline"
            >
              Thử lại
            </button>
          </div>
        )}
      </section>

      {/* Row 2: 2-Zone Teaching Workspace (Left Main | Right Calendar & At-Risk Rail) */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.85fr)_minmax(310px,1fr)]">
        <div className="min-w-0 space-y-5">
          {/* Zone A: Trung tâm thao tác Giảng viên hợp nhất (4 tab chuyển nhanh không reload) */}
          <section aria-labelledby="teacher-workbench-title" className="tq-surface overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-[#E4EAF2] dark:border-white/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 id="teacher-workbench-title" className="mb-0 text-[15px] font-bold tracking-tight text-[#182033] dark:text-white">
                  Trung tâm thao tác giảng dạy
                </h2>
                <p className="mb-0 mt-0.5 text-xs text-[#5F6B7E] dark:text-slate-400">
                  Xử lý chấm bài, mở buồng lái lớp học, soạn giáo án và quản trị ngân hàng đề thi tại một màn hình.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="relative min-w-0 flex-1 sm:w-52">
                  <DuotoneIcon
                    name="search"
                    size={15}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#7A899D]"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Lọc lớp, bài giảng, đề thi..."
                    aria-label="Lọc nhanh trong không gian giảng dạy"
                    className={`h-9 min-h-[36px] w-full rounded-xl border border-[#E4EAF2] dark:border-white/12 bg-[#F8FAFD] dark:bg-white/[0.04] pl-8 pr-3 text-xs text-[#182033] dark:text-slate-100 placeholder:text-[#7A899D] ${FOCUS}`}
                  />
                </div>
                <button
                  type="button"
                  onClick={loadWorkspaceData}
                  aria-label="Làm mới dữ liệu giảng dạy"
                  data-teacher-cta="refresh"
                  className={`grid size-9 min-h-[36px] shrink-0 place-items-center rounded-xl border border-[#E4EAF2] dark:border-white/12 bg-white dark:bg-[#172130] text-[#5F6B7E] dark:text-slate-300 hover:border-[#0E7A5F]/45 hover:text-[#0E7A5F] transition-colors ${FOCUS}`}
                >
                  <DuotoneIcon name="refresh" size={16} />
                </button>
              </div>
            </div>

            <div
              role="tablist"
              aria-label="Phân khu thao tác giảng viên"
              className="flex gap-1 overflow-x-auto border-b border-[#E4EAF2] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/[0.02] px-4 py-2 hide-scrollbar"
            >
              {workbenchTabs.map((t) => {
                const isActive = activeTab === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(t.id)}
                    className={`inline-flex h-9 min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors ${FOCUS} ${
                      isActive
                        ? 'bg-[#0E7A5F] text-white'
                        : 'bg-white dark:bg-[#172130] text-[#475569] dark:text-slate-300 border border-[#E4EAF2] dark:border-white/10 hover:border-[#0E7A5F]/40'
                    }`}
                  >
                    <DuotoneIcon name={t.icon} size={15} />
                    <span>{t.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-bold leading-none tabular-nums ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : t.id === 'grading' && t.count > 0
                          ? 'bg-[#FFF0E7] text-[#C2410C] dark:bg-[#F05A28]/20 dark:text-[#FF9C73]'
                          : 'bg-[#EEF3F9] text-[#5F6B7E] dark:bg-white/10 dark:text-slate-300'
                      }`}
                    >
                      {fmtNumber(t.count)}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="p-5">
              {dataState === 'loading' ? (
                <SkeletonBlock rows={3} className="h-14" />
              ) : dataState === 'error' ? (
                <ErrorBlock message="Chưa tải được dữ liệu không gian giảng dạy." onRetry={loadWorkspaceData} />
              ) : activeTab === 'grading' ? (
                /* TAB 1: Chấm điểm & Phúc khảo (gồm đủ Phúc khảo + Tự luận + Bài tập assignmentQueue) */
                filteredAppeals.length === 0 && filteredExamQueue.length === 0 && filteredAssignmentQueue.length === 0 ? (
                  <EmptyBlock
                    icon="task_alt"
                    title={normalizedQuery ? 'Không tìm thấy mục chấm phù hợp bộ lọc' : 'Hàng chờ chấm điểm & phúc khảo đã sạch'}
                    hint="Mọi bài thi tự luận, bài tập và yêu cầu phúc khảo trong các lớp bạn phụ trách đều đã được xử lý."
                    action={
                      <Link
                        href={ROUTES.instructor_grading}
                        data-teacher-cta="open-gradebook"
                        className={`inline-flex h-9 min-h-[36px] items-center gap-1.5 rounded-xl border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-3.5 text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF] no-underline ${FOCUS}`}
                      >
                        Mở sổ điểm &amp; Rubric
                        <DuotoneIcon name="arrow_forward" size={14} />
                      </Link>
                    }
                  />
                ) : (
                  <div className="space-y-3">
                    {filteredAppeals.map((appeal) => (
                      <div
                        key={appeal.id}
                        className="flex flex-col gap-3 rounded-xl border border-[#F05A28]/30 bg-[#FFF8F4] dark:border-[#F05A28]/35 dark:bg-[#F05A28]/[0.08] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="tq-status-hot rounded-full px-2 py-0.5 text-[10.5px] font-bold">
                              Phúc khảo chờ duyệt
                            </span>
                            <span className="text-xs font-bold text-[#182033] dark:text-white">
                              {appeal.user?.name || 'Học viên'}
                            </span>
                            {appeal.user?.studentCode && (
                              <span className="rounded-md border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-[#182033] dark:text-slate-200 tabular-nums">
                                {appeal.user.studentCode}
                              </span>
                            )}
                          </div>
                          <p className="mb-0 truncate text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF]">
                            {appeal.exam?.title || 'Đề thi'}
                          </p>
                          <p className="mb-0 line-clamp-2 text-xs text-[#5F6B7E] dark:text-slate-300">
                            “{appeal.reason}”
                          </p>
                        </div>
                        <Link
                          href={ROUTES.competency}
                          data-teacher-cta="resolve-appeal"
                          className={`inline-flex h-9 min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#086FB5] px-4 text-xs font-semibold !text-white no-underline hover:bg-[#065A94] transition-colors ${FOCUS}`}
                        >
                          Xử lý phúc khảo
                          <DuotoneIcon name="arrow_forward" size={14} />
                        </Link>
                      </div>
                    ))}

                    {filteredExamQueue.slice(0, 5).map((item) => (
                      <div
                        key={item.id || item.attemptId}
                        className="flex flex-col gap-2.5 rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#FAFBFD] dark:bg-white/[0.03] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <span className="tq-status-info rounded-full px-2 py-0.5 text-[10.5px] font-bold">
                            Chờ chấm bài thi tự luận
                          </span>
                          <p className="mb-0 pt-1 truncate text-xs font-bold text-[#182033] dark:text-white">
                            {item.studentName || 'Học viên'} · {item.examTitle || 'Bài thi'}
                          </p>
                        </div>
                        <Link
                          href={`${ROUTES.instructor_exams}?tab=grading`}
                          data-teacher-cta="grade-exam"
                          className={`inline-flex h-9 min-h-[36px] shrink-0 items-center justify-center rounded-xl bg-[#086FB5] px-3.5 text-xs font-semibold !text-white no-underline hover:bg-[#065A94] ${FOCUS}`}
                        >
                          Chấm bài thi
                        </Link>
                      </div>
                    ))}

                    {filteredAssignmentQueue.slice(0, 5).map((item: any) => {
                      const stuName = item.user?.name || item.studentName || 'Học viên'
                      const stuCode = item.user?.studentCode || item.studentCode || null
                      const title = item.assignment?.title || item.assignmentTitle || 'Bài tập lớp'
                      const hasDraftScore = item.isDraftGrade && item.score !== null && item.score !== undefined
                      return (
                        <div
                          key={item.id}
                          data-assignment-queue-row="true"
                          className="flex flex-col gap-2.5 rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#FAFBFD] dark:bg-white/[0.03] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="tq-status-ok rounded-full px-2 py-0.5 text-[10.5px] font-bold">
                                {hasDraftScore ? `Bản nháp · ${item.score}/${item.maxScore ?? 10}` : 'Bài tập chờ chấm'}
                              </span>
                              <span className="text-xs font-bold text-[#182033] dark:text-white">
                                {stuName}
                              </span>
                              {stuCode && (
                                <span className="rounded-md border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-[#182033] dark:text-slate-200 tabular-nums">
                                  {stuCode}
                                </span>
                              )}
                            </div>
                            <p className="mb-0 truncate text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF]">
                              {title}
                            </p>
                          </div>
                          <Link
                            href={
                              item.scheduleId
                                ? `${ROUTES.instructor_grading}?scheduleId=${encodeURIComponent(item.scheduleId)}`
                                : ROUTES.instructor_grading
                            }
                            data-teacher-cta="grade-assignment"
                            className={`inline-flex h-9 min-h-[36px] shrink-0 items-center justify-center rounded-xl bg-[#0E7A5F] px-3.5 text-xs font-semibold !text-white no-underline hover:bg-[#0B634D] ${FOCUS}`}
                          >
                            Chấm theo Rubric
                          </Link>
                        </div>
                      )
                    })}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EDF2F7] dark:border-white/[0.08] pt-3">
                      <span className="text-xs text-[#5F6B7E] dark:text-slate-400">
                        Chấm hàng loạt theo tiêu chí Rubric hoặc xuất sổ điểm lớp.
                      </span>
                      <Link
                        href={ROUTES.instructor_grading}
                        className="text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline"
                      >
                        Mở Chấm bài &amp; Sổ điểm →
                      </Link>
                    </div>
                  </div>
                )
              ) : activeTab === 'classes' ? (
                /* TAB 2: Lớp học, Lịch dạy & Điểm danh 1 chạm */
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#5F6B7E] dark:text-slate-400">
                      <span>
                        Đang hiển thị <strong className="text-[#182033] dark:text-white">{fmtNumber(filteredSchedules.length)}</strong> lớp phụ trách
                        {selectedWeekday !== null ? ` (${WEEKDAY_FULL_LABELS[selectedWeekday]})` : ''}
                      </span>
                      {selectedWeekday !== null && (
                        <button
                          type="button"
                          onClick={() => setSelectedWeekday(null)}
                          className="font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline"
                        >
                          Xem tất cả các ngày
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={ROUTES.attendance}
                        data-teacher-cta="leave-requests"
                        className={`inline-flex h-9 min-h-[36px] items-center gap-1.5 rounded-xl border border-[#E4EAF2] dark:border-white/12 bg-white dark:bg-[#172130] px-3 text-xs font-semibold text-[#182033] dark:text-slate-200 no-underline hover:border-[#086FB5]/40 ${FOCUS}`}
                      >
                        Duyệt đơn vắng
                      </Link>
                      <Link
                        href={ROUTES.instructor_schedule}
                        data-teacher-cta="full-schedule"
                        className={`inline-flex h-9 min-h-[36px] items-center gap-1.5 rounded-xl border border-[#E4EAF2] dark:border-white/12 bg-white dark:bg-[#172130] px-3 text-xs font-semibold text-[#0E7A5F] dark:text-[#6EE7B7] no-underline hover:border-[#0E7A5F]/45 ${FOCUS}`}
                      >
                        Toàn bộ lịch dạy →
                      </Link>
                    </div>
                  </div>

                  {filteredSchedules.length === 0 ? (
                    <EmptyBlock
                      icon="event_available"
                      title={
                        selectedWeekday !== null
                          ? `Không có lớp nào vào ${WEEKDAY_FULL_LABELS[selectedWeekday]}`
                          : 'Chưa có lớp học nào được phân công'
                      }
                      hint="Chọn ngày khác trên lịch tháng bên phải hoặc mở trang Lịch dạy để xem toàn bộ học kỳ."
                    />
                  ) : (
                    <div className="space-y-3">
                      {filteredSchedules.map((sc) => {
                        const isTodayClass = todaySchedules.some((t) => t.schedule?.id === sc.id)
                        return (
                          <div
                            key={sc.id}
                            className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#FAFBFD] dark:bg-white/[0.03] p-4 space-y-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  {sc.code && (
                                    <span className="rounded-md bg-[#EAF2FF] dark:bg-[#132A47] px-2 py-0.5 font-mono text-[11px] font-bold text-[#086FB5] dark:text-[#8EC5FF]">
                                      {sc.code}
                                    </span>
                                  )}
                                  {isTodayClass && (
                                    <span className="tq-status-ok rounded-full px-2 py-0.5 text-[10.5px] font-bold">
                                      Dạy hôm nay
                                    </span>
                                  )}
                                  <span className="text-xs font-medium text-[#5F6B7E] dark:text-slate-400 tabular-nums">
                                    {sc.days || 'Lịch định kỳ'} · {sc.time || '—'}
                                  </span>
                                </div>
                                <h3 className="mb-0 text-sm font-bold text-[#182033] dark:text-white">
                                  {sc.name}
                                </h3>
                                {sc.course?.title && (
                                  <p className="mb-0 text-xs text-[#5F6B7E] dark:text-slate-400">
                                    Khóa học: {sc.course.title}
                                  </p>
                                )}
                              </div>
                              <span className="shrink-0 rounded-full border border-[#E4EAF2] dark:border-white/12 bg-white dark:bg-[#172130] px-2.5 py-1 text-[11px] font-semibold text-[#182033] dark:text-slate-200 tabular-nums">
                                {fmtNumber(sc.enrolledCount ?? 0)}/{fmtNumber(sc.maxStudents ?? 30)} HV
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#EDF2F7] dark:border-white/[0.08]">
                              <Link
                                href={`/dashboard/instructor/cockpit/${encodeURIComponent(sc.id)}`}
                                data-teacher-cta="class-cockpit"
                                className={`inline-flex h-9 min-h-[36px] items-center gap-1.5 rounded-xl bg-[#0E7A5F] px-3.5 text-xs font-semibold !text-white no-underline hover:bg-[#0B634D] ${FOCUS}`}
                              >
                                <DuotoneIcon name="fact_check" size={15} />
                                Buồng lái &amp; Điểm danh
                              </Link>
                              <button
                                type="button"
                                onClick={() => setAssignModalScheduleId(sc.id)}
                                data-teacher-cta="class-assign"
                                className={`inline-flex h-9 min-h-[36px] items-center gap-1.5 rounded-xl border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-3 text-xs font-semibold text-[#182033] dark:text-slate-200 hover:border-[#086FB5]/45 hover:text-[#086FB5] ${FOCUS}`}
                              >
                                <DuotoneIcon name="assignment" size={15} />
                                Giao bài
                              </button>
                              <Link
                                href={`${ROUTES.instructor_grading}?scheduleId=${encodeURIComponent(sc.id)}`}
                                data-teacher-cta="class-gradebook"
                                className={`inline-flex h-9 min-h-[36px] items-center gap-1.5 rounded-xl border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-3 text-xs font-semibold text-[#182033] dark:text-slate-200 no-underline hover:border-[#086FB5]/45 hover:text-[#086FB5] ${FOCUS}`}
                              >
                                Sổ điểm
                              </Link>
                              {isValidMeetUrl(sc.meetLink) && (
                                <a
                                  href={sc.meetLink.trim()}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  data-teacher-cta="class-meet"
                                  className={`inline-flex h-9 min-h-[36px] items-center gap-1.5 rounded-xl bg-[#086FB5] px-3.5 text-xs font-semibold !text-white no-underline hover:bg-[#065A94] ${FOCUS}`}
                                >
                                  <DuotoneIcon name="videocam" size={15} />
                                  Vào phòng học
                                </a>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              ) : activeTab === 'lessons' ? (
                /* TAB 3: Giáo án & Bài giảng (mở thẳng Lesson Builder) */
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="mb-0 text-xs text-[#5F6B7E] dark:text-slate-400">
                      Mở trực tiếp trình soạn thảo giáo án theo khối (Lesson Builder) cho từng bài giảng.
                    </p>
                    <Link
                      href={ROUTES.admin_courses}
                      data-teacher-cta="manage-courses"
                      className={`inline-flex h-9 min-h-[36px] items-center gap-1.5 rounded-xl border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-3.5 text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF] no-underline hover:border-[#086FB5]/45 ${FOCUS}`}
                    >
                      Quản lý khóa học →
                    </Link>
                  </div>

                  {filteredLessons.length === 0 ? (
                    <EmptyBlock
                      icon="menu_book"
                      title="Chưa có bài giảng nào trong khóa phụ trách"
                      hint="Mở mục Giáo án & Khóa học để tạo chương và bài giảng mới."
                      action={
                        <Link
                          href={ROUTES.admin_courses}
                          className={`inline-flex h-9 min-h-[36px] items-center rounded-xl bg-[#086FB5] px-3.5 text-xs font-semibold !text-white no-underline ${FOCUS}`}
                        >
                          Mở Giáo án &amp; Khóa học
                        </Link>
                      }
                    />
                  ) : (
                    <div className="space-y-2.5">
                      {filteredLessons.slice(0, 8).map((lesson) => (
                        <div
                          key={lesson.id}
                          className="flex flex-col gap-2.5 rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#FAFBFD] dark:bg-white/[0.03] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#5F6B7E] dark:text-slate-400">
                              <span className="font-semibold text-[#0E7A5F] dark:text-[#6EE7B7]">
                                {lesson.chapterTitle}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{lesson.courseTitle}</span>
                              {lesson.durationMinutes ? (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">{lesson.durationMinutes} phút</span>
                                </>
                              ) : null}
                            </div>
                            <p className="mb-0 truncate text-xs font-bold text-[#182033] dark:text-white">
                              {lesson.title}
                            </p>
                          </div>
                          <Link
                            href={`/dashboard/instructor/lesson-builder/${encodeURIComponent(lesson.id)}`}
                            data-teacher-cta="open-lesson-builder"
                            className={`inline-flex h-9 min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#086FB5] px-3.5 text-xs font-semibold !text-white no-underline hover:bg-[#065A94] ${FOCUS}`}
                          >
                            <DuotoneIcon name="edit_document" size={15} />
                            Soạn giáo án
                          </Link>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                /* TAB 4: Ngân hàng câu hỏi & Tạo đề thi */
                <div className="space-y-4">
                  {/* Question Bank Summary Strip */}
                  <div className="flex flex-col gap-3 rounded-xl border border-[#C5DFF8] dark:border-[#244975] bg-[#EAF2FF]/60 dark:bg-[#132A47]/60 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[#086FB5] dark:text-[#8EC5FF]">
                          Ngân hàng câu hỏi
                        </span>
                        <span className="rounded-full bg-white dark:bg-[#172130] px-2 py-0.5 text-[11px] font-bold text-[#182033] dark:text-white tabular-nums">
                          {fmtNumber(questionBank?.totalQuestions ?? 0)} câu hỏi
                        </span>
                        {(questionBank?.topics.length ?? 0) > 0 && (
                          <span className="text-[11px] text-[#5F6B7E] dark:text-slate-300 tabular-nums">
                            {fmtNumber(questionBank?.topics.length ?? 0)} chủ đề
                          </span>
                        )}
                      </div>
                      {questionBank && questionBank.topics.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {questionBank.topics.slice(0, 4).map((tp) => (
                            <span
                              key={tp.name}
                              className="rounded-md border border-[#C5DFF8] dark:border-white/15 bg-white dark:bg-[#172130] px-2 py-0.5 text-[11px] font-medium text-[#182033] dark:text-slate-200"
                            >
                              {tp.name}
                              {tp.count !== null ? ` (${tp.count})` : ''}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Link
                        href={`${ROUTES.instructor_exams}?tab=bank`}
                        data-teacher-cta="open-question-bank"
                        className={`inline-flex h-9 min-h-[36px] items-center gap-1.5 rounded-xl border border-[#086FB5]/35 bg-white dark:bg-[#172130] px-3.5 text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF] no-underline hover:bg-[#EAF2FF] ${FOCUS}`}
                      >
                        Mở ngân hàng câu hỏi
                      </Link>
                      <Link
                        href={`${ROUTES.instructor_exams}?tab=exams&action=new`}
                        data-teacher-cta="new-exam"
                        className={`inline-flex h-9 min-h-[36px] items-center gap-1.5 rounded-xl bg-[#086FB5] px-3.5 text-xs font-semibold !text-white no-underline hover:bg-[#065A94] ${FOCUS}`}
                      >
                        + Tạo đề thi mới
                      </Link>
                    </div>
                  </div>

                  {filteredExams.length === 0 ? (
                    <EmptyBlock
                      icon="quiz"
                      title="Chưa có đề thi nào phù hợp"
                      hint="Tạo đề thi mới từ ngân hàng câu hỏi để kiểm tra đánh giá lớp học."
                    />
                  ) : (
                    <div className="tq-table-wrap">
                      <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#E4EAF2] dark:border-white/10 text-[11px] font-semibold uppercase tracking-wide text-[#5F6B7E] dark:text-slate-400">
                            <th className="py-2 pr-3">Đề thi</th>
                            <th className="py-2 px-3">Trạng thái</th>
                            <th className="py-2 px-3 text-right">Câu / Lượt</th>
                            <th className="py-2 pl-3 text-right">Thao tác nhanh</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EDF2F7] dark:divide-white/[0.08]">
                          {filteredExams.slice(0, 6).map((ex) => (
                            <tr key={ex.id} className="hover:bg-[#F8FAFD] dark:hover:bg-white/[0.02]">
                              <td className="py-3 pr-3 font-semibold text-[#182033] dark:text-white">
                                <div>{ex.title}</div>
                                {ex.course?.title && (
                                  <div className="text-[11px] font-normal text-[#5F6B7E] dark:text-slate-400">
                                    {ex.course.title}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-3">
                                <span
                                  className={`inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                                    ex.status === 'PUBLISHED' ? 'tq-status-ok' : 'tq-badge'
                                  }`}
                                >
                                  {ex.status === 'PUBLISHED' ? 'Đã công bố' : ex.status || 'Nháp'}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-right font-semibold tabular-nums text-[#182033] dark:text-slate-200">
                                {fmtNumber(ex._count?.questions ?? ex.questionCount ?? 0)} câu · {fmtNumber(ex._count?.attempts ?? 0)} lượt
                              </td>
                              <td className="py-3 pl-3 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <Link
                                    href={`${ROUTES.instructor_exams}?tab=exams&studio=${encodeURIComponent(ex.id)}`}
                                    className="font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline"
                                  >
                                    Thiết kế đề
                                  </Link>
                                  <span className="text-[#CBD5E1]" aria-hidden="true">|</span>
                                  <Link
                                    href={`${ROUTES.instructor_exams}?tab=grading`}
                                    className="font-semibold text-[#0E7A5F] dark:text-[#6EE7B7] hover:underline"
                                  >
                                    Chấm thi
                                  </Link>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Zone B: Phân tích năng lực lớp học — chuẩn đơn vị điểm % đồng bộ Admin 829e285 */}
          <section aria-labelledby="teacher-comp-title" className="tq-surface p-5 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="teacher-comp-title" className="mb-0 text-[15px] font-bold tracking-tight text-[#182033] dark:text-white">
                Phân tích năng lực &amp; Mức độ thành thạo lớp học
              </h2>
              <div className="flex items-center gap-3 text-xs">
                <Link
                  href={ROUTES.competency}
                  className="font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline"
                >
                  Hồ sơ năng lực →
                </Link>
                <Link
                  href={ROUTES.admin_analytics}
                  className="font-semibold text-[#0E7A5F] dark:text-[#6EE7B7] hover:underline"
                >
                  Phân tích học tập →
                </Link>
              </div>
            </div>

            {topicBars.length === 0 ? (
              <EmptyBlock
                icon="analytics"
                title="Chưa có dữ liệu năng lực theo chủ đề"
                hint="Kết quả sẽ tự tổng hợp sau khi học viên hoàn thành bài kiểm tra."
              />
            ) : (
              <div className="space-y-4">
                {prePost && typeof prePost.preAvgPercent === 'number' && typeof prePost.postAvgPercent === 'number' && (
                  <div className="border-y border-[#EDF1F7] dark:border-white/[0.08] py-3 space-y-2">
                    <div className="grid grid-cols-[minmax(0,0.82fr)_minmax(0,0.82fr)_minmax(0,1.36fr)] divide-x divide-[#EDF1F7] dark:divide-white/[0.08]">
                      <div className="pr-2.5">
                        <div className="whitespace-nowrap text-[11px] font-medium text-[#5F6B7E] dark:text-slate-400">
                          Đầu vào TB
                        </div>
                        <div className="mt-1 text-lg font-bold leading-none text-[#182033] dark:text-white tabular-nums">
                          {prePost.preAvgPercent}%
                        </div>
                      </div>
                      <div className="px-2.5">
                        <div className="whitespace-nowrap text-[11px] font-medium text-[#5F6B7E] dark:text-slate-400">
                          Đầu ra TB
                        </div>
                        <div className="mt-1 text-lg font-bold leading-none text-[#0E7A5F] dark:text-[#6EE7B7] tabular-nums">
                          {prePost.postAvgPercent}%
                        </div>
                      </div>
                      <div className="pl-2.5">
                        <div className="whitespace-nowrap text-[11px] font-medium text-[#5F6B7E] dark:text-slate-400">
                          Chênh lệch
                        </div>
                        <div
                          data-prepost-delta="points"
                          className={`mt-1 whitespace-nowrap text-base font-bold leading-none tabular-nums sm:text-lg ${
                            (prePostDeltaPoints ?? 0) >= 0
                              ? 'text-[#0E7A5F] dark:text-[#6EE7B7]'
                              : 'text-[#C2410C] dark:text-[#FF9C73]'
                          }`}
                        >
                          {prePostDeltaPoints === null
                            ? '—'
                            : prePostDeltaPoints > 0
                            ? `+${prePostDeltaPoints} điểm %`
                            : `${prePostDeltaPoints} điểm %`}
                        </div>
                        {prePostRelativePct !== null && (
                          <div className="mt-1 text-[10.5px] leading-tight text-[#5F6B7E] dark:text-slate-400 tabular-nums">
                            {prePostRelativePct > 0
                              ? `Tăng ${prePostRelativePct}% tương đối`
                              : prePostRelativePct < 0
                              ? `Giảm ${Math.abs(prePostRelativePct)}% tương đối`
                              : 'Không đổi'}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {topicBars.slice(0, 6).map((t) => {
                    const tone = getLevelColor(t.pct)
                    const w = t.pct === null ? 0 : Math.max(4, Math.min(100, t.pct))
                    return (
                      <div key={t.label} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-semibold text-[#182033] dark:text-slate-100">{t.label}</span>
                          <span className={`shrink-0 text-[11px] font-bold tabular-nums ${tone.text}`}>
                            {t.pct === null ? 'Chưa thi' : `${t.pct}% (${t.attempts} lượt)`}
                          </span>
                        </div>
                        <svg width="100%" height="7" viewBox="0 0 100 7" preserveAspectRatio="none" className="block rounded-full overflow-hidden">
                          <rect x="0" y="0" width="100" height="7" rx="3.5" className="fill-[#E9EFF6] dark:fill-white/10" />
                          {w > 0 && <rect x="0" y="0" width={w} height="7" rx="3.5" fill={tone.bar} />}
                        </svg>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right Rail: Interactive Calendar + At-Risk Students + Notices */}
        <aside aria-label="Lịch giảng dạy và cảnh báo học tập" className="min-w-0 space-y-5">
          <MiniMonthCalendar
            scheduleDayStrings={scheduleDayStrings}
            accentColor="#0E7A5F"
            title="Lịch giảng dạy"
            selectedWeekday={selectedWeekday}
            onSelectWeekday={handleSelectWeekday}
          />

          {/* Học viên cần kèm cặp */}
          <section aria-labelledby="teacher-atrisk-title" className="tq-surface p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 id="teacher-atrisk-title" className="tq-section-title mb-0">
                  Học viên cần kèm cặp
                </h2>
                {atRiskStudents.length > 0 && (
                  <span className="tq-status-hot rounded-full px-2 py-0.5 text-[10.5px] font-bold tabular-nums">
                    {fmtNumber(atRiskStudents.length)}
                  </span>
                )}
              </div>
              <Link href={ROUTES.competency} className="text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline">
                Xem tất cả
              </Link>
            </div>

            {atRiskStudents.length === 0 ? (
              <p className="mb-0 rounded-xl border border-dashed border-[#DCE6F2] dark:border-white/10 p-3 text-xs text-[#5F6B7E] dark:text-slate-400">
                Hiện chưa có học viên nào thuộc diện cảnh báo sớm.
              </p>
            ) : (
              <ul className="m-0 list-none space-y-2 p-0">
                {atRiskStudents.slice(0, 3).map((stu) => (
                  <li
                    key={stu.userId}
                    className="rounded-xl border border-[#F05A28]/25 bg-[#FFF9F6] dark:border-[#F05A28]/30 dark:bg-[#F05A28]/[0.07] p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-bold text-[#182033] dark:text-white">{stu.name}</span>
                      {typeof stu.avgPercent === 'number' && (
                        <span className="shrink-0 font-bold text-[#C2410C] dark:text-[#FF9C73] tabular-nums">
                          {stu.avgPercent.toFixed(1)}%
                        </span>
                      )}
                    </div>
                    {stu.studentCode && (
                      <div className="text-[10.5px] font-mono text-[#5F6B7E] dark:text-slate-400 tabular-nums">
                        Mã HV: {stu.studentCode}
                      </div>
                    )}
                    {stu.reasons && stu.reasons.length > 0 && (
                      <p className="mb-0 text-[11px] text-[#5F6B7E] dark:text-slate-300">{stu.reasons.join(' ')}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Bảng tin học vụ */}
          <section aria-labelledby="teacher-notice-title" className="tq-surface p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 id="teacher-notice-title" className="tq-section-title mb-0">
                Thông báo học vụ
              </h2>
              <Link href={ROUTES.notifications} className="text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline">
                Tất cả
              </Link>
            </div>
            {notifications.length === 0 ? (
              <p className="mb-0 rounded-xl border border-dashed border-[#DCE6F2] dark:border-white/10 p-3 text-xs text-[#5F6B7E] dark:text-slate-400">
                Hiện chưa có thông báo học vụ mới.
              </p>
            ) : (
              <div className="divide-y divide-[#EDF2F7] dark:divide-white/[0.08]">
                {notifications.slice(0, 4).map((n) => (
                  <div key={n.id} className="py-2.5 space-y-1">
                    <h3 className="mb-0 text-xs font-bold text-[#182033] dark:text-white">{n.title}</h3>
                    <p className="mb-0 line-clamp-2 text-[11.5px] text-[#5F6B7E] dark:text-slate-400">{n.content}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>

      {/* Inline Quick Assignment Modal */}
      {assignModalScheduleId !== null && (
        <QuickAssignDialog
          schedules={schedules}
          initialScheduleId={assignModalScheduleId}
          onClose={() => setAssignModalScheduleId(null)}
          onCreated={(createdTitle) => {
            setToastMsg(`Đã giao bài tập “${createdTitle}” cho lớp thành công.`)
            void loadWorkspaceData()
            onRetrySummary()
          }}
        />
      )}
    </div>
  )
}
