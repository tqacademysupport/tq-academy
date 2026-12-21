'use client'

import { useState } from 'react'
import { LmsApiError } from '@/lib/lmsFetch'
import { btnPrimary, inputCls } from '@/components/ui/StateBlocks'
import { cockpitFetch, optionCountOf, POLL_TYPE_META, type LivePoll, type PollType } from './cockpitTypes'

interface Props {
  scheduleId: string
  sessionDate: string
  polls: LivePoll[]
  onChanged: () => Promise<void> | void
}

const TYPES = Object.keys(POLL_TYPE_META) as PollType[]
const newOpt = (n: number) => ({ id: `o${Date.now().toString(36)}${n}`, label: '' })

function PollResult({ poll, onToggle, busy }: { poll: LivePoll; onToggle: () => void; busy: boolean }) {
  const options = poll.options ?? []
  const counts = options.map((o) => optionCountOf(poll, o.id))
  const sum = counts.reduce((a, b) => a + b, 0)
  const total = poll.stats?.totalResponses ?? poll.totalResponses ?? sum
  const texts = poll.stats?.textResponses ?? poll.textResponses ?? []
  const correctCount = poll.stats?.correctCount
  const correctRate =
    typeof poll.correctRate === 'number'
      ? poll.correctRate
      : typeof correctCount === 'number' && total > 0
        ? Math.round((correctCount / total) * 100)
        : null
  const correct = new Set(poll.correctOptionIds ?? [])
  return (
    <li className="min-w-0 rounded-xl border border-[color:var(--lms-border)] bg-[color:var(--lms-surface)] p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${poll.status === 'OPEN' ? 'border-[#0E7A5F]/30 bg-[#0E7A5F]/10 text-[#0E7A5F] dark:text-[#6ee7a0]' : 'border-[color:var(--lms-border-strong)] bg-[color:var(--lms-surface-subtle)] text-[color:var(--lms-ink-muted)]'}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${poll.status === 'OPEN' ? 'bg-[#0E7A5F]' : 'bg-[color:var(--lms-ink-muted)]'}`} aria-hidden="true" />
              {poll.status === 'OPEN' ? 'Đang mở' : 'Đã đóng'}
            </span>
            <span className="tq-badge">{POLL_TYPE_META[poll.type]?.label ?? poll.type}</span>
          </div>
          <p className="mt-1.5 break-words text-sm font-semibold text-[color:var(--lms-ink)]">{poll.prompt}</p>
        </div>
      </div>

      {options.length > 0 && (
        <ul className="mt-2.5 space-y-1.5">
          {options.map((o, i) => {
            const c = counts[i]
            const p = total ? Math.round((c / total) * 100) : 0
            const isRight = correct.has(o.id)
            return (
              <li key={o.id}>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 truncate text-[color:var(--lms-ink)]">{isRight && <span className="mr-1 font-bold text-[#0E7A5F] dark:text-[#6ee7a0]">✓</span>}{o.label}</span>
                  <span className="shrink-0 tabular-nums text-[color:var(--lms-ink-muted)]">{c} · {p}%</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-[color:var(--lms-border)]" role="img" aria-label={`${o.label}: ${p}%`}>
                  <div className={`h-full rounded-full ${isRight ? 'bg-[#0E7A5F]' : 'bg-[#0A54C2]'}`} style={{ width: `${p}%` }} />
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {texts.length > 0 && (
        <ul className="mt-2.5 max-h-36 space-y-1 overflow-y-auto">
          {texts.map((t, i) => (
            <li key={t.id ?? i} className="rounded-lg bg-[color:var(--lms-surface-subtle)] px-2.5 py-1.5 text-xs text-[color:var(--lms-ink)]">
              {t.text ?? t.textResponse}
              {t.studentName && <span className="ml-1 text-[color:var(--lms-ink-muted)]">— {t.studentName}</span>}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="tabular-nums text-[color:var(--lms-ink-muted)]">
          {total} lượt phản hồi{poll.type === 'KNOWLEDGE_CHECK' && typeof correctRate === 'number' ? ` · đúng ${Math.round(correctRate <= 1 && !Number.isInteger(correctRate) ? correctRate * 100 : correctRate)}%` : ''}
        </span>
        <button type="button" disabled={busy} onClick={onToggle} className="min-h-8 rounded-lg border border-[color:var(--lms-border-strong)] px-2.5 font-semibold text-[color:var(--lms-ink)] hover:border-[#0A54C2]/50 disabled:opacity-50">
          {poll.status === 'OPEN' ? 'Đóng tương tác' : 'Mở lại'}
        </button>
      </div>
    </li>
  )
}

export default function LiveInteractionPanel({ scheduleId, sessionDate, polls, onChanged }: Props) {
  const [type, setType] = useState<PollType>('POLL')
  const [prompt, setPrompt] = useState('')
  const [options, setOptions] = useState([newOpt(1), newOpt(2)])
  const [correct, setCorrect] = useState<string[]>([])
  const [multi, setMulti] = useState(false)
  const [busy, setBusy] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const needsOptions = type === 'POLL' || type === 'KNOWLEDGE_CHECK'

  const create = async () => {
    setError('')
    const clean = options.filter((o) => o.label.trim())
    if (!prompt.trim()) return setError('Nhập nội dung câu hỏi.')
    if (needsOptions && clean.length < 2) return setError('Cần ít nhất 2 lựa chọn.')
    if (type === 'KNOWLEDGE_CHECK' && !correct.some((id) => clean.some((o) => o.id === id))) return setError('Đánh dấu ít nhất 1 đáp án đúng.')
    setBusy(true)
    try {
      await cockpitFetch(`/api/instructor/cockpit/${scheduleId}/polls`, {
        method: 'POST',
        json: {
          sessionDate,
          type,
          prompt: prompt.trim(),
          ...(needsOptions ? { options: clean.map((o) => ({ id: o.id, label: o.label.trim() })), allowMultiple: multi } : {}),
          ...(type === 'KNOWLEDGE_CHECK' ? { correctOptionIds: correct.filter((id) => clean.some((o) => o.id === id)) } : {}),
        },
      })
      setPrompt('')
      setOptions([newOpt(1), newOpt(2)])
      setCorrect([])
      await onChanged()
    } catch (e) {
      setError(e instanceof LmsApiError ? e.message : 'Không tạo được tương tác.')
    } finally {
      setBusy(false)
    }
  }

  const toggle = async (p: LivePoll) => {
    setBusy(true)
    setError('')
    try {
      await cockpitFetch(`/api/instructor/cockpit/polls/${p.id}/status`, { method: 'PATCH', json: { status: p.status === 'OPEN' ? 'CLOSED' : 'OPEN' } })
      await onChanged()
    } catch (e) {
      setError(e instanceof LmsApiError ? e.message : 'Không đổi được trạng thái.')
    } finally {
      setBusy(false)
    }
  }

  const refresh = async () => {
    setRefreshing(true)
    try { await onChanged() } finally { setRefreshing(false) }
  }

  const open = polls.filter((p) => p.status === 'OPEN')
  const closed = polls.filter((p) => p.status !== 'OPEN')

  return (
    <section data-name="live-interaction" aria-labelledby="cockpit-interaction-title" className="tq-card min-w-0 p-4 sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="cockpit-interaction-title" className="tq-section-title">Tương tác trực tiếp buổi học</h2>
        <button type="button" onClick={refresh} disabled={refreshing} className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[color:var(--lms-border)] px-2.5 text-xs font-semibold text-[color:var(--lms-ink)] hover:border-[#0A54C2]/50 disabled:opacity-50">
          <span className={`material-symbols-outlined text-[15px] ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true">refresh</span>
          Làm mới kết quả
        </button>
      </header>

      <div className="mt-3 rounded-xl border border-[color:var(--lms-border)] bg-[color:var(--lms-surface-subtle)] p-3">
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Loại tương tác">
          {TYPES.map((t) => (
            <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)} title={POLL_TYPE_META[t].hint} className={`min-h-9 rounded-lg border px-2 text-xs font-bold ${type === t ? 'border-[#0A54C2] bg-[#0A54C2] text-white' : 'border-[color:var(--lms-border)] bg-[color:var(--lms-surface)] text-[color:var(--lms-ink)] hover:border-[#0A54C2]/50'}`}>
              {POLL_TYPE_META[t].label}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[11px] text-[color:var(--lms-ink-muted)]">{POLL_TYPE_META[type].hint}</p>
        <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={2} maxLength={500} aria-label="Nội dung tương tác" placeholder="Nhập câu hỏi cho học viên…" className={`${inputCls} mt-2`} />
        {needsOptions && (
          <div className="mt-2 space-y-1.5">
            {options.map((o, i) => (
              <div key={o.id} className="flex items-center gap-1.5">
                {type === 'KNOWLEDGE_CHECK' && (
                  <input type="checkbox" checked={correct.includes(o.id)} onChange={(e) => setCorrect((c) => (e.target.checked ? [...c, o.id] : c.filter((x) => x !== o.id)))} aria-label={`Lựa chọn ${i + 1} là đáp án đúng`} title="Đáp án đúng" className="h-4 w-4 shrink-0 accent-[#0E7A5F]" />
                )}
                <input value={o.label} onChange={(e) => setOptions((l) => l.map((x) => (x.id === o.id ? { ...x, label: e.target.value } : x)))} aria-label={`Lựa chọn ${i + 1}`} placeholder={`Lựa chọn ${i + 1}`} className={`${inputCls} min-w-0 flex-1`} />
                <button type="button" onClick={() => setOptions((l) => l.filter((x) => x.id !== o.id))} disabled={options.length <= 2} aria-label={`Xóa lựa chọn ${i + 1}`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[color:var(--lms-border)] text-[color:var(--lms-ink-muted)] disabled:opacity-40">
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">close</span>
                </button>
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="button" onClick={() => setOptions((l) => (l.length >= 8 ? l : [...l, newOpt(l.length + 1)]))} className="text-xs font-semibold text-[#0A54C2] dark:text-[#8ec5ff]">+ Thêm lựa chọn</button>
              <label className="flex items-center gap-1.5 text-xs text-[color:var(--lms-ink-muted)]">
                <input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} className="h-4 w-4 accent-[#0A54C2]" /> Cho chọn nhiều
              </label>
            </div>
            {type === 'KNOWLEDGE_CHECK' && <p className="text-[11px] text-[color:var(--lms-ink-muted)]">Tích ô vuông để đánh dấu đáp án đúng.</p>}
          </div>
        )}
        {error && <p role="alert" className="mt-2 text-xs font-semibold text-[#BE123C] dark:text-[#fda4af]">{error}</p>}
        <button type="button" onClick={create} disabled={busy} className={`${btnPrimary} mt-3 min-h-9 w-full`}>{busy ? 'Đang xử lý…' : 'Gửi tương tác cho lớp'}</button>
      </div>

      <div className="mt-4 space-y-4">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wide text-[color:var(--lms-ink-muted)]">Đang mở ({open.length})</h3>
          {open.length ? <ul className="mt-2 space-y-2">{open.map((p) => <PollResult key={p.id} poll={p} busy={busy} onToggle={() => toggle(p)} />)}</ul> : <p className="mt-2 text-xs text-[color:var(--lms-ink-muted)]">Chưa có tương tác nào đang mở.</p>}
        </div>
        {closed.length > 0 && (
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-[color:var(--lms-ink-muted)]">Đã đóng ({closed.length})</h3>
            <ul className="mt-2 space-y-2">{closed.map((p) => <PollResult key={p.id} poll={p} busy={busy} onToggle={() => toggle(p)} />)}</ul>
          </div>
        )}
      </div>
    </section>
  )
}
