'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'
import SurfaceLink from '@/components/SurfaceLink'
import { ROUTES } from '@/lib/constants'
import {
  apiFetch,
  formatDateVi,
  getSessionDateIso,
  getSessionInstructor,
  getWeekdayViFromIso,
  type StudentPlacement,
  type TimetableSession,
} from './types'

const button = 'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-xs sm:text-[13px] font-semibold transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A54C2] no-underline'
const primaryLive = `${button} bg-[#0A54C2] !text-white hover:bg-[#0844A0] disabled:opacity-50`
const primary = `${button} bg-[#146B34] !text-white hover:bg-[#10562A] disabled:opacity-50`
const secondary = `${button} border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-white/[0.04] text-on-surface hover:bg-surface-container`

function isValidMeetUrl(url?: string | null): url is string {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim())
}

export interface CourseProgressHint {
  percent: number
  completed?: number
  total?: number
}

const STATE_LABEL: Record<StudentPlacement['placementState'], string> = {
  WAITING_CLASS: 'Chờ xếp lớp',
  WAITING_PUBLISH: 'Chờ công bố lịch',
  PUBLISHED: 'Đã có lịch',
  SELF_PACED: 'Đã mở quyền học',
}

function ContactLink() {
  return <SurfaceLink surface="storefront" href="/contact" className={secondary}>Liên hệ học vụ</SurfaceLink>
}

