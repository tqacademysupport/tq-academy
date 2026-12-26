'use client'

import { useEffect, useMemo, useState } from 'react'
import { LmsApiError } from '@/lib/lmsFetch'
import { formatDateTimeVi } from '@/lib/lmsFetch'
import { btnPrimary, inputCls } from '@/components/ui/StateBlocks'
import {
  ATTENDANCE_META,
  ATTENDANCE_ORDER,
  cockpitFetch,
  initials,
  type AttendanceAuditLog,
  type AttendanceStatus,
  type AttendanceSummary,
  type RosterEntry,
} from './cockpitTypes'

interface Props {
  scheduleId: string
  sessionDate: string
  roster: RosterEntry[]
  summary?: AttendanceSummary | null
  auditLogs: AttendanceAuditLog[]
  onSaved: (next: { attendanceSummary?: AttendanceSummary | null; attendanceAuditLogs?: AttendanceAuditLog[] }) => void
}

export const TONE_CLS: Record<'ok' | 'info' | 'warn' | 'bad', { solid: string; soft: string; dot: string }> = {
  ok: {
    solid: 'bg-[#0E7A5F] border-[#0E7A5F] text-white',
    soft: 'bg-[#0E7A5F]/10 border-[#0E7A5F]/30 text-[#0E7A5F] dark:text-[#6ee7a0]',
    dot: 'bg-[#0E7A5F]',
  },
  info: {
    solid: 'bg-[#0A54C2] border-[#0A54C2] text-white',
    soft: 'bg-[#0A54C2]/10 border-[#0A54C2]/30 text-[#0A54C2] dark:text-[#8ec5ff]',
    dot: 'bg-[#0A54C2]',
  },
  warn: {
    solid: 'bg-[#B45309] border-[#B45309] text-white',
    soft: 'bg-[#B45309]/10 border-[#B45309]/30 text-[#B45309] dark:text-[#fbbf24]',
    dot: 'bg-[#B45309]',
  },
  bad: {
    solid: 'bg-[#BE123C] border-[#BE123C] text-white',
    soft: 'bg-[#BE123C]/10 border-[#BE123C]/30 text-[#BE123C] dark:text-[#fda4af]',
    dot: 'bg-[#BE123C]',
  },
}

type Draft = { status: AttendanceStatus | null; note: string }

