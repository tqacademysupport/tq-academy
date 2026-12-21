'use client'

import { useCallback, useEffect, useState } from 'react'
import { LmsApiError } from '@/lib/lmsFetch'
import { btnPrimary } from '@/components/ui/StateBlocks'
import { cockpitFetch, fmtDate, pct, reasonsOf, type SessionReport } from './cockpitTypes'

interface Props {
  scheduleId: string
  sessionDate: string
  onClose: () => void
  onChanged?: () => void
}

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: 'ok' | 'bad' | 'info' }) {
  const color = tone === 'ok' ? 'text-[#0E7A5F] dark:text-[#6ee7a0]' : tone === 'bad' ? 'text-[#BE123C] dark:text-[#fda4af]' : 'text-[color:var(--lms-ink)]'
  return (
    <div className="rounded-xl border border-[color:var(--lms-border)] bg-[color:var(--lms-surface-subtle)] px-3 py-2">
      <p className="text-[11px] font-semibold text-[color:var(--lms-ink-muted)]">{label}</p>
      <p className={`mt-0.5 text-lg font-bold tabular-nums ${color}`}>{value}</p>
    </div>
  )
}

export default function SessionSummaryReportModal({ scheduleId, sessionDate, onClose, onChanged }: Props) {
  const [report, setReport] = useState<SessionReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [shared, setShared] = useState(false)
  const [archived, setArchived] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const r = await cockpitFetch<SessionReport>(`/api/instructor/cockpit/${scheduleId}/report?sessionDate=${encodeURIComponent(sessionDate)}`)
      setReport(r)
      setShared(Boolean(r.sharedWithStudents ?? r.sessionNote?.sharedWithStudents))
      setArchived(Boolean(r.archivedAt ?? r.sessionNote?.archivedAt))
    } catch (e) {
      setError(e instanceof LmsApiError ? e.message : 'Không tải được báo cáo tổng kết.')
    } finally {
      setLoading(false)
    }
  }, [scheduleId, sessionDate])

  useEffect(() => { load() }, [load])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const patch = async (body: Record<string, unknown>) => {
    setBusy(true)
    setError('')
    try {
      await cockpitFetch(`/api/instructor/cockpit/${scheduleId}/notes`, { method: 'PUT', json: { sessionDate, ...body } })
      onChanged?.()
      return true
    } catch (e) {
      setError(e instanceof LmsApiError ? e.message : 'Không cập nhật được.')
      return false
    } finally {
      setBusy(false)
    }
  }

  const toggleShare = async () => {
    const next = !shared
    if (await patch({ sharedWithStudents: next })) setShared(next)
  }
  const archive = async () => {
    if (await patch({ archive: true })) setArchived(true)
  }

  const a = report?.attendanceSummary
  const attendanceRate = report?.attendanceRate ?? a?.attendanceRate ?? a?.rate
  const topicComp = (report as any)?.contentCompletion ?? report?.topicCompletion
  const topicPct = topicComp?.percent
  const topicDone = topicComp?.completedCount ?? topicComp?.completed ?? 0
  const topicTotal = topicComp?.totalCount ?? topicComp?.total ?? 0
  const stats = (report as any)?.interactionSummary ?? report?.interactionStats
  const polls: any[] = stats?.polls ?? report?.polls ?? []
  const atRisk = report?.atRiskStudents ?? []
  const assignments = report?.assignments ?? []
  const summary = report?.summaryNotes ?? report?.sessionNote?.summaryNotes

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-3 print:static print:bg-transparent print:p-0" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="cockpit-report-title" onClick={(e) => e.stopPropagation()} className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[color:var(--lms-border)] bg-[color:var(--lms-surface)] shadow-2xl print:max-h-none print:max-w-none print:border-0 print:shadow-none">
        <div className="flex items-start justify-between gap-3 border-b border-[color:var(--lms-border)] p-4">
          <div className="min-w-0">
            <h2 id="cockpit-report-title" className="text-lg font-bold text-[color:var(--lms-ink)]">Báo cáo tổng kết buổi giảng</h2>
            <p className="truncate text-xs text-[color:var(--lms-ink-muted)]">{report?.schedule?.name || report?.schedule?.code || ''} · Ngày {fmtDate(sessionDate)}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[color:var(--lms-border)] text-[color:var(--lms-ink)] print:hidden">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-4 print:overflow-visible">
          {loading && <p className="text-sm text-[color:var(--lms-ink-muted)]" aria-busy="true">Đang tạo báo cáo…</p>}
          {error && (
            <div role="alert" className="rounded-xl border border-[#BE123C]/30 bg-[#BE123C]/10 px-3 py-2 text-xs font-semibold text-[#BE123C] dark:text-[#fda4af]">
              {error} {!report && <button type="button" onClick={load} className="ml-1 underline">Thử lại</button>}
            </div>
          )}
          {report && (
            <>
              <section aria-label="Chuyên cần">
                <h3 className="text-sm font-bold text-[color:var(--lms-ink)]">Chuyên cần</h3>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                  <Stat label="Có mặt" value={a?.present ?? 0} tone="ok" />
                  <Stat label="Đi muộn" value={a?.late ?? 0} />
                  <Stat label="Vắng có phép" value={a?.excused ?? 0} tone="info" />
                  <Stat label="Vắng không phép" value={a?.absent ?? 0} tone="bad" />
                  <Stat label="Tỷ lệ chuyên cần" value={pct(attendanceRate)} tone="ok" />
                </div>
                <p className="mt-1.5 text-[11px] text-[color:var(--lms-ink-muted)]">Điểm danh thủ công bởi giảng viên — lưu lịch sử chỉnh sửa</p>
              </section>

              <section aria-label="Giáo án">
                <h3 className="text-sm font-bold text-[color:var(--lms-ink)]">Hoàn thành chủ đề giáo án</h3>
                <div className="mt-2 flex items-center gap-3">
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[color:var(--lms-border)]"><div className="h-full rounded-full bg-[#0E7A5F]" style={{ width: `${Math.min(100, topicPct ?? 0)}%` }} /></div>
                  <span className="text-sm font-bold tabular-nums text-[color:var(--lms-ink)]">{pct(topicPct)}</span>
                </div>
                {topicComp && <p className="mt-1 text-xs text-[color:var(--lms-ink-muted)] tabular-nums">{topicDone}/{topicTotal} chủ đề</p>}
              </section>

              <section aria-label="Tương tác">
                <h3 className="text-sm font-bold text-[color:var(--lms-ink)]">Thống kê tương tác</h3>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  <Stat label="Số tương tác" value={stats?.totalPolls ?? polls.length} />
                  <Stat label="Lượt phản hồi" value={stats?.totalResponses ?? 0} />
                  <Stat label="Tỷ lệ tham gia TB" value={pct(stats?.avgParticipationRate ?? stats?.averageParticipation ?? stats?.correctRate)} tone="ok" />
                </div>
                {polls.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs text-[color:var(--lms-ink)]">
                    {polls.map((p: any) => <li key={p.id} className="flex justify-between gap-2"><span className="min-w-0 truncate">{p.prompt}</span><span className="shrink-0 tabular-nums text-[color:var(--lms-ink-muted)]">{p.stats?.totalResponses ?? p.totalResponses ?? 0} lượt</span></li>)}
                  </ul>
                )}
              </section>

              <section aria-label="Học viên cần hỗ trợ">
                <h3 className="text-sm font-bold text-[color:var(--lms-ink)]">Học viên cần hỗ trợ ({atRisk.length})</h3>
                {atRisk.length ? (
                  <ul className="mt-2 space-y-1.5">
                    {atRisk.map((s, i) => (
                      <li key={s.userId ?? i} className="rounded-xl border border-[#B45309]/30 bg-[#B45309]/10 px-3 py-2 text-xs">
                        <p className="font-semibold text-[color:var(--lms-ink)]">{s.name}{s.studentCode ? ` · ${s.studentCode}` : ''}</p>
                        <p className="text-[color:var(--lms-ink-muted)]">{reasonsOf(s).join('; ') || 'Cần theo dõi thêm'}</p>
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-1 text-xs text-[color:var(--lms-ink-muted)]">Chưa có học viên nào được cảnh báo.</p>}
              </section>

              <section aria-label="Bài tập sau buổi">
                <h3 className="text-sm font-bold text-[color:var(--lms-ink)]">Bài tập sau buổi</h3>
                {assignments.length ? (
                  <ul className="mt-2 space-y-1 text-xs text-[color:var(--lms-ink)]">
                    {assignments.map((x) => <li key={x.id} className="flex justify-between gap-2"><span className="min-w-0 truncate">{x.title}</span><span className="shrink-0 text-[color:var(--lms-ink-muted)]">Hạn {fmtDate(x.dueAt)}</span></li>)}
                  </ul>
                ) : <p className="mt-1 text-xs text-[color:var(--lms-ink-muted)]">Chưa giao bài tập nào.</p>}
              </section>

              <section aria-label="Ghi chú tổng kết">
                <h3 className="text-sm font-bold text-[color:var(--lms-ink)]">Ghi chú tổng kết</h3>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[color:var(--lms-ink)]">{summary || <span className="text-xs text-[color:var(--lms-ink-muted)]">Chưa có ghi chú tổng kết.</span>}</p>
              </section>
            </>
          )}
        </div>

        {report && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[color:var(--lms-border)] p-3 print:hidden">
            <button type="button" onClick={toggleShare} disabled={busy} aria-pressed={shared} className={`min-h-9 rounded-xl border px-3 text-xs font-bold ${shared ? 'border-[#0E7A5F] bg-[#0E7A5F] text-white' : 'border-[color:var(--lms-border-strong)] text-[color:var(--lms-ink)]'}`}>
              {shared ? '✓ Đang chia sẻ bản rút gọn cho học viên' : 'Chia sẻ bản rút gọn cho học viên lớp này'}
            </button>
            <button type="button" onClick={archive} disabled={busy || archived} className="min-h-9 rounded-xl border border-[color:var(--lms-border-strong)] px-3 text-xs font-bold text-[color:var(--lms-ink)] disabled:opacity-60">
              {archived ? 'Đã lưu trữ buổi giảng' : 'Lưu trữ buổi giảng'}
            </button>
            <button type="button" onClick={() => window.print()} className={`${btnPrimary} ml-auto min-h-9`}>In / Lưu PDF</button>
          </div>
        )}
      </div>
    </div>
  )
}
