'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import DuotoneIcon from '@/components/ui/DuotoneIcon'
import { EmptyBlock, ErrorBlock, SkeletonBlock } from '@/components/ui/StateBlocks'
import { ROUTES } from '@/lib/constants'
import {
  apiFetch,
  getSessionCode,
  getSessionInstructor,
  type AssignStudentsResponse,
  type TimetableSession,
} from '@/components/schedule/types'
import {
  fmtNumber,
  type GradingQueueResponse,
  type LoadState,
  type OpenScheduleSummary,
  type ScheduleConflictsResponse,
  type UnassignedStudentItem,
  type UnassignedStudentsResponse,
  type WorkbenchTab,
} from './types'

interface Props {
  activeTab: WorkbenchTab
  onTabChange: (tab: WorkbenchTab) => void
  state: LoadState
  onRefresh: () => void
  unassigned: UnassignedStudentsResponse | null
  conflicts: ScheduleConflictsResponse | null
  gradingQueue: GradingQueueResponse | null
  missingLinkSessions: TimetableSession[]
}

const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#086FB5] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#111A27]'

function norm(s: string) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

type PriorityLevel = 'P1' | 'P2'

interface UnifiedActionItem {
  key: string
  priority: PriorityLevel
  category: string
  title: string
  meta?: string
  detail?: string
  href: string
  cta: string
  tone: 'hot' | 'primary'
}

