'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { getVideoEmbed } from '@/components/learn/learnShared'
import {
  BLOCK_META,
  CALLOUT_TONES,
  builderApi,
  isSafeMediaUrl,
  isSafeUrl,
  sanitizeHtml,
  trueFalseOptions,
  type LessonBlock,
  type QuickCheckOption,
  type QuickCheckStateItem,
  type QuickCheckStateMap,
} from './builderTypes'

interface RendererProps {
  blocks: LessonBlock[]
  lessonId: string
  quickCheckState?: QuickCheckStateMap
  previewMode?: boolean
  selectedBlockId?: string | null
  onQuickCheckStateChange?: (blockId: string, state: QuickCheckStateItem) => void
  className?: string
}

function pickState(map: QuickCheckStateMap, blockId: string): QuickCheckStateItem | undefined {
  if (!map) return undefined
  if (Array.isArray(map)) return map.find((s) => s?.blockId === blockId)
  return map[blockId]
}

const TONE_STYLE: Record<string, string> = {
  INFO: 'border-[#0A54C2]/30 bg-[#0A54C2]/[0.06] text-[var(--lms-ink)]',
  TIP: 'border-[#0E7A5F]/35 bg-[#0E7A5F]/[0.07] text-[var(--lms-ink)]',
  WARNING: 'border-amber-500/40 bg-amber-500/[0.08] text-[var(--lms-ink)]',
  DANGER: 'border-rose-500/40 bg-rose-500/[0.07] text-[var(--lms-ink)]',
}
const TONE_ICON: Record<string, string> = {
  INFO: 'text-[#0A54C2] dark:text-sky-300',
  TIP: 'text-[#0E7A5F] dark:text-emerald-300',
  WARNING: 'text-amber-600 dark:text-amber-300',
  DANGER: 'text-rose-600 dark:text-rose-300',
}

