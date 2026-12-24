'use client'

import { useState } from 'react'
import { authHeaders, lmsFetch, LmsApiError } from '@/lib/lmsFetch'
import { btnGhost, btnPrimary, inputCls } from '@/components/ui/StateBlocks'
import Spinner from '@/components/ui/Spinner'
import { lblCls, modalCard, modalShell, noticeErr, noticeOk, noticeWarn, num, type CourseLite } from './questionBankShared'

type RowState = 'VALID' | 'ERROR' | 'DUPLICATE'
interface PreviewRow { row: number; prompt: string; state: RowState; messages: string[] }
interface Summary { total: number; valid: number; errors: number; duplicates: number }
type Format = 'csv' | 'xlsx' | 'json'

function normalizeRows(res: any): PreviewRow[] {
  const list: any[] = res?.rows ?? res?.items ?? res?.preview ?? []
  return list.map((r, i) => {
    const errs: string[] = [].concat(r.errors ?? r.error ?? []).map((e: any) => (typeof e === 'string' ? e : e?.message || '')).filter(Boolean)
    const warns: string[] = [].concat(r.warnings ?? r.warning ?? []).map((e: any) => (typeof e === 'string' ? e : e?.message || '')).filter(Boolean)
    const dupObj = r.duplicateOf && typeof r.duplicateOf === 'object' ? r.duplicateOf : null
    const dup = Boolean(dupObj) || r.duplicate || r.isDuplicate || (Array.isArray(r.duplicates) && r.duplicates.length > 0)
    const raw = String(r.status ?? '').toUpperCase()
    const isInvalid = r.valid === false || raw === 'ERROR' || raw === 'INVALID' || errs.length > 0
    const state: RowState = isInvalid ? 'ERROR' : raw === 'DUPLICATE' || dup ? 'DUPLICATE' : 'VALID'
    const dupList = dupObj ? [dupObj] : Array.isArray(r.duplicates) ? r.duplicates : []
    const dupMsg = dupList.map((d: any) => {
      const pct = d?.similarity !== undefined ? ` ${Math.round(num(d.similarity) <= 1 ? num(d.similarity) * 100 : num(d.similarity))}%` : ''
      const src = d?.source === 'FILE' ? ` (dòng ${d.rowNumber} trong tệp)` : ''
      return `Gần trùng${pct}${src}: ${d?.prompt ?? ''}`
    })
    return {
      row: num(r.rowNumber ?? r.row ?? r.index ?? i + 1, i + 1),
      prompt: String(r.parsed?.prompt ?? r.prompt ?? r.data?.prompt ?? ''),
      state,
      messages: [...errs, ...warns, ...dupMsg].filter(Boolean),
    }
  })
}

const stateBadge: Record<RowState, { label: string; cls: string }> = {
  VALID: { label: 'Hợp lệ', cls: 'bg-emerald-50 text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-emerald-300' },
  ERROR: { label: 'Lỗi', cls: 'bg-rose-50 text-[#BE123C] dark:bg-rose-500/15 dark:text-rose-300' },
  DUPLICATE: { label: 'Trùng lặp', cls: 'bg-amber-50 text-[#B45309] dark:bg-amber-500/15 dark:text-amber-300' },
}

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  return btoa(bin)
}

