'use client'

import Link from 'next/link'
import DuotoneIcon from '@/components/ui/DuotoneIcon'
import { ROUTES } from '@/lib/constants'
import { fmtNumber, type LoadState, type WorkbenchTab } from './types'

interface Props {
  adminState: LoadState
  adminStats: any
  onRetryStats: () => void
  assignedCount: number
  pendingManualCount: number
  openAppealsCount: number
  pendingAssignmentCount: number
  missingLinkCount: number
  onSelectTab: (tab: WorkbenchTab) => void
  activeTab: WorkbenchTab
}

const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#086FB5] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0B111A]'

export default function AdminKpiStrip({
  adminState,
  adminStats,
  onRetryStats,
  assignedCount,
  pendingManualCount,
  openAppealsCount,
  pendingAssignmentCount,
  missingLinkCount,
  onSelectTab,
  activeTab,
}: Props) {
  const waitingClass = adminState === 'ok' ? Number(adminStats?.waitingClassCount ?? 0) : null
  const openConflicts = adminState === 'ok' ? Number(adminStats?.openScheduleConflictsCount ?? 0) : null
  const missingLinks =
    adminState === 'ok'
      ? Math.max(Number(adminStats?.upcomingMissingLinkCount ?? 0), missingLinkCount)
      : missingLinkCount
  const needsReview = adminState === 'ok' ? Number(adminStats?.needsReviewOrdersCount ?? 0) : null

  const gradingTotal = pendingManualCount + openAppealsCount + pendingAssignmentCount
  const opsWatchTotal = (missingLinks ?? 0) + (needsReview ?? 0)

  const cards: Array<{
    id: string
    label: string
    value: number | null
    icon: string
    subline: string
    hot: boolean
    tab?: WorkbenchTab
    href?: string
  }> = [
    {
      id: 'waiting',
      label: 'Chờ xếp lớp',
      value: waitingClass,
      icon: 'groups',
      subline: `Đã xếp lớp: ${fmtNumber(assignedCount)} học viên`,
      hot: (waitingClass ?? 0) > 0,
      tab: 'unassigned',
    },
    {
      id: 'conflicts',
      label: 'Phản hồi lịch mở',
      value: openConflicts,
      icon: 'event_busy',
      subline: 'Yêu cầu báo vướng lịch từ học viên',
      hot: (openConflicts ?? 0) > 0,
      tab: 'conflicts',
    },
    {
      id: 'grading',
      label: 'Chấm thi & Phúc khảo',
      value: gradingTotal,
      icon: 'pending_actions',
      subline: `Phúc khảo mở: ${fmtNumber(openAppealsCount)} · Tự luận: ${fmtNumber(pendingManualCount)}`,
      hot: gradingTotal > 0,
      tab: 'tasks',
    },
    {
      id: 'ops',
      label: 'Thiếu link & Đối soát',
      value: adminState === 'ok' ? opsWatchTotal : null,
      icon: 'videocam',
      subline: `Thiếu link: ${fmtNumber(missingLinks)} · Đối soát: ${fmtNumber(needsReview)}`,
      hot: opsWatchTotal > 0,
      href:
        (needsReview ?? 0) > 0
          ? `${ROUTES.admin_operations}?status=NEEDS_REVIEW`
          : `${ROUTES.admin_schedules}?tab=timetable`,
    },
  ]

  return (
    <section aria-label="Chỉ số điều hành ưu tiên" className="space-y-2.5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const isSelected = Boolean(card.tab && activeTab === card.tab)
          const inner = (
            <div className="flex h-full flex-col justify-between gap-2.5">
              {/* Row 1: Full unwrapped KPI label + restrained semantic icon (never truncated at 1280px) */}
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
                      : 'shrink-0 text-[#086FB5] dark:text-[#8EC5FF]'
                  }
                />
              </div>

              {/* Row 2: Crisp large tabular metric + priority indicator ONLY when count > 0 */}
              <div className="flex items-baseline gap-2.5">
                <span
                  className={`text-[32px] font-bold leading-none tracking-tight tabular-nums ${
                    card.hot
                      ? 'text-[#C2410C] dark:text-[#FF9C73]'
                      : 'text-[#182033] dark:text-white'
                  }`}
                  aria-busy={adminState === 'loading'}
                >
                  {adminState === 'loading' && card.value === null ? '…' : fmtNumber(card.value)}
                </span>
                {card.hot && (
                  <span className="tq-status-hot inline-flex items-center rounded-md px-1.5 py-0.5 text-[10.5px] font-bold">
                    Cần xử lý
                  </span>
                )}
              </div>

              {/* Row 3: Concise real breakdown */}
              <p className="mb-0 text-[11.5px] leading-snug text-[#5F6B7E] dark:text-slate-400">
                {card.subline}
              </p>
            </div>
          )

          const cardClass = `group relative min-w-0 rounded-2xl border p-4 text-left transition-[border-color,background-color,box-shadow,transform] duration-150 active:scale-[0.99] motion-reduce:transition-none motion-reduce:active:scale-100 ${FOCUS} ${
            card.hot
              ? 'border-[#F05A28]/45 bg-white dark:bg-[#111A27] hover:border-[#F05A28] shadow-[0_1px_3px_rgba(240,90,40,0.06)] dark:shadow-none'
              : isSelected
              ? 'border-[#086FB5]/55 bg-white dark:bg-[#111A27] shadow-[0_1px_3px_rgba(8,111,181,0.08)] dark:shadow-none'
              : 'border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#111A27] hover:border-[#BFD6F5] dark:hover:border-white/20 shadow-[0_1px_2px_rgba(24,32,51,0.03)] dark:shadow-none'
          }`

          const accentBar = (card.hot || isSelected) && (
            <span
              aria-hidden="true"
              className={`absolute inset-x-0 top-0 h-[2.5px] rounded-t-2xl ${
                card.hot ? 'bg-[#F05A28]' : 'bg-[#086FB5] dark:bg-[#60A5FA]'
              }`}
            />
          )

          if (card.tab) {
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onSelectTab(card.tab!)}
                aria-pressed={isSelected}
                className={cardClass}
              >
                {accentBar}
                {inner}
              </button>
            )
          }

          return (
            <Link
              key={card.id}
              href={card.href || ROUTES.admin_operations}
              className={`${cardClass} block no-underline`}
            >
              {accentBar}
              {inner}
            </Link>
          )
        })}
      </div>

      {adminState === 'error' && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2 text-xs text-rose-800 dark:text-rose-200"
        >
          <span>Chưa tải được số liệu vận hành từ máy chủ — hiển thị “—” thay vì số giả.</span>
          <button
            type="button"
            onClick={onRetryStats}
            className="font-bold text-[#086FB5] dark:text-[#8EC5FF] hover:underline"
          >
            Thử lại
          </button>
        </div>
      )}
    </section>
  )
}
