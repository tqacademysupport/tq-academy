'use client'

import { useMemo, useState } from 'react'
import DuotoneIcon from '@/components/ui/DuotoneIcon'

interface Props {
  /** Danh sách chuỗi ngày học dạng "T2 - T4 - T6" từ lớp thật để tô chấm ngày có lịch dạy/học */
  scheduleDayStrings?: string[]
  accentColor?: string
  title?: string
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

function parseActiveWeekdays(dayStrings: string[]): Set<number> {
  // 0 = Mon .. 6 = Sun
  const active = new Set<number>()
  for (const raw of dayStrings) {
    const s = (raw || '').toLowerCase()
    if (/\bt2\b|thứ\s*2/.test(s)) active.add(0)
    if (/\bt3\b|thứ\s*3/.test(s)) active.add(1)
    if (/\bt4\b|thứ\s*4/.test(s)) active.add(2)
    if (/\bt5\b|thứ\s*5/.test(s)) active.add(3)
    if (/\bt6\b|thứ\s*6/.test(s)) active.add(4)
    if (/\bt7\b|thứ\s*7/.test(s)) active.add(5)
    if (/\bcn\b|chủ\s*nhật/.test(s)) active.add(6)
  }
  return active
}

export default function MiniMonthCalendar({
  scheduleDayStrings = [],
  accentColor = '#0E7A5F',
  title = 'Lịch tháng',
}: Props) {
  const now = useMemo(() => new Date(), [])
  const [monthOffset, setMonthOffset] = useState(0)

  const activeWeekdays = useMemo(() => parseActiveWeekdays(scheduleDayStrings), [scheduleDayStrings])

  const { year, month, label, cells } = useMemo(() => {
    const base = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1)
    const y = base.getFullYear()
    const m = base.getMonth()
    const firstDow = (base.getDay() + 6) % 7 // Mon=0 .. Sun=6
    const daysInMonth = new Date(y, m + 1, 0).getDate()
    const arr: Array<{ day: number | null; isToday: boolean; hasClass: boolean }> = []

    for (let i = 0; i < firstDow; i++) arr.push({ day: null, isToday: false, hasClass: false })
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(y, m, d)
      const dow = (dt.getDay() + 6) % 7
      const isToday = y === now.getFullYear() && m === now.getMonth() && d === now.getDate()
      arr.push({ day: d, isToday, hasClass: activeWeekdays.has(dow) })
    }
    const monthLabel = new Intl.DateTimeFormat('vi-VN', { month: 'long', year: 'numeric' }).format(base)
    return { year: y, month: m, label: monthLabel, cells: arr }
  }, [now, monthOffset, activeWeekdays])

  return (
    <section aria-label={title} className="tq-surface p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#5F6B7E] dark:text-slate-400">
            {title}
          </div>
          <div className="text-sm font-bold capitalize text-[#182033] dark:text-white">{label}</div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMonthOffset((v) => v - 1)}
            aria-label="Tháng trước"
            className="grid size-7.5 place-items-center rounded-lg border border-[#E4EAF2] dark:border-white/10 text-[#5F6B7E] dark:text-slate-300 hover:border-[#0A54C2]/40 hover:text-[#0A54C2]"
          >
            <DuotoneIcon name="chevron_right" size={14} className="rotate-180" />
          </button>
          <button
            type="button"
            onClick={() => setMonthOffset(0)}
            className="h-7.5 rounded-lg border border-[#E4EAF2] dark:border-white/10 px-2 text-[11px] font-semibold text-[#5F6B7E] dark:text-slate-300 hover:border-[#0A54C2]/40 hover:text-[#0A54C2]"
          >
            Hôm nay
          </button>
          <button
            type="button"
            onClick={() => setMonthOffset((v) => v + 1)}
            aria-label="Tháng sau"
            className="grid size-7.5 place-items-center rounded-lg border border-[#E4EAF2] dark:border-white/10 text-[#5F6B7E] dark:text-slate-300 hover:border-[#0A54C2]/40 hover:text-[#0A54C2]"
          >
            <DuotoneIcon name="chevron_right" size={14} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-1 text-[10.5px] font-bold text-[#7A899D] dark:text-slate-500">
            {w}
          </div>
        ))}
        {cells.map((cell, idx) => (
          <div
            key={`${year}-${month}-${idx}`}
            className={`relative flex h-8 flex-col items-center justify-center rounded-lg text-xs tabular-nums ${
              cell.day === null
                ? ''
                : cell.isToday
                ? 'font-bold text-white shadow-xs'
                : 'font-medium text-[#182033] dark:text-slate-200 hover:bg-[#F1F5FA] dark:hover:bg-white/[0.06]'
            }`}
            style={cell.isToday ? { backgroundColor: accentColor } : undefined}
          >
            <span>{cell.day ?? ''}</span>
            {cell.day !== null && cell.hasClass && (
              <span
                aria-hidden="true"
                className="mt-0.5 size-1 rounded-full"
                style={{ backgroundColor: cell.isToday ? '#ffffff' : accentColor }}
              />
            )}
          </div>
        ))}
      </div>

      {activeWeekdays.size > 0 && (
        <div className="flex items-center gap-1.5 border-t border-[#EDF2F7] dark:border-white/[0.08] pt-2.5 text-[11px] text-[#5F6B7E] dark:text-slate-400">
          <span className="size-2 rounded-full shrink-0" style={{ backgroundColor: accentColor }} aria-hidden="true" />
          <span>Ngày có lịch học định kỳ theo lớp đã xếp</span>
        </div>
      )}
    </section>
  )
}
