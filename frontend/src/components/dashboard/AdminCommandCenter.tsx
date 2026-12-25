'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ROUTES } from '@/lib/constants'
import DuotoneIcon from '@/components/ui/DuotoneIcon'
import {
  apiFetch,
  getMondayOfWeekIso,
  getSessionDateIso,
  getTodayVnIso,
  type AdminTimetableResponse,
  type TimetableSession,
} from '@/components/schedule/types'
import AdminKpiStrip from './admin/AdminKpiStrip'
import AdminActionWorkbench from './admin/AdminActionWorkbench'
import AdminTrainingAnalytics from './admin/AdminTrainingAnalytics'
import AdminRightRail from './admin/AdminRightRail'
import {
  fmtNumber,
  type AdminAnalyticsResponse,
  type AdminScheduleCapacityItem,
  type CompetencyOverviewResponse,
  type GradingQueueResponse,
  type LoadState,
  type ScheduleConflictsResponse,
  type UnassignedStudentsResponse,
  type WorkbenchTab,
} from './admin/types'

interface Props {
  adminState: LoadState
  adminStats: any
  onRetryStats: () => void
  activeCourseCount: number
  totalLessons: number
  notifications: any[]
}

const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A54C2] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0B1120]'

function formatTodayVn() {
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date())
}