export default function QuestionBankImportModal({ courses, defaultCourseId, onClose, onDone }: {
  courses: CourseLite[]
  defaultCourseId: string
  onClose: () => void
  onDone: (created: number) => Promise<void>
}) {
  const [courseId, setCourseId] = useState(defaultCourseId || courses[0]?.id || '')
  const [format, setFormat] = useState<Format>('csv')
  const [content, setContent] = useState('')
  const [fileName, setFileName] = useState('')
  const [skipDuplicates, setSkipDuplicates] = useState(true)
  const [initialStatus, setInitialStatus] = useState<'DRAFT' | 'PUBLISHED'>('DRAFT')
  const [rows, setRows] = useState<PreviewRow[]>([])
  const [summary, setSummary] = useState<Summary | null>(null)
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [busy, setBusy] = useState<'' | 'preview' | 'commit' | 'tpl-csv' | 'tpl-xlsx'>('')
  const [error, setError] = useState('')
  const [created, setCreated] = useState<number | null>(null)

  const resetPreview = () => { setRows([]); setSummary(null); setPreviewId(null); setCreated(null) }

  const downloadTemplate = async (fmt: 'csv' | 'xlsx') => {
    setBusy(fmt === 'csv' ? 'tpl-csv' : 'tpl-xlsx'); setError('')
    try {
      const res = await fetch(`/api/admin/question-bank/import/template?format=${fmt}`, { credentials: 'include', headers: authHeaders() })
      if (!res.ok) throw new Error(`Không tải được tệp mẫu (${res.status}).`)
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `mau-nhap-cau-hoi.${fmt}`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      setError((err as Error).message || 'Không tải được tệp mẫu.')
    } finally {
      setBusy('')
    }
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    resetPreview(); setError('')
    const lower = file.name.toLowerCase()
    try {
      if (lower.endsWith('.xlsx')) {
        setFormat('xlsx'); setContent(toBase64(await file.arrayBuffer()))
      } else if (lower.endsWith('.csv')) {
        setFormat('csv'); setContent(await file.text())
      } else if (lower.endsWith('.json')) {
        setFormat('json'); setContent(await file.text())
      } else {
        return setError('Chỉ hỗ trợ tệp .xlsx, .csv hoặc .json.')
      }
      setFileName(file.name)
    } catch {
      setError('Không đọc được tệp đã chọn.')
    }
  }

  const onPaste = (text: string) => {
    resetPreview(); setFileName(''); setContent(text)
    setFormat(text.trim().startsWith('[') || text.trim().startsWith('{') ? 'json' : 'csv')
  }

  const buildPayload = () => {
    if (format === 'xlsx') return { courseId, format: 'xlsx' as const, fileBase64: content, fileName: fileName || undefined }
    if (format === 'json') {
      const parsed = JSON.parse(content)
      const questions = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.questions) ? parsed.questions : null
      if (!questions) throw new Error('JSON phải là mảng câu hỏi hoặc { "questions": [...] }.')
      return { courseId, format: 'json' as const, questions }
    }
    return { courseId, format: 'csv' as const, content, fileName: fileName || undefined }
  }

  const preview = async () => {
    if (!courseId) return setError('Hãy chọn khóa học.')
    if (!content.trim()) return setError('Hãy chọn tệp hoặc dán dữ liệu CSV/JSON.')
    setBusy('preview'); setError(''); resetPreview()
    try {
      const res = await lmsFetch<any>('/api/admin/question-bank/import/preview', { method: 'POST', json: buildPayload() })
      const r = normalizeRows(res)
      setRows(r)
      const s = res?.summary || {}
      setSummary({
        total: num(res?.totalRows ?? s.total ?? r.length),
        valid: num(r.filter((x) => x.state === 'VALID').length),
        errors: num(res?.errorCount ?? s.errors ?? s.errorCount ?? r.filter((x) => x.state === 'ERROR').length),
        duplicates: num(res?.duplicateCount ?? s.duplicates ?? s.duplicateCount ?? r.filter((x) => x.state === 'DUPLICATE').length),
      })
      setPreviewId(res?.previewId ?? null)
    } catch (err) {
      setError((err as LmsApiError).message || 'Không kiểm tra được dữ liệu.')
    } finally {
      setBusy('')
    }
  }

  const commit = async () => {
    setBusy('commit'); setError('')
    try {
      const res = await lmsFetch<any>('/api/admin/question-bank/import/commit', {
        method: 'POST',
        json: { ...buildPayload(), previewId: previewId || undefined, skipDuplicates, initialStatus },
      })
      const n = num(res?.importedCount ?? res?.created ?? res?.imported ?? res?.createdCount, 0)
      setCreated(n)
      if (n > 0) await onDone(n)
    } catch (err) {
      setError((err as LmsApiError).message || 'Không nhập được câu hỏi.')
    } finally {
      setBusy('')
    }
  }

  const importable = summary ? summary.valid + (skipDuplicates ? 0 : summary.duplicates) : 0

  return (
    <div className={modalShell} role="dialog" aria-modal="true" aria-label="Nhập hàng loạt Excel hoặc CSV">
      <div className="fixed inset-0" onClick={() => !busy && onClose()} aria-hidden="true" />
      <div className={`${modalCard} max-w-3xl space-y-3`}>
        <h3 className="text-base font-bold text-[#17325C] dark:text-white">Nhập hàng loạt Excel / CSV</h3>

        <div className="flex flex-wrap gap-2">
          <button type="button" className={`${btnGhost} inline-flex items-center gap-1.5`} disabled={!!busy} onClick={() => void downloadTemplate('csv')}>
            {busy === 'tpl-csv' && <Spinner size={12} />}Tải mẫu .csv
          </button>
          <button type="button" className={`${btnGhost} inline-flex items-center gap-1.5`} disabled={!!busy} onClick={() => void downloadTemplate('xlsx')}>
            {busy === 'tpl-xlsx' && <Spinner size={12} />}Tải mẫu .xlsx
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className={lblCls}>Khóa học nhận câu hỏi
            <select className={`${inputCls} mt-1`} value={courseId} onChange={(e) => { setCourseId(e.target.value); resetPreview() }}>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
          <label className={lblCls}>Chọn tệp (.xlsx, .csv)
            <input type="file" accept=".xlsx,.csv,.json" className={`${inputCls} mt-1 file:mr-2 file:rounded-lg file:border-0 file:bg-[#EAF2FF] file:px-2 file:py-1 file:text-xs file:font-semibold file:text-[#0A54C2]`} onChange={(e) => void onFile(e.target.files?.[0])} />
          </label>
        </div>

        {format === 'xlsx' && fileName ? (
          <p className="rounded-xl border border-[#DBE6EB] dark:border-white/15 px-3 py-2 text-xs text-[#4D595E] dark:text-slate-300 break-words">Đã chọn tệp Excel: <b>{fileName}</b></p>
        ) : (
          <textarea rows={6} className={`${inputCls} font-mono`} value={content} onChange={(e) => onPaste(e.target.value)} placeholder="Hoặc dán nội dung CSV / JSON vào đây…" aria-label="Dữ liệu CSV hoặc JSON" spellCheck={false} />
        )}

        {error && <div role="alert" className={noticeErr}>{error}</div>}

        {summary && (
          <div className="space-y-2" aria-label="Kết quả kiểm tra">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              {[
                ['Tổng dòng', summary.total, 'text-[#17325C] dark:text-white'],
                ['Hợp lệ', summary.valid, 'text-[#0E7A5F] dark:text-emerald-300'],
                ['Lỗi', summary.errors, 'text-[#BE123C] dark:text-rose-300'],
                ['Trùng lặp', summary.duplicates, 'text-[#B45309] dark:text-amber-300'],
              ].map(([l, v, c]) => (
                <div key={String(l)} className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#172130] p-2">
                  <p className="text-[11px] text-[#5f6b7e] dark:text-slate-400">{l}</p>
                  <p className={`text-lg font-bold tabular-nums ${c}`}>{v}</p>
                </div>
              ))}
            </div>
            {rows.length > 0 && (
              <div className="max-h-64 overflow-auto rounded-xl border border-[#E4EAF2] dark:border-white/10">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[#F4F8FB] dark:bg-[#172130] text-[#4D595E] dark:text-slate-300">
                    <tr><th className="px-2 py-1.5 w-12">Dòng</th><th className="px-2 py-1.5 w-24">Kết quả</th><th className="px-2 py-1.5">Nội dung / ghi chú</th></tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.row} className="border-t border-[#EBF2F5] dark:border-white/10 align-top">
                        <td className="px-2 py-1.5 tabular-nums">{r.row}</td>
                        <td className="px-2 py-1.5"><span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${stateBadge[r.state].cls}`}>{stateBadge[r.state].label}</span></td>
                        <td className="px-2 py-1.5 min-w-[10rem] break-words text-[#1B2124] dark:text-slate-200">
                          <p className="line-clamp-2">{r.prompt || '—'}</p>
                          {r.messages.map((m, i) => <p key={i} className={r.state === 'ERROR' ? 'text-[#BE123C] dark:text-rose-300' : 'text-[#B45309] dark:text-amber-300'}>{m}</p>)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className={noticeWarn}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={skipDuplicates} onChange={(e) => setSkipDuplicates(e.target.checked)} />Bỏ qua câu trùng</label>
                <label className="flex items-center gap-2 text-xs font-semibold">Trạng thái ban đầu
                  <select className={`${inputCls} !w-auto !py-1`} value={initialStatus} onChange={(e) => setInitialStatus(e.target.value as 'DRAFT' | 'PUBLISHED')}>
                    <option value="DRAFT">Nháp</option>
                    <option value="PUBLISHED">Đã công bố</option>
                  </select>
                </label>
              </div>
            </div>
          </div>
        )}
        {created !== null && !error && <div role="status" className={noticeOk}>Đã nhập {created} câu hỏi.</div>}

        <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#EBF2F5] dark:border-white/10">
          <button type="button" className={btnGhost} onClick={onClose}>Đóng</button>
          <button type="button" className={`${btnGhost} inline-flex items-center gap-1.5`} disabled={!!busy || !content.trim()} onClick={() => void preview()}>
            {busy === 'preview' && <Spinner size={12} />}Bước 1: Kiểm tra dữ liệu
          </button>
          <button type="button" className={`${btnPrimary} inline-flex items-center gap-1.5`} disabled={!!busy || !summary || importable === 0 || created !== null} onClick={() => void commit()}>
            {busy === 'commit' && <Spinner size={12} />}Bước 2: Xác nhận nhập{summary ? ` (${importable})` : ''}
          </button>
        </div>
      </div>
    </div>
  )
}
