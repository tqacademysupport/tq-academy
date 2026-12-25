'use client'

import Link from 'next/link'
import DuotoneIcon from '@/components/ui/DuotoneIcon'
import { EmptyBlock, ErrorBlock, SkeletonBlock } from '@/components/ui/StateBlocks'
import { ROUTES } from '@/lib/constants'
import { getSessionCode, getSessionInstructor, type TimetableSession } from '@/components/schedule/types'
import { fmtNumber, type AtRiskStudentItem, type LoadState } from './types'

interface Props {
  ttState: LoadState
  todaySessions: TimetableSession[]
  onRetryToday: () => void
  atRiskStudents: AtRiskStudentItem[]
  notifications: any[]
}

const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A54C2] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#111A27]'

export default function AdminRightRail({
  ttState,
  todaySessions,
  onRetryToday,
  atRiskStudents,
  notifications,
}: Props) {
  return (
    <aside aria-label="Lịch hôm nay và cảnh báo học vụ" className="min-w-0 space-y-5">
      {/* 1. Lịch giảng dạy hôm nay */}
      <section aria-labelledby="admin-today-rail-title" className="tq-surface p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 id="admin-today-rail-title" className="tq-section-title mb-0">
              Lịch dạy hôm nay
            </h2>
            {ttState === 'ok' && <span className="tq-badge">{fmtNumber(todaySessions.length)} buổi</span>}
          </div>
          <Link
            href={`${ROUTES.admin_schedules}?tab=timetable`}
            className={`text-xs font-semibold text-[#0A54C2] dark:text-[#8EC5FF] hover:underline ${FOCUS}`}
          >
            Thời khóa biểu
          </Link>
        </div>

        {ttState === 'loading' ? (
          <SkeletonBlock rows={2} className="h-16" />
        ) : ttState === 'error' ? (
          <ErrorBlock message="Chưa tải được lịch học hôm nay." onRetry={onRetryToday} />
        ) : todaySessions.length === 0 ? (
          <EmptyBlock
            icon="event_available"
            title="Hôm nay chưa có buổi học"
            hint="Các buổi đã hủy không hiển thị tại đây."
          />
        ) : (
          <ol className="m-0 list-none space-y-2.5 p-0">
            {todaySessions.map((s, idx) => {
              const hasLink = Boolean(s.meetLink)
              return (
                <li
                  key={s.key || s.id || `${s.scheduleId}-${s.sessionId || idx}`}
                  className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#FAFBFD] dark:bg-white/[0.03] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A54C2] dark:text-[#8EC5FF] tabular-nums">
                      <DuotoneIcon name="schedule" size={14} />
                      {s.time || s.startTime || '—'}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                        hasLink ? 'tq-status-ok' : 'tq-status-hot'
                      }`}
                    >
                      <DuotoneIcon name={hasLink ? 'videocam' : 'link_off'} size={12} />
                      {hasLink ? 'Có Meet' : 'Thiếu link'}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="tq-badge shrink-0">{getSessionCode(s)}</span>
                    </div>
                    <p className="mb-0 mt-1 line-clamp-2 text-[13px] font-bold text-[#182033] dark:text-white">
                      {s.courseTitle}
                    </p>
                    <p className="mb-0 mt-0.5 truncate text-[11.5px] text-[#5F6B7E] dark:text-slate-400">
                      GV: {getSessionInstructor(s)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-0.5">
                    {hasLink ? (
                      <a
                        href={s.meetLink as string}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-[#0A54C2] px-3 text-xs font-semibold text-white no-underline hover:bg-[#0844A0] ${FOCUS}`}
                      >
                        Mở phòng học
                        <DuotoneIcon name="open_in_new" size={13} />
                      </a>
                    ) : (
                      <Link
                        href={`${ROUTES.admin_schedules}?tab=timetable`}
                        className={`inline-flex h-8 flex-1 items-center justify-center rounded-lg bg-[#F05A28] px-3 text-xs font-semibold text-white no-underline hover:bg-[#D94A1C] ${FOCUS}`}
                      >
                        Bổ sung link ngay
                      </Link>
                    )}
                    <Link
                      href={`${ROUTES.admin_schedules}?tab=timetable`}
                      className={`inline-flex h-8 items-center justify-center rounded-lg border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-2.5 text-xs font-semibold text-[#182033] dark:text-slate-200 no-underline hover:border-[#0A54C2]/40 ${FOCUS}`}
                    >
                      Chi tiết
                    </Link>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </section>

      {/* 2. Cảnh báo học viên cần hỗ trợ */}
      <section aria-labelledby="admin-atrisk-title" className="tq-surface p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 id="admin-atrisk-title" className="tq-section-title mb-0">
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
            className={`text-xs font-semibold text-[#0A54C2] dark:text-[#8EC5FF] hover:underline ${FOCUS}`}
          >
            Hồ sơ năng lực
          </Link>
        </div>

        {atRiskStudents.length === 0 ? (
          <p className="mb-0 rounded-xl border border-dashed border-[#DCE6F2] dark:border-white/10 bg-[#F9FBFE] dark:bg-white/[0.02] px-3.5 py-4 text-xs text-[#5F6B7E] dark:text-slate-400">
            Chưa ghi nhận học viên nào thuộc nhóm cần hỗ trợ sớm.
          </p>
        ) : (
          <ul className="m-0 list-none space-y-2.5 p-0">
            {atRiskStudents.slice(0, 4).map((stu) => (
              <li
                key={stu.userId}
                className="rounded-xl border border-[#F05A28]/25 bg-[#FFF9F6] dark:border-[#F05A28]/30 dark:bg-[#F05A28]/[0.07] p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-bold text-[#182033] dark:text-white">{stu.name}</span>
                  {typeof stu.avgPercent === 'number' && (
                    <span className="shrink-0 text-xs font-bold text-[#C2410C] dark:text-[#FF9C73] tabular-nums">
                      TB {stu.avgPercent.toFixed(1)}%
                    </span>
                  )}
                </div>
                {stu.studentCode && (
                  <div className="font-mono text-[10.5px] font-semibold text-[#5F6B7E] dark:text-slate-400 tabular-nums">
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
        <div className="flex items-center justify-between gap-2">
          <h2 id="admin-notice-rail-title" className="tq-section-title mb-0">
            Bảng tin học vụ
          </h2>
          <Link
            href={ROUTES.notifications}
            className={`text-xs font-semibold text-[#0A54C2] dark:text-[#8EC5FF] hover:underline ${FOCUS}`}
          >
            Tất cả
          </Link>
        </div>

        {notifications.length === 0 ? (
          <p className="mb-0 rounded-xl border border-dashed border-[#DCE6F2] dark:border-white/10 bg-[#F9FBFE] dark:bg-white/[0.02] px-3.5 py-4 text-xs text-[#5F6B7E] dark:text-slate-400">
            Hiện chưa có thông báo học vụ mới.
          </p>
        ) : (
          <div className="divide-y divide-[#EDF2F7] dark:divide-white/[0.08] border-t border-[#EDF2F7] dark:border-white/[0.08]">
            {notifications.slice(0, 4).map((n) => (
              <div key={n.id} className="space-y-1 py-2.5">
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
