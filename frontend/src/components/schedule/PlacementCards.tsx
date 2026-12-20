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

const button = 'inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700'
const primary = `${button} bg-[#146B34] !text-white hover:bg-[#10562A] disabled:opacity-50`
const secondary = `${button} border border-outline-variant text-on-surface hover:bg-surface-container`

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
}: {
  placements: StudentPlacement[]
  sessions: TimetableSession[]
  onReported: () => void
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
        return (
          <article key={item.enrollmentId} className="min-w-0 space-y-3 rounded-xl border border-outline-variant bg-surface p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="min-w-0 break-words text-base font-bold">{item.courseTitle}</h3>
              <span className="rounded-full border border-outline-variant bg-surface-container-low px-2.5 py-0.5 text-xs font-bold">{STATE_LABEL[item.placementState]}</span>
            </div>

            {item.placementState === 'WAITING_CLASS' && (
              <p className="text-sm text-on-surface-variant">Bạn đã mua khóa học. Trung tâm đang xếp lớp và sẽ gửi lịch chính thức qua email và tại mục Lịch học.</p>
            )}
            {item.placementState === 'WAITING_PUBLISH' && (
              <p className="text-sm text-on-surface-variant">Trung tâm đã xếp lớp cho bạn. Lịch chính thức sẽ được gửi sau.</p>
            )}
            {item.placementState === 'SELF_PACED' && (
              <p className="text-sm text-on-surface-variant">Khóa tự học, bạn học theo thời gian của mình.</p>
            )}
            {item.placementState === 'PUBLISHED' && (
              <dl className="grid gap-2 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-on-surface-variant">{next ? 'Buổi tiếp theo' : 'Lịch lớp'}</dt>
                  <dd className="break-words font-semibold">
                    {next
                      ? `${getWeekdayViFromIso(nextDate)}, ${formatDateVi(nextDate)} · ${next.time}`
                      : [schedule?.days, schedule?.time].filter(Boolean).join(' · ') || 'Đang cập nhật'}
                  </dd>
                </div>
                <div>
                  <dt className="text-on-surface-variant">Giảng viên</dt>
                  <dd className="break-words font-semibold">{(next ? getSessionInstructor(next) : schedule?.instructorName) || 'Đang cập nhật'}</dd>
                </div>
                <div>
                  <dt className="text-on-surface-variant">Phòng học</dt>
                  <dd className="break-words font-semibold">{next?.room || schedule?.room || 'Đang cập nhật'}</dd>
                </div>
              </dl>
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

            <div className="flex flex-wrap gap-2">
              {item.placementState === 'WAITING_CLASS' && (
                <>
                  <SurfaceLink surface="lms" href={ROUTES.orders} className={primary}>Xem đơn hàng</SurfaceLink>
                  <ContactLink />
                </>
              )}
              {item.placementState === 'WAITING_PUBLISH' && <ContactLink />}
              {item.placementState === 'SELF_PACED' && <Link href={learnHref} className={primary}>Vào học</Link>}
              {item.placementState === 'PUBLISHED' && (
                next?.meetLink
                  ? <a href={next.meetLink} target="_blank" rel="noopener noreferrer" className={primary}>Vào học</a>
                  : <Link href={learnHref} className={primary}>Vào học</Link>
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