export default function AdminCommandCenter({
  adminState,
  adminStats,
  onRetryStats,
  activeCourseCount,
  totalLessons,
  notifications,
}: Props) {
  const [todayLabel, setTodayLabel] = useState('')
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('unassigned')
  const hasAutoPickedTab = useRef(false)

  const [ttState, setTtState] = useState<LoadState>('loading')
  const [sessions, setSessions] = useState<TimetableSession[]>([])

  const [workbenchState, setWorkbenchState] = useState<LoadState>('loading')
  const [unassigned, setUnassigned] = useState<UnassignedStudentsResponse | null>(null)
  const [conflicts, setConflicts] = useState<ScheduleConflictsResponse | null>(null)
  const [gradingQueue, setGradingQueue] = useState<GradingQueueResponse | null>(null)

  const [analyticsState, setAnalyticsState] = useState<LoadState>('loading')
  const [analytics, setAnalytics] = useState<AdminAnalyticsResponse | null>(null)
  const [competency, setCompetency] = useState<CompetencyOverviewResponse | null>(null)
  const [schedules, setSchedules] = useState<AdminScheduleCapacityItem[]>([])

  useEffect(() => {
    setTodayLabel(formatTodayVn())
  }, [])

  const loadToday = useCallback(async () => {
    setTtState('loading')
    try {
      const weekStart = getMondayOfWeekIso(getTodayVnIso())
      const data = await apiFetch<AdminTimetableResponse>(
        `/api/admin/schedules/timetable?weekStart=${encodeURIComponent(weekStart)}`
      )
      setSessions(Array.isArray(data?.sessions) ? data.sessions : [])
      setTtState('ok')
    } catch {
      setSessions([])
      setTtState('error')
    }
  }, [])

  const loadWorkbench = useCallback(async () => {
    setWorkbenchState('loading')
    try {
      const [uRes, cRes, gRes] = await Promise.all([
        apiFetch<UnassignedStudentsResponse>('/api/admin/schedules/unassigned-students').catch(() => null),
        apiFetch<ScheduleConflictsResponse>('/api/admin/schedule-conflicts').catch(() => null),
        apiFetch<GradingQueueResponse>('/api/admin/grading-queue').catch(() => null),
      ])
      if (!uRes && !cRes && !gRes) {
        setWorkbenchState('error')
        return
      }
      setUnassigned(uRes)
      setConflicts(cRes)
      setGradingQueue(gRes)
      setWorkbenchState('ok')

      if (!hasAutoPickedTab.current) {
        hasAutoPickedTab.current = true
        const uCount = uRes?.total ?? uRes?.students?.length ?? 0
        const cCount = cRes?.openCount ?? 0
        const gCount =
          (gRes?.summary?.pendingManualCount ?? 0) +
          (gRes?.summary?.openAppealsCount ?? 0) +
          (gRes?.summary?.pendingAssignmentCount ?? 0)
        if (uCount > 0) setActiveTab('unassigned')
        else if (cCount > 0) setActiveTab('conflicts')
        else if (gCount > 0) setActiveTab('tasks')
      }
    } catch {
      setWorkbenchState('error')
    }
  }, [])

  const loadAnalytics = useCallback(async () => {
    setAnalyticsState('loading')
    try {
      const [aRes, compRes, schedRes] = await Promise.all([
        apiFetch<AdminAnalyticsResponse>('/api/admin/analytics').catch(() => null),
        apiFetch<CompetencyOverviewResponse>('/api/admin/competency/overview').catch(() => null),
        apiFetch<AdminScheduleCapacityItem[] | { schedules?: AdminScheduleCapacityItem[] }>('/api/admin/schedules').catch(
          () => null
        ),
      ])
      if (!aRes && !compRes && !schedRes) {
        setAnalyticsState('error')
        return
      }
      setAnalytics(aRes)
      setCompetency(compRes)
      const list = Array.isArray(schedRes) ? schedRes : Array.isArray(schedRes?.schedules) ? schedRes.schedules : []
      setSchedules(list)
      setAnalyticsState('ok')
    } catch {
      setAnalyticsState('error')
    }
  }, [])

  useEffect(() => {
    void loadToday()
    void loadWorkbench()
    void loadAnalytics()
  }, [loadToday, loadWorkbench, loadAnalytics])

  const todaySessions = useMemo(() => {
    const today = getTodayVnIso()
    return sessions
      .filter((s) => getSessionDateIso(s) === today && !s.isCancelled)
      .sort((a, b) => (a.startTime || a.time || '').localeCompare(b.startTime || b.time || ''))
  }, [sessions])

  const missingLinkSessions = useMemo(() => {
    return sessions.filter((s) => !s.isCancelled && !s.meetLink)
  }, [sessions])

  return (
    <div className="space-y-5">
      {/* Compact Executive Command Strip */}
      <header className="tq-surface flex flex-col justify-between gap-4 px-5 py-4 lg:flex-row lg:items-center">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="tq-status-info inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold">
              <span className="size-1.5 rounded-full bg-[#086FB5] dark:bg-[#8EC5FF]" aria-hidden="true" />
              Trung tâm điều hành học vụ
            </span>
            {todayLabel && (
              <span className="text-xs font-medium capitalize text-[#5F6B7E] dark:text-slate-400 tabular-nums">
                {todayLabel}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h1 className="academy-page-title mb-0 text-[#182033] dark:text-white">
              Admin Command Center
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5F6B7E] dark:text-slate-400 tabular-nums">
              <span>
                <strong className="font-bold text-[#182033] dark:text-slate-100">{fmtNumber(activeCourseCount)}</strong> khóa đang mở
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-bold text-[#182033] dark:text-slate-100">{fmtNumber(schedules.length)}</strong> lớp học
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-bold text-[#182033] dark:text-slate-100">
                  {typeof adminStats?.totalUsers === 'number' ? fmtNumber(adminStats.totalUsers) : '—'}
                </strong> thành viên
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-bold text-[#182033] dark:text-slate-100">{fmtNumber(totalLessons)}</strong> bài giảng
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap shrink-0 items-center gap-2">
          <Link
            href={`${ROUTES.admin_schedules}?tab=unassigned`}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0A54C2] px-3.5 text-xs font-semibold text-white no-underline hover:bg-[#0844A0] active:scale-[0.98] transition-[background-color,transform] duration-150 ${FOCUS}`}
          >
            <DuotoneIcon name="bolt" size={16} />
            Xếp lớp nhanh
          </Link>
          <Link
            href={`${ROUTES.admin_schedules}?tab=timetable`}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E4EAF2] dark:border-white/12 bg-white dark:bg-[#172130] px-3.5 text-xs font-semibold text-[#182033] dark:text-slate-100 no-underline hover:border-[#0A54C2]/40 hover:text-[#0A54C2] active:scale-[0.98] transition-[color,border-color,transform] duration-150 ${FOCUS}`}
          >
            <DuotoneIcon name="calendar_month" size={16} />
            Thời khóa biểu
          </Link>
        </div>
      </header>

      {/* Row 1: Priority Operational KPI Strip */}
      <AdminKpiStrip
        adminState={adminState}
        adminStats={adminStats}
        onRetryStats={onRetryStats}
        assignedCount={unassigned?.summary?.assigned ?? 0}
        pendingManualCount={gradingQueue?.summary?.pendingManualCount ?? 0}
        openAppealsCount={gradingQueue?.summary?.openAppealsCount ?? 0}
        pendingAssignmentCount={gradingQueue?.summary?.pendingAssignmentCount ?? 0}
        missingLinkCount={missingLinkSessions.length}
        onSelectTab={setActiveTab}
        activeTab={activeTab}
      />

      {/* Row 2: 2-Zone Operational Grid (Main Workbench + Analytics | Right Rail) */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.85fr)_minmax(310px,1fr)]">
        <div className="min-w-0 space-y-5">
          <AdminActionWorkbench
            activeTab={activeTab}
            onTabChange={setActiveTab}
            state={workbenchState}
            onRefresh={() => {
              void loadWorkbench()
              void loadToday()
              onRetryStats()
            }}
            unassigned={unassigned}
            conflicts={conflicts}
            gradingQueue={gradingQueue}
            missingLinkSessions={missingLinkSessions}
          />

          <AdminTrainingAnalytics
            state={analyticsState}
            onRetry={loadAnalytics}
            competency={competency}
            analytics={analytics}
            schedules={schedules}
          />
        </div>

        <AdminRightRail
          ttState={ttState}
          todaySessions={todaySessions}
          onRetryToday={loadToday}
          atRiskStudents={competency?.atRiskStudents || []}
          notifications={notifications}
        />
      </div>
    </div>
  )
}
