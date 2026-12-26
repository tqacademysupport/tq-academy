'use client'

import { useState } from 'react'
import Link from 'next/link'
import DuotoneIcon from '@/components/ui/DuotoneIcon'
import { EmptyBlock, ErrorBlock, SkeletonBlock } from '@/components/ui/StateBlocks'
import { ROUTES } from '@/lib/constants'
import {
  getSessionCode,
  getSessionDateIso,
  getSessionInstructor,
  type TimetableSession,
} from '@/components/schedule/types'
import { fmtNumber, type AtRiskStudentItem, type LoadState } from './types'

interface Props {
  ttState: LoadState
  todaySessions: TimetableSession[]
  weekSessions: TimetableSession[]
  onRetryToday: () => void
  atRiskStudents: AtRiskStudentItem[]
  notifications: any[]
}

const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#086FB5] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#111A27]'

function fmtShortDate(iso?: string | null) {
  if (!iso || iso.length < 10) return ''
  const [, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}`
}

export default function AdminRightRail({
  ttState,
  todaySessions,
  weekSessions,
  onRetryToday,
  atRiskStudents,
  notifications,
}: Props) {
  const [scope, setScope] = useState<'today' | 'week'>('today')
  const visibleSessions = scope === 'today' ? todaySessions : weekSessions

  return (
    <aside aria-label="Lịch giảng dạy, cảnh báo học viên và bảng tin" className="min-w-0 space-y-5">
      {/* 1. Lịch giảng dạy hôm nay / tuần này */}
      <section aria-labelledby="admin-today-rail-title" className="tq-surface p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="admin-today-rail-title" className="mb-0 text-[15px] font-bold tracking-tight text-[#182033] dark:text-white">
            Lịch giảng dạy
          </h2>
          <div
            role="group"
            aria-label="Phạm vi lịch giảng dạy"
            className="inline-flex rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#F7F9FC] dark:bg-white/[0.04] p-1 text-xs font-semibold"
          >
            <button
              type="button"
              aria-pressed={scope === 'today'}
              onClick={() => setScope('today')}
              className={`h-8 rounded-lg px-3 tabular-nums transition-colors ${FOCUS} ${
                scope === 'today'
                  ? 'bg-white text-[#086FB5] shadow-sm dark:bg-[#132A47] dark:text-[#8EC5FF]'
                  : 'text-[#5F6B7E] hover:text-[#182033] dark:text-slate-400'
              }`}
            >
              Hôm nay ({fmtNumber(todaySessions.length)})
            </button>
            <button
              type="button"
              aria-pressed={scope === 'week'}
              onClick={() => setScope('week')}
              className={`h-8 rounded-lg px-3 tabular-nums transition-colors ${FOCUS} ${
                scope === 'week'
                  ? 'bg-white text-[#086FB5] shadow-sm dark:bg-[#132A47] dark:text-[#8EC5FF]'
                  : 'text-[#5F6B7E] hover:text-[#182033] dark:text-slate-400'
              }`}
            >
              Tuần này ({fmtNumber(weekSessions.length)})
            </button>
          </div>
        </div>

        {ttState === 'loading' ? (
          <SkeletonBlock rows={2} className="h-14" />
        ) : ttState === 'error' ? (
          <ErrorBlock message="Chưa tải được lịch giảng dạy." onRetry={onRetryToday} />
        ) : visibleSessions.length === 0 ? (
          <EmptyBlock
            icon="event_available"
            title={scope === 'today' ? 'Hôm nay chưa có buổi học' : 'Tuần này chưa có buổi học'}
            hint={
              scope === 'today' && weekSessions.length > 0
                ? `Tuần này có ${fmtNumber(weekSessions.length)} buổi học đang mở lịch.`
                : 'Các buổi đã hủy không hiển thị tại đây.'
            }
            action={
              scope === 'today' && weekSessions.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setScope('week')}
                  data-admin-cta="rail"
                  className={`inline-flex h-9 min-h-[36px] items-center justify-center rounded-xl border border-[#DCE6F2] dark:border-white/15 bg-white dark:bg-[#172130] px-4 text-[13px] font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:border-[#086FB5]/50 ${FOCUS}`}
                >
                  Xem {fmtNumber(weekSessions.length)} buổi tuần này
                </button>
              ) : undefined
            }
          />
        ) : (
          <ol className="m-0 list-none divide-y divide-[#EDF1F7] dark:divide-white/[0.08] p-0">
            {visibleSessions.slice(0, 5).map((s, idx) => {
              const hasLink = Boolean(s.meetLink)
              return (
                <li
                  key={s.key || s.id || `${s.scheduleId}-${s.sessionId || idx}`}
                  className="py-3 first:pt-0.5 last:pb-0 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#086FB5] dark:text-[#8EC5FF] tabular-nums">
                      <DuotoneIcon name="schedule" size={14} />
                      {scope === 'week' && (
                        <span className="font-semibold text-[#5F6B7E] dark:text-slate-400">
                          {s.weekday || ''} {fmtShortDate(getSessionDateIso(s))} ·
                        </span>
                      )}
                      {s.time || s.startTime || '—'}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-bold ${
                        hasLink ? 'tq-status-ok' : 'tq-status-hot'
                      }`}
                    >
                      <DuotoneIcon name={hasLink ? 'videocam' : 'link_off'} size={12} />
                      {hasLink ? 'Có link học' : 'Thiếu link'}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="tq-badge shrink-0">{getSessionCode(s)}</span>
                      <span className="truncate text-[13px] font-semibold text-[#182033] dark:text-white" title={s.courseTitle}>
                        {s.courseTitle}
                      </span>
                    </div>
                    <p className="mb-0 mt-1 truncate text-[11.5px] text-[#5F6B7E] dark:text-slate-400">
                      GV: {getSessionInstructor(s)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-0.5">
                    {hasLink ? (
                      <a
                        href={s.meetLink as string}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-admin-cta="rail"
                        className={`inline-flex h-9 min-h-[36px] items-center justify-center gap-1.5 rounded-xl bg-[#086FB5] px-3.5 text-[13px] font-semibold text-white no-underline hover:bg-[#075A94] ${FOCUS}`}
                      >
                        Mở phòng học
                        <DuotoneIcon name="open_in_new" size={13} />
                      </a>
                    ) : (
                      <Link
                        href={`${ROUTES.admin_schedules}?tab=timetable`}
                        data-admin-cta="rail"
                        className={`inline-flex h-9 min-h-[36px] items-center justify-center rounded-xl bg-[#F05A28] px-3.5 text-[13px] font-semibold text-white no-underline hover:bg-[#D94A1C] ${FOCUS}`}
                      >
                        Bổ sung link
                      </Link>
                    )}
                    <Link
                      href={`${ROUTES.admin_schedules}?tab=timetable`}
                      data-admin-cta="rail"
                      className={`inline-flex h-9 min-h-[36px] items-center justify-center rounded-xl border border-[#DCE6F2] dark:border-white/15 bg-white dark:bg-[#172130] px-3.5 text-[13px] font-semibold text-[#182033] dark:text-slate-200 no-underline hover:border-[#086FB5]/45 ${FOCUS}`}
                    >
                      Chi tiết
                    </Link>
                  </div>
                </li>
              )
            })}
          </ol>
        )}

        <div className="border-t border-[#EDF1F7] dark:border-white/[0.08] pt-2.5 text-right">
          <Link
            href={`${ROUTES.admin_schedules}?tab=timetable`}
            className={`text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline ${FOCUS}`}
          >
            Mở thời khóa biểu toàn trường →
          </Link>
        </div>
      </section>

      {/* 2. Cảnh báo học viên cần hỗ trợ — hairline gọn, nhấn thanh cam trái */}
      <section aria-labelledby="admin-atrisk-title" className="tq-surface p-5 space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 id="admin-atrisk-title" className="mb-0 text-[15px] font-bold tracking-tight text-[#182033] dark:text-white">
              Cần hỗ trợ học tập
            </h2>
            {atRiskStudents.length > 0 && (
              <span className="tq-status-hot rounded-full px-2 py-0.5 text-[10.5px] font-bold tabular-nums">
                {fmtNumber(atRiskStudents.length)}
              </span>
            )}
          </div>
          <Link
            href={ROUTES.competency}
            className={`text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline ${FOCUS}`}
          >
            Hồ sơ năng lực
          </Link>
        </div>

        {atRiskStudents.length === 0 ? (
          <p className="mb-0 text-xs text-[#5F6B7E] dark:text-slate-400">
            Chưa ghi nhận học viên nào thuộc nhóm cần hỗ trợ sớm.
          </p>
        ) : (
          <ul className="m-0 list-none divide-y divide-[#EDF1F7] dark:divide-white/[0.08] p-0">
            {atRiskStudents.slice(0, 4).map((stu) => (
              <li key={stu.userId} className="py-2.5 first:pt-0.5 last:pb-0 pl-3 border-l-2 border-l-[#F05A28] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13px] font-semibold text-[#182033] dark:text-white">
                    {stu.name}
                  </span>
                  {typeof stu.avgPercent === 'number' && (
                    <span className="shrink-0 text-xs font-bold text-[#C2410C] dark:text-[#FF9C73] tabular-nums">
                      TB {stu.avgPercent.toFixed(1)}%
                    </span>
                  )}
                </div>
                {stu.studentCode && (
                  <div className="font-mono text-[11px] font-semibold text-[#5F6B7E] dark:text-slate-400 tabular-nums">
                    Mã HV: {stu.studentCode}
                  </div>
                )}
                {stu.reasons && stu.reasons.length > 0 && (
                  <p className="mb-0 text-[11.5px] leading-snug text-[#5F6B7E] dark:text-slate-300">
                    {stu.reasons.join(' ')}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 3. Bảng tin học vụ */}
      <section aria-labelledby="admin-notice-rail-title" className="tq-surface p-5 space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="admin-notice-rail-title" className="mb-0 text-[15px] font-bold tracking-tight text-[#182033] dark:text-white">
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
          <p className="mb-0 text-xs text-[#5F6B7E] dark:text-slate-400">
            Hiện chưa có thông báo học vụ mới.
          </p>
        ) : (
          <div className="divide-y divide-[#EDF1F7] dark:divide-white/[0.08]">
            {notifications.slice(0, 4).map((n) => (
              <div key={n.id} className="space-y-1 py-2.5 first:pt-0.5 last:pb-0">
                <h3 className="mb-0 text-xs font-bold text-[#182033] dark:text-white">{n.title}</h3>
                <p className="mb-0 line-clamp-2 text-[11.5px] text-[#5F6B7E] dark:text-slate-400">{n.content}</p>
                <div className="text-[10.5px] tabular-nums text-[#7A899D] dark:text-slate-500">
                  {new Date(n.createdAt).toLocaleDateString('vi-VN')}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </aside>
  )
}
