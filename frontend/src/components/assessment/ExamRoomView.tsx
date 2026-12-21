'use client'

import {
  type AnswerState, type AttemptQuestion, type ExamAttemptView, type SyncState,
  formatRemaining, isAnswered, isTextType, qType, wordCount,
} from './examRoomShared'

export function SyncBadge({ state, savedAt, onRetry }: { state: SyncState; savedAt: string | null; onRetry: () => void }) {
  if (state === 'saved') {
    return (
      <span role="status" className="inline-flex items-center gap-1 rounded-full bg-[#0E7A5F]/12 px-3 py-1 text-xs font-bold text-[#0E7A5F] dark:text-[#6EE7A0]">
        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">cloud_done</span>
        Đã lưu{savedAt ? <span className="font-medium tabular-nums"> · {new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(savedAt))}</span> : null}
      </span>
    )
  }
  if (state === 'saving') {
    return (
      <span role="status" className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-bold text-[#B45309] dark:text-amber-300">
        <span className="material-symbols-outlined text-[14px] animate-spin motion-reduce:animate-none" aria-hidden="true">sync</span>
        Đang lưu...
      </span>
    )
  }
  if (state === 'superseded') {
    return (
      <span role="status" className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-bold text-[#B45309] dark:text-amber-300">
        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">tab</span>
        Phiên đang mở ở tab khác
      </span>
    )
  }
  return (
    <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-3 py-1 text-xs font-bold text-[#BE123C] dark:text-rose-300" title="Bấm để thử lưu lại">
      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">cloud_off</span>
      Ngoại tuyến — chưa lưu
    </button>
  )
}

const HINT: Record<string, string> = {
  SINGLE_CHOICE: 'Chọn một đáp án:',
  TRUE_FALSE: 'Chọn một đáp án:',
  MULTI_CHOICE: 'Chọn nhiều đáp án:',
  SHORT_ANSWER: 'Nhập câu trả lời:',
  ESSAY: 'Nhập bài làm tự luận:',
  PRACTICAL: 'Mô tả các bước thực hiện / dán đường dẫn sản phẩm:',
}

interface Props {
  attempt: ExamAttemptView
  answers: Record<string, AnswerState>
  flagged: string[]
  currentIdx: number
  remainingMs: number
  sync: SyncState
  lastSavedAt: string | null
  submitting: boolean
  answeredCount: number
  onSelectIndex: (i: number) => void
  onSetOption: (q: AttemptQuestion, optionId: string) => void
  onSetText: (q: AttemptQuestion, text: string) => void
  onToggleFlag: (id: string) => void
  onRetrySync: () => void
  onSubmit: () => void
}

export default function ExamRoomView(p: Props) {
  const { attempt, answers, flagged, currentIdx } = p
  const total = attempt.questions.length
  const q = attempt.questions[currentIdx]
  const t = q ? qType(q) : 'SINGLE_CHOICE'
  const a = q ? answers[q.questionId] : undefined
  const low = p.remainingMs <= 60_000
  const isFlagged = q ? flagged.includes(q.questionId) : false
  const answered = q ? isAnswered(q, a) : false
  const timerTone = low ? 'text-[#BE123C] dark:text-rose-300' : 'text-[var(--lms-ink)]'

  return (
    <div className="min-w-0 space-y-4" data-name="phong-thi">
      <nav aria-label="Vị trí" className="flex min-w-0 flex-wrap items-center gap-2 border-b border-[var(--lms-border)] pb-3 text-sm">
        <span className="truncate text-[var(--lms-ink-muted)]">{attempt.exam.courseTitle}</span>
        <span className="text-[var(--lms-ink-muted)]" aria-hidden="true">/</span>
        <h1 className="min-w-0 truncate font-semibold text-[var(--lms-ink)]">{attempt.exam.title}</h1>
        <span className="rounded-full bg-[var(--lms-surface-subtle)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--lms-ink-muted)]">Lượt {attempt.attemptNo}</span>
        {attempt.variantCode ? <span className="rounded-full bg-[var(--lms-surface-subtle)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--lms-ink-muted)]">Mã đề {attempt.variantCode}</span> : null}
        {(attempt.extraMinutesApplied ?? 0) > 0 ? <span className="rounded-full bg-[#0A54C2]/12 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#0A54C2] dark:text-[#8EC5FF]">+{attempt.extraMinutesApplied} phút bổ sung</span> : null}
      </nav>

      {/* Mobile: đồng hồ + trạng thái luôn thấy */}
      <div className="sticky top-0 z-20 flex items-center justify-between gap-2 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface)]/95 px-3 py-2 backdrop-blur-sm lg:hidden">
        <span className={`inline-flex items-center gap-1.5 font-mono text-lg font-bold tabular-nums ${timerTone}`} aria-hidden="true">
          <span className="material-symbols-outlined text-[18px]">timer</span>{formatRemaining(p.remainingMs)}
        </span>
        <SyncBadge state={p.sync} savedAt={null} onRetry={p.onRetrySync} />
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside aria-label="Điều hướng câu hỏi" className="rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-5 shadow-sm lg:sticky lg:top-4">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--lms-ink)]">Điều hướng câu hỏi</p>
          <div className="mt-4 grid grid-cols-8 gap-2 sm:grid-cols-10 lg:grid-cols-5">
            {attempt.questions.map((qq, i) => {
              const done = isAnswered(qq, answers[qq.questionId])
              const flag = flagged.includes(qq.questionId)
              const cur = i === currentIdx
              const tone = cur
                ? 'border-transparent bg-[#0E7A5F] text-white shadow-sm'
                : done
                  ? 'border-[#0A54C2]/40 bg-[#0A54C2]/15 text-[#0A54C2] dark:text-[#8EC5FF]'
                  : 'border-[var(--lms-border-strong)] bg-[var(--lms-surface)] text-[var(--lms-ink-muted)] hover:border-[#0A54C2]/50'
              return (
                <button
                  key={qq.questionId}
                  type="button"
                  onClick={() => p.onSelectIndex(i)}
                  aria-label={`Câu ${i + 1}: ${done ? 'đã làm' : 'chưa làm'}${flag ? ', đã đánh dấu' : ''}`}
                  aria-current={cur ? 'step' : undefined}
                  className={`relative flex aspect-square min-h-9 items-center justify-center rounded-xl border-2 text-sm font-bold tabular-nums transition-colors duration-150 ${tone}`}
                >
                  {i + 1}
                  {flag && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-[var(--lms-surface)]" aria-hidden="true" />}
                </button>
              )
            })}
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-[11px] font-semibold text-[var(--lms-ink-muted)]">
            <div><dt>Đã làm</dt><dd className="text-sm font-bold tabular-nums text-[#0A54C2] dark:text-[#8EC5FF]">{p.answeredCount}</dd></div>
            <div><dt>Chưa làm</dt><dd className="text-sm font-bold tabular-nums text-[var(--lms-ink)]">{total - p.answeredCount}</dd></div>
            <div><dt>Đánh dấu</dt><dd className="text-sm font-bold tabular-nums text-[#B45309] dark:text-amber-300">{flagged.length}</dd></div>
          </dl>
          <div className="mt-5 border-t border-[var(--lms-border)] pt-4">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-[26px] text-[var(--lms-ink-muted)]" aria-hidden="true">schedule</span>
              <div className="min-w-0">
                <p className="text-xs text-[var(--lms-ink-muted)]">Thời gian còn lại</p>
                <p role="timer" aria-label="Thời gian còn lại" className={`font-mono text-3xl font-bold leading-tight tabular-nums ${timerTone}`}>
                  {formatRemaining(p.remainingMs)}
                </p>
              </div>
            </div>
            <div className="mt-3 hidden lg:block"><SyncBadge state={p.sync} savedAt={p.lastSavedAt} onRetry={p.onRetrySync} /></div>
          </div>
        </aside>

        {q && (
          <section aria-label="Câu hỏi" className="min-w-0 overflow-hidden rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)] shadow-sm">
            <div className="flex flex-col md:flex-row">
              <div className="flex shrink-0 flex-row items-center justify-between gap-4 bg-[#17325C] px-5 py-4 text-white dark:bg-[#0F2445] md:w-[220px] md:flex-col md:justify-start md:px-5 md:py-8">
                <div className="flex items-baseline gap-3 md:flex-col md:items-center md:gap-1 md:text-center">
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] !text-white/75">Câu hỏi</p>
                  <p className="text-4xl font-extrabold leading-none tabular-nums !text-white md:text-7xl">{currentIdx + 1}</p>
                </div>
                <div className="flex flex-col items-end gap-1 text-right md:w-full md:items-center md:border-b md:border-white/20 md:pb-5 md:text-center">
                  <p className="text-sm font-semibold text-white/85">{answered ? 'Đã trả lời' : 'Chưa trả lời'}</p>
                  <p className="text-xs tabular-nums text-white/65">{q.points} điểm</p>
                </div>
                <button
                  type="button"
                  onClick={() => p.onToggleFlag(q.questionId)}
                  aria-pressed={isFlagged}
                  className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors duration-150 md:mt-1 ${isFlagged ? 'bg-amber-400 text-[#3B2A05]' : 'text-white hover:bg-white/10'}`}
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{isFlagged ? 'flag_check' : 'flag'}</span>
                  <span className="hidden sm:inline">{isFlagged ? 'Bỏ đánh dấu' : 'Đánh dấu câu hỏi'}</span>
                  <span className="sm:hidden">{isFlagged ? 'Bỏ cờ' : 'Cờ'}</span>
                </button>
              </div>

              <div className="min-w-0 flex-1 space-y-4 p-5 sm:p-7">
                <h2 className="break-words text-lg font-bold leading-snug text-[var(--lms-ink)] sm:text-xl">{q.prompt}</h2>
                <p className="text-sm font-medium text-[var(--lms-ink-muted)]">{HINT[t] ?? HINT.SINGLE_CHOICE}</p>

                {isTextType(t) ? (
                  <div className="space-y-1.5">
                    {t === 'SHORT_ANSWER' ? (
                      <input
                        type="text"
                        value={a?.text ?? ''}
                        onChange={(e) => p.onSetText(q, e.target.value)}
                        aria-label="Câu trả lời ngắn"
                        placeholder="Nhập câu trả lời…"
                        className="w-full rounded-xl border border-[var(--lms-border-strong)] bg-[var(--lms-surface)] px-4 py-3 text-sm text-[var(--lms-ink)] focus:border-[#0A54C2] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A54C2]/30"
                      />
                    ) : (
                      <>
                        <textarea
                          rows={9}
                          value={a?.text ?? ''}
                          onChange={(e) => p.onSetText(q, e.target.value)}
                          aria-label={t === 'PRACTICAL' ? 'Bài làm thực hành' : 'Bài làm tự luận'}
                          placeholder={t === 'PRACTICAL' ? 'Mô tả các bước thực hiện / dán đường dẫn sản phẩm…' : 'Viết bài làm của bạn…'}
                          className="w-full rounded-xl border border-[var(--lms-border-strong)] bg-[var(--lms-surface)] px-4 py-3 text-sm text-[var(--lms-ink)] focus:border-[#0A54C2] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A54C2]/30"
                        />
                        <p className="text-right text-[11px] font-semibold tabular-nums text-[var(--lms-ink-muted)]">{wordCount(a?.text ?? '')} từ</p>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--lms-border)]" role={t === 'MULTI_CHOICE' ? 'group' : 'radiogroup'} aria-label="Các lựa chọn">
                    {q.options.map((opt, oi) => {
                      const selected = a?.optionIds.includes(opt.id) ?? false
                      const multi = t === 'MULTI_CHOICE'
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role={multi ? 'checkbox' : 'radio'}
                          aria-checked={selected}
                          onClick={() => p.onSetOption(q, opt.id)}
                          className={`flex w-full items-center gap-4 px-3 py-4 text-left text-base transition-colors duration-150 first:rounded-t-xl last:rounded-b-xl ${selected ? 'bg-[#0E7A5F]/10' : 'hover:bg-[var(--lms-surface-subtle)]'}`}
                        >
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center border-2 ${multi ? 'rounded-md' : 'rounded-full'} ${selected ? 'border-[#0E7A5F] bg-[#0E7A5F] text-white' : 'border-[var(--lms-border-strong)]'}`}
                            aria-hidden="true"
                          >
                            {selected && (multi
                              ? <span className="material-symbols-outlined text-[16px]">check</span>
                              : <span className="h-2 w-2 rounded-full bg-white" />)}
                          </span>
                          <span className="font-bold text-[var(--lms-ink)]">{String.fromCharCode(65 + oi)}.</span>
                          <span className="min-w-0 flex-1 break-words text-[var(--lms-ink)]">{opt.content}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 items-center gap-3 border-t border-[var(--lms-border)] bg-[var(--lms-surface)] px-4 py-4 sm:grid-cols-[auto_1fr_auto] sm:px-7">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => p.onSelectIndex(currentIdx - 1)}
                className="order-1 inline-flex h-11 items-center justify-center gap-1 rounded-xl border border-[var(--lms-border-strong)] px-4 text-sm font-semibold text-[var(--lms-ink)] transition-colors hover:bg-[var(--lms-surface-subtle)] disabled:opacity-40"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_left</span>Câu trước
              </button>
              <p className="order-3 col-span-2 text-center text-sm font-bold tabular-nums text-[var(--lms-ink-muted)] sm:order-2 sm:col-span-1">{currentIdx + 1} / {total}</p>
              <div className="order-2 flex justify-end gap-2 sm:order-3">
                <button
                  type="button"
                  disabled={currentIdx >= total - 1}
                  onClick={() => p.onSelectIndex(currentIdx + 1)}
                  className="inline-flex h-11 items-center justify-center gap-1 rounded-xl bg-[#0E7A5F] px-4 text-sm font-bold text-white transition-colors hover:bg-[#0B6650] disabled:opacity-40"
                >
                  Câu tiếp<span className="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_right</span>
                </button>
                <button
                  type="button"
                  disabled={p.submitting || p.sync === 'superseded'}
                  onClick={p.onSubmit}
                  className="inline-flex h-11 items-center justify-center rounded-xl bg-[#0A54C2] px-4 text-sm font-bold text-white transition-colors hover:bg-[#0844A0] disabled:opacity-50"
                >
                  {p.submitting ? 'Đang nộp…' : 'Nộp bài'}
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