export default function AdminActionWorkbench({
  activeTab,
  onTabChange,
  state,
  onRefresh,
  unassigned,
  conflicts,
  gradingQueue,
  missingLinkSessions,
}: Props) {
  const [search, setSearch] = useState('')
  const [pickedScheduleByRow, setPickedScheduleByRow] = useState<Record<string, string>>({})
  const [assigningKey, setAssigningKey] = useState<string | null>(null)
  const [assignNotice, setAssignNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  const q = norm(search.trim())

  const unassignedList = unassigned?.students || []
  const openSchedulesByCourse = unassigned?.openSchedulesByCourse || {}
  const conflictList = (conflicts?.items || []).filter((item) => !item.status || item.status === 'OPEN')
  const openAppeals = (gradingQueue?.appeals || []).filter((a) => a.status === 'PENDING' || a.status === 'IN_REVIEW')
  const examQueue = gradingQueue?.examQueue || []
  const assignmentQueue = gradingQueue?.assignmentQueue || []

  const taskTotal = openAppeals.length + examQueue.length + assignmentQueue.length + missingLinkSessions.length
  const totalOpenItems =
    (unassigned?.total ?? unassignedList.length) +
    (conflicts?.openCount ?? conflictList.length) +
    taskTotal

  const filteredUnassigned = useMemo(() => {
    if (!q) return unassignedList
    return unassignedList.filter((s) =>
      norm(`${s.studentName || s.name || ''} ${s.studentCode || ''} ${s.courseTitle || ''} ${s.email || ''}`).includes(q)
    )
  }, [unassignedList, q])

  const filteredConflicts = useMemo(() => {
    if (!q) return conflictList
    return conflictList.filter((c) =>
      norm(
        `${c.studentName || c.user?.name || ''} ${c.schedule?.code || ''} ${c.schedule?.name || ''} ${c.reason || c.note || ''}`
      ).includes(q)
    )
  }, [conflictList, q])

  const filteredAppeals = useMemo(() => {
    if (!q) return openAppeals
    return openAppeals.filter((a) =>
      norm(`${a.user?.name || ''} ${a.user?.studentCode || ''} ${a.exam?.title || ''} ${a.reason || ''}`).includes(q)
    )
  }, [openAppeals, q])

  const filteredExamQueue = useMemo(() => {
    if (!q) return examQueue
    return examQueue.filter((e) =>
      norm(`${e.studentName || ''} ${e.studentCode || ''} ${e.examTitle || ''} ${e.courseTitle || ''}`).includes(q)
    )
  }, [examQueue, q])

  const filteredMissingLinks = useMemo(() => {
    if (!q) return missingLinkSessions
    return missingLinkSessions.filter((s) =>
      norm(`${s.courseTitle || ''} ${getSessionCode(s)} ${getSessionInstructor(s)}`).includes(q)
    )
  }, [missingLinkSessions, q])

  // Deterministic Action Center priority queue (P1 Khẩn -> P2 Cao, no fabricated AI scores)
  const prioritizedItems = useMemo<UnifiedActionItem[]>(() => {
    const list: UnifiedActionItem[] = []

    // P1: Missing Meet links for active week sessions
    for (let i = 0; i < filteredMissingLinks.length; i++) {
      const s = filteredMissingLinks[i]
      list.push({
        key: `ml-${s.key || s.id || i}`,
        priority: 'P1',
        category: 'Thiếu link phòng học',
        title: `${getSessionCode(s)} · ${s.courseTitle}`,
        meta: `${s.time || s.startTime || '—'} · GV: ${getSessionInstructor(s)}`,
        href: `${ROUTES.admin_schedules}?tab=timetable`,
        cta: 'Bổ sung link',
        tone: 'hot',
      })
    }

    // P1: Open exam appeals awaiting decision
    for (const appeal of filteredAppeals) {
      const code = appeal.user?.studentCode ? `Mã HV: ${appeal.user.studentCode}` : ''
      const score = typeof appeal.previousScore === 'number' ? `Điểm hiện tại: ${appeal.previousScore}` : ''
      list.push({
        key: `ap-${appeal.id}`,
        priority: 'P1',
        category: 'Phúc khảo đang mở',
        title: `${appeal.user?.name || 'Học viên'} · ${appeal.exam?.title || 'Đề thi'}`,
        meta: [code, score].filter(Boolean).join(' · '),
        detail: appeal.reason ? `“${appeal.reason}”` : undefined,
        href: ROUTES.competency,
        cta: 'Xử lý phúc khảo',
        tone: 'primary',
      })
    }

    // P1: Open student schedule conflicts
    for (const item of filteredConflicts) {
      list.push({
        key: `cf-${item.id}`,
        priority: 'P1',
        category: 'Phản hồi vướng lịch',
        title: `${item.studentName || item.user?.name || 'Học viên'}${item.schedule?.code ? ` · ${item.schedule.code}` : ''}`,
        detail: item.reason || item.note || 'Đề nghị trung tâm xem xét sắp xếp lại ca học.',
        href: `${ROUTES.admin_schedules}?tab=conflicts`,
        cta: 'Xử lý lịch',
        tone: 'hot',
      })
    }

    // P2: Unassigned students waiting for class assignment
    for (const s of filteredUnassigned) {
      list.push({
        key: `ua-${s.id || s.enrollmentId}`,
        priority: 'P2',
        category: 'Chờ xếp lớp',
        title: `${s.studentName || s.name || 'Học viên'} · ${s.courseTitle || 'Khóa học'}`,
        meta: s.studentCode ? `Mã HV: ${s.studentCode}` : s.email || undefined,
        href: `${ROUTES.admin_schedules}?tab=unassigned`,
        cta: 'Xếp lớp',
        tone: 'primary',
      })
    }

    // P2: Pending manual exam grading
    for (const e of filteredExamQueue) {
      list.push({
        key: `ex-${e.id || e.attemptId}`,
        priority: 'P2',
        category: 'Chờ chấm tự luận',
        title: `${e.studentName || 'Học viên'} · ${e.examTitle || 'Bài thi'}`,
        meta: e.courseTitle || undefined,
        href: ROUTES.competency,
        cta: 'Chấm bài',
        tone: 'primary',
      })
    }

    return list
  }, [filteredMissingLinks, filteredAppeals, filteredConflicts, filteredUnassigned, filteredExamQueue])

  const handleQuickAssign = async (row: UnassignedStudentItem, options: OpenScheduleSummary[]) => {
    const rowKey = row.enrollmentId || row.id
    const targetScheduleId = pickedScheduleByRow[rowKey] || options[0]?.id
    if (!targetScheduleId || !row.userId) return
    setAssigningKey(rowKey)
    setAssignNotice(null)
    try {
      const res = await apiFetch<AssignStudentsResponse>(
        `/api/admin/schedules/${encodeURIComponent(targetScheduleId)}/assign-students`,
        {
          method: 'POST',
          body: JSON.stringify({ userIds: [row.userId], notifyEmail: true }),
        }
      )
      if (res?.assignedCount > 0) {
        setAssignNotice({ kind: 'ok', text: `Đã xếp ${row.studentName || row.name || 'học viên'} vào lớp thành công.` })
        onRefresh()
      } else {
        setAssignNotice({ kind: 'err', text: res?.skipped?.[0]?.reason || 'Không thể xếp lớp cho học viên này.' })
      }
    } catch (err: any) {
      setAssignNotice({ kind: 'err', text: err?.message || 'Xếp lớp thất bại, vui lòng thử lại.' })
    } finally {
      setAssigningKey(null)
    }
  }

  const tabs: Array<{ id: WorkbenchTab; label: string; count: number }> = [
    { id: 'all', label: 'Tất cả ưu tiên', count: totalOpenItems },
    { id: 'unassigned', label: 'Chờ xếp lớp', count: unassigned?.total ?? unassignedList.length },
    { id: 'conflicts', label: 'Phản hồi lịch', count: conflicts?.openCount ?? conflictList.length },
    { id: 'tasks', label: 'Chấm & Thiếu link', count: taskTotal },
  ]

  const renderPriorityBadge = (priority: PriorityLevel) => (
    <span
      className={`inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[10.5px] font-bold tracking-tight ${
        priority === 'P1' ? 'tq-status-hot' : 'tq-status-info'
      }`}
    >
      {priority === 'P1' ? 'P1 · Khẩn' : 'P2 · Cao'}
    </span>
  )

  return (
    <section aria-labelledby="admin-workbench-title" className="tq-surface overflow-hidden">
      {/* Compact Header + Search */}
      <div className="flex flex-col gap-3 px-5 pt-5 pb-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="admin-workbench-title" className="mb-0 text-[15.5px] font-bold tracking-tight text-[#182033] dark:text-white">
          Trung tâm xử lý học vụ
        </h2>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-60">
            <DuotoneIcon
              name="search"
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#7A899D]"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Lọc học viên, lớp, đề thi..."
              aria-label="Lọc nhanh danh sách học vụ"
              className="h-9 min-h-[36px] w-full rounded-xl border border-[#E4EAF2] dark:border-white/12 bg-[#F7F9FC] dark:bg-[#172130] pl-9 pr-3 text-xs text-[#182033] dark:text-white placeholder:text-[#7A899D] focus:border-[#086FB5] focus:bg-white dark:focus:bg-[#1B283B] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Làm mới dữ liệu học vụ"
            title="Làm mới"
            className={`grid size-9 min-h-[36px] min-w-[36px] shrink-0 place-items-center rounded-xl border border-[#E4EAF2] dark:border-white/12 bg-white dark:bg-[#172130] text-[#5F6B7E] dark:text-slate-300 hover:border-[#086FB5]/45 hover:text-[#086FB5] dark:hover:text-[#8EC5FF] ${FOCUS}`}
          >
            <DuotoneIcon name="refresh" size={17} />
          </button>
        </div>
      </div>

      {/* Clean Underline Tabs */}
      <div
        role="tablist"
        aria-label="Danh mục việc học vụ cần xử lý"
        className="flex gap-1 overflow-x-auto border-b border-[#E4EAF2] dark:border-white/10 px-5 hide-scrollbar"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => onTabChange(tab.id)}
              className={`relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors duration-150 ${FOCUS} ${
                active
                  ? 'border-[#086FB5] text-[#086FB5] dark:border-[#60A5FA] dark:text-[#8EC5FF]'
                  : 'border-transparent text-[#5F6B7E] dark:text-slate-400 hover:text-[#182033] dark:hover:text-white'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-bold leading-none tabular-nums ${
                  tab.count > 0
                    ? active
                      ? 'bg-[#086FB5] text-white dark:bg-[#60A5FA] dark:text-[#0B111A]'
                      : 'bg-[#FFF0E7] text-[#C2410C] dark:bg-[#F05A28]/20 dark:text-[#FF9C73]'
                    : 'bg-[#F1F5FA] text-[#5F6B7E] dark:bg-white/10 dark:text-slate-400'
                }`}
              >
                {fmtNumber(tab.count)}
              </span>
            </button>
          )
        })}
      </div>

      {/* Tab Content */}
      <div className="px-5 py-4">
        {assignNotice && (
          <div
            role="status"
            className={`mb-3 flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
              assignNotice.kind === 'ok'
                ? 'tq-status-ok'
                : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200'
            }`}
          >
            <span>{assignNotice.text}</span>
            <button type="button" onClick={() => setAssignNotice(null)} aria-label="Đóng thông báo">
              <DuotoneIcon name="close" size={14} />
            </button>
          </div>
        )}

        {state === 'loading' ? (
          <SkeletonBlock rows={3} className="h-14" />
        ) : state === 'error' ? (
          <ErrorBlock message="Không tải được hàng chờ học vụ. Vui lòng thử lại." onRetry={onRefresh} />
        ) : activeTab === 'all' ? (
          prioritizedItems.length === 0 ? (
            <EmptyBlock
              icon="check_circle"
              title={q ? 'Không có mục nào khớp bộ lọc' : 'Không có đầu việc ưu tiên đang chờ'}
              hint="Mọi học viên chờ xếp lớp, phản hồi lịch, phúc khảo và link phòng học đều đang ổn định."
            />
          ) : (
            <ul className="m-0 list-none divide-y divide-[#EDF1F7] dark:divide-white/[0.08] p-0">
              {prioritizedItems.slice(0, 8).map((item) => (
                <li
                  key={item.key}
                  className="flex flex-col gap-3 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {renderPriorityBadge(item.priority)}
                      <span className="text-[11.5px] font-semibold text-[#5F6B7E] dark:text-slate-400">
                        {item.category}
                      </span>
                      {item.meta && (
                        <span className="text-[11.5px] font-medium text-[#5F6B7E] dark:text-slate-400 tabular-nums">
                          · {item.meta}
                        </span>
                      )}
                    </div>
                    <p className="mb-0 text-[13.5px] font-semibold text-[#182033] dark:text-white leading-snug">
                      {item.title}
                    </p>
                    {item.detail && (
                      <p className="mb-0 line-clamp-2 text-xs text-[#5F6B7E] dark:text-slate-300">
                        {item.detail}
                      </p>
                    )}
                  </div>
                  <Link
                    href={item.href}
                    data-admin-cta="workbench"
                    className={`inline-flex h-9 min-h-[36px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-[13px] font-semibold text-white no-underline transition-[background-color,transform] duration-150 active:scale-[0.98] ${FOCUS} ${
                      item.tone === 'hot'
                        ? 'bg-[#F05A28] hover:bg-[#D94A1C]'
                        : 'bg-[#086FB5] hover:bg-[#075A94]'
                    }`}
                  >
                    <span>{item.cta}</span>
                    <DuotoneIcon name="arrow_forward" size={15} />
                  </Link>
                </li>
              ))}
            </ul>
          )
        ) : activeTab === 'unassigned' ? (
          filteredUnassigned.length === 0 ? (
            <EmptyBlock
              icon="check_circle"
              title={q ? 'Không tìm thấy học viên khớp bộ lọc' : 'Tất cả học viên đã được trung tâm xếp lớp'}
              hint={
                q
                  ? 'Thử xóa từ khóa tìm kiếm để xem toàn bộ hàng chờ.'
                  : `Hiện có ${fmtNumber(unassigned?.summary?.assigned ?? 0)} học viên đã vào lớp ổn định.`
              }
              action={
                <Link
                  href={`${ROUTES.admin_schedules}?tab=unassigned`}
                  data-admin-cta="workbench"
                  className="inline-flex h-9 min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-[#DCE6F2] dark:border-white/15 bg-white dark:bg-[#172130] px-4 text-[13px] font-semibold text-[#086FB5] dark:text-[#8EC5FF] no-underline hover:border-[#086FB5]/50"
                >
                  Mở quản lý xếp lớp
                  <DuotoneIcon name="arrow_forward" size={15} />
                </Link>
              }
            />
          ) : (
            <div className="tq-table-wrap">
              <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E4EAF2] dark:border-white/10 text-[11px] font-semibold uppercase tracking-wide text-[#5F6B7E] dark:text-slate-400">
                    <th className="py-2 pr-3">Học viên</th>
                    <th className="py-2 px-3">Khóa học</th>
                    <th className="py-2 px-3">Lớp mở</th>
                    <th className="py-2 pl-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1F7] dark:divide-white/[0.08]">
                  {filteredUnassigned.slice(0, 6).map((s) => {
                    const rowKey = s.enrollmentId || s.id
                    const options = s.courseId ? openSchedulesByCourse[s.courseId] || [] : []
                    const picked = pickedScheduleByRow[rowKey] || options[0]?.id || ''
                    const busy = assigningKey === rowKey
                    return (
                      <tr key={rowKey} className="hover:bg-[#F7F9FC] dark:hover:bg-white/[0.02]">
                        <td className="py-3 pr-3 align-middle">
                          <div className="font-semibold text-[#182033] dark:text-white">
                            {s.studentName || s.name || 'Học viên'}
                          </div>
                          <div className="text-[11px] text-[#5F6B7E] dark:text-slate-400 tabular-nums">
                            {s.studentCode ? `Mã HV: ${s.studentCode}` : s.email || '—'}
                          </div>
                        </td>
                        <td className="py-3 px-3 align-middle text-[#182033] dark:text-slate-200">
                          {s.courseTitle || '—'}
                        </td>
                        <td className="py-3 px-3 align-middle">
                          {options.length > 0 ? (
                            <select
                              aria-label={`Chọn lớp cho ${s.studentName || s.name || 'học viên'}`}
                              value={picked}
                              onChange={(e) =>
                                setPickedScheduleByRow((prev) => ({ ...prev, [rowKey]: e.target.value }))
                              }
                              className="h-9 min-h-[36px] w-full max-w-[190px] rounded-xl border border-[#DCE6F2] dark:border-white/15 bg-white dark:bg-[#172130] px-2.5 text-xs text-[#182033] dark:text-white"
                            >
                              {options.map((sc) => (
                                <option key={sc.id} value={sc.id}>
                                  {sc.code || sc.name} ({sc.enrolledCount ?? 0}/{sc.maxStudents ?? 0})
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-[11px] font-medium text-[#C2410C] dark:text-[#FF9C73]">
                              Chưa có lớp mở
                            </span>
                          )}
                        </td>
                        <td className="py-3 pl-3 text-right align-middle">
                          {options.length > 0 && s.userId ? (
                            <button
                              type="button"
                              disabled={busy || !picked}
                              onClick={() => void handleQuickAssign(s, options)}
                              data-admin-cta="workbench"
                              className={`inline-flex h-9 min-h-[36px] items-center justify-center rounded-xl bg-[#086FB5] hover:bg-[#075A94] px-3.5 text-[13px] font-semibold text-white disabled:opacity-50 ${FOCUS}`}
                            >
                              {busy ? 'Đang xếp...' : 'Xếp lớp'}
                            </button>
                          ) : (
                            <Link
                              href={`${ROUTES.admin_schedules}?tab=unassigned`}
                              data-admin-cta="workbench"
                              className="inline-flex h-9 min-h-[36px] items-center justify-center rounded-xl bg-[#086FB5] px-3.5 text-[13px] font-semibold text-white no-underline hover:bg-[#075A94]"
                            >
                              Xếp lớp
                            </Link>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === 'conflicts' ? (
          filteredConflicts.length === 0 ? (
            <EmptyBlock
              icon="event_available"
              title={q ? 'Không có phản hồi lịch khớp bộ lọc' : 'Chưa có phản hồi vướng lịch nào đang mở'}
              hint={`Đã xử lý giữ lịch: ${fmtNumber(conflicts?.summary?.resolvedKeep ?? 0)} · Đã chuyển lớp: ${fmtNumber(conflicts?.summary?.resolvedTransferred ?? 0)}.`}
              action={
                <Link
                  href={`${ROUTES.admin_schedules}?tab=conflicts`}
                  data-admin-cta="workbench"
                  className="inline-flex h-9 min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-[#DCE6F2] dark:border-white/15 bg-white dark:bg-[#172130] px-4 text-[13px] font-semibold text-[#086FB5] dark:text-[#8EC5FF] no-underline hover:border-[#086FB5]/50"
                >
                  Xem lịch sử phản hồi
                  <DuotoneIcon name="arrow_forward" size={15} />
                </Link>
              }
            />
          ) : (
            <ul className="m-0 list-none divide-y divide-[#EDF1F7] dark:divide-white/[0.08] p-0">
              {filteredConflicts.slice(0, 6).map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-2.5 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {renderPriorityBadge('P1')}
                      <span className="text-[13.5px] font-semibold text-[#182033] dark:text-white">
                        {item.studentName || item.user?.name || 'Học viên'}
                      </span>
                      {item.schedule?.code && <span className="tq-badge">{item.schedule.code}</span>}
                    </div>
                    <p className="mb-0 text-xs text-[#5F6B7E] dark:text-slate-400">
                      {item.reason || item.note || 'Báo vướng lịch học hiện tại'}
                    </p>
                  </div>
                  <Link
                    href={`${ROUTES.admin_schedules}?tab=conflicts`}
                    data-admin-cta="workbench"
                    className={`inline-flex h-9 min-h-[36px] shrink-0 items-center justify-center rounded-xl bg-[#F05A28] px-4 text-[13px] font-semibold text-white no-underline hover:bg-[#D94A1C] ${FOCUS}`}
                  >
                    Xử lý ngay
                  </Link>
                </li>
              ))}
            </ul>
          )
        ) : filteredAppeals.length === 0 &&
          filteredExamQueue.length === 0 &&
          assignmentQueue.length === 0 &&
          filteredMissingLinks.length === 0 ? (
          <EmptyBlock
            icon="task_alt"
            title={q ? 'Không có đầu việc khớp bộ lọc' : 'Không còn bài chấm, phúc khảo hay buổi thiếu link'}
            hint="Mọi bài thi tự luận, yêu cầu phúc khảo và link phòng học tuần này đều đã được xử lý."
          />
        ) : (
          <ul className="m-0 list-none divide-y divide-[#EDF1F7] dark:divide-white/[0.08] p-0">
            {filteredAppeals.map((appeal) => (
              <li
                key={appeal.id}
                className="flex flex-col gap-3 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {renderPriorityBadge('P1')}
                    <span className="text-[11.5px] font-semibold text-[#5F6B7E] dark:text-slate-400">
                      Phúc khảo đang mở
                    </span>
                    {appeal.user?.studentCode && (
                      <span className="font-mono text-[11px] font-bold text-[#182033] dark:text-slate-200 tabular-nums">
                        · Mã HV: {appeal.user.studentCode}
                      </span>
                    )}
                    {typeof appeal.previousScore === 'number' && (
                      <span className="text-[11.5px] font-semibold text-[#5F6B7E] dark:text-slate-300 tabular-nums">
                        · Điểm hiện tại: {appeal.previousScore}
                      </span>
                    )}
                  </div>
                  <p className="mb-0 text-[13.5px] font-semibold text-[#182033] dark:text-white leading-snug">
                    {appeal.user?.name || 'Học viên'} ·{' '}
                    <span className="text-[#086FB5] dark:text-[#8EC5FF]">{appeal.exam?.title || 'Đề thi'}</span>
                  </p>
                  <p className="mb-0 line-clamp-2 text-xs text-[#5F6B7E] dark:text-slate-300">
                    “{appeal.reason}”
                  </p>
                </div>
                <Link
                  href={ROUTES.competency}
                  data-admin-cta="workbench"
                  className={`inline-flex h-9 min-h-[36px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#086FB5] px-4 text-[13px] font-semibold text-white no-underline hover:bg-[#075A94] ${FOCUS}`}
                >
                  Xử lý phúc khảo
                  <DuotoneIcon name="arrow_forward" size={15} />
                </Link>
              </li>
            ))}

            {filteredExamQueue.slice(0, 4).map((item) => (
              <li
                key={item.id || item.attemptId}
                className="flex flex-col gap-2.5 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {renderPriorityBadge('P2')}
                    <span className="text-[11.5px] font-semibold text-[#5F6B7E] dark:text-slate-400">
                      Chờ chấm tự luận
                    </span>
                  </div>
                  <p className="mb-0 text-[13.5px] font-semibold text-[#182033] dark:text-white">
                    {item.studentName || 'Học viên'} · {item.examTitle || 'Bài thi'}
                  </p>
                  {item.courseTitle && (
                    <p className="mb-0 text-xs text-[#5F6B7E] dark:text-slate-400">{item.courseTitle}</p>
                  )}
                </div>
                <Link
                  href={ROUTES.competency}
                  data-admin-cta="workbench"
                  className={`inline-flex h-9 min-h-[36px] shrink-0 items-center justify-center whitespace-nowrap rounded-xl border border-[#DCE6F2] dark:border-white/15 bg-white dark:bg-[#172130] px-4 text-[13px] font-semibold text-[#086FB5] dark:text-[#8EC5FF] no-underline hover:border-[#086FB5]/50 ${FOCUS}`}
                >
                  Chấm bài
                </Link>
              </li>
            ))}

            {filteredMissingLinks.slice(0, 4).map((s, idx) => (
              <li
                key={s.key || s.id || `ml-${idx}`}
                className="flex flex-col gap-2.5 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {renderPriorityBadge('P1')}
                    <span className="tq-badge">{getSessionCode(s)}</span>
                    <span className="text-xs font-semibold text-[#182033] dark:text-white tabular-nums">
                      {s.time || s.startTime || '—'}
                    </span>
                  </div>
                  <p className="mb-0 text-[13px] font-semibold text-[#182033] dark:text-white">
                    {s.courseTitle}
                  </p>
                  <p className="mb-0 text-xs text-[#5F6B7E] dark:text-slate-400">
                    GV: {getSessionInstructor(s)}
                  </p>
                </div>
                <Link
                  href={`${ROUTES.admin_schedules}?tab=timetable`}
                  data-admin-cta="workbench"
                  className={`inline-flex h-9 min-h-[36px] shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-[#F05A28] px-4 text-[13px] font-semibold text-white no-underline hover:bg-[#D94A1C] ${FOCUS}`}
                >
                  Bổ sung link
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
