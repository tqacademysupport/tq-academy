'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ROUTES } from '@/lib/constants'
import { apiFetch } from '@/components/schedule/types'
import DuotoneIcon from '@/components/ui/DuotoneIcon'
import { EmptyBlock, ErrorBlock, SkeletonBlock } from '@/components/ui/StateBlocks'
import MiniMonthCalendar from './shared/MiniMonthCalendar'
import {
  fmtNumber,
  type AdminScheduleCapacityItem,
  type CompetencyOverviewResponse,
  type GradingQueueResponse,
  type LoadState,
} from './admin/types'

interface TeacherExamItem {
  id: string
  title: string
  status?: string
  durationMinutes?: number
  questionCount?: number
  _count?: { questions?: number; attempts?: number }
  course?: { id: string; title: string }
}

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
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A54C2] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0B1120]'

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
  const [activeTab, setActiveTab] = useState<'grading' | 'exams'>('grading')
  const [dataState, setDataState] = useState<LoadState>('loading')
  const [gradingQueue, setGradingQueue] = useState<GradingQueueResponse | null>(null)
  const [exams, setExams] = useState<TeacherExamItem[]>([])
  const [schedules, setSchedules] = useState<AdminScheduleCapacityItem[]>([])
  const [competency, setCompetency] = useState<CompetencyOverviewResponse | null>(null)

  useEffect(() => {
    setTodayLabel(formatTodayVn())
  }, [])

  const loadWorkspaceData = useCallback(async () => {
    setDataState('loading')
    try {
      const [gRes, eRes, sRes, cRes] = await Promise.all([
        apiFetch<GradingQueueResponse>('/api/admin/grading-queue').catch(() => null),
        apiFetch<TeacherExamItem[] | { exams?: TeacherExamItem[] }>('/api/admin/exams').catch(() => null),
        apiFetch<AdminScheduleCapacityItem[] | { schedules?: AdminScheduleCapacityItem[] }>('/api/admin/schedules').catch(
          () => null
        ),
        apiFetch<CompetencyOverviewResponse>('/api/admin/competency/overview').catch(() => null),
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
      setDataState('ok')

      const openTasks =
        (gRes?.summary?.pendingManualCount ?? 0) +
        (gRes?.summary?.openAppealsCount ?? 0) +
        (gRes?.summary?.pendingAssignmentCount ?? 0)
      if (openTasks === 0 && examList.length > 0) setActiveTab('exams')
    } catch {
      setDataState('error')
    }
  }, [])

  useEffect(() => {
    void loadWorkspaceData()
  }, [loadWorkspaceData])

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

  const atRiskStudents = competency?.atRiskStudents || []
  const prePost = competency?.prePostComparison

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

  const kpis = [
    {
      label: 'Ca dạy hôm nay',
      value: teachingState === 'ok' ? (teaching?.todayClassesCount ?? todaySchedules.length) : null,
      icon: 'event_note',
      hint: `${fmtNumber(schedules.length)} lớp đang phụ trách`,
      hot: false,
      href: ROUTES.instructor_schedule,
    },
    {
      label: 'Chờ chấm & Phúc khảo',
      value: dataState === 'ok' ? totalGradingBacklog : teaching?.pendingGradingCount ?? null,
      icon: 'pending_actions',
      hint: `Phúc khảo mở: ${fmtNumber(openAppeals.length)} · Tự luận: ${fmtNumber(examQueue.length)}`,
      hot: totalGradingBacklog > 0,
      href: ROUTES.competency,
    },
    {
      label: 'Câu hỏi học viên',
      value: teachingState === 'ok' ? (teaching?.unresolvedQuestionsCount ?? 0) : null,
      icon: 'forum',
      hint: 'Hỏi đáp học thuật chưa phản hồi',
      hot: (teaching?.unresolvedQuestionsCount ?? 0) > 0,
      href: ROUTES.questions,
    },
    {
      label: 'Cần hỗ trợ học tập',
      value: dataState === 'ok' ? atRiskStudents.length : null,
      icon: 'analytics',
      hint: `${fmtNumber(exams.length)} đề thi đang quản lý`,
      hot: atRiskStudents.length > 0,
      href: ROUTES.competency,
    },
  ]

  return (
    <div className="space-y-5">
      {/* Executive Teaching Header Strip */}
      <header className="tq-surface flex flex-col justify-between gap-4 px-5 py-4 lg:flex-row lg:items-center">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="tq-status-ok inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold">
              <span className="size-1.5 rounded-full bg-[#0E7A5F] dark:bg-[#6EE7B7]" aria-hidden="true" />
              Teacher Portal · Không gian giảng dạy
            </span>
            {todayLabel && (
              <span className="text-xs font-medium capitalize text-[#5F6B7E] dark:text-slate-400 tabular-nums">
                {todayLabel}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h1 className="academy-page-title mb-0 text-[#182033] dark:text-white">
              Xin chào, {user?.name || 'Giảng viên'}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5F6B7E] dark:text-slate-400 tabular-nums">
              <span>
                <strong className="font-bold text-[#182033] dark:text-slate-100">{fmtNumber(instructorCourses.length)}</strong> khóa phụ trách
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-bold text-[#182033] dark:text-slate-100">{fmtNumber(schedules.length)}</strong> lớp học
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-bold text-[#182033] dark:text-slate-100">{fmtNumber(exams.length)}</strong> đề thi
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap shrink-0 items-center gap-2">
          <Link
            href={ROUTES.instructor_schedule}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0E7A5F] px-3.5 text-xs font-semibold text-white no-underline hover:bg-[#0B634D] active:scale-[0.98] transition-[background-color,transform] duration-150 ${FOCUS}`}
          >
            <DuotoneIcon name="event_note" size={16} />
            Lịch dạy hôm nay
          </Link>
          <Link
            href={ROUTES.competency}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E4EAF2] dark:border-white/12 bg-white dark:bg-[#172130] px-3.5 text-xs font-semibold text-[#182033] dark:text-slate-100 no-underline hover:border-[#0A54C2]/40 hover:text-[#0A54C2] active:scale-[0.98] transition-[color,border-color,transform] duration-150 ${FOCUS}`}
          >
            <DuotoneIcon name="grading" size={16} />
            Chấm thi &amp; Phúc khảo
          </Link>
        </div>
      </header>

      {/* Row 1: Priority Teaching KPI Strip */}
      <section aria-label="Chỉ số giảng dạy hôm nay" className="space-y-2">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className={`group relative flex min-w-0 flex-col justify-between gap-3 rounded-2xl border p-4 no-underline transition-[border-color,transform] duration-150 active:scale-[0.99] ${FOCUS} ${
                item.hot
                  ? 'border-[#F05A28]/40 bg-white dark:bg-[#111A27] hover:border-[#F05A28]'
                  : 'border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#111A27] hover:border-[#0E7A5F]/45'
              }`}
            >
              {item.hot && (
                <span aria-hidden="true" className="absolute inset-x-4 top-0 h-[3px] rounded-b-full bg-[#F05A28]" />
              )}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`grid size-8 shrink-0 place-items-center rounded-xl ${
                      item.hot
                        ? 'bg-[#FFF0E7] text-[#C2410C] dark:bg-[#F05A28]/20 dark:text-[#FF9C73]'
                        : 'bg-[#E9F7F3] text-[#0E7A5F] dark:bg-[#0E2F27] dark:text-[#6EE7B7]'
                    }`}
                  >
                    <DuotoneIcon name={item.icon} size={18} />
                  </span>
                  <span className="truncate text-xs font-semibold text-[#5F6B7E] dark:text-slate-300">
                    {item.label}
                  </span>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${item.hot ? 'tq-status-hot' : 'tq-status-ok'}`}>
                  {item.hot ? 'Cần chú ý' : 'Ổn định'}
                </span>
              </div>

              <div className="flex items-end justify-between gap-2">
                <div
                  className={`text-[30px] font-bold leading-none tabular-nums ${
                    item.hot ? 'text-[#C2410C] dark:text-[#FF8A5C]' : 'text-[#182033] dark:text-white'
                  }`}
                >
                  {item.value === null ? '…' : fmtNumber(item.value)}
                </div>
                <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#0E7A5F] dark:text-[#6EE7B7]">
                  Mở mục
                  <DuotoneIcon name="chevron_right" size={14} />
                </span>
              </div>

              <p className="mb-0 truncate border-t border-[#EDF2F7] dark:border-white/[0.08] pt-2 text-[11px] text-[#5F6B7E] dark:text-slate-400">
                {item.hint}
              </p>
            </Link>
          ))}
        </div>

        {teachingState === 'error' && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2 text-xs text-rose-800 dark:text-rose-200">
            <span>Chưa tải được thống kê giảng dạy — hiển thị “—” thay vì số giả.</span>
            <button type="button" onClick={onRetrySummary} className="font-bold text-[#0A54C2] dark:text-[#8EC5FF] hover:underline">
              Thử lại
            </button>
          </div>
        )}
      </section>

      {/* Row 2: 2-Zone Teaching Workspace (Left Main | Right Calendar & Classes Rail) */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.85fr)_minmax(310px,1fr)]">
        <div className="min-w-0 space-y-5">
          {/* A. Hàng chờ chấm, Phúc khảo & Đề thi (Action Workbench) */}
          <section aria-labelledby="teacher-workbench-title" className="tq-surface overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-[#E4EAF2] dark:border-white/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 id="teacher-workbench-title" className="tq-section-title mb-0">
                    Bàn xử lý chấm thi &amp; khảo thí
                  </h2>
                  {totalGradingBacklog > 0 && (
                    <span className="tq-status-hot shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-bold tabular-nums">
                      {fmtNumber(totalGradingBacklog)} việc cần xử lý
                    </span>
                  )}
                </div>
                <p className="mb-0 mt-0.5 text-xs text-[#5F6B7E] dark:text-slate-400">
                  Xử lý nhanh bài tự luận, phúc khảo học viên và quản lý ngân hàng đề thi của bạn.
                </p>
              </div>
              <button
                type="button"
                onClick={loadWorkspaceData}
                aria-label="Làm mới dữ liệu giảng dạy"
                className={`grid size-8.5 shrink-0 place-items-center rounded-xl border border-[#E4EAF2] dark:border-white/12 bg-white dark:bg-[#172130] text-[#5F6B7E] dark:text-slate-300 hover:border-[#0E7A5F]/45 hover:text-[#0E7A5F] ${FOCUS}`}
              >
                <DuotoneIcon name="refresh" size={16} />
              </button>
            </div>

            <div
              role="tablist"
              aria-label="Hàng chờ khảo thí giảng viên"
              className="flex flex-wrap gap-1.5 border-b border-[#E4EAF2] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/[0.02] px-5 py-2.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'grading'}
                onClick={() => setActiveTab('grading')}
                className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${FOCUS} ${
                  activeTab === 'grading'
                    ? 'bg-[#0E7A5F] text-white'
                    : 'bg-white dark:bg-[#172130] text-[#475569] dark:text-slate-300 border border-[#E4EAF2] dark:border-white/10'
                }`}
              >
                <DuotoneIcon name="grading" size={15} />
                <span>Chấm bài &amp; Phúc khảo</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-bold leading-none tabular-nums ${
                    activeTab === 'grading'
                      ? 'bg-white/20 text-white'
                      : totalGradingBacklog > 0
                      ? 'bg-[#FFF0E7] text-[#C2410C]'
                      : 'bg-[#EEF3F9] text-[#5F6B7E]'
                  }`}
                >
                  {fmtNumber(totalGradingBacklog)}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'exams'}
                onClick={() => setActiveTab('exams')}
                className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${FOCUS} ${
                  activeTab === 'exams'
                    ? 'bg-[#0E7A5F] text-white'
                    : 'bg-white dark:bg-[#172130] text-[#475569] dark:text-slate-300 border border-[#E4EAF2] dark:border-white/10'
                }`}
              >
                <DuotoneIcon name="quiz" size={15} />
                <span>Đề thi đang quản lý</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-bold leading-none tabular-nums ${
                    activeTab === 'exams' ? 'bg-white/20 text-white' : 'bg-[#EEF3F9] text-[#5F6B7E] dark:bg-white/10 dark:text-slate-300'
                  }`}
                >
                  {fmtNumber(exams.length)}
                </span>
              </button>
            </div>

            <div className="p-5">
              {dataState === 'loading' ? (
                <SkeletonBlock rows={3} className="h-14" />
              ) : dataState === 'error' ? (
                <ErrorBlock message="Chưa tải được dữ liệu chấm thi & đề thi." onRetry={loadWorkspaceData} />
              ) : activeTab === 'grading' ? (
                openAppeals.length === 0 && examQueue.length === 0 && assignmentQueue.length === 0 ? (
                  <EmptyBlock
                    icon="task_alt"
                    title="Hàng chờ chấm & phúc khảo đã sạch"
                    hint="Mọi bài thi tự luận và yêu cầu phúc khảo trong các lớp bạn phụ trách đều đã được xử lý."
                    action={
                      <Link
                        href={ROUTES.competency}
                        className="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-3.5 text-xs font-semibold text-[#0E7A5F] dark:text-[#6EE7B7] no-underline"
                      >
                        Mở bảng phân tích năng lực
                        <DuotoneIcon name="arrow_forward" size={14} />
                      </Link>
                    }
                  />
                ) : (
                  <div className="space-y-3">
                    {openAppeals.map((appeal) => (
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
                          <p className="mb-0 truncate text-xs font-semibold text-[#0A54C2] dark:text-[#8EC5FF]">
                            {appeal.exam?.title || 'Đề thi'}
                          </p>
                          <p className="mb-0 line-clamp-2 text-xs text-[#5F6B7E] dark:text-slate-300">
                            “{appeal.reason}”
                          </p>
                        </div>
                        <Link
                          href={ROUTES.competency}
                          className="inline-flex h-8.5 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0E7A5F] px-3.5 text-xs font-semibold text-white no-underline hover:bg-[#0B634D]"
                        >
                          Xử lý phúc khảo
                          <DuotoneIcon name="arrow_forward" size={14} />
                        </Link>
                      </div>
                    ))}

                    {examQueue.slice(0, 4).map((item) => (
                      <div
                        key={item.id || item.attemptId}
                        className="flex flex-col gap-2.5 rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#FAFBFD] dark:bg-white/[0.03] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <span className="tq-status-info rounded-full px-2 py-0.5 text-[10.5px] font-bold">
                            Chờ chấm tự luận
                          </span>
                          <p className="mb-0 pt-1 truncate text-xs font-bold text-[#182033] dark:text-white">
                            {item.studentName || 'Học viên'} · {item.examTitle || 'Bài thi'}
                          </p>
                        </div>
                        <Link
                          href={ROUTES.competency}
                          className="inline-flex h-8 shrink-0 items-center rounded-lg bg-[#0A54C2] px-3 text-xs font-semibold text-white no-underline hover:bg-[#0844A0]"
                        >
                          Chấm theo Rubric
                        </Link>
                      </div>
                    ))}
                  </div>
                )
              ) : exams.length === 0 ? (
                <EmptyBlock
                  icon="quiz"
                  title="Chưa có đề thi nào trong khóa bạn phụ trách"
                  hint="Tạo đề thi mới trong Assessment Center để kiểm tra đánh giá lớp học."
                  action={
                    <Link
                      href={ROUTES.instructor_exams}
                      className="inline-flex h-8.5 items-center rounded-xl bg-[#0A54C2] px-3.5 text-xs font-semibold text-white no-underline"
                    >
                      Mở Đề thi &amp; Câu hỏi
                    </Link>
                  }
                />
              ) : (
                <div className="tq-table-wrap">
                  <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E4EAF2] dark:border-white/10 text-[11px] font-semibold uppercase tracking-wide text-[#5F6B7E] dark:text-slate-400">
                        <th className="py-2 pr-3">Đề thi</th>
                        <th className="py-2 px-3">Trạng thái</th>
                        <th className="py-2 px-3 text-right">Lượt làm</th>
                        <th className="py-2 pl-3 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDF2F7] dark:divide-white/[0.08]">
                      {exams.slice(0, 6).map((ex) => (
                        <tr key={ex.id} className="hover:bg-[#F8FAFD] dark:hover:bg-white/[0.02]">
                          <td className="py-3 pr-3 font-semibold text-[#182033] dark:text-white">{ex.title}</td>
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
                            {fmtNumber(ex._count?.attempts ?? 0)}
                          </td>
                          <td className="py-3 pl-3 text-right">
                            <Link
                              href={ROUTES.instructor_exams}
                              className="font-semibold text-[#0A54C2] dark:text-[#8EC5FF] hover:underline"
                            >
                              Quản lý →
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>

          {/* B. Ca dạy hôm nay + Tiến độ năng lực lớp */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Ca dạy hôm nay / Lịch lớp gần nhất */}
            <section aria-labelledby="teacher-today-title" className="tq-surface p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 id="teacher-today-title" className="tq-section-title mb-0">
                  Lịch dạy hôm nay
                </h2>
                <Link
                  href={ROUTES.instructor_schedule}
                  className="text-xs font-semibold text-[#0E7A5F] dark:text-[#6EE7B7] hover:underline"
                >
                  Toàn bộ lịch →
                </Link>
              </div>

              {todaySchedules.length > 0 ? (
                <div className="space-y-3">
                  {todaySchedules.map((item, idx) => (
                    <div
                      key={item.schedule.id ?? idx}
                      className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#FAFBFD] dark:bg-white/[0.03] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0E7A5F] dark:text-[#6EE7B7] tabular-nums">
                          {item.schedule.time || '—'}
                        </span>
                        <span className="tq-badge">{item.schedule.code || item.schedule.name}</span>
                      </div>
                      <h3 className="mb-0 text-sm font-bold text-[#182033] dark:text-white">{item.course.title}</h3>
                      <div className="flex flex-wrap items-center gap-2">
                        {isValidMeetUrl(item.schedule.meetLink) && (
                          <a
                            href={item.schedule.meetLink.trim()}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0A54C2] px-3 text-xs font-semibold !text-white no-underline hover:bg-[#0844A0]"
                          >
                            <DuotoneIcon name="videocam" size={14} />
                            Vào phòng Meet
                          </a>
                        )}
                        <Link
                          href={`${ROUTES.instructor_schedule}?scheduleId=${encodeURIComponent(item.schedule.id)}`}
                          className="inline-flex h-8 items-center rounded-lg border border-[#E4EAF2] dark:border-white/12 px-3 text-xs font-semibold text-[#182033] dark:text-slate-200 no-underline hover:border-[#0E7A5F]/45"
                        >
                          Điểm danh &amp; chi tiết
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  <EmptyBlock
                    icon="event_available"
                    title="Hôm nay bạn không có ca giảng dạy"
                    hint="Danh sách lớp định kỳ đang phụ trách được hiển thị ở cột bên phải."
                  />
                  {schedules.slice(0, 2).map((sc) => (
                    <div
                      key={sc.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#FAFBFD] dark:bg-white/[0.02] px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#182033] dark:text-white truncate">{sc.name}</div>
                        <div className="text-[11px] text-[#5F6B7E] dark:text-slate-400">
                          {sc.days || 'Lịch định kỳ'} · {sc.time || '—'}
                        </div>
                      </div>
                      <Link
                        href={ROUTES.instructor_schedule}
                        className="shrink-0 font-semibold text-[#0E7A5F] dark:text-[#6EE7B7] hover:underline"
                      >
                        Mở lớp →
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Hồ sơ năng lực lớp giảng dạy */}
            <section aria-labelledby="teacher-comp-title" className="tq-surface p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 id="teacher-comp-title" className="tq-section-title mb-0">
                  Mức độ thành thạo lớp học
                </h2>
                <Link
                  href={ROUTES.competency}
                  className="text-xs font-semibold text-[#0A54C2] dark:text-[#8EC5FF] hover:underline"
                >
                  Phân tích sâu →
                </Link>
              </div>

              {topicBars.length === 0 ? (
                <EmptyBlock
                  icon="analytics"
                  title="Chưa có dữ liệu năng lực theo chủ đề"
                  hint="Kết quả sẽ tự tổng hợp sau khi học viên hoàn thành bài kiểm tra."
                />
              ) : (
                <div className="space-y-3">
                  {prePost && typeof prePost.deltaPercent === 'number' && (
                    <div className="flex items-center justify-between rounded-xl border border-[#BCE6D9] dark:border-[#1E594A] bg-[#E9F7F3] dark:bg-[#0E2F27] px-3.5 py-2.5 text-xs">
                      <span className="font-semibold text-[#182033] dark:text-slate-100">
                        Tiến bộ Đầu vào → Đầu ra ({prePost.preAvgPercent}% → {prePost.postAvgPercent}%)
                      </span>
                      <span className="font-bold text-[#0E7A5F] dark:text-[#6EE7B7] tabular-nums">
                        {prePost.deltaPercent >= 0 ? `+${prePost.deltaPercent}%` : `${prePost.deltaPercent}%`}
                      </span>
                    </div>
                  )}

                  {topicBars.slice(0, 4).map((t) => {
                    const barColor =
                      t.pct === null ? '#94A3B8' : t.pct >= 80 ? '#0E7A5F' : t.pct >= 60 ? '#086FB5' : '#F05A28'
                    const w = t.pct === null ? 0 : Math.max(4, Math.min(100, t.pct))
                    return (
                      <div key={t.label} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="truncate font-semibold text-[#182033] dark:text-slate-100">{t.label}</span>
                          <span className="shrink-0 text-[11px] font-bold text-[#5F6B7E] dark:text-slate-300 tabular-nums">
                            {t.pct === null ? 'Chưa thi' : `${t.pct}%`}
                          </span>
                        </div>
                        <svg width="100%" height="7" viewBox="0 0 100 7" preserveAspectRatio="none" className="block rounded-full overflow-hidden">
                          <rect x="0" y="0" width="100" height="7" rx="3.5" className="fill-[#E9EFF6] dark:fill-white/10" />
                          {w > 0 && <rect x="0" y="0" width={w} height="7" rx="3.5" fill={barColor} />}
                        </svg>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Right Rail: Calendar + At-Risk + Classes + Notices */}
        <aside aria-label="Lịch tháng và thông báo giảng viên" className="min-w-0 space-y-5">
          <MiniMonthCalendar scheduleDayStrings={scheduleDayStrings} accentColor="#0E7A5F" title="Lịch giảng dạy" />

          {/* Học viên cần hỗ trợ */}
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
              <Link href={ROUTES.competency} className="text-xs font-semibold text-[#0A54C2] dark:text-[#8EC5FF] hover:underline">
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
              <Link href={ROUTES.notifications} className="text-xs font-semibold text-[#0A54C2] dark:text-[#8EC5FF] hover:underline">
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
    </div>
  )
}
