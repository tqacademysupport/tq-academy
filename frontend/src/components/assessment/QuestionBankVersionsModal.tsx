'use client'

import { useCallback, useEffect, useState } from 'react'
import { formatDateTimeVi, lmsFetch, LmsApiError } from '@/lib/lmsFetch'
import { btnGhost, btnPrimary } from '@/components/ui/StateBlocks'
import Spinner from '@/components/ui/Spinner'
import {
  BLOOM_LABEL, STATUS_LABEL, modalCard, modalShell, noticeErr, noticeOk, StatusBadge,
  type BankOption, type BankQuestion, type BloomLevel, type WorkflowStatus,
} from './questionBankShared'

interface VersionRow {
  version: number
  prompt?: string
  bloomLevel?: string | null
  options?: BankOption[]
  answerKey?: string | null
  changeSummary?: string | null
  createdAt?: string | null
  changedByName?: string | null
  authorName?: string | null
}
interface AuditRow {
  id?: string
  action?: string
  fromStatus?: string | null
  toStatus?: string | null
  note?: string | null
  actorName?: string | null
  createdAt?: string | null
}

const ACTION_LABEL: Record<string, string> = {
  CREATE: 'Tạo câu hỏi', UPDATE: 'Cập nhật', SUBMIT_REVIEW: 'Gửi duyệt', APPROVE: 'Duyệt', REJECT: 'Trả về nháp',
  PUBLISH: 'Công bố', ARCHIVE: 'Lưu trữ', RESTORE: 'Khôi phục', RESTORE_VERSION: 'Khôi phục phiên bản',
}