export default function AttendanceCockpitCard({ scheduleId, sessionDate, roster, summary, auditLogs, onSaved }: Props) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [dirty, setDirty] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [q, setQ] = useState('')
  const [noteOpen, setNoteOpen] = useState<string | null>(null)

  useEffect(() => {
    const next: Record<string, Draft> = {}
    for (const r of roster) {
      const raw = r.attendance?.status ?? r.status ?? null
      const status: AttendanceStatus | null = raw && raw !== 'UNMARKED' ? (raw as AttendanceStatus) : null
      next[r.userId] = { status, note: r.attendance?.note ?? r.note ?? '' }
    }
    setDrafts(next)
    setDirty(new Set())
  }, [roster, sessionDate])

  useEffect(() => {
    setMsg(null)
  }, [sessionDate])

  const live = useMemo(() => {
    const c = { PRESENT: 0, LATE: 0, EXCUSED: 0, ABSENT: 0, unmarked: 0 }
    for (const r of roster) {
      const s = drafts[r.userId]?.status
      if (s) c[s] += 1
      else c.unmarked += 1
    }
    const total = roster.length
    const attended = c.PRESENT + c.LATE
    return { ...c, total, rate: total ? Math.round((attended / total) * 100) : 0 }
  }, [drafts, roster])

  const setStatus = (userId: string, status: AttendanceStatus) => {
    setDrafts((d) => ({ ...d, [userId]: { status, note: d[userId]?.note ?? '' } }))
    setDirty((s) => new Set(s).add(userId))
    setMsg(null)
  }
  const setNote = (userId: string, note: string) => {
    setDrafts((d) => ({ ...d, [userId]: { status: d[userId]?.status ?? null, note } }))
    setDirty((s) => new Set(s).add(userId))
  }
  const markAllPresent = () => {
    setDrafts((d) => {
      const n = { ...d }
      for (const r of roster) n[r.userId] = { status: 'PRESENT', note: n[r.userId]?.note ?? '' }
      return n
    })
    setDirty(new Set(roster.map((r) => r.userId)))
    setMsg(null)
  }

  const save = async () => {
    const entries = roster
      .filter((r) => dirty.has(r.userId) && drafts[r.userId]?.status)
      .map((r) => ({ userId: r.userId, status: drafts[r.userId].status as AttendanceStatus, note: drafts[r.userId].note.trim() || undefined }))
    if (!entries.length) {
      setMsg({ ok: false, text: 'Chưa có thay đổi nào để lưu.' })
      return
    }
    setSaving(true)
    setMsg(null)
    try {
      const res = await cockpitFetch<{ updatedCount?: number; attendanceSummary?: AttendanceSummary; attendanceAuditLogs?: AttendanceAuditLog[] }>(
        `/api/instructor/cockpit/${scheduleId}/attendance`,
        { method: 'PUT', json: { sessionDate, entries } },
      )
      setDirty(new Set())
      setMsg({ ok: true, text: `Đã lưu điểm danh cho ${res.updatedCount ?? entries.length} học viên.` })
      onSaved({ attendanceSummary: res.attendanceSummary, attendanceAuditLogs: res.attendanceAuditLogs })
    } catch (e) {
      setMsg({ ok: false, text: e instanceof LmsApiError ? e.message : 'Không lưu được điểm danh.' })
    } finally {
      setSaving(false)
    }
  }

  const filtered = roster.filter((r) => {
    const s = q.trim().toLowerCase()
    return !s || r.name.toLowerCase().includes(s) || (r.studentCode || '').toLowerCase().includes(s)
  })

  const kpis: { key: string; label: string; value: string | number; tone: 'ok' | 'info' | 'warn' | 'bad' }[] = [
    { key: 'p', label: 'Có mặt', value: live.PRESENT, tone: 'ok' },
    { key: 'l', label: 'Đi muộn', value: live.LATE, tone: 'warn' },
    { key: 'e', label: 'Vắng có phép', value: live.EXCUSED, tone: 'info' },
    { key: 'a', label: 'Vắng không phép', value: live.ABSENT, tone: 'bad' },
  ]

  return (
    <section data-name="attendance" aria-labelledby="cockpit-attendance-title" className="tq-card min-w-0 p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="cockpit-attendance-title" className="tq-section-title">Điểm danh &amp; Chuyên cần</h2>
          <p className="mt-0.5 text-xs text-[color:var(--lms-ink-muted)]">Điểm danh thủ công bởi giảng viên — lưu lịch sử chỉnh sửa</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setHistoryOpen(true)} className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[color:var(--lms-border)] bg-[color:var(--lms-surface)] px-3 text-xs font-semibold text-[color:var(--lms-ink)] hover:border-[#0A54C2]/50">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">history</span>
            Lịch sử chỉnh sửa{auditLogs.length ? ` (${auditLogs.length})` : ''}
          </button>
        </div>
      </header>

      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {kpis.map((k) => (
          <div
            key={k.key}
            data-attendance-kpi={k.key}
            className="flex min-w-0 flex-col justify-between rounded-xl border border-[color:var(--lms-border)] bg-[color:var(--lms-surface-subtle)] px-2.5 py-2.5"
          >
            <div className="flex items-center gap-1 text-[10.5px] font-semibold leading-tight text-[color:var(--lms-ink-muted)]">
              <span className={`h-2 w-2 shrink-0 rounded-full ${TONE_CLS[k.tone].dot}`} aria-hidden="true" />
              <span className="whitespace-nowrap" title={k.label}>{k.label}</span>
            </div>
            <div className="mt-1.5 text-xl font-bold leading-none tabular-nums text-[color:var(--lms-ink)]">{k.value}</div>
          </div>
        ))}
        <div
          data-attendance-kpi="rate"
          className="col-span-2 flex min-w-0 flex-col justify-between rounded-xl border border-[#0A54C2]/30 bg-[#0A54C2]/10 px-3 py-2.5 sm:col-span-1"
        >
          <div className="whitespace-nowrap truncate text-[11px] font-semibold leading-tight text-[color:var(--lms-ink-muted)]">
            Tỷ lệ chuyên cần
          </div>
          <div className="mt-1.5 text-xl font-bold leading-none tabular-nums text-[#0A54C2] dark:text-[#8ec5ff]">{live.rate}%</div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[color:var(--lms-border)]" role="progressbar" aria-valuenow={live.rate} aria-valuemin={0} aria-valuemax={100} aria-label="Tỷ lệ chuyên cần">
            <div className="h-full rounded-full bg-[#0E7A5F]" style={{ width: `${live.rate}%` }} />
          </div>
        </div>
      </div>
      {live.unmarked > 0 && (
        <p className="mt-2 text-xs text-[color:var(--lms-ink-muted)]">
          Còn <b className="tabular-nums">{live.unmarked}</b>/{live.total} học viên chưa điểm danh{summary?.total ? '' : '.'}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm học viên theo tên hoặc mã…" aria-label="Tìm học viên" className={`${inputCls} min-w-0 flex-1 sm:max-w-xs`} />
        <button type="button" onClick={markAllPresent} disabled={!roster.length} className="min-h-9 rounded-xl border border-[#0E7A5F]/40 bg-[#0E7A5F]/10 px-3 text-xs font-bold text-[#0E7A5F] hover:bg-[#0E7A5F]/20 disabled:opacity-50 dark:text-[#6ee7a0]">
          Đánh dấu tất cả Có mặt
        </button>
        <button type="button" onClick={save} disabled={saving || !dirty.size} className={`${btnPrimary} min-h-9`}>
          {saving ? 'Đang lưu…' : `Lưu điểm danh${dirty.size ? ` (${dirty.size})` : ''}`}
        </button>
      </div>
      {msg && (
        <div role={msg.ok ? 'status' : 'alert'} className={`mt-3 rounded-xl border px-3 py-2 text-xs font-semibold ${msg.ok ? TONE_CLS.ok.soft : TONE_CLS.bad.soft}`}>{msg.text}</div>
      )}

      {!roster.length ? (
        <p className="mt-4 rounded-xl border border-dashed border-[color:var(--lms-border-strong)] p-6 text-center text-sm text-[color:var(--lms-ink-muted)]">Lớp chưa có học viên để điểm danh.</p>
      ) : (
        <ul className="mt-3 grid gap-2 lg:grid-cols-2">
          {filtered.map((r) => {
            const d = drafts[r.userId]
            const tone = d?.status ? ATTENDANCE_META[d.status].tone : null
            return (
              <li key={r.userId} className="min-w-0 rounded-xl border border-[color:var(--lms-border)] bg-[color:var(--lms-surface)] p-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span aria-hidden="true" className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${tone ? TONE_CLS[tone].soft : 'border-[color:var(--lms-border-strong)] bg-[color:var(--lms-surface-subtle)] text-[color:var(--lms-ink-muted)]'}`}>
                    {initials(r.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[color:var(--lms-ink)]">{r.name}</p>
                    <p className="truncate text-[11px] text-[color:var(--lms-ink-muted)]">{r.studentCode || r.email || '—'}</p>
                  </div>
                  <button type="button" onClick={() => setNoteOpen(noteOpen === r.userId ? null : r.userId)} aria-expanded={noteOpen === r.userId} aria-label={`Ghi chú cho ${r.name}`} className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${d?.note ? 'border-[#0A54C2]/40 text-[#0A54C2] dark:text-[#8ec5ff]' : 'border-[color:var(--lms-border)] text-[color:var(--lms-ink-muted)]'}`}>
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">sticky_note_2</span>
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-4 gap-1.5" role="group" aria-label={`Trạng thái của ${r.name}`}>
                  {ATTENDANCE_ORDER.map((s) => {
                    const active = d?.status === s
                    return (
                      <button
                        key={s}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setStatus(r.userId, s)}
                        className={`min-h-9 rounded-lg border px-1 text-[11.5px] font-bold transition-colors duration-150 motion-reduce:transition-none ${active ? TONE_CLS[ATTENDANCE_META[s].tone].solid : 'border-[color:var(--lms-border)] bg-[color:var(--lms-surface-subtle)] text-[color:var(--lms-ink-muted)] hover:border-[color:var(--lms-border-strong)]'}`}
                      >
                        {ATTENDANCE_META[s].short}
                      </button>
                    )
                  })}
                </div>
                {noteOpen === r.userId && (
                  <input value={d?.note ?? ''} onChange={(e) => setNote(r.userId, e.target.value)} maxLength={200} placeholder="Ghi chú ngắn (lý do, giờ đến…)" aria-label={`Ghi chú điểm danh ${r.name}`} className={`${inputCls} mt-2`} />
                )}
                {noteOpen !== r.userId && d?.note && <p className="mt-1.5 truncate text-[11px] text-[color:var(--lms-ink-muted)]">Ghi chú: {d.note}</p>}
              </li>
            )
          })}
        </ul>
      )}

      {historyOpen && (
        <div className="fixed inset-0 z-[80] flex justify-end bg-black/40" onClick={() => setHistoryOpen(false)}>
          <aside role="dialog" aria-modal="true" aria-label="Lịch sử chỉnh sửa điểm danh" onClick={(e) => e.stopPropagation()} className="flex h-full w-full max-w-md flex-col border-l border-[color:var(--lms-border)] bg-[color:var(--lms-surface)] shadow-xl">
            <div className="flex items-center justify-between gap-2 border-b border-[color:var(--lms-border)] p-4">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[color:var(--lms-ink)]">Lịch sử chỉnh sửa</h3>
                <p className="text-xs text-[color:var(--lms-ink-muted)]">Buổi ngày {sessionDate}</p>
              </div>
              <button type="button" onClick={() => setHistoryOpen(false)} aria-label="Đóng" className="flex h-9 w-9 items-center justify-center rounded-lg border border-[color:var(--lms-border)] text-[color:var(--lms-ink)]">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
              </button>
            </div>
            <ol className="flex-1 space-y-2 overflow-y-auto p-4">
              {!auditLogs.length && <li className="rounded-xl border border-dashed border-[color:var(--lms-border-strong)] p-6 text-center text-sm text-[color:var(--lms-ink-muted)]">Chưa có chỉnh sửa nào cho buổi này.</li>}
              {auditLogs.map((l, i) => {
                const fromSt = (l.previousStatus ?? l.fromStatus) || null
                const toSt = (l.newStatus ?? l.toStatus) || null
                const noteTxt = l.newNote ?? l.note ?? ''
                const actor = l.changedByName || l.actorName || 'Giảng viên'
                return (
                  <li key={l.id ?? i} className="rounded-xl border border-[color:var(--lms-border)] p-3 text-xs">
                    <p className="font-semibold text-[color:var(--lms-ink)]">{l.studentName || 'Học viên'}</p>
                    <p className="mt-1 text-[color:var(--lms-ink-muted)]">
                      {fromSt ? ATTENDANCE_META[fromSt as AttendanceStatus]?.label ?? fromSt : 'Chưa điểm danh'} → <b className="text-[color:var(--lms-ink)]">{toSt ? ATTENDANCE_META[toSt as AttendanceStatus]?.label ?? toSt : '—'}</b>
                    </p>
                    {noteTxt && <p className="mt-1 text-[color:var(--lms-ink-muted)]">Ghi chú: {noteTxt}</p>}
                    <p className="mt-1 text-[11px] text-[color:var(--lms-ink-muted)]">{actor} · {formatDateTimeVi(l.createdAt)}</p>
                  </li>
                )
              })}
            </ol>
          </aside>
        </div>
      )}
    </section>
  )
}
