'use client'

import { useCallback, useEffect, useState } from 'react'
import { LmsApiError } from '@/lib/lmsFetch'
import { btnPrimary, inputCls } from '@/components/ui/StateBlocks'
import { cockpitFetch, fmtDate, pct, type LivePoll, type SessionReport } from './cockpitTypes'

interface Props {
  scheduleId: string
  sessionDate?: string
}

function PollForm({ poll, onDone }: { poll: LivePoll; onDone: () => void }) {
  const [sel, setSel] = useState<string[]>(poll.myResponse?.selectedOptionIds ?? [])
  const [text, setText] = useState(poll.myResponse?.textResponse ?? '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const answered = Boolean(poll.myResponse)
  const options = poll.options ?? []
  const needsText = options.length === 0

  const submit = async () => {
    setBusy(true)
    setMsg(null)
    try {
      await cockpitFetch(`/api/learn/polls/${poll.id}/respond`, {
        method: 'POST',
        json: needsText ? { textResponse: text.trim() } : { selectedOptionIds: sel },
      })
      setMsg({ ok: true, text: 'Đã gửi phản hồi.' })
      onDone()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof LmsApiError ? e.message : 'Không gửi được phản hồi.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="min-w-0 rounded-xl border border-[color:var(--lms-border)] bg-[color:var(--lms-surface)] p-3">
      <p className="break-words text-sm font-semibold text-[color:var(--lms-ink)]">{poll.prompt}</p>
      {needsText ? (
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={500} aria-label="Câu trả lời của bạn" className={`${inputCls} mt-2`} placeholder="Nhập câu trả lời…" />
      ) : (
        <ul className="mt-2 space-y-1.5">
          {options.map((o) => {
            const on = sel.includes(o.id)
            return (
              <li key={o.id}>
                <label className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm ${on ? 'border-[#0A54C2] bg-[#0A54C2]/10 text-[color:var(--lms-ink)]' : 'border-[color:var(--lms-border)] text-[color:var(--lms-ink)]'}`}>
                  <input
                    type={poll.allowMultiple ? 'checkbox' : 'radio'}
                    name={`poll-${poll.id}`}
                    checked={on}
                    onChange={() => setSel((s) => (poll.allowMultiple ? (on ? s.filter((x) => x !== o.id) : [...s, o.id]) : [o.id]))}
                    className="h-4 w-4 accent-[#0A54C2]"
                  />
                  <span className="min-w-0 break-words">{o.label}</span>
                </label>
              </li>
            )
          })}
        </ul>
      )}
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={`mt-2 text-xs font-semibold ${msg.ok ? 'text-[#0E7A5F] dark:text-[#6ee7a0]' : 'text-[#BE123C] dark:text-[#fda4af]'}`}>{msg.text}</p>}
      <button type="button" onClick={submit} disabled={busy || (needsText ? !text.trim() : !sel.length)} className={`${btnPrimary} mt-2 min-h-9`}>
        {busy ? 'Đang gửi…' : answered ? 'Cập nhật phản hồi' : 'Gửi phản hồi'}
      </button>
    </li>
  )
}

export default function StudentLiveSessionCard({ scheduleId, sessionDate }: Props) {
  const [polls, setPolls] = useState<LivePoll[]>([])
  const [report, setReport] = useState<SessionReport | null>(null)
  const [reportOpen, setReportOpen] = useState(false)
  const [ready, setReady] = useState(false)

  const load = useCallback(async () => {
    const qs = sessionDate ? `?sessionDate=${encodeURIComponent(sessionDate)}` : ''
    const [p, r] = await Promise.allSettled([
      cockpitFetch<{ polls?: LivePoll[] } | LivePoll[]>(`/api/learn/schedules/${scheduleId}/polls${qs}`),
      cockpitFetch<SessionReport & { report?: SessionReport }>(`/api/learn/schedules/${scheduleId}/session-report${qs}`),
    ])
    if (p.status === 'fulfilled') {
      const list = Array.isArray(p.value) ? p.value : p.value.polls ?? []
      setPolls(list.filter((x) => x.status === 'OPEN'))
    }
    if (r.status === 'fulfilled') setReport((r.value as any)?.report ?? r.value)
    else setReport(null)
    setReady(true)
  }, [scheduleId, sessionDate])

  useEffect(() => { load() }, [load])

  const myAtt = (report as any)?.myAttendance
  const completedTopics: Array<{ id: string; title: string; chapterTitle?: string }> = (report as any)?.completedTopics ?? []
  const hasReport = Boolean(report && (report.sharedWithStudents ?? true) && (myAtt || completedTopics.length || report.summaryNotes || (report.assignments ?? []).length || report.attendanceSummary))
  if (!ready || (!polls.length && !hasReport)) return null

  const ATT_LABEL: Record<string, string> = { PRESENT: 'Có mặt', LATE: 'Đi muộn', EXCUSED: 'Vắng có phép', ABSENT: 'Vắng không phép', UNMARKED: 'Chưa điểm danh' }

  return (
    <section data-name="student-live-session" aria-label="Tương tác buổi học" className="tq-card min-w-0 space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="tq-section-title">Tương tác trực tiếp buổi học</h2>
        {polls.length > 0 && <span className="tq-badge">{polls.length} đang mở</span>}
      </div>
      {polls.length > 0 && <ul className="space-y-2">{polls.map((p) => <PollForm key={p.id} poll={p} onDone={load} />)}</ul>}
      {hasReport && report && (
        <div>
          <button type="button" onClick={() => setReportOpen((v) => !v)} aria-expanded={reportOpen} className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-[#0A54C2] dark:text-[#8ec5ff]">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">summarize</span>
            Báo cáo tổng kết buổi học{report.sessionDate ? ` (${fmtDate(report.sessionDate)})` : ''}
          </button>
          {reportOpen && (
            <div className="mt-2 space-y-2 rounded-xl border border-[color:var(--lms-border)] bg-[color:var(--lms-surface-subtle)] p-3 text-sm text-[color:var(--lms-ink)]">
              {myAtt ? (
                <p>Điểm danh của bạn: <b>{ATT_LABEL[myAtt.status] ?? myAtt.status}</b>{myAtt.note ? ` · ${myAtt.note}` : ''}</p>
              ) : (
                <p>Chuyên cần của lớp: <b className="tabular-nums">{pct(report.attendanceRate ?? report.attendanceSummary?.attendanceRate ?? report.attendanceSummary?.rate)}</b></p>
              )}
              {completedTopics.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-[color:var(--lms-ink-muted)]">Chủ đề đã hoàn thành ({completedTopics.length}):</p>
                  <ul className="mt-1 list-disc pl-5 text-xs">{completedTopics.map((t) => <li key={t.id}>{t.title}</li>)}</ul>
                </div>
              )}
              {report.summaryNotes && <p className="whitespace-pre-wrap break-words">{report.summaryNotes}</p>}
              {(report.assignments ?? []).length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-[color:var(--lms-ink-muted)]">Bài tập sau buổi:</p>
                  <ul className="mt-1 list-disc pl-5 text-xs">{(report.assignments ?? []).map((a) => <li key={a.id}>{a.title} — hạn {fmtDate(a.dueAt)}</li>)}</ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
