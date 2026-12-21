'use client'

import { useEffect, useMemo, useState } from 'react'
import { asList, formatDateTimeVi, lmsFetch, LmsApiError } from '@/lib/lmsFetch'
import { btnGhost, inputCls } from '@/components/ui/StateBlocks'
import TeacherAiDraftButton from '@/components/ai/TeacherAiDraftButton'
import RubricCommentBankPanel from '@/components/cockpit/RubricCommentBankPanel'
import type { GradeHistoryEntry, GradingTarget, RubricLevel } from './types'

interface Props {
  target: GradingTarget
  courseId?: string
  /** Còn bài kế tiếp để chấm liên tiếp? */
  hasNext: boolean
  onClose: () => void
  onNext: () => void
  /** Gọi sau khi lưu thành công để tải lại sổ điểm. */
  onSaved: () => Promise<void> | void
}

const round2 = (n: number) => Math.round(n * 100) / 100

const levelPoints = (l: RubricLevel): number | null => {
  const v = l.points ?? l.score
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}
const fmtPts = (n: number) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(n)

export default function GradingWorkspace({ target, courseId, hasNext, onClose, onNext, onSaved }: Props) {
  const { student, assignment, cell } = target
  const criteria = assignment.rubric?.criteria ?? []
  const hasRubric = criteria.length > 0
  const isPublished = cell.status === 'GRADED' && !cell.isDraftGrade

  const [points, setPoints] = useState<Record<string, string>>({})
  const [comments, setComments] = useState<Record<string, string>>({})
  const [score, setScore] = useState('')
  const [maxScore, setMaxScore] = useState('10')
  const [feedback, setFeedback] = useState('')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [history, setHistory] = useState<GradeHistoryEntry[] | null>(null)
  const [historyError, setHistoryError] = useState('')
  const [historyOpen, setHistoryOpen] = useState(false)
  const [versionIdx, setVersionIdx] = useState<number | null>(null)
  const [detail, setDetail] = useState<{
    contentText?: string
    submissionUrl?: string
    version?: number
    submissionHistory?: NonNullable<typeof cell.submissionHistory>
  } | null>(null)

  // Phím Escape đóng modal khi không đang lưu.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [saving, onClose])

  // Nạp lại form mỗi khi đổi bài + tải đầy đủ nội dung & lịch sử phiên bản từ máy chủ.
  useEffect(() => {
    const p: Record<string, string> = {}
    const c: Record<string, string> = {}
    for (const rs of cell.rubricScores ?? []) {
      if (rs.points !== null && rs.points !== undefined) p[rs.criterionId] = String(rs.points)
      if (rs.comment) c[rs.criterionId] = rs.comment
    }
    setPoints(p)
    setComments(c)
    setScore(cell.score !== null && cell.score !== undefined ? String(cell.score) : '')
    setMaxScore(
      cell.maxScore != null ? String(cell.maxScore) : assignment.maxScore != null ? String(assignment.maxScore) : '10',
    )
    setFeedback(cell.feedback || '')
    setReason('')
    setError('')
    setInfo('')
    setHistory(null)
    setHistoryError('')
    setHistoryOpen(false)
    setVersionIdx(null)
    setDetail(null)

    if (!cell.submissionId) return
    let active = true
    lmsFetch<{ submission?: { contentText?: string; submissionUrl?: string; version?: number; submissionHistory?: NonNullable<typeof cell.submissionHistory> } }>(
      `/api/admin/submissions/${encodeURIComponent(cell.submissionId)}`,
    )
      .then((res) => { if (active && res?.submission) setDetail(res.submission) })
      .catch(() => {})
    return () => { active = false }
  }, [cell.submissionId]) // eslint-disable-line react-hooks/exhaustive-deps

  const rubricTotal = useMemo(
    () => round2(criteria.reduce((s, c) => s + (Number(points[c.id]) || 0), 0)),
    [criteria, points],
  )
  const rubricMax = useMemo(() => round2(criteria.reduce((s, c) => s + c.maxPoints, 0)), [criteria])

  const loadHistory = async () => {
    if (!cell.submissionId) return
    setHistoryOpen((v) => !v)
    if (history) return
    try {
      const payload = await lmsFetch(`/api/admin/submissions/${encodeURIComponent(cell.submissionId)}/history`)
      setHistory(asList<GradeHistoryEntry>(payload))
    } catch (err) {
      setHistoryError((err as LmsApiError).message || 'Không tải được lịch sử sửa điểm.')
    }
  }

  const versions = detail?.submissionHistory ?? cell.submissionHistory ?? []
  const shownVersion = versionIdx !== null ? versions[versionIdx] : null
  const shownText = shownVersion ? shownVersion.contentText : (detail?.contentText ?? cell.contentText)
  const shownUrl = shownVersion ? shownVersion.submissionUrl : (detail?.submissionUrl ?? cell.submissionUrl)

  const save = async (publish: boolean) => {
    if (!cell.submissionId || saving) return
    setError('')
    setInfo('')
    // Kiểm tra giới hạn điểm từng tiêu chí.
    if (hasRubric) {
      for (const c of criteria) {
        const raw = points[c.id]
        if (raw === undefined || raw === '') {
          if (publish) return setError(`Hãy nhập điểm cho tiêu chí "${c.title}" trước khi công bố.`)
          continue
        }
        const v = Number(raw)
        if (Number.isNaN(v) || v < 0 || v > c.maxPoints) {
          return setError(`Điểm tiêu chí "${c.title}" phải từ 0 đến ${c.maxPoints}.`)
        }
      }
    } else {
      const v = Number(score)
      if (score === '' || Number.isNaN(v) || v < 0) return setError('Hãy nhập điểm hợp lệ.')
      if (v > Number(maxScore || 10)) return setError('Điểm không được vượt thang điểm tối đa.')
    }
    if (isPublished && !reason.trim()) {
      return setError('Điểm đã công bố: vui lòng nhập lý do sửa điểm.')
    }
    setSaving(true)
    try {
      const body: Record<string, unknown> = {
        feedback: feedback.trim(),
        publish,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      }
      if (hasRubric) {
        body.rubricScores = criteria
          .filter((c) => points[c.id] !== undefined && points[c.id] !== '')
          .map((c) => ({ criterionId: c.id, points: Number(points[c.id]), comment: (comments[c.id] || '').trim() }))
        body.score = rubricTotal
        body.maxScore = rubricMax
      } else {
        body.score = Number(score)
        body.maxScore = Number(maxScore || 10)
      }
      await lmsFetch(`/api/admin/submissions/${encodeURIComponent(cell.submissionId)}/grade`, { method: 'PUT', json: body })
      setInfo(publish ? 'Đã công bố điểm cho học viên.' : 'Đã lưu nháp (học viên chưa nhìn thấy).')
      setReason('')
      setHistory(null)
      await onSaved()
    } catch (err) {
      setError((err as LmsApiError).message || 'Không lưu được điểm.')
    } finally {
      setSaving(false)
    }
  }

  const stateLabel = isPublished
    ? 'Đã công bố điểm'
    : cell.score !== null && cell.score !== undefined
      ? 'Đã chấm nháp (chưa công bố)'
      : 'Chưa chấm'

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-950/55 p-0 sm:p-4" role="dialog" aria-modal="true" aria-label="Không gian chấm bài">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 flex w-full max-w-6xl flex-col overflow-hidden bg-white dark:bg-[#111822] sm:rounded-2xl border border-[#E4EAF2] dark:border-white/15 shadow-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-[#E4EAF2] dark:border-white/10 px-4 sm:px-5 py-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#146B34] dark:text-emerald-300">Chấm bài · {stateLabel}</p>
            <h2 className="text-base font-bold text-[#1B2124] dark:text-white break-words">{assignment.title}</h2>
            <p className="text-xs text-[#5f6b7e] dark:text-slate-400">
              {student.name}{student.studentCode ? ` (${student.studentCode})` : ''} · Nộp: <span className="tabular-nums">{formatDateTimeVi(cell.submittedAt)}</span>
              {cell.version ? <> · Phiên bản <span className="tabular-nums">{cell.version}</span></> : null}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E4EAF2] dark:border-white/15">
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-2 overflow-y-auto lg:overflow-hidden">
          {/* Cột trái: bài nộp */}
          <section className="min-w-0 space-y-3 p-4 sm:p-5 lg:overflow-y-auto lg:border-r border-[#E4EAF2] dark:border-white/10" aria-label="Bài nộp của học viên">
            <h3 className="text-sm font-bold text-[#1B2124] dark:text-white">Nội dung học viên đã nộp</h3>
            {versions.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Các phiên bản nộp">
                {versions.map((v, i) => {
                  const active = (versionIdx ?? versions.length - 1) === i
                  return (
                    <button
                      key={`${v.version}-${i}`}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setVersionIdx(i === versions.length - 1 ? null : i)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold tabular-nums ${active ? 'border-[#0A54C2] bg-[#0A54C2] text-white' : 'border-[#E4EAF2] dark:border-white/15 text-[#4D595E] dark:text-slate-300'}`}
                    >
                      Lần {v.version}{i === versions.length - 1 ? ' (mới nhất)' : ''}
                    </button>
                  )
                })}
              </div>
            )}
            {shownVersion && (
              <p className="text-[11px] text-[#B45309] dark:text-amber-300 font-semibold">
                Đang xem phiên bản cũ · nộp lúc {formatDateTimeVi(shownVersion.submittedAt)}
              </p>
            )}
            <div className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#FAFCFE] dark:bg-white/[0.03] p-3.5 text-sm">
              {shownText ? (
                <p className="whitespace-pre-wrap break-words text-[#1B2124] dark:text-slate-200">{shownText}</p>
              ) : (
                <p className="italic text-xs text-[#77878F]">Không có văn bản đính kèm.</p>
              )}
            </div>
            {shownUrl ? (
              <a href={shownUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A54C2] dark:text-sky-300 hover:underline break-all">
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">attach_file</span>
                {shownUrl}
              </a>
            ) : (
              <p className="text-xs text-[#77878F]">Không có liên kết/tệp đính kèm.</p>
            )}
          </section>

          {/* Cột phải: chấm điểm */}
          <section className="min-w-0 space-y-3 p-4 sm:p-5 lg:overflow-y-auto" aria-label="Bảng chấm điểm">
            {hasRubric ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#1B2124] dark:text-white">Chấm theo Rubric: {assignment.rubric?.title}</h3>
                  <span className="rounded-full bg-[#EAF2FF] dark:bg-sky-950/50 px-3 py-0.5 text-xs font-bold tabular-nums text-[#0A54C2] dark:text-sky-300">
                    {rubricTotal}/{rubricMax}
                  </span>
                </div>
                {criteria.map((c) => (
                  <div key={c.id} className="rounded-xl border border-[#E4EAF2] dark:border-white/10 p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#1B2124] dark:text-white">{c.title}</p>
                        {c.description && <p className="text-[11px] text-[#5f6b7e] dark:text-slate-400">{c.description}</p>}
                      </div>
                      <label className="flex shrink-0 whitespace-nowrap items-center gap-1.5 text-xs font-semibold tabular-nums text-[#4D595E] dark:text-slate-300">
                        <input
                          type="number"
                          min={0}
                          max={c.maxPoints}
                          step="0.25"
                          value={points[c.id] ?? ''}
                          onChange={(e) => setPoints((p) => ({ ...p, [c.id]: e.target.value }))}
                          aria-label={`Điểm tiêu chí ${c.title}`}
                          className={`${inputCls} w-20 tabular-nums`}
                        />
                        <span className="shrink-0 whitespace-nowrap">/ {c.maxPoints}</span>
                      </label>
                    </div>
                    {Array.isArray(c.levels) && c.levels.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Chọn nhanh mức điểm tiêu chí ${c.title}`}>
                          {c.levels.map((lv, li) => {
                            const pts = levelPoints(lv)
                            if (pts === null) return null
                            const name = lv.label || lv.title || `Mức ${li + 1}`
                            const selected = points[c.id] !== undefined && points[c.id] !== '' && Number(points[c.id]) === pts
                            return (
                              <button
                                key={`${name}-${li}`}
                                type="button"
                                aria-pressed={selected}
                                title={lv.description || lv.desc || undefined}
                                onClick={() => setPoints((p) => ({ ...p, [c.id]: String(Math.min(pts, c.maxPoints)) }))}
                                className={`inline-flex h-8 items-center rounded-lg border px-2.5 text-[11px] font-bold tabular-nums transition-[background-color,border-color,color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] ${
                                  selected
                                    ? 'border-[#0A54C2] bg-[#0A54C2] text-white'
                                    : 'border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-white/[0.04] text-[#182033] dark:text-slate-200 hover:border-[#0A54C2]/50 hover:text-[#0A54C2] dark:hover:text-[#8EC5FF]'
                                }`}
                              >
                                {name} · {fmtPts(pts)}đ
                              </button>
                            )
                          })}
                        </div>
                        {(() => {
                          const active = c.levels.find((lv) => levelPoints(lv) !== null && points[c.id] !== undefined && points[c.id] !== '' && Number(points[c.id]) === levelPoints(lv))
                          const note = active ? (active.description || active.desc) : null
                          return note ? (
                            <p className="text-[11px] leading-relaxed text-[#5f6b7e] dark:text-slate-400">
                              <span className="font-bold text-[#182033] dark:text-slate-200">{active?.label || active?.title}:</span> {note}
                            </p>
                          ) : (
                            <p className="text-[11px] text-[#5f6b7e] dark:text-slate-400">Chạm vào mức điểm để điền nhanh; di chuột lên chip để xem mô tả.</p>
                          )
                        })()}
                      </div>
                    )}
                    <input
                      className={inputCls}
                      value={comments[c.id] ?? ''}
                      onChange={(e) => setComments((p) => ({ ...p, [c.id]: e.target.value }))}
                      placeholder="Nhận xét theo tiêu chí"
                      aria-label={`Nhận xét tiêu chí ${c.title}`}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-[#1B2124] dark:text-white">Chấm điểm tổng</h3>
                <p className="text-[11px] text-[#5f6b7e] dark:text-slate-400">Bài tập này chưa gắn Rubric nên nhập điểm trực tiếp.</p>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs font-semibold text-[#1B2124] dark:text-slate-200">
                    Điểm số *
                    <input type="number" step="0.1" min="0" value={score} onChange={(e) => setScore(e.target.value)} className={`${inputCls} mt-1 tabular-nums`} />
                  </label>
                  <label className="text-xs font-semibold text-[#1B2124] dark:text-slate-200">
                    Thang điểm tối đa
                    <input type="number" step="1" min="1" value={maxScore} onChange={(e) => setMaxScore(e.target.value)} className={`${inputCls} mt-1 tabular-nums`} />
                  </label>
                </div>
              </div>
            )}

            {courseId && (
              <div className="flex justify-end">
                <TeacherAiDraftButton
                  mode="RUBRIC_FEEDBACK"
                  courseId={courseId}
                  label="Gợi ý nhận xét bằng AI"
                  context={{
                    assignmentId: assignment.id,
                    assignmentTitle: assignment.title,
                    submissionId: cell.submissionId,
                    submissionSnippet: (shownText || '').slice(0, 2000),
                    rubricCriteria: criteria.map((c) => c.title),
                    score: score !== '' ? Number(score) : undefined,
                    maxScore: Number(maxScore) || undefined,
                  }}
                  onApply={(t) => setFeedback(t)}
                />
              </div>
            )}
            <RubricCommentBankPanel courseId={courseId} onInsert={(t) => setFeedback((cur) => (cur.trim() ? `${cur.trim()} ${t}` : t))} />
            <label className="block text-xs font-semibold text-[#1B2124] dark:text-slate-200">
              Nhận xét chung gửi học viên
              <textarea rows={3} value={feedback} onChange={(e) => setFeedback(e.target.value)} className={`${inputCls} mt-1`} placeholder="Điểm mạnh và góp ý cần cải thiện..." />
            </label>

            {isPublished && (
              <label className="block text-xs font-semibold text-[#B45309] dark:text-amber-300">
                Lý do sửa điểm đã công bố *
                <input value={reason} onChange={(e) => setReason(e.target.value)} className={`${inputCls} mt-1`} placeholder="VD: Điều chỉnh sau phúc khảo" />
              </label>
            )}

            {error && <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-semibold text-rose-800 dark:text-rose-200">{error}</div>}
            {info && <div role="status" className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs font-semibold text-[#146B34] dark:text-emerald-200">{info}</div>}

            <div className="rounded-xl border border-[#E4EAF2] dark:border-white/10">
              <button type="button" onClick={() => void loadHistory()} aria-expanded={historyOpen} className="flex w-full items-center justify-between px-3 py-2 text-xs font-bold text-[#1B2124] dark:text-white">
                Lịch sử sửa điểm
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{historyOpen ? 'expand_less' : 'expand_more'}</span>
              </button>
              {historyOpen && (
                <div className="border-t border-[#E4EAF2] dark:border-white/10 px-3 py-2 text-xs space-y-1.5">
                  {historyError ? (
                    <p className="text-rose-700 dark:text-rose-300">{historyError}</p>
                  ) : !history ? (
                    <p className="text-[#77878F]">Đang tải…</p>
                  ) : history.length === 0 ? (
                    <p className="text-[#77878F]">Chưa có thay đổi điểm nào.</p>
                  ) : (
                    history.map((h) => (
                      <div key={h.id} className="rounded-lg bg-[#F4F8FB] dark:bg-white/[0.04] px-2.5 py-1.5">
                        <div className="flex flex-wrap justify-between gap-1 tabular-nums">
                          <span className="font-semibold">{h.previousScore ?? '—'} → {h.newScore ?? '—'}{h.newStatus ? ` · ${h.newStatus}` : ''}</span>
                          <span className="text-[#77878F]">{formatDateTimeVi(h.createdAt)}</span>
                        </div>
                        {(h.actorName || (h as { changedByName?: string }).changedByName) && (
                          <div className="text-[#5f6b7e] dark:text-slate-400">
                            Bởi {h.actorName || (h as { changedByName?: string }).changedByName}
                          </div>
                        )}
                        {h.reason && <div className="text-[#4D595E] dark:text-slate-300">Lý do: {h.reason}</div>}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </section>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4EAF2] dark:border-white/10 px-4 sm:px-5 py-3">
          <button type="button" onClick={onNext} disabled={!hasNext || saving} className={btnGhost}>
            Bài kế tiếp
            <span className="material-symbols-outlined text-[16px] align-middle ml-1" aria-hidden="true">arrow_forward</span>
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={onClose} className={btnGhost}>Đóng</button>
            {!isPublished && (
              <button type="button" disabled={saving} onClick={() => void save(false)} className="rounded-xl border border-[#0A54C2] px-4 py-2 text-xs font-bold text-[#0A54C2] dark:text-sky-300 disabled:opacity-50">
                {saving ? 'Đang lưu...' : 'Lưu nháp'}
              </button>
            )}
            <button type="button" disabled={saving} onClick={() => void save(true)} className="rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-5 py-2 text-xs font-bold text-white disabled:opacity-50">
              {saving ? 'Đang lưu...' : isPublished ? 'Công bố điểm đã sửa' : 'Công bố điểm'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}
