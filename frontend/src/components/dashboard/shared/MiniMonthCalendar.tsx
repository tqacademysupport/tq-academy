'use client'

import { useMemo, useState } from 'react'
import DuotoneIcon from '@/components/ui/DuotoneIcon'

interface Props {
  /** Danh sách chuỗi ngày học dạng "T2 - T4 - T6" từ lớp thật để tô chấm ngày có lịch dạy/học */
  scheduleDayStrings?: string[]
  accentColor?: string
  title?: string
  /** Tùy chọn chọn thứ trong tuần (0=T2..6=CN) để lọc danh sách lớp ngay tại chỗ */
  selectedWeekday?: number | null
  onSelectWeekday?: (weekday: number | null) => void
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
export const WEEKDAY_FULL_LABELS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật']

export function parseActiveWeekdays(dayStrings: string[]): Set<number> {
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

const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#086FB5] focus-visible:ring-offset-1 dark:focus-visible:ring-offset-[#111A27]'

export default function MiniMonthCalendar({
  scheduleDayStrings = [],
  accentColor = '#0E7A5F',
  title = 'Lịch tháng',
  selectedWeekday = null,
  onSelectWeekday,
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
    const arr: Array<{ day: number | null; dow: number; isToday: boolean; hasClass: boolean }> = []

    for (let i = 0; i < firstDow; i++) arr.push({ day: null, dow: i, isToday: false, hasClass: false })
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(y, m, d)
      const dow = (dt.getDay() + 6) % 7
      const isToday = y === now.getFullYear() && m === now.getMonth() && d === now.getDate()
      arr.push({ day: d, dow, isToday, hasClass: activeWeekdays.has(dow) })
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
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setMonthOffset((v) => v - 1)}
            aria-label="Tháng trước"
            data-calendar-btn="prev"
            className={`grid size-9 min-h-[36px] place-items-center rounded-xl border border-[#E4EAF2] dark:border-white/10 text-[#5F6B7E] dark:text-slate-300 hover:border-[#086FB5]/40 hover:text-[#086FB5] transition-colors ${FOCUS}`}
          >
            <DuotoneIcon name="chevron_right" size={16} className="rotate-180" />
          </button>
          <button
            type="button"
            onClick={() => {
              setMonthOffset(0)
              onSelectWeekday?.(null)
            }}
            data-calendar-btn="today"
            className={`inline-flex h-9 min-h-[36px] items-center rounded-xl border border-[#E4EAF2] dark:border-white/10 px-2.5 text-xs font-semibold text-[#5F6B7E] dark:text-slate-300 hover:border-[#086FB5]/40 hover:text-[#086FB5] transition-colors ${FOCUS}`}
          >
            Hôm nay
          </button>
          <button
            type="button"
            onClick={() => setMonthOffset((v) => v + 1)}
            aria-label="Tháng sau"
            data-calendar-btn="next"
            className={`grid size-9 min-h-[36px] place-items-center rounded-xl border border-[#E4EAF2] dark:border-white/10 text-[#5F6B7E] dark:text-slate-300 hover:border-[#086FB5]/40 hover:text-[#086FB5] transition-colors ${FOCUS}`}
          >
            <DuotoneIcon name="chevron_right" size={16} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((w, idx) => {
          const isSelectedCol = selectedWeekday === idx
          return (
            <div
              key={w}
              className={`py-1 text-[10.5px] font-bold ${
                isSelectedCol ? 'text-[#0E7A5F] dark:text-[#6EE7B7]' : 'text-[#7A899D] dark:text-slate-500'
              }`}
            >
              {w}
            </div>
          )
        })}
        {cells.map((cell, idx) => {
          if (cell.day === null) {
            return <div key={`${year}-${month}-${idx}`} className="h-9" />
          }
          const isSelected = selectedWeekday !== null && cell.dow === selectedWeekday
          const commonCls = `relative flex h-9 flex-col items-center justify-center rounded-lg text-xs tabular-nums transition-colors ${FOCUS} ${
            cell.isToday
              ? 'font-bold text-white shadow-sm'
              : isSelected
              ? 'border border-[#0E7A5F] bg-[#E9F7F3] font-bold text-[#0E7A5F] dark:border-[#6EE7B7]/60 dark:bg-[#0E2F27] dark:text-[#6EE7B7]'
              : 'font-medium text-[#182033] dark:text-slate-200 hover:bg-[#F1F5FA] dark:hover:bg-white/[0.06]'
          }`

          if (onSelectWeekday) {
            return (
              <button
                key={`${year}-${month}-${idx}`}
                type="button"
                aria-pressed={isSelected}
                aria-label={`${WEEKDAY_FULL_LABELS[cell.dow]}, ngày ${cell.day}${cell.hasClass ? ', có lịch lớp' : ''}`}
                onClick={() => onSelectWeekday(selectedWeekday === cell.dow ? null : cell.dow)}
                className={commonCls}
                style={cell.isToday ? { backgroundColor: accentColor } : undefined}
              >
                <span>{cell.day}</span>
                {cell.hasClass && (
                  <span
                    aria-hidden="true"
                    className="mt-0.5 size-1 rounded-full"
                    style={{ backgroundColor: cell.isToday ? '#ffffff' : accentColor }}
                  />
                )}
              </button>
            )
          }

          return (
            <div
              key={`${year}-${month}-${idx}`}
              className={commonCls}
              style={cell.isToday ? { backgroundColor: accentColor } : undefined}
            >
              <span>{cell.day}</span>
              {cell.hasClass && (
                <span
                  aria-hidden="true"
                  className="mt-0.5 size-1 rounded-full"
                  style={{ backgroundColor: cell.isToday ? '#ffffff' : accentColor }}
                />
              )}
            </div>
          )
        })}
      </div>

      {activeWeekdays.size > 0 && (
        <div className="flex items-center justify-between gap-2 border-t border-[#EDF2F7] dark:border-white/[0.08] pt-2.5 text-[11px] text-[#5F6B7E] dark:text-slate-400">
          <span className="flex items-center gap-1.5 min-w-0">
            <span className="size-2 rounded-full shrink-0" style={{ backgroundColor: accentColor }} aria-hidden="true" />
            <span className="truncate">
              {selectedWeekday !== null
                ? `Đang lọc lớp ngày ${WEEKDAY_FULL_LABELS[selectedWeekday]}`
                : 'Ngày có lịch định kỳ theo lớp đã xếp'}
            </span>
          </span>
          {selectedWeekday !== null && onSelectWeekday && (
            <button
              type="button"
              onClick={() => onSelectWeekday(null)}
              className="shrink-0 font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline"
            >
              Bỏ lọc
            </button>
          )}
        </div>
      )}
    </section>
  )
}
