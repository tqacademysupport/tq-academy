'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import DuotoneIcon from '@/components/ui/DuotoneIcon'
import { EmptyBlock, ErrorBlock, SkeletonBlock } from '@/components/ui/StateBlocks'
import { ROUTES } from '@/lib/constants'
import { getSessionCode, getSessionInstructor, type TimetableSession } from '@/components/schedule/types'
import {
  fmtNumber,
  type GradingQueueResponse,
  type LoadState,
  type ScheduleConflictsResponse,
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
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A54C2] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#111A27]'

function norm(s: string) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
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
  const q = norm(search.trim())

  const unassignedList = unassigned?.students || []
  const conflictList = (conflicts?.items || []).filter((item) => !item.status || item.status === 'OPEN')
  const openAppeals = (gradingQueue?.appeals || []).filter((a) => a.status === 'PENDING')
  const examQueue = gradingQueue?.examQueue || []
  const assignmentQueue = gradingQueue?.assignmentQueue || []

  const taskTotal = openAppeals.length + examQueue.length + assignmentQueue.length + missingLinkSessions.length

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

  const tabs: Array<{ id: WorkbenchTab; label: string; count: number; icon: string }> = [
    { id: 'unassigned', label: 'Chờ xếp lớp', count: unassigned?.total ?? unassignedList.length, icon: 'groups' },
    { id: 'conflicts', label: 'Phản hồi lịch mở', count: conflicts?.openCount ?? conflictList.length, icon: 'event_busy' },
    { id: 'tasks', label: 'Việc cần xử lý', count: taskTotal, icon: 'pending_actions' },
  ]

  return (
    <section aria-labelledby="admin-workbench-title" className="tq-surface overflow-hidden">
      {/* Header + Filter Bar */}
      <div className="flex flex-col gap-3 border-b border-[#E4EAF2] dark:border-white/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="admin-workbench-title" className="tq-section-title mb-0">
              Không gian xử lý học vụ trực tiếp
            </h2>
            {taskTotal + (unassigned?.total ?? 0) + (conflicts?.openCount ?? 0) > 0 && (
              <span className="tq-status-hot shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-bold tabular-nums">
                {fmtNumber(taskTotal + (unassigned?.total ?? 0) + (conflicts?.openCount ?? 0))} đầu việc mở
              </span>
            )}
          </div>
          <p className="mb-0 mt-0.5 text-xs text-[#5F6B7E] dark:text-slate-400">
            Theo dõi trực tiếp học viên chờ trung tâm xếp lớp, phản hồi lịch, hàng chờ chấm/phúc khảo và buổi thiếu link.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-52">
            <DuotoneIcon
              name="search"
              size={15}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#7A899D]"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Lọc nhanh..."
              aria-label="Lọc nhanh danh sách học vụ"
              className="h-8.5 w-full rounded-xl border border-[#E4EAF2] dark:border-white/12 bg-[#F7F9FC] dark:bg-[#172130] pl-8 pr-2.5 text-xs text-[#182033] dark:text-white placeholder:text-[#7A899D] focus:border-[#0A54C2] focus:bg-white dark:focus:bg-[#1B283B] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Làm mới dữ liệu học vụ"
            title="Làm mới"
            className={`grid size-8.5 shrink-0 place-items-center rounded-xl border border-[#E4EAF2] dark:border-white/12 bg-white dark:bg-[#172130] text-[#5F6B7E] dark:text-slate-300 hover:border-[#0A54C2]/40 hover:text-[#0A54C2] ${FOCUS}`}
          >
            <DuotoneIcon name="refresh" size={16} />
          </button>
        </div>
      </div>

      {/* Tab Strip */}
      <div
        role="tablist"
        aria-label="Danh mục việc học vụ cần xử lý"
        className="flex flex-wrap gap-1.5 border-b border-[#E4EAF2] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/[0.02] px-5 py-2.5"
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
              className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${FOCUS} ${
                active
                  ? 'bg-[#0A54C2] text-white shadow-xs'
                  : 'bg-white dark:bg-[#172130] text-[#475569] dark:text-slate-300 border border-[#E4EAF2] dark:border-white/10 hover:border-[#0A54C2]/40 hover:text-[#0A54C2]'
              }`}
            >
              <DuotoneIcon name={tab.icon} size={15} active={active} />
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-bold leading-none tabular-nums ${
                  active
                    ? 'bg-white/20 text-white'
                    : tab.count > 0
                    ? 'bg-[#FFF0E7] text-[#C2410C] dark:bg-[#F05A28]/20 dark:text-[#FF9C73]'
                    : 'bg-[#EEF3F9] text-[#5F6B7E] dark:bg-white/10 dark:text-slate-400'
                }`}
              >
                {fmtNumber(tab.count)}
              </span>
            </button>
          )
        })}
      </div>

      {/* Tab Content */}
      <div className="p-5">
        {state === 'loading' ? (
          <SkeletonBlock rows={3} className="h-14" />
        ) : state === 'error' ? (
          <ErrorBlock message="Không tải được hàng chờ học vụ. Vui lòng thử lại." onRetry={onRefresh} />
        ) : activeTab === 'unassigned' ? (
          filteredUnassigned.length === 0 ? (
            <EmptyBlock
              icon="check_circle"
              title={q ? 'Không tìm thấy học viên khớp bộ lọc' : 'Tất cả học viên đã được trung tâm xếp lớp'}
              hint={
                q
                  ? 'Thử xóa từ khóa tìm kiếm để xem toàn bộ hàng chờ.'
                  : `Hiện có ${fmtNumber(unassigned?.summary?.assigned ?? 0)} học viên đã vào lớp ổn định. Trung tâm chủ động sắp xếp ca học khi có học viên mới.`
              }
              action={
                <Link
                  href={`${ROUTES.admin_schedules}?tab=unassigned`}
                  className="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-3.5 text-xs font-semibold text-[#0A54C2] dark:text-[#8EC5FF] no-underline hover:border-[#0A54C2]/50"
                >
                  Mở quản lý xếp lớp
                  <DuotoneIcon name="arrow_forward" size={14} />
                </Link>
              }
            />
          ) : (
            <div className="tq-table-wrap">
              <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E4EAF2] dark:border-white/10 text-[11px] font-semibold uppercase tracking-wide text-[#5F6B7E] dark:text-slate-400">
                    <th className="py-2.5 pr-3">Học viên</th>
                    <th className="py-2.5 px-3">Khóa học</th>
                    <th className="py-2.5 px-3">Tình trạng</th>
                    <th className="py-2.5 pl-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2F7] dark:divide-white/[0.08]">
                  {filteredUnassigned.slice(0, 6).map((s) => (
                    <tr key={s.id || s.enrollmentId} className="hover:bg-[#F8FAFD] dark:hover:bg-white/[0.02]">
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-[#182033] dark:text-white">{s.studentName || s.name || 'Học viên'}</div>
                        <div className="text-[11px] text-[#5F6B7E] dark:text-slate-400 tabular-nums">
                          {s.studentCode ? `Mã HV: ${s.studentCode}` : s.email || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[#182033] dark:text-slate-200">{s.courseTitle || '—'}</td>
                      <td className="py-3 px-3">
                        <span className="tq-status-hot inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-semibold">
                          {s.waitingType === 'NO_SHIFT' ? 'Chưa gán ca' : 'Chờ xếp lớp'}
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <Link
                          href={`${ROUTES.admin_schedules}?tab=unassigned`}
                          className="inline-flex h-7.5 items-center rounded-lg bg-[#0A54C2] px-2.5 text-[11.5px] font-semibold text-white no-underline hover:bg-[#0844A0]"
                        >
                          Xếp lớp
                        </Link>
                      </td>
                    </tr>
                  ))}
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
                  className="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-3.5 text-xs font-semibold text-[#0A54C2] dark:text-[#8EC5FF] no-underline hover:border-[#0A54C2]/50"
                >
                  Xem lịch sử phản hồi
                  <DuotoneIcon name="arrow_forward" size={14} />
                </Link>
              }
            />
          ) : (
            <ul className="m-0 list-none divide-y divide-[#EDF2F7] dark:divide-white/[0.08] p-0">
              {filteredConflicts.slice(0, 6).map((item) => (
                <li key={item.id} className="flex flex-col gap-2.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] font-bold text-[#182033] dark:text-white">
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
                    className="inline-flex h-8 shrink-0 items-center rounded-lg bg-[#F05A28] px-3 text-xs font-semibold text-white no-underline hover:bg-[#D94A1C]"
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
          <div className="space-y-3">
            {filteredAppeals.map((appeal) => (
              <div
                key={appeal.id}
                className="flex flex-col gap-3 rounded-xl border border-[#F05A28]/30 bg-[#FFF8F4] dark:border-[#F05A28]/35 dark:bg-[#F05A28]/[0.08] p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="tq-status-hot rounded-full px-2 py-0.5 text-[10.5px] font-bold">
                      Phúc khảo đang mở
                    </span>
                    <span className="text-xs font-bold text-[#182033] dark:text-white">
                      {appeal.user?.name || 'Học viên'}
                    </span>
                    {appeal.user?.studentCode && (
                      <span className="rounded-md border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-[#182033] dark:text-slate-200 tabular-nums">
                        {appeal.user.studentCode}
                      </span>
                    )}
                    {typeof appeal.previousScore === 'number' && (
                      <span className="text-[11px] font-semibold text-[#5F6B7E] dark:text-slate-300 tabular-nums">
                        Điểm hiện tại: {appeal.previousScore}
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
                  className="inline-flex h-8.5 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0A54C2] px-3.5 text-xs font-semibold text-white no-underline hover:bg-[#0844A0]"
                >
                  Xử lý phúc khảo
                  <DuotoneIcon name="arrow_forward" size={14} />
                </Link>
              </div>
            ))}

            {filteredExamQueue.slice(0, 4).map((item) => (
              <div
                key={item.id || item.attemptId}
                className="flex flex-col gap-2.5 rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#F9FBFE] dark:bg-white/[0.03] p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="tq-status-info rounded-full px-2 py-0.5 text-[10.5px] font-bold">
                      Chờ chấm tự luận
                    </span>
                    <span className="text-xs font-bold text-[#182033] dark:text-white">
                      {item.studentName || 'Học viên'}
                    </span>
                  </div>
                  <p className="mb-0 truncate text-xs text-[#5F6B7E] dark:text-slate-300">
                    {item.examTitle || 'Bài thi'} {item.courseTitle ? `· ${item.courseTitle}` : ''}
                  </p>
                </div>
                <Link
                  href={ROUTES.competency}
                  className="inline-flex h-8 shrink-0 items-center rounded-lg border border-[#0A54C2]/30 bg-white dark:bg-[#172130] px-3 text-xs font-semibold text-[#0A54C2] dark:text-[#8EC5FF] no-underline hover:bg-[#EAF2FF] dark:hover:bg-[#132A47]"
                >
                  Chấm theo Rubric
                </Link>
              </div>
            ))}

            {filteredMissingLinks.slice(0, 4).map((s, idx) => (
              <div
                key={s.key || s.id || `ml-${idx}`}
                className="flex flex-col gap-2.5 rounded-xl border border-amber-300/60 dark:border-amber-500/30 bg-amber-50/60 dark:bg-amber-950/20 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-900/40 px-2 py-0.5 text-[10.5px] font-bold text-amber-800 dark:text-amber-200">
                      <DuotoneIcon name="link_off" size={12} />
                      Buổi thiếu link Meet
                    </span>
                    <span className="tq-badge">{getSessionCode(s)}</span>
                    <span className="text-xs font-semibold text-[#182033] dark:text-white tabular-nums">
                      {s.time || s.startTime || '—'}
                    </span>
                  </div>
                  <p className="mb-0 truncate text-xs text-[#5F6B7E] dark:text-slate-300">
                    {s.courseTitle} · {getSessionInstructor(s)}
                  </p>
                </div>
                <Link
                  href={`${ROUTES.admin_schedules}?tab=timetable`}
                  className="inline-flex h-8 shrink-0 items-center rounded-lg bg-[#0A54C2] px-3 text-xs font-semibold text-white no-underline hover:bg-[#0844A0]"
                >
                  Bổ sung link
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
