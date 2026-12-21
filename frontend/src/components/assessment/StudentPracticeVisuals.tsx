'use client'

import type { MyExamItem } from './examRoomShared'

const TICKS = 30

/** Chia TICKS vạch theo tỷ lệ thật (largest remainder). */
function allocate(counts: number[]): number[] {
  const sum = counts.reduce((s, c) => s + c, 0)
  if (sum === 0) return counts.map(() => 0)
  const raw = counts.map((c) => (c / sum) * TICKS)
  const base = raw.map(Math.floor)
  let left = TICKS - base.reduce((s, c) => s + c, 0)
  const order = raw.map((r, i) => ({ i, f: r - Math.floor(r) })).sort((x, y) => y.f - x.f)
  for (const o of order) {
    if (left <= 0) break
    base[o.i] += 1
    left -= 1
  }
  // Nhóm có dữ liệu luôn có ít nhất 1 vạch
  counts.forEach((c, i) => { if (c > 0 && base[i] === 0) { const j = base.indexOf(Math.max(...base)); base[j] -= 1; base[i] = 1 } })
  return base
}

export function deriveExamStats(exams: MyExamItem[]) {
  const passed = exams.filter((e) => e.passed).length
  const finished = exams.filter((e) => !e.passed && e.attemptsUsed > 0 && !e.activeAttemptId).length
  const pending = exams.length - passed - finished
  const scored = exams.filter((e) => e.bestScore !== null && e.totalPoints > 0)
  const avg = scored.length ? scored.reduce((s, e) => s + ((e.bestScore as number) / e.totalPoints) * 100, 0) / scored.length : null
  const attempted = exams.filter((e) => e.attemptsUsed > 0).length
  const recent = exams
    .flatMap((e) => (e.attempts ?? []).filter((x) => x.submittedAt).map((x) => ({
      id: x.id,
      title: e.title,
      at: x.submittedAt as string,
      percent: x.released && x.score !== null && e.totalPoints > 0 ? (x.score / e.totalPoints) * 100 : null,
    })))
    .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
    .slice(-12)
  return { passed, finished, pending, avg, attempted, recent }
}

export function PerformanceTickBar({ passed, finished, pending }: { passed: number; finished: number; pending: number }) {
  const groups = [
    { key: 'passed', label: 'Đạt', count: passed, color: '#0E7A5F' },
    { key: 'finished', label: 'Hoàn thành', count: finished, color: '#0A54C2' },
    { key: 'pending', label: 'Chưa thi / Đang làm', count: pending, color: '#D97706' },
  ]
  const alloc = allocate(groups.map((g) => g.count))
  const total = passed + finished + pending
  return (
    <div className="min-w-0 rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-4 shadow-sm sm:p-5" data-name="hieu-suat-tick">
      <h2 className="text-base font-bold text-[var(--lms-ink)]">Hiệu suất luyện tập &amp; kiểm tra</h2>
      {total === 0 ? (
        <p className="mt-3 text-sm text-[var(--lms-ink-muted)]">Chưa có đề thi nào để thống kê.</p>
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {groups.map((g, gi) => (
            <div key={g.key} className="min-w-0" style={{ flexGrow: Math.max(alloc[gi], 1) }}>
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--lms-ink-muted)]">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: g.color }} aria-hidden="true" />
                <span className="truncate">{g.label}</span>
              </p>
              <p className="text-xl font-bold tabular-nums text-[var(--lms-ink)]">{g.count}<span className="ml-1 text-xs font-semibold text-[var(--lms-ink-muted)]">/ {total} bài</span></p>
            </div>
          ))}
        </div>
      )}
      {total > 0 && (
        <div className="mt-3 flex h-9 w-full items-stretch gap-[3px]" role="img" aria-label={`Đạt ${passed}, hoàn thành ${finished}, chưa thi hoặc đang làm ${pending} trên tổng ${total} bài`}>
          {groups.flatMap((g, gi) => Array.from({ length: alloc[gi] }, (_, i) => (
            <span key={`${g.key}-${i}`} className="min-w-0 flex-1 rounded-full" style={{ background: g.color, opacity: 0.9 }} />
          )))}
        </div>
      )}
    </div>
  )
}