function ReportDialog({ placement, close, done }: { placement: StudentPlacement; close: () => void; done: (updated: boolean) => void }) {
  const modal = useRef<HTMLDialogElement>(null)
  const title = useId()
  const field = useId()
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const open = placement.openConflictRequest
  const schedule = placement.currentSchedule

  useEffect(() => {
    const dialog = modal.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!text.trim() || sending) return
    setSending(true)
    setError('')
    try {
      const result = await apiFetch<{ success: boolean; updatedExisting: boolean }>('/api/my/schedule-conflicts', {
        method: 'POST',
        body: { enrollmentId: placement.enrollmentId, courseId: placement.courseId, reason: text.trim() },
      })
      done(result.updatedExisting)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa gửi được. Vui lòng thử lại.')
      setSending(false)
    }
  }

  return (
    <dialog ref={modal} aria-labelledby={title} onCancel={(event) => { event.preventDefault(); close() }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl border border-outline-variant bg-surface p-0 text-on-surface shadow-xl backdrop:bg-slate-950/55">
      <form onSubmit={submit} className="space-y-4 p-5 sm:p-6">
        <h2 id={title} className="text-xl font-bold">Báo lịch không phù hợp</h2>
        <p className="text-sm text-on-surface-variant">
          Dùng khi lịch của cả lớp bị vướng. Nếu chỉ nghỉ một buổi, hãy gửi <Link href={ROUTES.attendance} className="font-semibold underline">đơn xin vắng</Link>.
        </p>
        <div className="space-y-1 rounded-lg border border-outline-variant p-3 text-sm">
          <p className="text-on-surface-variant">Lớp hiện tại</p>
          <p className="break-words font-semibold">{placement.courseTitle}</p>
          {schedule && <p className="break-words">{[schedule.code, schedule.name, schedule.days, schedule.time].filter(Boolean).join(' · ')}</p>}
        </div>
        {open && (
          <div className="space-y-1 rounded-lg bg-surface-container-low p-3 text-sm">
            <p className="whitespace-pre-wrap break-words"><strong>Đã gửi:</strong> {open.reason}</p>
            {open.followUpNote && <p className="whitespace-pre-wrap break-words"><strong>Đã bổ sung:</strong> {open.followUpNote}</p>}
            {open.staffNote && <p className="whitespace-pre-wrap break-words"><strong>Học vụ phản hồi:</strong> {open.staffNote}</p>}
          </div>
        )}
        <div className="space-y-1">
          <label htmlFor={field} className="block text-sm font-semibold">{open ? 'Bổ sung thông tin' : 'Bạn vướng gì với lịch này?'}</label>
          <textarea id={field} required autoFocus rows={4} value={text} onChange={(e) => setText(e.target.value)}
            placeholder="Ví dụ: Tối thứ 3 tôi bận đi làm đến 21:00."
            className="w-full rounded-md border border-outline-variant bg-surface text-sm text-on-surface" />
        </div>
        {error && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={secondary} onClick={close}>Đóng</button>
          <button type="submit" className={primary} disabled={sending || !text.trim()}>{sending ? 'Đang gửi…' : 'Gửi học vụ'}</button>
        </div>
      </form>
    </dialog>
  )
}

export default function PlacementCards({
  placements,
  sessions,
  onReported,
  progressByCourse,
  onOpenSession,
}: {
  placements: StudentPlacement[]
  sessions: TimetableSession[]
  onReported: () => void
  progressByCourse?: Record<string, CourseProgressHint>
  onOpenSession?: (session: TimetableSession) => void
}) {
  const [reporting, setReporting] = useState<StudentPlacement | null>(null)
  const [success, setSuccess] = useState('')

  if (!placements.length && !success) return null

  return (
    <div className="space-y-3">
      {success && <p role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">{success}</p>}
      {placements.map((item) => {
        const schedule = item.currentSchedule
        const open = item.openConflictRequest
        const latest = item.latestConflictRequest
        const resolved = !open && latest && (latest.status === 'RESOLVED_KEEP' || latest.status === 'RESOLVED_TRANSFERRED') ? latest : null
        const next = schedule ? sessions.find((session) => session.scheduleId === schedule.id) : undefined
        const learnHref = `/dashboard/learn/${encodeURIComponent(item.courseId)}`
        const nextDate = next ? getSessionDateIso(next) : ''
        const nextSessionTitle = next?.sessionTitle?.trim() || next?.title?.trim() || ''
        const schedMeet = (schedule as { meetLink?: string | null } | null | undefined)?.meetLink
        const liveMeetUrl = isValidMeetUrl(next?.meetLink) ? next.meetLink.trim() : isValidMeetUrl(schedMeet) ? schedMeet.trim() : ''
        const prog = progressByCourse?.[item.courseId]
        return (
          <article key={item.enrollmentId} className="tq-card min-w-0 space-y-3.5 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-[#DCE6F2] dark:border-white/15 bg-[#F4F8FD] dark:bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-bold text-[#0A54C2] dark:text-[#8EC5FF]">
                    {STATE_LABEL[item.placementState]}
                  </span>
                  {schedule?.code && (
                    <span className="rounded-md bg-surface-container px-2 py-0.5 font-mono text-[11px] font-semibold text-on-surface-variant">
                      {schedule.code}
                    </span>
                  )}
                </div>
                <h3 className="min-w-0 break-words text-base font-bold text-on-surface">{item.courseTitle}</h3>
              </div>
              {prog && (
                <div className="w-full sm:w-44 shrink-0 space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-on-surface-variant">
                    <span>Tiến độ khóa học</span>
                    <span className="tabular-nums font-bold text-[#0A54C2] dark:text-[#8EC5FF]">{prog.percent}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E8EFF7] dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-[#0A54C2] dark:bg-[#7DC1FF] transition-[width] duration-500"
                      role="progressbar"
                      aria-label={`Tiến độ ${item.courseTitle}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={prog.percent}
                      style={{ width: `${prog.percent}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {item.placementState === 'WAITING_CLASS' && (
              <p className="text-sm text-on-surface-variant">Bạn đã mua khóa học. Trung tâm đang xếp lớp và sẽ gửi lịch chính thức qua email và tại mục Lịch học.</p>
            )}
            {item.placementState === 'WAITING_PUBLISH' && (
              <p className="text-sm text-on-surface-variant">Trung tâm đã xếp lớp cho bạn. Lịch chính thức sẽ được gửi sau.</p>
            )}
            {item.placementState === 'SELF_PACED' && (
              <p className="text-sm text-on-surface-variant">Khóa tự học, bạn có thể vào phòng học bài giảng bất cứ lúc nào.</p>
            )}
            {item.placementState === 'PUBLISHED' && (
              <div className="space-y-2.5 rounded-xl border border-[#E8EEF5] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/[0.03] p-3.5">
                {next && nextSessionTitle && nextSessionTitle !== item.courseTitle && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#0A54C2] dark:text-[#8EC5FF]">
                      Buổi học tiếp theo: <span className="text-on-surface">{nextSessionTitle}</span>
                    </p>
                    {onOpenSession && (
                      <button
                        type="button"
                        onClick={() => onOpenSession(next)}
                        className="text-xs font-semibold text-[#0A54C2] dark:text-[#8EC5FF] hover:underline"
                      >
                        Chi tiết buổi học
                      </button>
                    )}
                  </div>
                )}
                <dl className="grid gap-2.5 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-on-surface-variant">{next ? 'Thời gian buổi tới' : 'Lịch lớp'}</dt>
                    <dd className="break-words font-semibold tabular-nums">
                      {next
                        ? `${getWeekdayViFromIso(nextDate)}, ${formatDateVi(nextDate)} · ${next.time}`
                        : [schedule?.days, schedule?.time].filter(Boolean).join(' · ') || 'Đang cập nhật'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-on-surface-variant">Giảng viên</dt>
                    <dd className="break-words font-semibold">{(next ? getSessionInstructor(next) : schedule?.instructorName) || 'Đang cập nhật'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-on-surface-variant">Phòng học</dt>
                    <dd className="break-words font-semibold">{next?.room || schedule?.room || 'Đang cập nhật'}</dd>
                  </div>
                </dl>
              </div>
            )}

            {open && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                <p className="font-bold">Đang chờ học vụ xử lý</p>
                <p className="whitespace-pre-wrap break-words">
                  {open.staffNote ? `Phản hồi gần nhất: ${open.staffNote}` : `Bạn đã gửi: ${open.followUpNote || open.reason}`}
                </p>
              </div>
            )}
            {resolved && (
              <div className="rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm">
                <p className="font-bold">
                  {resolved.status === 'RESOLVED_TRANSFERRED' ? 'Đã chuyển lớp' : 'Học vụ giữ lớp hiện tại'}
                  {resolved.status === 'RESOLVED_TRANSFERRED' && resolved.effectiveDate ? ` · hiệu lực từ ${formatDateVi(resolved.effectiveDate.slice(0, 10))}` : ''}
                </p>
                {resolved.staffNote && <p className="whitespace-pre-wrap break-words text-on-surface-variant">{resolved.staffNote}</p>}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {item.placementState === 'WAITING_CLASS' && (
                <>
                  <SurfaceLink surface="lms" href={ROUTES.orders} className={primaryLive}>Xem đơn hàng</SurfaceLink>
                  <ContactLink />
                </>
              )}
              {item.placementState === 'WAITING_PUBLISH' && <ContactLink />}
              {item.placementState === 'SELF_PACED' && (
                <Link href={learnHref} className={primary}>
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">play_circle</span>
                  Tiếp tục bài học
                </Link>
              )}
              {item.placementState === 'PUBLISHED' && (
                <>
                  {liveMeetUrl && (
                    <a href={liveMeetUrl} target="_blank" rel="noopener noreferrer" className={primaryLive}>
                      <span className="material-symbols-outlined text-[17px]" aria-hidden="true">videocam</span>
                      Vào lớp trực tuyến
                    </a>
                  )}
                  <Link href={learnHref} className={primary}>
                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">play_circle</span>
                    Tiếp tục bài học
                  </Link>
                </>
              )}
              {open ? (
                <button type="button" className={secondary} onClick={() => { setSuccess(''); setReporting(item) }}>Xem / Bổ sung yêu cầu</button>
              ) : item.placementState === 'PUBLISHED' && (
                <button type="button" className={secondary} onClick={() => { setSuccess(''); setReporting(item) }}>Báo lịch không phù hợp</button>
              )}
            </div>
          </article>
        )
      })}
      {reporting && (
        <ReportDialog
          placement={reporting}
          close={() => setReporting(null)}
          done={(updated) => {
            setReporting(null)
            setSuccess(updated ? 'Đã bổ sung vào yêu cầu đang mở.' : 'Đã gửi học vụ. Lớp hiện tại vẫn được giữ trong khi chờ xử lý.')
            onReported()
          }}
        />
      )}
    </div>
  )
}
