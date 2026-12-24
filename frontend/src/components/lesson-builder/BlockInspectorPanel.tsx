'use client'

import { useEffect, useRef } from 'react'
import {
  BLOCK_META,
  CALLOUT_TONES,
  QUICK_CHECK_KINDS,
  isSafeUrl,
  sanitizeHtml,
  trueFalseOptions,
  uid,
  type BuilderAssignmentRef,
  type BuilderDocumentRef,
  type LessonBlock,
  type QuickCheckOption,
} from './builderTypes'

export const fieldCls =
  'w-full rounded-lg border border-[var(--lms-border-strong)] bg-[var(--lms-surface)] px-3 py-2 text-sm text-[var(--lms-ink)] placeholder:text-[var(--lms-ink-muted)] focus:border-[#0A54C2] focus:outline-none focus:ring-2 focus:ring-[#0A54C2]/25'
export const btnSoft =
  'inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--lms-border-strong)] bg-[var(--lms-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--lms-ink)] hover:bg-[var(--lms-surface-subtle)] disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A54C2]'

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-bold text-[var(--lms-ink-muted)]">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-[var(--lms-ink-muted)]">{hint}</span>}
    </label>
  )
}

/* ------------------------------------------------------------------ */
/* Soạn văn bản có định dạng (toolbar gọn)                              */
/* ------------------------------------------------------------------ */

export function RichTextEditor({ value, onChange, compact = false }: { value: string; onChange: (html: string) => void; compact?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const last = useRef<string>('')

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const safe = sanitizeHtml(value)
    if (safe !== last.current) {
      el.innerHTML = safe
      last.current = safe
    }
  }, [value])

  const emit = () => {
    const el = ref.current
    if (!el) return
    const safe = sanitizeHtml(el.innerHTML)
    last.current = safe
    onChange(safe)
  }

  const exec = (cmd: string, arg?: string) => {
    ref.current?.focus()
    document.execCommand(cmd, false, arg)
    emit()
  }

  const addLink = () => {
    const url = window.prompt('Nhập địa chỉ liên kết (https://…)')
    if (!url) return
    if (!isSafeUrl(url)) {
      window.alert('Liên kết không hợp lệ. Chỉ chấp nhận http, https, mailto hoặc đường dẫn nội bộ.')
      return
    }
    exec('createLink', url.trim())
  }

  const tools: Array<{ icon: string; label: string; run: () => void }> = [
    { icon: 'format_bold', label: 'Đậm', run: () => exec('bold') },
    { icon: 'format_italic', label: 'Nghiêng', run: () => exec('italic') },
    { icon: 'format_list_bulleted', label: 'Danh sách', run: () => exec('insertUnorderedList') },
    { icon: 'format_quote', label: 'Trích dẫn', run: () => exec('formatBlock', 'blockquote') },
    { icon: 'link', label: 'Liên kết', run: addLink },
  ]

  return (
    <div className="rounded-lg border border-[var(--lms-border-strong)] bg-[var(--lms-surface)] focus-within:border-[#0A54C2] focus-within:ring-2 focus-within:ring-[#0A54C2]/25">
      <div className="flex flex-wrap gap-1 border-b border-[var(--lms-border)] p-1" role="toolbar" aria-label="Định dạng văn bản">
        {tools.map((t) => (
          <button
            key={t.icon}
            type="button"
            title={t.label}
            aria-label={t.label}
            onMouseDown={(e) => e.preventDefault()}
            onClick={t.run}
            className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--lms-ink)] hover:bg-[var(--lms-surface-subtle)]"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden>{t.icon}</span>
          </button>
        ))}
      </div>
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label="Nội dung văn bản"
        onInput={emit}
        onBlur={emit}
        onPaste={(e) => {
          e.preventDefault()
          const text = e.clipboardData.getData('text/plain')
          document.execCommand('insertText', false, text)
        }}
        className={`lb-rich max-w-full overflow-auto break-words p-3 text-sm leading-7 text-[var(--lms-ink)] outline-none ${compact ? 'min-h-[80px]' : 'min-h-[140px]'}`}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ */

interface Props {
  block: LessonBlock | null
  onChange: (patch: Record<string, any>) => void
  courseDocuments: BuilderDocumentRef[]
  courseAssignments: BuilderAssignmentRef[]
  onOpenQuestionBank: () => void
  /** Văn bản đã được chỉnh trực tiếp trên canvas. */
  richInline?: boolean
}

export default function BlockInspectorPanel({ block, onChange, courseDocuments, courseAssignments, onOpenQuestionBank, richInline = false }: Props) {
  if (!block) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-[var(--lms-ink-muted)]">
        <span className="material-symbols-outlined text-[32px]" aria-hidden>tune</span>
        Chọn một khối ở cột trái hoặc trên canvas để chỉnh thuộc tính.
      </div>
    )
  }
  const d = block.data || {}
  const meta = BLOCK_META[block.type]

  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center gap-2 border-b border-[var(--lms-border)] pb-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0A54C2]/10 text-[#0A54C2] dark:text-sky-300">
          <span className="material-symbols-outlined text-[18px]" aria-hidden>{meta.icon}</span>
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--lms-ink-muted)]">Thuộc tính khối</p>
          <p className="truncate text-sm font-bold text-[var(--lms-ink)]">{meta.label}</p>
        </div>
      </div>

      {block.type === 'HEADING' && (
        <>
          <Field label="Cấp tiêu đề">
            <div className="flex gap-1">
              {[1, 2, 3].map((l) => (
                <button key={l} type="button" onClick={() => onChange({ level: l })} aria-pressed={d.level === l}
                  className={`flex-1 rounded-lg border px-2 py-1.5 text-xs font-bold ${d.level === l ? 'border-[#0A54C2] bg-[#0A54C2] text-white' : 'border-[var(--lms-border-strong)] text-[var(--lms-ink)]'}`}>
                  H{l}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Tiêu đề"><input className={fieldCls} value={d.text || ''} onChange={(e) => onChange({ text: e.target.value })} /></Field>
          <Field label="Mô tả phụ (tùy chọn)"><input className={fieldCls} value={d.subtitle || ''} onChange={(e) => onChange({ subtitle: e.target.value })} /></Field>
        </>
      )}

      {block.type === 'RICH_TEXT' && richInline && (
        <p className="rounded-lg bg-[var(--lms-surface-subtle)] px-3 py-2 text-xs text-[var(--lms-ink-muted)]">
          Soạn trực tiếp văn bản trên canvas (thanh công cụ: đậm, nghiêng, danh sách, trích dẫn, liên kết). Mã nguy hiểm sẽ bị loại bỏ tự động.
        </p>
      )}
      {block.type === 'RICH_TEXT' && !richInline && (
        <Field label="Nội dung" hint="Hỗ trợ đậm, nghiêng, danh sách, trích dẫn, liên kết. Mã nguy hiểm sẽ bị loại bỏ tự động.">
          <RichTextEditor value={d.html || ''} onChange={(html) => onChange({ html })} />
        </Field>
      )}

      {block.type === 'IMAGE' && (
        <>
          <Field label="Đường dẫn ảnh (URL)"><input className={fieldCls} inputMode="url" placeholder="https://…" value={d.url || ''} onChange={(e) => onChange({ url: e.target.value })} /></Field>
          <Field label="Mô tả ảnh (alt)" hint="Giúp người dùng đọc màn hình hiểu nội dung ảnh."><input className={fieldCls} value={d.alt || ''} onChange={(e) => onChange({ alt: e.target.value })} /></Field>
          <Field label="Chú thích"><input className={fieldCls} value={d.caption || ''} onChange={(e) => onChange({ caption: e.target.value })} /></Field>
          <Field label="Độ rộng">
            <select className={fieldCls} value={d.width || 'wide'} onChange={(e) => onChange({ width: e.target.value })}>
              <option value="full">Toàn chiều rộng</option>
              <option value="wide">Rộng</option>
              <option value="center">Căn giữa, nhỏ</option>
            </select>
          </Field>
        </>
      )}

      {block.type === 'VIDEO' && (
        <>
          <Field label="Liên kết video" hint="YouTube, Google Drive hoặc tệp MP4/WebM."><input className={fieldCls} inputMode="url" placeholder="https://…" value={d.url || ''} onChange={(e) => onChange({ url: e.target.value })} /></Field>
          <Field label="Tiêu đề video"><input className={fieldCls} value={d.title || ''} onChange={(e) => onChange({ title: e.target.value })} /></Field>
          <Field label="Thời lượng (giây)"><input type="number" min={0} className={fieldCls} value={d.durationSec ?? ''} onChange={(e) => onChange({ durationSec: e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)) })} /></Field>
          <Field label="Chú thích"><input className={fieldCls} value={d.caption || ''} onChange={(e) => onChange({ caption: e.target.value })} /></Field>
        </>
      )}

      {block.type === 'ATTACHMENT' && (
        <>
          {courseDocuments.length > 0 && (
            <Field label="Chọn từ tài liệu của khóa học">
              <select
                className={fieldCls}
                value={d.documentId || ''}
                onChange={(e) => {
                  const doc = courseDocuments.find((x) => x.id === e.target.value)
                  if (!doc) return onChange({ documentId: undefined })
                  onChange({
                    documentId: doc.id,
                    title: doc.title,
                    url: doc.fileUrl || d.url || '',
                    fileType: doc.fileType || d.fileType,
                    sizeBytes: doc.sizeBytes ?? d.sizeBytes,
                    mimeType: doc.mimeType ?? d.mimeType,
                  })
                }}
              >
                <option value="">— Nhập thủ công —</option>
                {courseDocuments.map((doc) => <option key={doc.id} value={doc.id}>{doc.title}</option>)}
              </select>
            </Field>
          )}
          <Field label="Tên tệp hiển thị"><input className={fieldCls} value={d.title || ''} onChange={(e) => onChange({ title: e.target.value })} /></Field>
          <Field label="Đường dẫn tệp (URL)"><input className={fieldCls} inputMode="url" value={d.url || ''} onChange={(e) => onChange({ url: e.target.value, documentId: undefined })} /></Field>
          <Field label="Loại tệp"><input className={fieldCls} placeholder="PDF, DOCX…" value={d.fileType || ''} onChange={(e) => onChange({ fileType: e.target.value })} /></Field>
        </>
      )}

      {block.type === 'TABLE' && <TableEditor data={d} onChange={onChange} />}

      {block.type === 'CALLOUT' && (
        <>
          <Field label="Loại ghi chú">
            <div className="grid grid-cols-2 gap-1.5">
              {CALLOUT_TONES.map((t) => (
                <button key={t.id} type="button" aria-pressed={d.tone === t.id} onClick={() => onChange({ tone: t.id })}
                  className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-semibold ${d.tone === t.id ? 'border-[#0A54C2] bg-[#0A54C2]/10 text-[#0A54C2] dark:text-sky-300' : 'border-[var(--lms-border-strong)] text-[var(--lms-ink)]'}`}>
                  <span className="material-symbols-outlined text-[16px]" aria-hidden>{t.icon}</span>{t.label}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Tiêu đề"><input className={fieldCls} value={d.title || ''} onChange={(e) => onChange({ title: e.target.value })} /></Field>
          <Field label="Nội dung"><textarea rows={4} className={fieldCls} value={d.text || ''} onChange={(e) => onChange({ text: e.target.value })} /></Field>
        </>
      )}

      {block.type === 'EXAMPLE' && (
        <>
          <Field label="Tiêu đề ví dụ"><input className={fieldCls} value={d.title || ''} onChange={(e) => onChange({ title: e.target.value })} /></Field>
          <Field label="Tình huống"><textarea rows={3} className={fieldCls} value={d.scenario || ''} onChange={(e) => onChange({ scenario: e.target.value })} /></Field>
          <Field label="Mã hoặc các bước"><textarea rows={6} className={`${fieldCls} font-mono text-xs`} value={d.codeOrSteps || ''} onChange={(e) => onChange({ codeOrSteps: e.target.value })} /></Field>
          <Field label="Ngôn ngữ (tùy chọn)"><input className={fieldCls} value={d.language || ''} onChange={(e) => onChange({ language: e.target.value })} /></Field>
          <Field label="Điều cần ghi nhớ"><input className={fieldCls} value={d.takeaway || ''} onChange={(e) => onChange({ takeaway: e.target.value })} /></Field>
        </>
      )}

      {block.type === 'QUICK_CHECK' && <QuickCheckEditor data={d} onChange={onChange} onOpenQuestionBank={onOpenQuestionBank} />}

      {block.type === 'ASSIGNMENT' && (
        <>
          <Field label="Liên kết bài tập của khóa học">
            <select
              className={fieldCls}
              value={d.assignmentId || ''}
              onChange={(e) => {
                const a = courseAssignments.find((x) => x.id === e.target.value)
                onChange(a ? { assignmentId: a.id, title: d.title && d.title !== 'Bài tập thực hành' ? d.title : a.title } : { assignmentId: undefined })
              }}
            >
              <option value="">— Chưa liên kết —</option>
              {courseAssignments.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
            </select>
          </Field>
          <Field label="Tiêu đề"><input className={fieldCls} value={d.title || ''} onChange={(e) => onChange({ title: e.target.value })} /></Field>
          <Field label="Hướng dẫn"><textarea rows={5} className={fieldCls} value={d.instructions || ''} onChange={(e) => onChange({ instructions: e.target.value })} /></Field>
          <Field label="Gợi ý hạn nộp"><input className={fieldCls} placeholder="VD: Trước buổi học sau" value={d.dueHint || ''} onChange={(e) => onChange({ dueHint: e.target.value })} /></Field>
          <Field label="Lưu ý khi nộp"><input className={fieldCls} value={d.submissionNote || ''} onChange={(e) => onChange({ submissionNote: e.target.value })} /></Field>
        </>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */

function TableEditor({ data, onChange }: { data: Record<string, any>; onChange: (p: Record<string, any>) => void }) {
  const headers: string[] = Array.isArray(data.headers) ? data.headers : []
  const rows: string[][] = Array.isArray(data.rows) ? data.rows : []
  const fit = (r: string[]) => headers.map((_, i) => r?.[i] ?? '')
  const set = (h: string[], r: string[][]) => onChange({ headers: h, rows: r.map((row) => h.map((_, i) => row?.[i] ?? '')) })

  return (
    <div className="space-y-3">
      <Field label="Chú thích bảng"><input className={fieldCls} value={data.caption || ''} onChange={(e) => onChange({ caption: e.target.value })} /></Field>
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[var(--lms-ink-muted)]">Tiêu đề cột ({headers.length})</span>
          <button type="button" className={btnSoft} disabled={headers.length >= 8} onClick={() => set([...headers, `Cột ${headers.length + 1}`], rows)}>
            <span className="material-symbols-outlined text-[14px]">add</span>Thêm cột
          </button>
        </div>
        {headers.map((h, ci) => (
          <div key={ci} className="flex gap-1.5">
            <input className={fieldCls} aria-label={`Tiêu đề cột ${ci + 1}`} value={h} onChange={(e) => set(headers.map((x, i) => (i === ci ? e.target.value : x)), rows)} />
            <button type="button" className={btnSoft} aria-label={`Xóa cột ${ci + 1}`} disabled={headers.length <= 1}
              onClick={() => set(headers.filter((_, i) => i !== ci), rows.map((r) => fit(r).filter((_, i) => i !== ci)))}>
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          </div>
        ))}
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[var(--lms-ink-muted)]">Dữ liệu ({rows.length} hàng)</span>
          <button type="button" className={btnSoft} disabled={rows.length >= 50} onClick={() => set(headers, [...rows, headers.map(() => '')])}>
            <span className="material-symbols-outlined text-[14px]">add</span>Thêm hàng
          </button>
        </div>
        <div className="max-w-full space-y-2">
          {rows.map((r, ri) => (
            <div key={ri} className="rounded-lg border border-[var(--lms-border)] p-2">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[11px] font-bold text-[var(--lms-ink-muted)]">Hàng {ri + 1}</span>
                <button type="button" aria-label={`Xóa hàng ${ri + 1}`} className="text-xs font-semibold text-rose-600 dark:text-rose-300" onClick={() => set(headers, rows.filter((_, i) => i !== ri))}>Xóa hàng</button>
              </div>
              <div className="grid grid-cols-1 gap-1">
                {headers.map((h, ci) => (
                  <input key={ci} className={fieldCls} aria-label={`${h || `Cột ${ci + 1}`}, hàng ${ri + 1}`} placeholder={h || `Cột ${ci + 1}`} value={fit(r)[ci]}
                    onChange={(e) => set(headers, rows.map((row, i) => (i === ri ? fit(row).map((c, k) => (k === ci ? e.target.value : c)) : row)))} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function QuickCheckEditor({ data, onChange, onOpenQuestionBank }: { data: Record<string, any>; onChange: (p: Record<string, any>) => void; onOpenQuestionBank: () => void }) {
  const kind: string = data.kind || 'SINGLE_CHOICE'
  const options: QuickCheckOption[] = Array.isArray(data.options) ? data.options : []
  const correct: string[] = Array.isArray(data.correctOptionIds) ? data.correctOptionIds : []
  const multi = kind === 'MULTI_CHOICE'

  const changeKind = (k: string) => {
    if (k === 'TRUE_FALSE') return onChange({ kind: k, options: trueFalseOptions(), correctOptionIds: ['true'], acceptedAnswers: undefined })
    if (k === 'SHORT_ANSWER') return onChange({ kind: k, options: undefined, correctOptionIds: undefined, acceptedAnswers: data.acceptedAnswers?.length ? data.acceptedAnswers : [''] })
    const opts = kind === 'TRUE_FALSE' || kind === 'SHORT_ANSWER' || options.length < 2 ? [{ id: uid('o'), label: '' }, { id: uid('o'), label: '' }] : options
    onChange({ kind: k, options: opts, correctOptionIds: k === 'SINGLE_CHOICE' ? opts.slice(0, 1).map((o) => o.id) : correct.filter((c) => opts.some((o) => o.id === c)), acceptedAnswers: undefined })
  }
  const toggleCorrect = (id: string) => {
    if (multi) onChange({ correctOptionIds: correct.includes(id) ? correct.filter((c) => c !== id) : [...correct, id] })
    else onChange({ correctOptionIds: [id] })
  }
  const accepted: string[] = Array.isArray(data.acceptedAnswers) ? data.acceptedAnswers : []

  return (
    <div className="space-y-3">
      <button type="button" className={`${btnSoft} w-full`} onClick={onOpenQuestionBank}>
        <span className="material-symbols-outlined text-[16px]" aria-hidden>library_books</span>
        Chèn từ Ngân hàng câu hỏi khóa học
      </button>
      <Field label="Câu hỏi"><textarea rows={3} className={fieldCls} value={data.question || ''} onChange={(e) => onChange({ question: e.target.value })} /></Field>
      <Field label="Dạng câu hỏi">
        <select className={fieldCls} value={kind} onChange={(e) => changeKind(e.target.value)}>
          {QUICK_CHECK_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
        </select>
      </Field>

      {(kind === 'SINGLE_CHOICE' || multi) && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--lms-ink-muted)]">Lựa chọn (đánh dấu đáp án đúng)</span>
            <button type="button" className={btnSoft} disabled={options.length >= 8} onClick={() => onChange({ options: [...options, { id: uid('o'), label: '' }] })}>
              <span className="material-symbols-outlined text-[14px]">add</span>Thêm
            </button>
          </div>
          {options.map((o, i) => (
            <div key={o.id} className="flex items-center gap-1.5">
              <input
                type={multi ? 'checkbox' : 'radio'}
                name="qc-correct"
                aria-label={`Đáp án đúng: lựa chọn ${i + 1}`}
                checked={correct.includes(o.id)}
                onChange={() => toggleCorrect(o.id)}
                className="h-4 w-4 accent-[#0E7A5F]"
              />
              <input className={fieldCls} aria-label={`Lựa chọn ${i + 1}`} placeholder={`Lựa chọn ${i + 1}`} value={o.label} onChange={(e) => onChange({ options: options.map((x) => (x.id === o.id ? { ...x, label: e.target.value } : x)) })} />
              <button type="button" className={btnSoft} aria-label={`Xóa lựa chọn ${i + 1}`} disabled={options.length <= 2}
                onClick={() => onChange({ options: options.filter((x) => x.id !== o.id), correctOptionIds: correct.filter((c) => c !== o.id) })}>
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {kind === 'TRUE_FALSE' && (
        <Field label="Đáp án đúng">
          <div className="flex gap-1.5">
            {trueFalseOptions().map((o) => (
              <button key={o.id} type="button" aria-pressed={correct.includes(o.id)} onClick={() => onChange({ options: trueFalseOptions(), correctOptionIds: [o.id] })}
                className={`flex-1 rounded-lg border px-2 py-1.5 text-xs font-bold ${correct.includes(o.id) ? 'border-[#0E7A5F] bg-[#0E7A5F] text-white' : 'border-[var(--lms-border-strong)] text-[var(--lms-ink)]'}`}>{o.label}</button>
            ))}
          </div>
        </Field>
      )}

      {kind === 'SHORT_ANSWER' && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--lms-ink-muted)]">Các đáp án được chấp nhận</span>
            <button type="button" className={btnSoft} onClick={() => onChange({ acceptedAnswers: [...accepted, ''] })}><span className="material-symbols-outlined text-[14px]">add</span>Thêm</button>
          </div>
          {accepted.map((a, i) => (
            <div key={i} className="flex gap-1.5">
              <input className={fieldCls} aria-label={`Đáp án chấp nhận ${i + 1}`} value={a} onChange={(e) => onChange({ acceptedAnswers: accepted.map((x, k) => (k === i ? e.target.value : x)) })} />
              <button type="button" className={btnSoft} aria-label="Xóa đáp án" disabled={accepted.length <= 1} onClick={() => onChange({ acceptedAnswers: accepted.filter((_, k) => k !== i) })}>
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>
          ))}
          <p className="text-[11px] text-[var(--lms-ink-muted)]">Không phân biệt hoa/thường và khoảng trắng thừa.</p>
        </div>
      )}

      <Field label="Giải thích (hiện sau khi trả lời)"><textarea rows={3} className={fieldCls} value={data.explanation || ''} onChange={(e) => onChange({ explanation: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Điểm"><input type="number" min={0} step="0.5" className={fieldCls} value={data.points ?? 1} onChange={(e) => onChange({ points: Math.max(0, Number(e.target.value) || 0) })} /></Field>
        <Field label="Số lượt làm tối đa"><input type="number" min={1} max={20} className={fieldCls} value={data.maxAttempts ?? 3} onChange={(e) => onChange({ maxAttempts: Math.max(1, Number(e.target.value) || 1) })} /></Field>
      </div>
      <p className="rounded-lg bg-[var(--lms-surface-subtle)] px-2.5 py-2 text-[11px] text-[var(--lms-ink-muted)]">Kiểm tra nhanh trong bài không tính vào sổ điểm chính thức.</p>
    </div>
  )
}
