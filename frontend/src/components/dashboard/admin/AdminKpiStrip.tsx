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
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A54C2] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0B1120]'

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
    statusLabel: string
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
      statusLabel: (waitingClass ?? 0) > 0 ? 'Ưu tiên xử lý' : 'Ổn định',
      hot: (waitingClass ?? 0) > 0,
      tab: 'unassigned',
    },
    {
      id: 'conflicts',
      label: 'Phản hồi lịch mở',
      value: openConflicts,
      icon: 'event_busy',
      subline: 'Yêu cầu báo vướng lịch từ học viên',
      statusLabel: (openConflicts ?? 0) > 0 ? 'Cần phản hồi' : 'Ổn định',
      hot: (openConflicts ?? 0) > 0,
      tab: 'conflicts',
    },
    {
      id: 'grading',
      label: 'Chờ chấm & Phúc khảo',
      value: gradingTotal,
      icon: 'pending_actions',
      subline: `Phúc khảo mở: ${fmtNumber(openAppealsCount)} · Tự luận: ${fmtNumber(pendingManualCount)}`,
      statusLabel: gradingTotal > 0 ? 'Cần duyệt ngay' : 'Không tồn đọng',
      hot: gradingTotal > 0,
      tab: 'tasks',
    },
    {
      id: 'ops',
      label: 'Thiếu link & Đối soát',
      value: adminState === 'ok' ? opsWatchTotal : null,
      icon: 'videocam',
      subline: `Thiếu link: ${fmtNumber(missingLinks)} · Đối soát: ${fmtNumber(needsReview)}`,
      statusLabel: opsWatchTotal > 0 ? 'Cần kiểm tra' : 'Sẵn sàng',
      hot: opsWatchTotal > 0,
      href: (needsReview ?? 0) > 0 ? `${ROUTES.admin_operations}?status=NEEDS_REVIEW` : `${ROUTES.admin_schedules}?tab=timetable`,
    },
  ]

  return (
    <section aria-label="Chỉ số điều hành ưu tiên" className="space-y-2.5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const isSelected = Boolean(card.tab && activeTab === card.tab)
          const inner = (
            <div className="flex h-full flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`grid size-8 shrink-0 place-items-center rounded-xl ${
                      card.hot
                        ? 'bg-[#FFF0E7] text-[#C2410C] dark:bg-[#F05A28]/20 dark:text-[#FF9C73]'
                        : 'bg-[#EAF2FF] text-[#086FB5] dark:bg-[#132A47] dark:text-[#8EC5FF]'
                    }`}
                  >
                    <DuotoneIcon name={card.icon} size={18} />
                  </span>
                  <span className="truncate text-xs font-semibold text-[#5F6B7E] dark:text-slate-300">
                    {card.label}
                  </span>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                    card.hot ? 'tq-status-hot' : 'tq-status-ok'
                  }`}
                >
                  {card.statusLabel}
                </span>
              </div>

              <div className="flex items-end justify-between gap-2">
                <div
                  className={`text-[30px] font-bold leading-none tracking-tight tabular-nums ${
                    card.hot ? 'text-[#C2410C] dark:text-[#FF8A5C]' : 'text-[#182033] dark:text-white'
                  }`}
                  aria-busy={adminState === 'loading'}
                >
                  {adminState === 'loading' && card.value === null ? '…' : fmtNumber(card.value)}
                </div>
                <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#0A54C2] dark:text-[#8EC5FF] opacity-85 group-hover:opacity-100">
                  {card.tab ? 'Xem danh sách' : 'Mở xử lý'}
                  <DuotoneIcon name="chevron_right" size={14} />
                </span>
              </div>

              <p className="mb-0 truncate border-t border-[#EDF2F7] dark:border-white/[0.08] pt-2 text-[11px] text-[#5F6B7E] dark:text-slate-400">
                {card.subline}
              </p>
            </div>
          )

          const cardClass = `group relative min-w-0 rounded-2xl border p-4 text-left transition-[border-color,background-color,box-shadow,transform] duration-150 active:scale-[0.99] motion-reduce:transition-none motion-reduce:active:scale-100 ${FOCUS} ${
            card.hot
              ? 'border-[#F05A28]/40 bg-white dark:bg-[#111A27] hover:border-[#F05A28]'
              : isSelected
              ? 'border-[#0A54C2]/45 bg-white dark:bg-[#111A27] shadow-[0_0_0_1px_rgba(10,84,194,0.12)]'
              : 'border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#111A27] hover:border-[#BFD6F5] dark:hover:border-white/20'
          }`

          if (card.tab) {
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onSelectTab(card.tab!)}
                aria-pressed={isSelected}
                className={cardClass}
              >
                {card.hot && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-4 top-0 h-[3px] rounded-b-full bg-[#F05A28]"
                  />
                )}
                {inner}
              </button>
            )
          }

          return (
            <Link key={card.id} href={card.href || ROUTES.admin_operations} className={`${cardClass} block no-underline`}>
              {card.hot && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-4 top-0 h-[3px] rounded-b-full bg-[#F05A28]"
                />
              )}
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
            className="font-bold text-[#0A54C2] dark:text-[#8EC5FF] hover:underline"
          >
            Thử lại
          </button>
        </div>
      )}
    </section>
  )
}
