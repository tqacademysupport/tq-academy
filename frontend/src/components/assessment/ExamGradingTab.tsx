'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { asList, formatDateTimeVi, lmsFetch, LmsApiError } from '@/lib/lmsFetch'
import {
  ApiErrorBlock, EmptyBlock, SkeletonBlock, btnPrimary, inputCls,
} from '@/components/ui/StateBlocks'

interface ExamLite { id: string; title: string; course?: { title: string } }

interface AttemptAnswer {
  questionId: string
  questionType?: string
  type?: string
  prompt: string
  points: number
  earnedScore?: number | null
  textAnswer?: string | null
  answerText?: string | null
  selectedOptionIds?: string[]
  rubricGuide?: string | null
  feedback?: string | null
  isCorrect?: boolean | null
  answer?: {
    textAnswer?: string | null
    selectedOptionId?: string | null
    selectedOptionIds?: string | null
    score?: number | null
    manualScore?: number | null
    manualFeedback?: string | null
    isCorrect?: boolean | null
  } | null
}

interface AuditLogEntry {
  id?: string
  action?: string
  previousScore?: number | null
  newScore?: number | null
  scoreBefore?: number | null
  scoreAfter?: number | null
  reason?: string | null
  actorName?: string | null
  createdAt?: string
}

const AUDIT_ACTION_LABEL: Record<string, { text: string; cls: string }> = {
  GRADE: { text: 'Chấm điểm', cls: 'bg-[#EAF3FD] text-[#0A54C2] dark:bg-[#143560] dark:text-[#8EC5FF]' },
  REGRADE: { text: 'Phúc khảo / điều chỉnh', cls: 'bg-[#FFF0E7] text-[#C2410C] dark:bg-[#F05A28]/15 dark:text-[#FF8A5C]' },
  RELEASE: { text: 'Công bố', cls: 'bg-emerald-100 text-[#146B34] dark:bg-emerald-950/40 dark:text-emerald-300' },
}

interface ExamEventEntry {
  id?: string
  eventType: string
  sessionId?: string
  createdAt?: string
}
interface ExamEventsPayload {
  variantCode?: string
  extraMinutesApplied?: number
  submitReason?: string
  sessionClaimCount?: number
  events?: ExamEventEntry[]
  note?: string
}
const EXAM_EVENT_LABEL: Record<string, string> = {
  ATTEMPT_STARTED: 'Bắt đầu làm bài',
  ATTEMPT_RESUMED: 'Khôi phục phiên thi',
  ANSWERS_SAVED: 'Lưu đáp án',
  OFFLINE_DETECTED: 'Mất kết nối mạng',
  RECONNECTED: 'Kết nối mạng trở lại',
  SESSION_CONFLICT: 'Phát hiện mở thêm tab/thiết bị',
  SESSION_TAKEN_OVER: 'Tiếp quản quyền làm bài',
  VISIBILITY_HIDDEN: 'Rời khỏi cửa sổ thi',
  VISIBILITY_VISIBLE: 'Quay lại cửa sổ thi',
  AUTO_SUBMIT_EXPIRED: 'Hết giờ — hệ thống tự chốt',
  MANUAL_SUBMIT: 'Học viên nộp bài',
}
const SUBMIT_REASON_LABEL: Record<string, string> = {
  MANUAL: 'Nộp thủ công',
  AUTO_EXPIRED: 'Hết giờ tự chốt',
  LEGACY: 'Chuẩn cũ',
}

interface AttemptRow {
  auditLogs?: AuditLogEntry[]
  id: string
  attemptNo: number
  status: string
  gradingStatus: 'PENDING_MANUAL' | 'AUTO_GRADED' | 'GRADED' | 'RELEASED' | string
  score: number | null
  totalPoints?: number
  submittedAt: string | null
  appealReason?: string | null
  appealStatus?: string | null
  user?: { id?: string; name: string; studentCode?: string | null }
  student?: { id?: string; name: string; studentCode?: string | null }
  studentName?: string
  answers?: AttemptAnswer[]
  questions?: AttemptAnswer[]
}

