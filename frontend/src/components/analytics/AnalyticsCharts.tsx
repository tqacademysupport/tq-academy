'use client'

import { useMemo, useState } from 'react'
import DuotoneIcon from '@/components/ui/DuotoneIcon'

const nf = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

export const CHART_PALETTE = ['#0A54C2', '#0E7A5F', '#17325C', '#D97706', '#086FB5', '#64748B']

export function KpiTile({ label, value, sub, icon }: { label: string; value: string; sub?: string; icon: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 text-[12px] font-medium text-[var(--lms-ink-muted)]">{label}</p>
        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#0A54C2]/10 text-[#0A54C2] dark:text-[#8EC5FF]">
          <DuotoneIcon name={icon} size={20} />
        </span>
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--lms-ink)]">{value}</p>
      <p className="mt-1 min-h-[16px] text-[12px] tabular-nums text-[var(--lms-ink-muted)]">{sub || ''}</p>
    </div>
  )
}

export interface DonutDatum { label: string; value: number }

/** Donut: gom phần vượt quá 5 mục vào "Khác". Dữ liệu thật, rỗng thì không vẽ. */
export function DonutChart({ data, centerLabel }: { data: DonutDatum[]; centerLabel: string }) {
  const clean = data.filter((d) => d.value > 0).sort((a, b) => b.value - a.value)
  const top = clean.slice(0, 5)
  const rest = clean.slice(5).reduce((s, d) => s + d.value, 0)
  const parts = rest > 0 ? [...top, { label: 'Khác', value: rest }] : top
  const total = parts.reduce((s, d) => s + d.value, 0)
  const R = 62, C = 2 * Math.PI * R
  let acc = 0
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <svg viewBox="0 0 160 160" className="size-40 shrink-0" role="img" aria-label={`${centerLabel}: ${nf.format(total)}. ${parts.map((p) => `${p.label} ${nf.format(p.value)}`).join(', ')}`}>
        <circle cx="80" cy="80" r={R} fill="none" strokeWidth="18" className="stroke-[var(--lms-border)]" />
        {parts.map((p, i) => {
          const len = (p.value / total) * C
          const el = (
            <circle key={p.label} cx="80" cy="80" r={R} fill="none" strokeWidth="18" stroke={CHART_PALETTE[i % CHART_PALETTE.length]}
              strokeDasharray={`${Math.max(0, len - 1.5)} ${C - Math.max(0, len - 1.5)}`} strokeDashoffset={-acc} transform="rotate(-90 80 80)" />
          )
          acc += len
          return el
        })}
        <text x="80" y="78" textAnchor="middle" fontSize="22" fontWeight="700" className="fill-[var(--lms-ink)] tabular-nums">{nf.format(total)}</text>
        <text x="80" y="96" textAnchor="middle" fontSize="10" className="fill-[var(--lms-ink-muted)]">{centerLabel}</text>
      </svg>
      <ul className="w-full min-w-0 flex-1 space-y-1.5 text-[12px]">
        {parts.map((p, i) => (
          <li key={p.label} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: CHART_PALETTE[i % CHART_PALETTE.length] }} />
            <span className="min-w-0 flex-1 truncate text-[var(--lms-ink)]" title={p.label}>{p.label}</span>
            <span className="shrink-0 font-semibold tabular-nums text-[var(--lms-ink-muted)]">{nf.format((p.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export interface TrendDatum { date: string; label?: string; attendanceRate: number | null; submissionsCount: number | null; completedLessons: number | null }

type SeriesKey = 'attendanceRate' | 'submissionsCount' | 'completedLessons'
const SERIES: { key: SeriesKey; label: string; color: string; unit: string }[] = [
  { key: 'attendanceRate', label: 'Chuyên cần (%)', color: '#0A54C2', unit: '%' },
  { key: 'submissionsCount', label: 'Bài nộp', color: '#0E7A5F', unit: '' },
  { key: 'completedLessons', label: 'Bài giảng hoàn thành', color: '#D97706', unit: '' },
]

function smoothPath(pts: { x: number; y: number }[]) {
  if (pts.length < 2) return ''
  let d = `M${pts[0].x},${pts[0].y}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2
    const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6
    const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6
    d += ` C${c1x},${c1y} ${c2x},${c2y} ${p2.x},${p2.y}`
  }
  return d
}

export function TrendAreaChart({ points }: { points: TrendDatum[] }) {
  const [key, setKey] = useState<SeriesKey>('attendanceRate')
  const s = SERIES.find((x) => x.key === key)!
  const W = 760, H = 240, L = 40, R = 16, T = 16, B = 28
  const iw = W - L - R, ih = H - T - B
  const vals = points.map((p) => p[key])
  const real = vals.filter((v): v is number => v !== null && v !== undefined)
  const max = key === 'attendanceRate' ? 100 : Math.max(4, Math.ceil(Math.max(1, ...real) / 4) * 4)
  const avg = real.length ? real.reduce((a, b) => a + b, 0) / real.length : null
  const x = (i: number) => L + (points.length === 1 ? iw / 2 : (iw * i) / (points.length - 1))
  const y = (v: number) => T + ih - (Math.min(max, Math.max(0, v)) / max) * ih
  const pts = useMemo(() => vals.map((v, i) => (v === null || v === undefined ? null : { x: x(i), y: y(v) })).filter(Boolean) as { x: number; y: number }[], [vals, max, points.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const every = Math.max(1, Math.ceil(points.length / 7))
  const line = smoothPath(pts)
  const area = pts.length > 1 ? `${line} L${pts[pts.length - 1].x},${T + ih} L${pts[0].x},${T + ih} Z` : ''
  const gid = `grad-${key}`
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Chọn chỉ số xu hướng">
        {SERIES.map((it) => (
          <button key={it.key} type="button" aria-pressed={key === it.key} onClick={() => setKey(it.key)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${key === it.key ? 'border-transparent !text-white' : 'border-[var(--lms-border-strong)] text-[var(--lms-ink-muted)] hover:bg-[var(--lms-surface-subtle)]'}`}
            style={key === it.key ? { background: it.color } : undefined}>
            <span className="size-2 rounded-full" style={{ background: key === it.key ? '#FFFFFF' : it.color }} />{it.label}
          </button>
        ))}
      </div>
      {real.length === 0 ? (
        <p className="rounded-xl bg-[var(--lms-surface-subtle)] px-4 py-8 text-center text-sm text-[var(--lms-ink-muted)]">Chưa có dữ liệu “{s.label}” trong khoảng này.</p>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Xu hướng ${s.label} qua ${points.length} mốc, trung bình ${avg === null ? '—' : nf.format(avg)}${s.unit}`} className="w-full max-h-[260px]">
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity="0.28" />
              <stop offset="100%" stopColor={s.color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={T + ih * (1 - t)} y2={T + ih * (1 - t)} className="stroke-[var(--lms-border)]" strokeWidth="1" />
              <text x={L - 8} y={T + ih * (1 - t) + 4} textAnchor="end" fontSize="11" className="fill-[var(--lms-ink-muted)] tabular-nums">{nf.format(max * t)}</text>
            </g>
          ))}
          {area && <path d={area} fill={`url(#${gid})`} />}
          {line && <path d={line} fill="none" stroke={s.color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />}
          {avg !== null && (
            <g>
              <line x1={L} x2={W - R} y1={y(avg)} y2={y(avg)} stroke={s.color} strokeWidth="1.2" strokeDasharray="5 4" opacity="0.7" />
              <text x={W - R} y={y(avg) - 5} textAnchor="end" fontSize="11" fontWeight="600" className="fill-[var(--lms-ink-muted)] tabular-nums">TB {nf.format(avg)}{s.unit}</text>
            </g>
          )}
          {points.map((p, i) => {
            const v = p[key]
            return (
              <g key={p.date + i}>
                {v !== null && v !== undefined && <circle cx={x(i)} cy={y(v)} r="3.5" fill={s.color} className="stroke-[var(--lms-surface)]" strokeWidth="1.5"><title>{`${p.label || p.date}: ${nf.format(v)}${s.unit}`}</title></circle>}
                {i % every === 0 && <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" className="fill-[var(--lms-ink-muted)] tabular-nums">{p.label || p.date.slice(5)}</text>}
              </g>
            )
          })}
        </svg>
      )}
    </div>
  )
}

export interface HBarDatum { id: string; label: string; value: number | null; max: number; display: string; sub?: string }

export function HBarList({ items, activeId, onPick }: { items: HBarDatum[]; activeId?: string; onPick?: (id: string) => void }) {
  return (
    <ul className="space-y-4" aria-label="Điểm trung bình theo khóa học">
      {items.map((it, i) => {
        const w = it.value === null ? 0 : Math.min(100, Math.max(0, (it.value / it.max) * 100))
        const color = CHART_PALETTE[i % CHART_PALETTE.length]
        const inner = (
          <>
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-sm font-medium text-[var(--lms-ink)]" title={it.label}>{it.label}</span>
              <span className="shrink-0 text-sm font-bold tabular-nums text-[var(--lms-ink)]">{it.display}</span>
            </span>
            <span className="mt-1.5 block h-2.5 w-full overflow-hidden rounded-full bg-[var(--lms-border)]" aria-hidden="true">
              <span className="block h-full rounded-full transition-[width] duration-500" style={{ width: `${w}%`, background: color }} />
            </span>
            {it.sub && <span className="mt-1 block text-[12px] tabular-nums text-[var(--lms-ink-muted)]">{it.sub}</span>}
          </>
        )
        return (
          <li key={it.id}>
            {onPick ? (
              <button type="button" onClick={() => onPick(it.id)} aria-pressed={activeId === it.id}
                className={`block w-full rounded-xl p-2 text-left transition-colors hover:bg-[var(--lms-surface-subtle)] ${activeId === it.id ? 'bg-[#0A54C2]/8 ring-1 ring-[#0A54C2]/40' : ''}`}>{inner}</button>
            ) : <div className="p-2">{inner}</div>}
          </li>
        )
      })}
    </ul>
  )
}