export function ScoreGauge({ percent, sub, title = 'Báo cáo điểm tổng kết' }: { percent: number | null; sub: string; title?: string }) {
  const N = 21
  const cx = 110, cy = 104
  const filled = percent === null ? 0 : Math.round((Math.min(100, Math.max(0, percent)) / 100) * (N - 1)) + 1
  const needle = percent === null ? Math.PI : Math.PI - (Math.min(100, Math.max(0, percent)) / 100) * Math.PI
  return (
    <div className="min-w-0 rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-4 shadow-sm sm:p-5" data-name="bao-cao-diem">
      <h2 className="text-base font-bold text-[var(--lms-ink)]">{title}</h2>
      {percent === null ? (
        <p className="mt-3 rounded-xl bg-[var(--lms-surface-subtle)] px-4 py-6 text-center text-sm text-[var(--lms-ink-muted)]">Chưa có điểm được công bố để tổng kết.</p>
      ) : (
        <>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-3 text-sm text-[var(--lms-ink-muted)]">
            <span className="text-4xl font-extrabold tabular-nums text-[#0E7A5F] dark:text-[#6EE7A0]">{Math.round(percent)}%</span>
            <span className="tabular-nums">{sub}</span>
          </p>
          <svg viewBox="0 0 220 124" className="mx-auto mt-2 w-full max-w-[300px]" role="img" aria-label={`Điểm tổng kết ${Math.round(percent)} phần trăm. ${sub}`}>
            {Array.from({ length: N }, (_, i) => {
              const ang = Math.PI - (i / (N - 1)) * Math.PI
              const r1 = 64, r2 = 92
              return (
                <line
                  key={i}
                  x1={cx + r1 * Math.cos(ang)} y1={cy - r1 * Math.sin(ang)}
                  x2={cx + r2 * Math.cos(ang)} y2={cy - r2 * Math.sin(ang)}
                  strokeWidth="7" strokeLinecap="round"
                  stroke={i < filled ? '#0E7A5F' : 'currentColor'}
                  className={i < filled ? '' : 'text-[var(--lms-border-strong)]'}
                />
              )
            })}
            <line x1={cx} y1={cy} x2={cx + 52 * Math.cos(needle)} y2={cy - 52 * Math.sin(needle)} stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="text-[var(--lms-ink)]" />
            <circle cx={cx} cy={cy} r="6" fill="currentColor" className="text-[var(--lms-ink)]" />
            <text x="12" y="120" fontSize="10" fill="currentColor" className="text-[var(--lms-ink-muted)]">0</text>
            <text x="196" y="120" fontSize="10" fill="currentColor" className="text-[var(--lms-ink-muted)]">100</text>
          </svg>
        </>
      )}
    </div>
  )
}

export function ActivityBars({ items }: { items: { id: string; title: string; at: string; percent: number | null }[] }) {
  const fmt = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit' })
  return (
    <div className="min-w-0 rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-4 shadow-sm sm:p-5" data-name="hoat-dong-luyen-tap">
      <h2 className="text-base font-bold text-[var(--lms-ink)]">Biểu đồ hoạt động luyện tập</h2>
      {items.length === 0 ? (
        <p className="mt-3 rounded-xl bg-[var(--lms-surface-subtle)] px-4 py-6 text-center text-sm text-[var(--lms-ink-muted)]">Chưa có lượt nộp bài nào. Khi bạn làm bài, các lượt thi gần nhất sẽ hiện ở đây.</p>
      ) : (
        <>
          <div className="mt-4 flex h-32 items-end gap-1.5" role="img" aria-label={`${items.length} lượt nộp bài gần nhất, tính theo phần trăm điểm`}>
            {items.map((it, i) => {
              const last = i === items.length - 1
              const h = it.percent === null ? 8 : Math.max(6, it.percent)
              return (
                <div key={it.id} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${it.title} · ${it.percent === null ? 'chờ công bố điểm' : `${Math.round(it.percent)}%`}`}>
                  {last && it.percent !== null && <span className="mb-1 self-center rounded bg-[#0E7A5F] px-1 text-[10px] font-bold tabular-nums text-white">{Math.round(it.percent)}</span>}
                  <div
                    className={`mx-auto w-full max-w-[32px] rounded-t-md ${it.percent === null ? 'border border-dashed border-[var(--lms-border-strong)]' : last ? 'bg-[#0E7A5F]' : 'bg-[#0A54C2]/35'}`}
                    style={{ height: `${h}%` }}
                  />
                </div>
              )
            })}
          </div>
          <div className="mt-1.5 flex gap-1.5">
            {items.map((it) => <span key={it.id} className="min-w-0 flex-1 truncate text-center text-[10px] tabular-nums text-[var(--lms-ink-muted)]">{fmt.format(new Date(it.at))}</span>)}
          </div>
          <p className="mt-2 text-[11px] text-[var(--lms-ink-muted)]">Cột nét đứt: bài đã nộp, chờ công bố điểm.</p>
        </>
      )}
    </div>
  )
}
