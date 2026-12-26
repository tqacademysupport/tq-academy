'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { LmsApiError } from '@/lib/lmsFetch'
import { ApiErrorBlock, btnPrimary, inputCls, SkeletonBlock } from '@/components/ui/StateBlocks'
import AttendanceCockpitCard from './AttendanceCockpitCard'
import LiveInteractionPanel from './LiveInteractionPanel'
import RubricCommentBankPanel from './RubricCommentBankPanel'
import SessionSummaryReportModal from './SessionSummaryReportModal'
import { cockpitFetch, fmtDate, initials, reasonsOf, todayIso, type CockpitData } from './cockpitTypes'

const card = 'tq-card min-w-0 p-4 sm:p-5'

function QuickAssignModal({ scheduleId, onClose, onDone }: { scheduleId: string; onClose: () => void; onDone: () => void }) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async () => {
    if (!title.trim()) return setError('Nhập tiêu đề bài tập.')
    if (!dueAt) return setError('Chọn hạn nộp.')
    setBusy(true)
    setError('')
    try {
      await cockpitFetch(`/api/admin/schedules/${scheduleId}/assignments`, {
        method: 'POST',
        json: { title: title.trim(), description: description.trim(), dueAt: new Date(dueAt).toISOString(), allowLate: true, isPublished: true, maxScore: 10 },
      })
      onDone()
      onClose()
    } catch (e) {
      setError(e instanceof LmsApiError ? e.message : 'Không giao được bài.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-3" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="quick-assign-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-md space-y-3 rounded-2xl border border-[color:var(--lms-border)] bg-[color:var(--lms-surface)] p-5 shadow-2xl">
        <h2 id="quick-assign-title" className="text-lg font-bold text-[color:var(--lms-ink)]">Giao bài nhanh</h2>
        <label className="block text-xs font-semibold text-[color:var(--lms-ink)]">Tiêu đề
          <input value={title} onChange={(e) => setTitle(e.target.value)} className={`${inputCls} mt-1`} placeholder="VD: Bài tập về nhà buổi này" />
        </label>
        <label className="block text-xs font-semibold text-[color:var(--lms-ink)]">Mô tả
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className={`${inputCls} mt-1`} />
        </label>
        <label className="block text-xs font-semibold text-[color:var(--lms-ink)]">Hạn nộp
          <input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} className={`${inputCls} mt-1`} />
        </label>
        <p className="text-[11px] text-[color:var(--lms-ink-muted)]">Công bố ngay · thang điểm 10 · cho phép nộp muộn.</p>
        {error && <p role="alert" className="text-xs font-semibold text-[#BE123C] dark:text-[#fda4af]">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-9 rounded-xl border border-[color:var(--lms-border-strong)] px-3 text-xs font-semibold text-[color:var(--lms-ink)]">Hủy</button>
          <button type="button" onClick={submit} disabled={busy} className={`${btnPrimary} min-h-9`}>{busy ? 'Đang giao…' : 'Giao bài'}</button>
        </div>
      </div>
    </div>
  )
}

export default function LiveTeachingCockpitWorkspace({ scheduleId }: { scheduleId: string }) {
  const [sessionDate, setSessionDate] = useState('')
  const [data, setData] = useState<CockpitData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<{ status?: number; message: string } | null>(null)
  const [reportOpen, setReportOpen] = useState(false)
  const [assignOpen, setAssignOpen] = useState(false)

  const [topicIds, setTopicIds] = useState<string[]>([])
  const [notes, setNotes] = useState({ lessonPlanNotes: '', teachingNotes: '', summaryNotes: '' })
  const [noteBusy, setNoteBusy] = useState(false)
  const [noteMsg, setNoteMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(async (date?: string) => {
    setError(null)
    try {
      const qs = date ? `?sessionDate=${encodeURIComponent(date)}` : ''
      const res = await cockpitFetch<CockpitData>(`/api/instructor/cockpit/${scheduleId}${qs}`)
      setData(res)
      setSessionDate((cur) => cur || res.sessionDate)
      setTopicIds(res.sessionNote?.completedTopicIds ?? (res.lessonPlanTopics ?? []).filter((t) => t.completed).map((t) => t.id))
      setNotes({
        lessonPlanNotes: res.sessionNote?.lessonPlanNotes ?? '',
        teachingNotes: res.sessionNote?.teachingNotes ?? '',
        summaryNotes: res.sessionNote?.summaryNotes ?? '',
      })
    } catch (e) {
      setError({ status: e instanceof LmsApiError ? e.status : undefined, message: e instanceof Error ? e.message : 'Không tải được buồng lái giảng dạy.' })
    } finally {
      setLoading(false)
    }
  }, [scheduleId])

  useEffect(() => {
    setLoading(true)
    load(sessionDate || undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scheduleId, sessionDate, load])

  const reload = useCallback(async () => { await load(sessionDate || undefined) }, [load, sessionDate])

  const topics = data?.lessonPlanTopics ?? []
  const topicPct = topics.length ? Math.round((topicIds.filter((id) => topics.some((t) => t.id === id)).length / topics.length) * 100) : 0

  const saveNotes = async () => {
    setNoteBusy(true)
    setNoteMsg(null)
    try {
      await cockpitFetch(`/api/instructor/cockpit/${scheduleId}/notes`, {
        method: 'PUT',
        json: { sessionDate, ...notes, completedTopicIds: topicIds },
      })
      setNoteMsg({ ok: true, text: 'Đã lưu giáo án và ghi chú buổi.' })
    } catch (e) {
      setNoteMsg({ ok: false, text: e instanceof LmsApiError ? e.message : 'Không lưu được ghi chú.' })
    } finally {
      setNoteBusy(false)
    }
  }

  const dates = useMemo(() => {
    const raw = data?.availableSessionDates ?? []
    const set = new Set<string>(
      raw.map((x) => (typeof x === 'string' ? x : x?.sessionDate)).filter((x): x is string => Boolean(x)),
    )
    if (sessionDate) set.add(sessionDate)
    return [...set].sort()
  }, [data?.availableSessionDates, sessionDate])

  const gradingHref = `/dashboard/instructor/grading?scheduleId=${scheduleId}`

  if (loading && !data) return <div className="p-1"><SkeletonBlock rows={4} className="h-32" /></div>
  if (error && !data) return <ApiErrorBlock error={error} onRetry={() => { setLoading(true); load(sessionDate || undefined) }} />
  if (!data) return null

  const sch = data.schedule
  const meet = (data.sessionInfo?.meetLink || sch.meetLink || '').trim()
  const meetOk = /^https?:\/\//i.test(meet)
  const queue = data.gradingQueue ?? []
  const atRisk = data.atRiskStudents ?? []
  const assignments = data.assignments ?? []
  const courseId = sch.courseId || sch.course?.id || null

  return (
    <div className="min-w-0 max-w-full space-y-4 text-[color:var(--lms-ink)]" data-name="teaching-cockpit">
      <header data-name="command-header" className={`${card} flex flex-wrap items-center justify-between gap-4`}>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#0A54C2] dark:text-[#8ec5ff]">Buồng lái giảng dạy</p>
          <h1 className="mt-0.5 break-words text-xl font-bold tracking-tight sm:text-2xl">{sch.name || sch.code || 'Lớp học'}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {sch.code && <span className="tq-badge font-mono">{sch.code}</span>}
            {(sch.course?.title || sch.courseTitle) && <span className="tq-badge">{sch.course?.title || sch.courseTitle}</span>}
            {data.sessionInfo?.time && <span className="tq-badge">{data.sessionInfo.time}</span>}
            {(data.sessionInfo?.room || sch.room) && <span className="tq-badge">{data.sessionInfo?.room || sch.room}</span>}
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-end gap-2">
          <label className="min-w-0 text-[11px] font-semibold text-[color:var(--lms-ink-muted)]">Buổi học
            <div className="mt-1 flex gap-1.5">
              {dates.length > 0 && (
                <select aria-label="Chọn buổi học" value={sessionDate} onChange={(e) => setSessionDate(e.target.value)} className={`${inputCls} min-h-9 w-36`}>
                  {dates.map((d) => <option key={d} value={d}>{fmtDate(d)}</option>)}
                </select>
              )}
              <input type="date" aria-label="Chọn ngày buổi học" value={sessionDate || todayIso()} onChange={(e) => e.target.value && setSessionDate(e.target.value)} className={`${inputCls} min-h-9 w-36`} />
            </div>
          </label>
        </div>
        <div className="flex w-full flex-wrap gap-2">
          {meetOk ? (
            <a href={meet} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#0E7A5F] px-4 text-sm font-bold !text-white no-underline hover:bg-[#0b6650]">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">videocam</span> Mở Google Meet
            </a>
          ) : (
            <span className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-dashed border-[color:var(--lms-border-strong)] px-4 text-sm font-semibold text-[color:var(--lms-ink-muted)]">Lớp chưa có liên kết Meet</span>
          )}
          <button type="button" onClick={() => setAssignOpen(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#0A54C2]/40 bg-[#0A54C2]/10 px-4 text-sm font-bold text-[#0A54C2] dark:text-[#8ec5ff]">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">assignment_add</span> Giao bài nhanh
          </button>
          <button type="button" onClick={() => setReportOpen(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[color:var(--lms-border-strong)] px-4 text-sm font-bold">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">summarize</span> Báo cáo tổng kết
          </button>
          <Link href={gradingHref} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[color:var(--lms-border-strong)] px-4 text-sm font-bold">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">grading</span> Bảng điểm &amp; Xuất CSV
          </Link>
        </div>
      </header>

      {error && <ApiErrorBlock error={error} onRetry={reload} />}

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,62fr)_minmax(0,38fr)]">
        <div className="min-w-0 space-y-4">
          <AttendanceCockpitCard
            scheduleId={scheduleId}
            sessionDate={sessionDate}
            roster={data.roster ?? []}
            summary={data.attendanceSummary}
            auditLogs={data.attendanceAuditLogs ?? []}
            onSaved={() => { void reload() }}
          />

          <section data-name="lesson-notes" aria-labelledby="cockpit-notes-title" className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="cockpit-notes-title" className="tq-section-title">Giáo án &amp; Ghi chú buổi giảng</h2>
              <span className="text-xs font-bold tabular-nums text-[#0E7A5F] dark:text-[#6ee7a0]">{topicPct}% chủ đề hoàn thành</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[color:var(--lms-border)]" role="progressbar" aria-valuenow={topicPct} aria-valuemin={0} aria-valuemax={100} aria-label="Tiến độ chủ đề">
              <div className="h-full rounded-full bg-[#0E7A5F]" style={{ width: `${topicPct}%` }} />
            </div>
            {topics.length > 0 ? (
              <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                {topics.map((t) => (
                  <li key={t.id}>
                    <label className="flex min-h-10 cursor-pointer items-start gap-2 rounded-xl border border-[color:var(--lms-border)] bg-[color:var(--lms-surface-subtle)] px-3 py-2 text-sm">
                      <input type="checkbox" checked={topicIds.includes(t.id)} onChange={(e) => setTopicIds((l) => (e.target.checked ? [...l, t.id] : l.filter((x) => x !== t.id)))} className="mt-0.5 h-4 w-4 shrink-0 accent-[#0E7A5F]" />
                      <span className="min-w-0 break-words">{t.title}</span>
                    </label>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-xs text-[color:var(--lms-ink-muted)]">Khóa học chưa có chủ đề giáo án cho buổi này.</p>}
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              {([['lessonPlanNotes', 'Giáo án'], ['teachingNotes', 'Ghi chú trong giờ'], ['summaryNotes', 'Tổng kết']] as const).map(([k, label]) => (
                <label key={k} className="block text-xs font-semibold">{label}
                  <textarea value={notes[k]} onChange={(e) => setNotes((n) => ({ ...n, [k]: e.target.value }))} rows={4} className={`${inputCls} mt-1`} />
                </label>
              ))}
            </div>
            {noteMsg && <p role={noteMsg.ok ? 'status' : 'alert'} className={`mt-2 text-xs font-semibold ${noteMsg.ok ? 'text-[#0E7A5F] dark:text-[#6ee7a0]' : 'text-[#BE123C] dark:text-[#fda4af]'}`}>{noteMsg.text}</p>}
            <div className="mt-3 flex justify-end"><button type="button" onClick={saveNotes} disabled={noteBusy} className={`${btnPrimary} min-h-9`}>{noteBusy ? 'Đang lưu…' : 'Lưu ghi chú'}</button></div>
          </section>

          <section data-name="grading-queue" aria-labelledby="cockpit-queue-title" className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="cockpit-queue-title" className="tq-section-title">Hàng chờ chấm bài &amp; Học viên cần hỗ trợ</h2>
              <Link href={gradingHref} className="text-xs font-semibold text-[#0A54C2] dark:text-[#8ec5ff]">Mở trang chấm bài →</Link>
            </div>
            <div className="mt-3 grid gap-4 lg:grid-cols-2">
              <div className="min-w-0">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[color:var(--lms-ink-muted)]">Chờ chấm ({queue.length})</h3>
                {queue.length ? (
                  <ul className="mt-2 space-y-1.5">
                    {queue.slice(0, 8).map((s, i) => (
                      <li key={s.submissionId ?? s.id ?? i}>
                        <Link href={`${gradingHref}${s.assignmentId ? `&assignmentId=${s.assignmentId}` : ''}`} className="flex min-w-0 items-center gap-2 rounded-xl border border-[color:var(--lms-border)] px-3 py-2 hover:border-[#0A54C2]/50">
                          <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0A54C2]/10 text-[11px] font-bold text-[#0A54C2] dark:text-[#8ec5ff]">{initials(s.studentName)}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{s.studentName || 'Học viên'}</span>
                            <span className="block truncate text-[11px] text-[color:var(--lms-ink-muted)]">{s.assignmentTitle || 'Bài tập'} · {fmtDate(s.submittedAt)}</span>
                          </span>
                          {s.isLate && <span className="tq-badge">Nộp muộn</span>}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-2 rounded-xl border border-dashed border-[color:var(--lms-border-strong)] p-4 text-center text-xs text-[color:var(--lms-ink-muted)]">Không có bài nào đang chờ chấm.</p>}
              </div>
              <div className="min-w-0">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[color:var(--lms-ink-muted)]">Cần hỗ trợ ({atRisk.length})</h3>
                {atRisk.length ? (
                  <ul className="mt-2 space-y-1.5">
                    {atRisk.map((s, i) => (
                      <li key={s.userId ?? i} className="rounded-xl border border-[#B45309]/30 bg-[#B45309]/10 px-3 py-2 text-xs">
                        <p className="font-semibold">{s.name}{s.studentCode ? ` · ${s.studentCode}` : ''}</p>
                        <p className="text-[color:var(--lms-ink-muted)]">{reasonsOf(s).join('; ') || 'Cần theo dõi thêm'}</p>
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-2 rounded-xl border border-dashed border-[color:var(--lms-border-strong)] p-4 text-center text-xs text-[color:var(--lms-ink-muted)]">Chưa có học viên nào cần cảnh báo.</p>}
              </div>
            </div>
            <div className="mt-4"><RubricCommentBankPanel courseId={courseId} /></div>
          </section>
        </div>

        <div className="min-w-0 space-y-4">
          <LiveInteractionPanel scheduleId={scheduleId} sessionDate={sessionDate} polls={data.polls ?? []} onChanged={reload} />

          <section data-name="session-assignments" aria-labelledby="cockpit-assign-title" className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="cockpit-assign-title" className="tq-section-title">Bài tập buổi học</h2>
              <button type="button" onClick={() => setAssignOpen(true)} className="text-xs font-semibold text-[#0A54C2] dark:text-[#8ec5ff]">+ Giao bài mới</button>
            </div>
            {assignments.length ? (
              <ul className="mt-3 space-y-1.5">
                {assignments.map((a) => (
                  <li key={a.id} className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-[color:var(--lms-border)] px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{a.title}</p>
                      <p className="text-[11px] text-[color:var(--lms-ink-muted)]">Hạn {fmtDate(a.dueAt)}</p>
                    </div>
                    <div className="shrink-0 text-right text-[11px] tabular-nums text-[color:var(--lms-ink-muted)]">
                      <p>Nộp <b className="text-[color:var(--lms-ink)]">{a.submittedCount ?? 0}</b></p>
                      <p>Chờ chấm <b className="text-[#B45309] dark:text-[#fbbf24]">{a.pendingCount ?? 0}</b></p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 rounded-xl border border-dashed border-[color:var(--lms-border-strong)] p-4 text-center text-xs text-[color:var(--lms-ink-muted)]">Lớp chưa có bài tập nào.</p>}
          </section>
        </div>
      </div>

      {reportOpen && <SessionSummaryReportModal scheduleId={scheduleId} sessionDate={sessionDate} onClose={() => setReportOpen(false)} onChanged={reload} />}
      {assignOpen && <QuickAssignModal scheduleId={scheduleId} onClose={() => setAssignOpen(false)} onDone={reload} />}
    </div>
  )
}
