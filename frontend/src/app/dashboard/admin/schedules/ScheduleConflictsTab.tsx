'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, apiFetch, invalidateAllScheduleCaches } from '@/components/schedule/types'
import { formatDateTimeVi, formatDateVi } from './types'
import type { AdminScheduleConflict, AdminScheduleConflictsResponse, ScheduleConflictStatus } from './types'

type StatusFilter = ScheduleConflictStatus | 'ALL'

const STATUS_LABEL: Record<StatusFilter, string> = {
  OPEN: 'Đang chờ',
  RESOLVED_KEEP: 'Giữ lớp',
  RESOLVED_TRANSFERRED: 'Đã chuyển',
  ALL: 'Tất cả',
}

const input = 'w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none'

function todayIso() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
}

function classLabel(s: { code: string | null; name: string; days: string; time: string }) {
  return [s.code ? `[${s.code}] ${s.name}` : s.name, s.days, s.time].filter(Boolean).join(' · ')
}

function ResolveForm({ item, onDone, onFull }: {
  item: AdminScheduleConflict
  onDone: (message: string) => void
  onFull: () => void
}) {
  const [decision, setDecision] = useState<'KEEP' | 'TRANSFER'>('KEEP')
  const [toScheduleId, setToScheduleId] = useState('')
  const [effectiveDate, setEffectiveDate] = useState(todayIso)
  const [staffNote, setStaffNote] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const targets = item.openTargetSchedules ?? []
  // Lớp đã chọn có thể vừa hết chỗ sau khi tải lại.
  const target = targets.find((s) => s.id === toScheduleId && s.availableSlots > 0)
  const ready = staffNote.trim() && (decision === 'KEEP' || (target && effectiveDate))

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!ready || sending) return
    setSending(true)
    setError('')
    try {
      const result = await apiFetch<{ success: boolean; emailSummary?: { total?: number; sent?: number; reason?: string } }>(
        `/api/admin/schedule-conflicts/${encodeURIComponent(item.id)}/resolve`,
        {
          method: 'POST',
          body: { decision, staffNote: staffNote.trim(), ...(decision === 'TRANSFER' ? { toScheduleId, effectiveDate } : {}) },
        }
      )
      const email = result.emailSummary
      const emailText = email
        ? ` Email: ${email.sent ?? 0}/${email.total ?? 0} đã gửi.${email.reason ? ` ${email.reason}` : ''}`
        : ''
      onDone(`Đã ${decision === 'TRANSFER' ? 'chuyển lớp' : 'giữ lớp hiện tại'} cho ${item.studentName}.${emailText}`)
    } catch (err) {
      setError(`${err instanceof Error ? err.message : 'Chưa xử lý được.'} Học viên vẫn ở lớp cũ.`)
      setSending(false)
      if (err instanceof ApiError && err.status === 409) onFull()
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 border-t border-outline-variant pt-3">
      <fieldset className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-on-surface">
        <legend className="sr-only">Cách xử lý</legend>
        <label className="inline-flex items-center gap-2">
          <input type="radio" name={`decision-${item.id}`} checked={decision === 'KEEP'} onChange={() => setDecision('KEEP')} />
          Giữ lớp hiện tại
        </label>
        <label className="inline-flex items-center gap-2">
          <input type="radio" name={`decision-${item.id}`} checked={decision === 'TRANSFER'} onChange={() => setDecision('TRANSFER')} />
          Chuyển sang lớp mới cùng khóa
        </label>
      </fieldset>

      {decision === 'TRANSFER' && (
        targets.length === 0 ? (
          <p className="text-sm text-amber-800 dark:text-amber-300">Chưa có lớp cùng khóa còn chỗ để chuyển.</p>
        ) : (
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_200px]">
            <label className="space-y-1 text-xs font-semibold text-on-surface-variant">
              Lớp mới
              <select required className={input} value={toScheduleId} onChange={(e) => setToScheduleId(e.target.value)}>
                <option value="">-- Lớp đích --</option>
                {targets.map((s) => (
                  <option key={s.id} value={s.id} disabled={s.availableSlots <= 0}>
                    {classLabel(s)} — sĩ số {s.enrolledCount}/{s.maxStudents}, còn {s.availableSlots} chỗ
                    {s.instructorName ? ` · ${s.instructorName}` : ''}{s.isPublished ? '' : ' [Nháp]'}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs font-semibold text-on-surface-variant">
              Ngày hiệu lực
              <input type="date" required className={input} value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} />
            </label>
          </div>
        )
      )}

      <label className="block space-y-1 text-xs font-semibold text-on-surface-variant">
        Phản hồi cho học viên
        <textarea required rows={2} className={input} value={staffNote} onChange={(e) => setStaffNote(e.target.value)} />
      </label>
      {error && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">{error}</p>}
      <button type="submit" disabled={!ready || sending} className="btn-primary rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-50">
        {sending ? 'Đang xử lý…' : 'Xác nhận xử lý'}
      </button>
    </form>
  )
}

export default function ScheduleConflictsTab({ courseFilter, refreshKey, onOpenCount, onResolved }: {
  courseFilter: string
  refreshKey: number
  onOpenCount: (count: number) => void
  onResolved: () => Promise<void> | void
}) {
  const [status, setStatus] = useState<StatusFilter>('OPEN')
  const [data, setData] = useState<AdminScheduleConflictsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const latestRequest = useRef(0)
  const allCourses = !courseFilter || courseFilter === 'ALL'

  // silent: tải lại mà không tháo danh sách, để form đang nhập và thông báo lỗi còn nguyên.
  const load = useCallback(async (silent = false) => {
    const requestId = ++latestRequest.current
    if (!silent) setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({ status })
      if (!allCourses) params.set('courseId', courseFilter)
      const result = await apiFetch<AdminScheduleConflictsResponse>(`/api/admin/schedule-conflicts?${params}`)
      if (requestId !== latestRequest.current) return
      setData(result)
      // Huy hiệu trên tab là tổng mọi khóa, nên chỉ cập nhật khi không lọc khóa.
      if (allCourses && typeof result.openCount === 'number') onOpenCount(result.openCount)
    } catch (err) {
      if (requestId !== latestRequest.current) return
      setData(null)
      setError(err instanceof Error ? err.message : 'Không tải được phản hồi lịch.')
    } finally {
      if (requestId === latestRequest.current) setLoading(false)
    }
  }, [status, courseFilter, allCourses, onOpenCount])

  const lastRefreshKey = useRef(refreshKey)
  useEffect(() => {
    const silent = lastRefreshKey.current !== refreshKey
    lastRefreshKey.current = refreshKey
    void load(silent)
  }, [load, refreshKey])

  const counts: Record<StatusFilter, number | undefined> = {
    OPEN: data?.summary?.open,
    RESOLVED_KEEP: data?.summary?.resolvedKeep,
    RESOLVED_TRANSFERRED: data?.summary?.resolvedTransferred,
    ALL: data?.summary ? data.summary.open + data.summary.resolvedKeep + data.summary.resolvedTransferred : undefined,
  }
  const items = data?.items ?? []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(STATUS_LABEL) as StatusFilter[]).map((key) => (
          <button key={key} type="button" aria-pressed={status === key} onClick={() => { setStatus(key); setSuccess('') }}
            className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${status === key ? 'border-primary bg-primary/15 text-primary' : 'border-outline-variant text-on-surface-variant'}`}>
            {STATUS_LABEL[key]}{counts[key] !== undefined ? ` (${counts[key]})` : ''}
          </button>
        ))}
        <button type="button" onClick={() => void load()} className="ml-auto rounded-xl border border-outline-variant px-3 py-1.5 text-xs font-semibold text-on-surface">Làm mới</button>
      </div>

      {success && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/35 dark:text-emerald-200">{success}</p>}

      {loading ? (
        <p role="status" className="rounded-2xl border border-outline-variant bg-surface py-12 text-center text-sm text-on-surface-variant">Đang tải phản hồi lịch…</p>
      ) : error ? (
        <div role="alert" className="space-y-3 rounded-2xl border border-outline-variant bg-surface py-10 px-6 text-center">
          <p className="text-sm font-medium text-on-surface">{error}</p>
          <button type="button" onClick={() => void load()} className="rounded-lg border border-outline-variant px-4 py-2 text-xs font-semibold">Thử lại</button>
        </div>
      ) : items.length === 0 ? (
        <p className="rounded-2xl border border-outline-variant bg-surface py-12 text-center text-sm text-on-surface-variant">
          {status === 'OPEN' ? 'Không có phản hồi lịch nào đang chờ xử lý.' : 'Không có phản hồi lịch nào khớp bộ lọc.'}
        </p>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.id} className="space-y-3 rounded-2xl border border-outline-variant bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 text-xs text-on-surface-variant">
                  <p className="text-sm font-bold text-on-surface">
                    {item.studentName}{item.studentCode ? ` · ${item.studentCode}` : ''}
                  </p>
                  <p className="break-words">{[item.studentEmail, item.studentPhone].filter(Boolean).join(' · ')}</p>
                  <p>Gửi lúc {formatDateTimeVi(item.createdAt)}</p>
                </div>
                <span className="rounded-full border border-outline-variant px-2.5 py-0.5 text-[11px] font-bold text-on-surface">{STATUS_LABEL[item.status] ?? item.status}</span>
              </div>
              <div className="space-y-1 text-sm text-on-surface">
                <p className="break-words"><strong>{item.courseTitle}</strong></p>
                <p className="break-words text-on-surface-variant">
                  Lớp hiện tại: {item.currentSchedule ? `${classLabel(item.currentSchedule)}${item.currentSchedule.isPublished ? '' : ' [Nháp]'}` : 'Chưa có lớp'}
                </p>
                <p className="whitespace-pre-wrap break-words">Lý do: {item.reason}</p>
                {item.followUpNote && <p className="whitespace-pre-wrap break-words">Bổ sung: {item.followUpNote}</p>}
              </div>
              {item.status === 'OPEN' ? (
                <ResolveForm
                  item={item}
                  onFull={() => void load(true)}
                  onDone={(message) => {
                    setSuccess(message)
                    invalidateAllScheduleCaches()
                    // Cha tăng refreshKey nên danh sách được tải lại.
                    void onResolved()
                  }}
                />
              ) : (
                <div className="space-y-1 border-t border-outline-variant pt-3 text-sm text-on-surface-variant">
                  {item.targetSchedule && <p className="break-words">Lớp mới: {classLabel(item.targetSchedule)}</p>}
                  {item.effectiveDate && item.status === 'RESOLVED_TRANSFERRED' && <p>Hiệu lực từ {formatDateVi(item.effectiveDate.slice(0, 10))}</p>}
                  <p className="whitespace-pre-wrap break-words">Phản hồi: {item.staffNote || '—'}</p>
                  {item.resolvedAt && <p>Xử lý lúc {formatDateTimeVi(item.resolvedAt)}</p>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