const GRADING_LABEL: Record<string, { text: string; cls: string }> = {
  PENDING_MANUAL: { text: 'Chờ chấm tự luận', cls: 'bg-amber-100 text-[#B45309] dark:bg-amber-950/40 dark:text-amber-300' },
  AUTO_GRADED: { text: 'Đã chấm tự động — chờ công bố', cls: 'bg-[#EAF2FF] text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]' },
  GRADED: { text: 'Đã chấm — chờ công bố', cls: 'bg-[#EAF2FF] text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]' },
  RELEASED: { text: 'Đã công bố', cls: 'bg-emerald-100 text-[#146B34] dark:bg-emerald-950/40 dark:text-emerald-300' },
}

const isManual = (t?: string) => t === 'ESSAY' || t === 'PRACTICAL'

export default function ExamGradingTab({ exams }: { exams: ExamLite[] }) {
  const [examId, setExamId] = useState('')
  const [attempts, setAttempts] = useState<AttemptRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<{ status?: number; message: string } | null>(null)
  const [filter, setFilter] = useState<'ALL' | 'PENDING_MANUAL' | 'READY' | 'RELEASED' | 'APPEAL'>('ALL')
  const [openId, setOpenId] = useState<string | null>(null)

  useEffect(() => { if (!examId && exams.length > 0) setExamId(exams[0].id) }, [exams, examId])

  const load = useCallback(async () => {
    if (!examId) return
    setLoading(true)
    setError(null)
    try {
      setAttempts(asList<AttemptRow>(await lmsFetch(`/api/admin/exams/${encodeURIComponent(examId)}/attempts`)))
    } catch (err) {
      const e = err as LmsApiError
      setError({ status: e.status, message: e.message || 'Không tải được hàng chờ chấm.' })
    } finally {
      setLoading(false)
    }
  }, [examId])

  useEffect(() => { void load() }, [load])

  const shown = useMemo(() => attempts.filter((a) => {
    if (filter === 'ALL') return true
    if (filter === 'READY') return a.gradingStatus === 'AUTO_GRADED' || a.gradingStatus === 'GRADED'
    if (filter === 'APPEAL') return Boolean(a.appealReason) && a.appealStatus !== 'RESOLVED'
    return a.gradingStatus === filter
  }), [attempts, filter])

  const counts = useMemo(() => ({
    pending: attempts.filter((a) => a.gradingStatus === 'PENDING_MANUAL').length,
    ready: attempts.filter((a) => a.gradingStatus === 'AUTO_GRADED' || a.gradingStatus === 'GRADED').length,
    appeal: attempts.filter((a) => a.appealReason && a.appealStatus !== 'RESOLVED').length,
  }), [attempts])

  return (
    <section className="space-y-4 min-w-0" aria-label="Chấm thi và công bố">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#1B2124] dark:text-white">Chấm thi &amp; Công bố</h2>
          <p className="text-xs text-[#5f6b7e] dark:text-slate-400">Chấm câu tự luận, xử lý phúc khảo, rồi công bố kết quả cho học viên.</p>
        </div>
        <select value={examId} onChange={(e) => { setExamId(e.target.value); setOpenId(null) }} aria-label="Chọn đề thi" className="w-full sm:w-80 max-w-full rounded-xl border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs font-semibold text-[#1B2124] dark:text-white">
          {exams.length === 0 && <option value="">Chưa có đề thi</option>}
          {exams.map((e) => <option key={e.id} value={e.id}>{e.title}{e.course?.title ? ` · ${e.course.title}` : ''}</option>)}
        </select>
      </div>

      <dl className="grid grid-cols-3 gap-2.5">
        {[
          { label: 'Chờ chấm tự luận', v: counts.pending, cls: 'text-[#B45309] dark:text-amber-300' },
          { label: 'Chờ công bố', v: counts.ready, cls: 'text-[#0A54C2] dark:text-[#8EC5FF]' },
          { label: 'Phúc khảo', v: counts.appeal, cls: 'text-[#DC2626] dark:text-rose-300' },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#111822] p-3">
            <dt className="text-[11px] font-semibold text-[#5f6b7e] dark:text-slate-400">{k.label}</dt>
            <dd className={`mt-1 text-xl font-bold tabular-nums ${k.cls}`}>{k.v}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc lượt thi">
        {([['ALL', 'Tất cả'], ['PENDING_MANUAL', 'Chờ chấm'], ['READY', 'Chờ công bố'], ['RELEASED', 'Đã công bố'], ['APPEAL', 'Phúc khảo']] as const).map(([k, label]) => (
          <button key={k} type="button" onClick={() => setFilter(k)} aria-pressed={filter === k} className={`rounded-full border px-3 py-1 text-xs font-bold ${filter === k ? 'border-[#0A54C2] bg-[#0A54C2] text-white' : 'border-[#E4EAF2] dark:border-white/15 text-[#4D595E] dark:text-slate-300'}`}>
            {label}
          </button>
        ))}
      </div>

      {!examId ? (
        <EmptyBlock icon="fact_check" title="Chưa có đề thi để chấm" hint="Tạo và công bố đề ở tab Đề thi & Cấu hình." />
      ) : loading ? (
        <SkeletonBlock rows={3} className="h-16" />
      ) : error ? (
        <ApiErrorBlock error={error} onRetry={() => void load()} />
      ) : shown.length === 0 ? (
        <EmptyBlock icon="task_alt" title="Không có lượt thi nào trong mục này (0)" hint="Lượt thi sẽ xuất hiện khi học viên nộp bài." />
      ) : (
        <ul className="space-y-2">
          {shown.map((a) => {
            const label = GRADING_LABEL[a.gradingStatus] ?? { text: a.gradingStatus, cls: 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300' }
            const person = a.user || a.student
            const name = person?.name || a.studentName || 'Học viên'
            return (
              <li key={a.id} className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#111822]">
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#1B2124] dark:text-white">{name}{person?.studentCode ? ` · ${person.studentCode}` : ''}</p>
                    <p className="text-xs text-[#5f6b7e] dark:text-slate-400 tabular-nums">Lượt {a.attemptNo} · Nộp {formatDateTimeVi(a.submittedAt)} · Điểm {a.score ?? '—'}{a.totalPoints != null ? `/${a.totalPoints}` : ''}</p>
                    {a.appealReason && a.appealStatus !== 'RESOLVED' && (
                      <p className="mt-1 text-xs font-semibold text-[#DC2626] dark:text-rose-300">Phúc khảo: {a.appealReason}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${label.cls}`}>{label.text}</span>
                    <button type="button" className={btnPrimary} onClick={() => setOpenId(openId === a.id ? null : a.id)} aria-expanded={openId === a.id}>
                      {openId === a.id ? 'Thu gọn' : 'Chấm / Xem'}
                    </button>
                  </div>
                </div>
                {openId === a.id && <AttemptGrader attempt={a} onChanged={load} />}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function AttemptGrader({ attempt, onChanged }: { attempt: AttemptRow; onChanged: () => Promise<void> }) {
  const [detail, setDetail] = useState<AttemptRow | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(true)
  const [scores, setScores] = useState<Record<string, string>>({})
  const [feedbacks, setFeedbacks] = useState<Record<string, string>>({})
  const [reason, setReason] = useState('')
  const [regrade, setRegrade] = useState(false)
  const [busy, setBusy] = useState<'save' | 'release' | null>(null)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [eventLog, setEventLog] = useState<ExamEventsPayload | null>(null)
  const [eventsLoading, setEventsLoading] = useState(false)

  const loadEvents = useCallback(async () => {
    if (eventLog || eventsLoading) return
    setEventsLoading(true)
    try {
      const res = await lmsFetch<ExamEventsPayload>(`/api/admin/exam-attempts/${encodeURIComponent(attempt.id)}/events`)
      setEventLog(res)
    } catch {
      setEventLog({ events: [] })
    } finally {
      setEventsLoading(false)
    }
  }, [attempt.id, eventLog, eventsLoading])

  const reloadDetail = async () => {
    try {
      const res = await lmsFetch<{ attempt?: AttemptRow }>(`/api/admin/exam-attempts/${encodeURIComponent(attempt.id)}`)
      if (res?.attempt) setDetail(res.attempt)
    } catch { /* giữ dữ liệu hiện tại */ }
  }

  useEffect(() => {
    let active = true
    setLoadingDetail(true)
    setError('')
    lmsFetch<{ attempt?: AttemptRow }>(`/api/admin/exam-attempts/${encodeURIComponent(attempt.id)}`)
      .then((res) => {
        if (!active) return
        const row = res?.attempt ?? attempt
        setDetail(row)
        const qs = row.questions ?? row.answers ?? []
        const sc: Record<string, string> = {}
        const fb: Record<string, string> = {}
        for (const q of qs) {
          const val = q.answer?.manualScore ?? q.earnedScore ?? q.answer?.score
          sc[q.questionId] = val !== null && val !== undefined ? String(val) : ''
          fb[q.questionId] = q.answer?.manualFeedback ?? q.feedback ?? ''
        }
        setScores(sc)
        setFeedbacks(fb)
      })
      .catch((err) => {
        if (active) setError((err as LmsApiError).message || 'Không tải được chi tiết bài làm.')
      })
      .finally(() => { if (active) setLoadingDetail(false) })
    return () => { active = false }
  }, [attempt.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const answers = detail?.questions ?? detail?.answers ?? attempt.answers ?? attempt.questions ?? []
  const released = (detail?.gradingStatus ?? attempt.gradingStatus) === 'RELEASED'
  const manual = answers.filter((a) => isManual(a.questionType || a.type))
  const totalPoints = detail?.totalPoints ?? attempt.totalPoints ?? answers.reduce((s, a) => s + a.points, 0)
  const total = answers.reduce((s, a) => s + (Number(scores[a.questionId]) || 0), 0)
  const needReason = released || Boolean(attempt.appealReason) || regrade
  const auditLogs = detail?.auditLogs ?? []
  // Ở chế độ phúc khảo, mọi câu đều có thể nhập lại điểm (kể cả câu tự động chấm).
  const editable = regrade ? answers : manual

  const save = async () => {
    setError(''); setInfo('')
    for (const a of editable) {
      const raw = scores[a.questionId]
      if (raw === '' || raw === undefined) continue
      const v = Number(raw)
      if (Number.isNaN(v) || v < 0 || v > a.points) return setError(`Điểm câu "${a.prompt.slice(0, 40)}" phải từ 0 đến ${a.points}.`)
    }
    if (needReason && !reason.trim()) return setError(regrade ? 'Chế độ phúc khảo: bắt buộc nhập lý do điều chỉnh điểm.' : released ? 'Điểm đã công bố: cần nhập lý do sửa.' : 'Cần nhập lý do khi xử lý phúc khảo.')
    const grades = editable
      .filter((a) => scores[a.questionId] !== '' && scores[a.questionId] !== undefined)
      .map((a) => ({
        questionId: a.questionId,
        manualScore: Number(scores[a.questionId]),
        manualFeedback: (feedbacks[a.questionId] || '').trim(),
      }))
    if (grades.length === 0) return setError('Vui lòng nhập điểm cho ít nhất một câu tự luận.')
    setBusy('save')
    try {
      await lmsFetch(`/api/admin/exam-attempts/${encodeURIComponent(attempt.id)}/grade`, {
        method: 'PUT',
        json: {
          grades,
          ...(regrade ? { regrade: true } : {}),
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        },
      })
      setInfo(regrade ? 'Đã lưu điều chỉnh phúc khảo.' : 'Đã lưu điểm (chưa công bố).')
      setReason('')
      await onChanged()
      void reloadDetail()
    } catch (err) {
      setError((err as LmsApiError).message || 'Không lưu được điểm.')
    } finally { setBusy(null) }
  }

  const release = async () => {
    setError(''); setInfo('')
    if (manual.some((a) => scores[a.questionId] === '' || scores[a.questionId] === undefined)) {
      return setError('Còn câu tự luận chưa có điểm. Hãy chấm và lưu điểm trước khi công bố.')
    }
    if (!window.confirm('Công bố kết quả cho học viên? Học viên sẽ nhìn thấy điểm ngay.')) return
    setBusy('release')
    try {
      await lmsFetch(`/api/admin/exam-attempts/${encodeURIComponent(attempt.id)}/release`, { method: 'POST', json: reason.trim() ? { reason: reason.trim() } : {} })
      setInfo('Đã công bố kết quả.')
      await onChanged()
    } catch (err) {
      setError((err as LmsApiError).message || 'Không công bố được.')
    } finally { setBusy(null) }
  }

  if (loadingDetail) {
    return <div className="border-t border-[#E4EAF2] dark:border-white/10 p-3.5"><SkeletonBlock rows={2} className="h-12" /></div>
  }

  return (
    <div className="border-t border-[#E4EAF2] dark:border-white/10 p-3.5 space-y-3">
      <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#F8FAFC] dark:bg-white/[0.03] px-3 py-2 text-xs font-semibold text-[#182033] dark:text-slate-200">
        <input type="checkbox" checked={regrade} onChange={(e) => setRegrade(e.target.checked)} className="mt-0.5 size-4 accent-[#F05A28]" />
        <span>
          Phúc khảo / điều chỉnh câu tự động
          <span className="block text-[11px] font-normal text-[#5f6b7e] dark:text-slate-400">Bật để nhập lại điểm cả các câu hệ thống đã tự chấm. Bắt buộc ghi lý do trước khi lưu.</span>
        </span>
      </label>

      {answers.length === 0 ? (
        <p className="text-xs text-[#77878F]">Lượt thi này chưa có dữ liệu câu trả lời.</p>
      ) : (
        answers.map((a, i) => {
          const qT = a.questionType || a.type
          const textAns = a.answer?.textAnswer ?? a.textAnswer ?? a.answerText
          const autoScore = a.answer?.manualScore ?? a.answer?.score ?? a.earnedScore ?? 0
          const autoCorrect = a.answer?.isCorrect ?? a.isCorrect
          return (
            <div key={a.questionId} className="rounded-xl border border-[#E4EAF2] dark:border-white/10 p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-bold text-[#1B2124] dark:text-white break-words">Câu {i + 1}. {a.prompt}</p>
                <span className="shrink-0 text-[11px] font-semibold tabular-nums text-[#5f6b7e] dark:text-slate-400">{a.points} điểm</span>
              </div>
              {isManual(qT) ? (
                <>
                  <div className="rounded-lg bg-[#F4F8FB] dark:bg-white/[0.04] px-3 py-2 text-xs whitespace-pre-wrap break-words text-[#1B2124] dark:text-slate-200">
                    {textAns || <span className="italic text-[#77878F]">Học viên bỏ trống.</span>}
                  </div>
                  {a.rubricGuide && <p className="text-[11px] text-[#0A54C2] dark:text-[#8EC5FF]"><span className="font-bold">Hướng dẫn chấm:</span> {a.rubricGuide}</p>}
                  <div className="grid grid-cols-1 sm:grid-cols-[110px_1fr] gap-2">
                    <label className="text-[11px] font-semibold text-[#4D595E] dark:text-slate-300">Điểm (0–{a.points})
                      <input type="number" min={0} max={a.points} step="0.25" value={scores[a.questionId] ?? ''} onChange={(e) => setScores((s) => ({ ...s, [a.questionId]: e.target.value }))} className={`${inputCls} mt-1 tabular-nums`} />
                    </label>
                    <label className="text-[11px] font-semibold text-[#4D595E] dark:text-slate-300">Nhận xét
                      <input value={feedbacks[a.questionId] ?? ''} onChange={(e) => setFeedbacks((s) => ({ ...s, [a.questionId]: e.target.value }))} className={`${inputCls} mt-1`} />
                    </label>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-xs tabular-nums text-[#4D595E] dark:text-slate-300">
                    Tự động chấm: <span className="font-bold">{autoScore}/{a.points}</span>
                    {autoCorrect === true ? ' · Đúng' : autoCorrect === false ? ' · Sai' : ''}
                  </p>
                  {regrade && (
                    <div className="grid grid-cols-1 sm:grid-cols-[110px_1fr] gap-2">
                      <label className="text-[11px] font-semibold text-[#4D595E] dark:text-slate-300">Điểm mới (0–{a.points})
                        <input type="number" min={0} max={a.points} step="0.25" value={scores[a.questionId] ?? ''} onChange={(e) => setScores((s) => ({ ...s, [a.questionId]: e.target.value }))} className={`${inputCls} mt-1 tabular-nums`} />
                      </label>
                      <label className="text-[11px] font-semibold text-[#4D595E] dark:text-slate-300">Ghi chú điều chỉnh
                        <input value={feedbacks[a.questionId] ?? ''} onChange={(e) => setFeedbacks((s) => ({ ...s, [a.questionId]: e.target.value }))} className={`${inputCls} mt-1`} />
                      </label>
                    </div>
                  )}
                </>
              )}
            </div>
          )
        })
      )}

      {needReason && (
        <label className="block text-xs font-semibold text-[#B45309] dark:text-amber-300">
          {regrade ? 'Lý do điều chỉnh / phúc khảo *' : released ? 'Lý do sửa điểm đã công bố *' : 'Lý do / kết luận phúc khảo *'}
          <input value={reason} onChange={(e) => setReason(e.target.value)} className={`${inputCls} mt-1`} />
        </label>
      )}

      {error && <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-semibold text-rose-800 dark:text-rose-200">{error}</div>}
      {info && <div role="status" className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs font-semibold text-[#146B34] dark:text-emerald-200">{info}</div>}

      <details
        className="group rounded-xl border border-[#E4EAF2] dark:border-white/10"
        onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) void loadEvents() }}
      >
        <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-xs font-bold text-[#182033] dark:text-white">
          Nhật ký sự kiện thi
          <span className="font-semibold tabular-nums text-[#5f6b7e] dark:text-slate-400">
            {eventLog ? `· ${eventLog.events?.length ?? 0}` : '· Xem'}
          </span>
        </summary>
        <div className="space-y-2 border-t border-[#E4EAF2] dark:border-white/10 px-3 py-2.5 text-xs">
          {eventsLoading ? (
            <p className="text-[#5f6b7e] dark:text-slate-400">Đang tải nhật ký sự kiện…</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold tabular-nums">
                {eventLog?.variantCode && <span className="rounded-md bg-[#EAF2FF] dark:bg-[#132A47] px-2 py-0.5 text-[#0A54C2] dark:text-[#8EC5FF]">Mã đề: {eventLog.variantCode}</span>}
                {(eventLog?.extraMinutesApplied ?? 0) > 0 && <span className="rounded-md bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[#0E7A5F] dark:text-emerald-300">+{eventLog?.extraMinutesApplied} phút bổ sung</span>}
                {(eventLog?.sessionClaimCount ?? 0) > 0 && <span className="rounded-md bg-[#F4F8FB] dark:bg-white/[0.06] px-2 py-0.5 text-[#4D595E] dark:text-slate-300">Số lần mở phiên: {eventLog?.sessionClaimCount}</span>}
                {eventLog?.submitReason && <span className="rounded-md bg-[#F4F8FB] dark:bg-white/[0.06] px-2 py-0.5 text-[#4D595E] dark:text-slate-300">Cách nộp: {SUBMIT_REASON_LABEL[eventLog.submitReason] || eventLog.submitReason}</span>}
              </div>
              <p className="rounded-lg bg-[#F4F8FB] dark:bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-[#5f6b7e] dark:text-slate-400">
                {eventLog?.note || 'Nhật ký sự kiện khách quan phục vụ giảng viên xem xét; hệ thống không ghi hình webcam, không thu âm và không tự kết luận gian lận.'}
              </p>
              {(eventLog?.events?.length ?? 0) === 0 ? (
                <p className="text-[#77878F]">Chưa có sự kiện nào được ghi nhận cho lượt thi này.</p>
              ) : (
                <ul className="space-y-1">
                  {eventLog?.events?.map((ev, i) => (
                    <li key={ev.id ?? i} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EBF2F5] dark:border-white/10 px-2.5 py-1.5">
                      <span className="font-semibold text-[#1B2124] dark:text-slate-200">{EXAM_EVENT_LABEL[ev.eventType] || ev.eventType}</span>
                      <span className="tabular-nums text-[11px] text-[#5f6b7e] dark:text-slate-400">{formatDateTimeVi(ev.createdAt ?? null)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </details>

      <details className="group rounded-xl border border-[#E4EAF2] dark:border-white/10">
        <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-xs font-bold text-[#182033] dark:text-white">
          Lịch sử chấm &amp; phúc khảo (Audit Log) <span className="font-semibold tabular-nums text-[#5f6b7e] dark:text-slate-400">· {auditLogs.length}</span>
        </summary>
        <div className="space-y-1.5 border-t border-[#E4EAF2] dark:border-white/10 px-3 py-2 text-xs">
          {auditLogs.length === 0 ? (
            <p className="text-[#77878F]">Chưa có thao tác chấm hay phúc khảo nào được ghi nhận.</p>
          ) : (
            auditLogs.map((log, i) => {
              const act = AUDIT_ACTION_LABEL[log.action || ''] ?? { text: log.action || 'Thao tác', cls: 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300' }
              const before = log.previousScore ?? log.scoreBefore
              const after = log.newScore ?? log.scoreAfter
              return (
                <div key={log.id ?? i} className="rounded-lg bg-[#F4F8FB] dark:bg-white/[0.04] px-2.5 py-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1 tabular-nums">
                    <span className="flex items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${act.cls}`}>{act.text}</span>
                      <span className="font-semibold">{before ?? '—'} → {after ?? '—'}</span>
                    </span>
                    <span className="text-[#77878F]">{formatDateTimeVi(log.createdAt ?? null)}</span>
                  </div>
                  {log.actorName && <div className="text-[#5f6b7e] dark:text-slate-400">Bởi {log.actorName}</div>}
                  {log.reason && <div className="text-[#4D595E] dark:text-slate-300">Lý do: {log.reason}</div>}
                </div>
              )
            })
          )}
        </div>
      </details>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold tabular-nums text-[#4D595E] dark:text-slate-300">Tổng tạm tính: {Math.round(total * 100) / 100}/{totalPoints}</span>
        <div className="flex gap-2">
          <button type="button" disabled={busy !== null || editable.length === 0} onClick={() => void save()} className="rounded-xl border border-[#0A54C2] px-4 py-2 text-xs font-bold text-[#0A54C2] dark:text-sky-300 disabled:opacity-50">
            {busy === 'save' ? 'Đang lưu...' : regrade ? 'Lưu điều chỉnh' : 'Lưu điểm'}
          </button>
          <button type="button" disabled={busy !== null || (released && !reason.trim())} onClick={() => void release()} className="rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
            {busy === 'release' ? 'Đang công bố...' : released ? 'Công bố lại' : 'Công bố kết quả'}
          </button>
        </div>
      </div>
    </div>
  )
}