function formatBytes(n?: number | null): string {
  if (!n || n <= 0) return ''
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

function formatDur(sec?: number | null): string {
  if (!sec || sec <= 0) return ''
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

/* ------------------------------------------------------------------ */
/* Kiểm tra nhanh                                                      */
/* ------------------------------------------------------------------ */

export function QuickCheckBlockCard({
  block,
  lessonId,
  state,
  previewMode,
  onStateChange,
}: {
  block: LessonBlock
  lessonId: string
  state?: QuickCheckStateItem
  previewMode?: boolean
  onStateChange?: (blockId: string, state: QuickCheckStateItem) => void
}) {
  const d = block.data || {}
  const kind: string = d.kind || 'SINGLE_CHOICE'
  const options: QuickCheckOption[] = kind === 'TRUE_FALSE' && !(d.options || []).length ? trueFalseOptions() : d.options || []
  const maxAttempts: number | null = Number.isFinite(Number(d.maxAttempts)) && Number(d.maxAttempts) > 0 ? Number(d.maxAttempts) : null

  const initSelected = state?.selectedOptionIds ?? state?.latestAttempt?.answer?.selectedOptionIds ?? []
  const initText = state?.textAnswer ?? state?.latestAttempt?.answer?.answerText ?? state?.latestAttempt?.answer?.textAnswer ?? ''

  const [selected, setSelected] = useState<string[]>(initSelected)
  const [text, setText] = useState(initText)
  const [local, setLocal] = useState<QuickCheckStateItem | undefined>(state)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const current = local ?? state
  const attempts = current?.attemptsUsed ?? current?.attempts ?? 0
  const result = current?.isCorrect ?? current?.correct ?? current?.latestAttempt?.isCorrect ?? null
  const answered = result !== undefined && result !== null
  const exhausted = maxAttempts != null && attempts >= maxAttempts
  const canRetry = answered && result === false && (current?.canRetry ?? !exhausted)
  const locked = answered && !canRetry && !(previewMode && result === false)
  const multi = kind === 'MULTI_CHOICE'

  const toggle = (id: string) => {
    if (locked || (answered && !editingAgain)) return
    setSelected((prev) => (multi ? (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]) : [id]))
  }
  // sau khi "Làm lại" → cho chỉnh lại
  const [editingAgain, setEditingAgain] = useState(false)
  const frozen = answered && !editingAgain

  const evaluateLocal = (): QuickCheckStateItem => {
    let ok = false
    if (kind === 'SHORT_ANSWER') {
      const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
      ok = (d.acceptedAnswers || []).some((a: string) => norm(a) === norm(text))
    } else {
      const correct: string[] = (d.correctOptionIds || []).slice().sort()
      const got = selected.slice().sort()
      ok = correct.length > 0 && correct.length === got.length && correct.every((v, i) => v === got[i])
    }
    return {
      blockId: block.id,
      attemptsUsed: attempts + 1,
      isCorrect: ok,
      explanation: d.explanation || null,
      canRetry: !ok && (maxAttempts == null || attempts + 1 < maxAttempts),
      selectedOptionIds: selected,
      textAnswer: text,
    }
  }

  const submit = async () => {
    setError('')
    if (kind === 'SHORT_ANSWER' ? !text.trim() : selected.length === 0) {
      setError(kind === 'SHORT_ANSWER' ? 'Hãy nhập câu trả lời.' : 'Hãy chọn đáp án.')
      return
    }
    if (previewMode) {
      const next = evaluateLocal()
      setLocal(next)
      setEditingAgain(false)
      return
    }
    setBusy(true)
    try {
      const res = await builderApi<any>(
        `/api/learn/lessons/${encodeURIComponent(lessonId)}/quick-checks/${encodeURIComponent(block.id)}/submit`,
        {
          method: 'POST',
          body: JSON.stringify(
            kind === 'SHORT_ANSWER' ? { answerText: text.trim(), textAnswer: text.trim() } : { selectedOptionIds: selected },
          ),
        },
      )
      const src = res?.state || res?.result || res
      const next: QuickCheckStateItem = {
        blockId: block.id,
        attemptsUsed: src?.attemptsUsed ?? src?.attempts ?? attempts + 1,
        isCorrect: src?.isCorrect ?? src?.correct ?? false,
        explanation: src?.explanation ?? src?.revealedExplanation ?? d.explanation ?? null,
        canRetry: src?.canRetry,
        correctOptionIds: src?.correctOptionIds ?? src?.revealedCorrectOptionIds ?? null,
        selectedOptionIds: selected,
        textAnswer: text,
      }
      setLocal(next)
      setEditingAgain(false)
      onStateChange?.(block.id, next)
    } catch (e: any) {
      setError(e?.message || 'Không gửi được đáp án.')
    } finally {
      setBusy(false)
    }
  }

  const retry = () => {
    setEditingAgain(true)
    setSelected([])
    setText('')
    setError('')
    setLocal((prev) => (prev ? { ...prev, isCorrect: null, correct: null, latestAttempt: null } : prev))
  }

  const explanationText = current?.explanation ?? current?.revealedExplanation ?? (answered ? d.explanation : null)
  const correctIds = new Set(current?.correctOptionIds || current?.revealedCorrectOptionIds || (answered ? d.correctOptionIds || [] : []))
  const showCorrectMarks = answered && (result === true || (previewMode ?? false) || exhausted || current?.canRetry === false)

  return (
    <div className="rounded-2xl border border-[#0A54C2]/25 bg-[var(--lms-surface)] p-4 sm:p-5">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-[#0A54C2]/10 px-2.5 py-1 text-[11px] font-bold text-[#0A54C2] dark:text-sky-300">
          <span className="material-symbols-outlined text-[14px]" aria-hidden>quiz</span>
          Kiểm tra nhanh trong bài
        </span>
        <span className="text-[11px] text-[var(--lms-ink-muted)]">Không tính vào sổ điểm chính thức</span>
      </div>
      <p className="mb-3 whitespace-pre-wrap break-words text-sm font-semibold leading-relaxed text-[var(--lms-ink)]">
        {d.question || 'Câu hỏi chưa có nội dung'}
      </p>

      {kind === 'SHORT_ANSWER' ? (
        <input
          type="text"
          value={text}
          disabled={frozen}
          onChange={(e) => setText(e.target.value)}
          placeholder="Nhập câu trả lời của bạn"
          aria-label="Câu trả lời"
          className="w-full rounded-xl border border-[var(--lms-border-strong)] bg-[var(--lms-surface)] px-3 py-2 text-sm text-[var(--lms-ink)] focus:border-[#0A54C2] focus:outline-none focus:ring-2 focus:ring-[#0A54C2]/25 disabled:opacity-70"
        />
      ) : (
        <div role={multi ? 'group' : 'radiogroup'} aria-label="Các lựa chọn" className="space-y-2">
          {options.map((o) => {
            const checked = selected.includes(o.id)
            const isCorrect = showCorrectMarks && correctIds.has(o.id)
            const isWrongPick = answered && checked && result === false && !isCorrect
            return (
              <button
                key={o.id}
                type="button"
                role={multi ? 'checkbox' : 'radio'}
                aria-checked={checked}
                disabled={frozen}
                onClick={() => toggle(o.id)}
                className={`flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A54C2] ${
                  isCorrect
                    ? 'border-[#0E7A5F] bg-[#0E7A5F]/10'
                    : isWrongPick
                      ? 'border-rose-500 bg-rose-500/10'
                      : checked
                        ? 'border-[#0A54C2] bg-[#0A54C2]/10'
                        : 'border-[var(--lms-border)] hover:bg-[var(--lms-surface-subtle)]'
                } text-[var(--lms-ink)]`}
              >
                <span
                  aria-hidden
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border-2 ${multi ? 'rounded-md' : 'rounded-full'} ${
                    checked ? 'border-[#0A54C2] bg-[#0A54C2] text-white' : 'border-[var(--lms-border-strong)]'
                  }`}
                >
                  {checked && <span className="material-symbols-outlined text-[14px]">check</span>}
                </span>
                <span className="min-w-0 flex-1 break-words">{o.label || '(Chưa có nội dung)'}</span>
                {isCorrect && <span className="material-symbols-outlined text-[18px] text-[#0E7A5F] dark:text-emerald-300" aria-label="Đáp án đúng">check_circle</span>}
              </button>
            )
          })}
        </div>
      )}

      {answered && (
        <div
          role="status"
          className={`mt-3 rounded-xl border px-3 py-2.5 text-sm ${
            result ? 'border-[#0E7A5F]/40 bg-[#0E7A5F]/10' : 'border-rose-500/40 bg-rose-500/10'
          } text-[var(--lms-ink)]`}
        >
          <p className="flex items-center gap-1.5 font-bold">
            <span className={`material-symbols-outlined text-[18px] ${result ? 'text-[#0E7A5F] dark:text-emerald-300' : 'text-rose-600 dark:text-rose-300'}`}>
              {result ? 'check_circle' : 'cancel'}
            </span>
            {result ? 'Chính xác!' : 'Chưa đúng'}
          </p>
          {explanationText && (
            <p className="mt-1 whitespace-pre-wrap break-words text-[var(--lms-ink-muted)]">{explanationText}</p>
          )}
        </div>
      )}

      {error && <p className="mt-2 text-xs font-semibold text-rose-600 dark:text-rose-300" role="alert">{error}</p>}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {(!answered || editingAgain) && (
          <button
            type="button"
            onClick={() => void submit()}
            disabled={busy}
            className="rounded-lg bg-[#0A54C2] px-4 py-2 text-xs font-bold text-white hover:bg-[#0846a3] disabled:opacity-60"
          >
            {busy ? 'Đang kiểm tra…' : 'Kiểm tra đáp án'}
          </button>
        )}
        {answered && !editingAgain && result === false && (canRetry || previewMode) && (
          <button
            type="button"
            onClick={retry}
            className="rounded-lg border border-[#0A54C2] px-4 py-2 text-xs font-bold text-[#0A54C2] hover:bg-[#0A54C2]/10 dark:text-sky-300"
          >
            Làm lại
          </button>
        )}
        {maxAttempts != null && (
          <span className="text-[11px] text-[var(--lms-ink-muted)]">
            Lượt đã dùng: {Math.min(attempts, maxAttempts)}/{maxAttempts}
          </span>
        )}
        {previewMode && <span className="text-[11px] font-semibold text-[#0E7A5F] dark:text-emerald-300">Chế độ xem trước: không lưu kết quả</span>}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Từng loại khối                                                      */
/* ------------------------------------------------------------------ */

function BlockView({
  block,
  lessonId,
  quickCheckState,
  previewMode,
  onQuickCheckStateChange,
}: {
  block: LessonBlock
  lessonId: string
  quickCheckState?: QuickCheckStateMap
  previewMode?: boolean
  onQuickCheckStateChange?: (blockId: string, state: QuickCheckStateItem) => void
}) {
  const d = block.data || {}
  switch (block.type) {
    case 'HEADING': {
      const level = Number(d.level) === 1 ? 1 : Number(d.level) === 3 ? 3 : 2
      const cls = level === 1 ? 'text-2xl sm:text-3xl' : level === 2 ? 'text-xl sm:text-2xl' : 'text-lg'
      const Tag = (`h${level}` as 'h1' | 'h2' | 'h3')
      return (
        <div>
          <Tag className={`${cls} break-words font-bold tracking-tight text-[var(--lms-ink)]`}>{d.text || 'Tiêu đề'}</Tag>
          {d.subtitle && <p className="mt-1 break-words text-sm text-[var(--lms-ink-muted)]">{d.subtitle}</p>}
        </div>
      )
    }
    case 'RICH_TEXT': {
      const html = sanitizeHtml(d.html)
      return <div className="lb-rich break-words text-sm leading-7 text-[var(--lms-ink)]" dangerouslySetInnerHTML={{ __html: html }} />
    }
    case 'IMAGE': {
      if (!isSafeMediaUrl(d.url)) {
        return <EmptyHint icon="image" text="Chưa chọn hình ảnh" />
      }
      const width = d.width === 'full' ? 'w-full' : d.width === 'center' ? 'mx-auto max-w-md' : 'mx-auto max-w-3xl'
      return (
        <figure className={width}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={d.url} alt={d.alt || ''} loading="lazy" className="h-auto w-full rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)]" />
          {d.caption && <figcaption className="mt-1.5 text-center text-xs text-[var(--lms-ink-muted)]">{d.caption}</figcaption>}
        </figure>
      )
    }
    case 'VIDEO': {
      const embed = isSafeMediaUrl(d.url) ? getVideoEmbed(d.url) : null
      if (!embed) return <EmptyHint icon="play_circle" text="Chưa gắn video hợp lệ" />
      return (
        <figure>
          {d.title && <p className="mb-1.5 text-sm font-semibold text-[var(--lms-ink)]">{d.title}</p>}
          {embed.type === 'iframe' ? (
            <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[var(--lms-border)] bg-black">
              <iframe
                src={embed.src}
                title={d.title || 'Video bài giảng'}
                loading="lazy"
                allowFullScreen
                sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
                className="absolute inset-0 h-full w-full"
              />
            </div>
          ) : embed.type === 'video' ? (
            <video src={embed.src} controls preload="metadata" className="w-full rounded-xl border border-[var(--lms-border)] bg-black" />
          ) : (
            <a href={embed.src} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--lms-border)] px-3 py-2 text-sm font-semibold text-[#0A54C2] dark:text-sky-300">
              <span className="material-symbols-outlined text-[18px]">open_in_new</span>
              Mở video
            </a>
          )}
          {(d.caption || d.durationSec) && (
            <figcaption className="mt-1.5 text-xs text-[var(--lms-ink-muted)]">
              {d.caption}
              {d.durationSec ? ` ${d.caption ? '· ' : ''}Thời lượng ${formatDur(Number(d.durationSec))}` : ''}
            </figcaption>
          )}
        </figure>
      )
    }
    case 'ATTACHMENT': {
      const ok = isSafeUrl(d.url || '')
      const meta = [d.fileType, formatBytes(Number(d.sizeBytes))].filter(Boolean).join(' · ')
      const body = (
        <>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0A54C2]/10 text-[#0A54C2] dark:text-sky-300">
            <span className="material-symbols-outlined text-[22px]">attach_file</span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-[var(--lms-ink)]">{d.title || 'Tệp đính kèm'}</span>
            {meta && <span className="block text-xs text-[var(--lms-ink-muted)]">{meta}</span>}
          </span>
          {ok && <span className="material-symbols-outlined text-[20px] text-[var(--lms-ink-muted)]">download</span>}
        </>
      )
      return ok ? (
        <a href={d.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-3 hover:bg-[var(--lms-surface-subtle)]">
          {body}
        </a>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-dashed border-[var(--lms-border-strong)] p-3 opacity-80">{body}</div>
      )
    }
    case 'TABLE': {
      const headers: string[] = Array.isArray(d.headers) ? d.headers : []
      const rows: string[][] = Array.isArray(d.rows) ? d.rows : []
      return (
        <div className="min-w-0">
          <div className="max-w-full overflow-x-auto rounded-xl border border-[var(--lms-border)]">
            <table className="w-full min-w-max border-collapse text-sm">
              {d.caption && <caption className="px-3 py-2 text-left text-xs font-semibold text-[var(--lms-ink-muted)]">{d.caption}</caption>}
              <thead className="bg-[var(--lms-surface-subtle)]">
                <tr>
                  {headers.map((h, i) => (
                    <th key={i} scope="col" className="border-b border-[var(--lms-border)] px-3 py-2 text-left font-bold text-[var(--lms-ink)]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, ri) => (
                  <tr key={ri} className="border-b border-[var(--lms-border)] last:border-0">
                    {headers.map((_, ci) => (
                      <td key={ci} className="px-3 py-2 align-top text-[var(--lms-ink)]">{r?.[ci] ?? ''}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )
    }
    case 'CALLOUT': {
      const tone = TONE_STYLE[d.tone] ? d.tone : 'INFO'
      const icon = CALLOUT_TONES.find((t) => t.id === tone)?.icon || 'info'
      return (
        <div role="note" className={`flex gap-3 rounded-xl border p-3.5 ${TONE_STYLE[tone]}`}>
          <span className={`material-symbols-outlined mt-0.5 text-[22px] ${TONE_ICON[tone]}`} aria-hidden>{icon}</span>
          <div className="min-w-0">
            {d.title && <p className="break-words text-sm font-bold">{d.title}</p>}
            {d.text && <p className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--lms-ink-muted)]">{d.text}</p>}
          </div>
        </div>
      )
    }
    case 'EXAMPLE':
      return (
        <div className="rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface)]">
          <div className="flex items-center gap-2 border-b border-[var(--lms-border)] px-4 py-2.5">
            <span className="material-symbols-outlined text-[18px] text-[#0E7A5F] dark:text-emerald-300" aria-hidden>code_blocks</span>
            <span className="break-words text-sm font-bold text-[var(--lms-ink)]">{d.title || 'Ví dụ'}</span>
            {d.language && <span className="ml-auto rounded bg-[var(--lms-surface-subtle)] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[var(--lms-ink-muted)]">{d.language}</span>}
          </div>
          <div className="space-y-3 p-4">
            {d.scenario && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--lms-ink)]">{d.scenario}</p>}
            {d.codeOrSteps && (
              <pre className="max-w-full overflow-x-auto rounded-lg bg-[var(--lms-surface-subtle)] p-3 text-xs leading-6 text-[var(--lms-ink)]"><code>{d.codeOrSteps}</code></pre>
            )}
            {d.takeaway && (
              <p className="flex items-start gap-1.5 rounded-lg bg-[#0E7A5F]/10 px-3 py-2 text-sm text-[var(--lms-ink)]">
                <span className="material-symbols-outlined mt-0.5 text-[16px] text-[#0E7A5F] dark:text-emerald-300" aria-hidden>flag</span>
                <span className="min-w-0 break-words"><strong>Ghi nhớ: </strong>{d.takeaway}</span>
              </p>
            )}
          </div>
        </div>
      )
    case 'QUICK_CHECK':
      return (
        <QuickCheckBlockCard
          key={block.id + JSON.stringify([d.kind, d.options, d.correctOptionIds, d.acceptedAnswers, d.maxAttempts])}
          block={block}
          lessonId={lessonId}
          state={pickState(quickCheckState, block.id)}
          previewMode={previewMode}
          onStateChange={onQuickCheckStateChange}
        />
      )
    case 'ASSIGNMENT':
      return (
        <div className="rounded-xl border border-[#0E7A5F]/35 bg-[#0E7A5F]/[0.06] p-4">
          <p className="flex items-center gap-2 text-sm font-bold text-[var(--lms-ink)]">
            <span className="material-symbols-outlined text-[20px] text-[#0E7A5F] dark:text-emerald-300" aria-hidden>assignment</span>
            <span className="min-w-0 break-words">{d.title || 'Bài tập thực hành'}</span>
          </p>
          {d.instructions && <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--lms-ink)]">{d.instructions}</p>}
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--lms-ink-muted)]">
            {d.dueHint && <span>Hạn gợi ý: {d.dueHint}</span>}
            {d.submissionNote && <span>Lưu ý nộp bài: {d.submissionNote}</span>}
          </div>
          {d.assignmentId ? (
            <Link
              href={`/dashboard/assignments?id=${encodeURIComponent(d.assignmentId)}`}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#0E7A5F] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0b664f]"
            >
              <span className="material-symbols-outlined text-[16px]">open_in_new</span>
              Mở bài tập
            </Link>
          ) : (
            <p className="mt-2 text-xs italic text-[var(--lms-ink-muted)]">Chưa liên kết bài tập chính thức.</p>
          )}
        </div>
      )
    default:
      return null
  }
}

function EmptyHint({ icon, text }: { icon: string; text: string }) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--lms-border-strong)] px-4 py-8 text-sm text-[var(--lms-ink-muted)]">
      <span className="material-symbols-outlined text-[20px]" aria-hidden>{icon}</span>
      {text}
    </div>
  )
}

export default function LessonBlocksRenderer({
  blocks,
  lessonId,
  quickCheckState,
  previewMode = false,
  selectedBlockId,
  onQuickCheckStateChange,
  className = '',
}: RendererProps) {
  const sorted = useMemo(() => [...blocks].sort((a, b) => (a.order || 0) - (b.order || 0)), [blocks])
  return (
    <div className={`lb-renderer min-w-0 space-y-5 ${className}`}>
      {sorted.map((b) => (
        <section
          key={b.id}
          data-block-id={b.id}
          data-block-type={b.type}
          aria-label={BLOCK_META[b.type]?.label}
          className={`min-w-0 ${selectedBlockId === b.id ? 'rounded-xl ring-2 ring-[#0A54C2]/40 ring-offset-2 ring-offset-[var(--lms-surface)]' : ''}`}
        >
          <BlockView
            block={b}
            lessonId={lessonId}
            quickCheckState={quickCheckState}
            previewMode={previewMode}
            onQuickCheckStateChange={onQuickCheckStateChange}
          />
        </section>
      ))}
      <style>{`
        .lb-rich p{margin:0 0 .75rem}
        .lb-rich ul{list-style:disc;padding-left:1.25rem;margin:0 0 .75rem}
        .lb-rich ol{list-style:decimal;padding-left:1.25rem;margin:0 0 .75rem}
        .lb-rich blockquote{border-left:3px solid #0A54C2;padding-left:.75rem;margin:0 0 .75rem;color:var(--lms-ink-muted)}
        .lb-rich a{color:#0A54C2;text-decoration:underline}
        .dark .lb-rich a{color:#8ec5ff}
        .lb-rich code{background:var(--lms-surface-subtle);padding:.05rem .3rem;border-radius:.25rem;font-size:.85em}
        .lb-rich h2,.lb-rich h3,.lb-rich h4{font-weight:700;margin:.5rem 0}
      `}</style>
    </div>
  )
}