export default function QuestionBankVersionsModal({ question, onClose, onRestored }: {
  question: BankQuestion
  onClose: () => void
  onRestored: () => Promise<void>
}) {
  const [tab, setTab] = useState<'versions' | 'audit'>('versions')
  const [versions, setVersions] = useState<VersionRow[]>([])
  const [audit, setAudit] = useState<AuditRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const res = await lmsFetch<any>(`/api/admin/question-bank/${encodeURIComponent(question.id)}/versions`)
      const vs: VersionRow[] = Array.isArray(res?.versions) ? res.versions : Array.isArray(res?.items) ? res.items : []
      setVersions([...vs].sort((a, b) => Number(b.version) - Number(a.version)))
      setAudit(Array.isArray(res?.auditLogs) ? res.auditLogs : [])
    } catch (err) {
      setError((err as LmsApiError).message || 'Không tải được lịch sử phiên bản.')
    } finally {
      setLoading(false)
    }
  }, [question.id])
  useEffect(() => { void load() }, [load])

  const restore = async (v: number) => {
    if (!window.confirm(`Khôi phục câu hỏi về phiên bản v${v}? Hệ thống sẽ tạo phiên bản mới từ nội dung này.`)) return
    setBusy(v); setError(''); setNotice('')
    try {
      await lmsFetch(`/api/admin/question-bank/${encodeURIComponent(question.id)}/versions/${v}/restore`, { method: 'POST', json: {} })
      setNotice(`Đã khôi phục từ phiên bản v${v}.`)
      await onRestored()
      await load()
    } catch (err) {
      setError((err as LmsApiError).message || 'Không khôi phục được phiên bản.')
    } finally {
      setBusy(null)
    }
  }

  const tabBtn = (k: 'versions' | 'audit', label: string, count: number) => (
    <button
      type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${tab === k ? 'bg-[#EAF2FF] text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]' : 'text-[#5f6b7e] dark:text-slate-400 hover:bg-[#F1F5FA] dark:hover:bg-white/[0.06]'}`}
    >{label} <span className="tabular-nums">({count})</span></button>
  )

  return (
    <div className={modalShell} role="dialog" aria-modal="true" aria-label="Lịch sử phiên bản và nhật ký duyệt">
      <div className="fixed inset-0" onClick={() => busy === null && onClose()} aria-hidden="true" />
      <div className={`${modalCard} max-w-3xl space-y-3`}>
        <div className="space-y-1 min-w-0">
          <h3 className="text-base font-bold text-[#17325C] dark:text-white">Lịch sử phiên bản & Nhật ký duyệt</h3>
          <p className="text-xs text-[#5f6b7e] dark:text-slate-400 break-words line-clamp-2">{question.prompt}</p>
        </div>
        <div role="tablist" className="flex gap-1">
          {tabBtn('versions', 'Phiên bản', versions.length)}
          {tabBtn('audit', 'Nhật ký duyệt', audit.length)}
        </div>
        {error && <div role="alert" className={noticeErr}>{error}</div>}
        {notice && <div role="status" className={noticeOk}>{notice}</div>}

        {loading ? (
          <p className="flex items-center gap-2 text-xs text-[#5f6b7e] dark:text-slate-400"><Spinner size={16} label="Đang tải" />Đang tải…</p>
        ) : tab === 'versions' ? (
          versions.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#DBE6EB] dark:border-white/15 p-6 text-center text-xs text-[#5f6b7e] dark:text-slate-400">Chưa có phiên bản nào được ghi lại.</p>
          ) : (
            <ol className="space-y-2">
              {versions.map((v, idx) => (
                <li key={v.version} className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#172130] p-3 space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#17325C] dark:text-white tabular-nums">
                      v{v.version}{idx === 0 && <span className="ml-2 rounded-md bg-emerald-50 dark:bg-emerald-500/15 px-1.5 py-0.5 text-[11px] text-[#0E7A5F] dark:text-emerald-300">Mới nhất</span>}
                    </p>
                    <p className="text-[11px] text-[#5f6b7e] dark:text-slate-400">{formatDateTimeVi(v.createdAt)}{(v.changedByName || v.authorName) ? ` · ${v.changedByName || v.authorName}` : ''}</p>
                  </div>
                  <p className="text-xs text-[#1B2124] dark:text-slate-200 break-words">{v.prompt}</p>
                  {v.options && v.options.length > 0 && (
                    <ul className="text-[11px] text-[#4D595E] dark:text-slate-300 space-y-0.5">
                      {v.options.map((o, i) => (
                        <li key={i} className={`break-words ${o.isCorrect ? 'font-bold text-[#0E7A5F] dark:text-emerald-300' : ''}`}>{String.fromCharCode(65 + i)}. {o.content}{o.isCorrect ? ' ✓' : ''}</li>
                      ))}
                    </ul>
                  )}
                  {v.answerKey && <p className="text-[11px] text-[#0E7A5F] dark:text-emerald-300">Đáp án chuẩn: {v.answerKey}</p>}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <p className="text-[11px] text-[#5f6b7e] dark:text-slate-400 min-w-0 break-words">
                      {v.bloomLevel ? `Bloom: ${BLOOM_LABEL[v.bloomLevel as BloomLevel] || v.bloomLevel}` : 'Chưa gán Bloom'}
                      {v.changeSummary ? ` · Ghi chú: ${v.changeSummary}` : ''}
                    </p>
                    {idx > 0 && (
                      <button type="button" className={`${btnPrimary} !py-1.5 inline-flex items-center gap-1.5`} disabled={busy !== null} onClick={() => void restore(v.version)}>
                        {busy === v.version && <Spinner size={12} />}Khôi phục phiên bản này
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )
        ) : audit.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#DBE6EB] dark:border-white/15 p-6 text-center text-xs text-[#5f6b7e] dark:text-slate-400">Chưa có nhật ký duyệt.</p>
        ) : (
          <ol className="space-y-2">
            {audit.map((a, i) => (
              <li key={a.id || i} className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#172130] p-3 space-y-1 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#17325C] dark:text-white">{ACTION_LABEL[a.action || ''] || a.action}</p>
                  <p className="text-[11px] text-[#5f6b7e] dark:text-slate-400">{formatDateTimeVi(a.createdAt)}{a.actorName ? ` · ${a.actorName}` : ''}</p>
                </div>
                {(a.fromStatus || a.toStatus) && (
                  <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#5f6b7e] dark:text-slate-400">
                    {a.fromStatus && <StatusBadge status={a.fromStatus} />}
                    {a.fromStatus && a.toStatus && <span aria-hidden="true">→</span>}
                    {a.toStatus && <StatusBadge status={a.toStatus} />}
                    <span className="sr-only">{STATUS_LABEL[a.toStatus as WorkflowStatus]}</span>
                  </p>
                )}
                {a.note && <p className="text-xs text-[#4D595E] dark:text-slate-300 break-words">Ghi chú: {a.note}</p>}
              </li>
            ))}
          </ol>
        )}
        <div className="flex justify-end pt-2 border-t border-[#EBF2F5] dark:border-white/10">
          <button type="button" className={btnGhost} onClick={onClose}>Đóng</button>
        </div>
      </div>
    </div>
  )
}
