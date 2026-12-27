'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useRole } from '@/context/RoleContext'
import DuotoneIcon from '@/components/ui/DuotoneIcon'
import { getAcademicRoleMeta, getPortalMeta, PROFILE_PAGE_TITLE, ROUTES } from '@/lib/constants'

interface QuickItem {
  label: string
  href: string
  icon?: string
  group: string
  hint?: string
}

function normalize(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
}

const ADMIN_QUICK_ACTIONS: QuickItem[] = [
  {
    label: 'Xếp lớp cho học viên chờ',
    href: `${ROUTES.admin_schedules}?tab=unassigned`,
    icon: 'bolt',
    group: 'Thao tác nhanh',
    hint: 'Học vụ',
  },
  {
    label: 'Xử lý phản hồi vướng lịch',
    href: `${ROUTES.admin_schedules}?tab=conflicts`,
    icon: 'event_busy',
    group: 'Thao tác nhanh',
    hint: 'Lịch học',
  },
  {
    label: 'Mở hàng chờ chấm & phúc khảo',
    href: ROUTES.competency,
    icon: 'pending_actions',
    group: 'Thao tác nhanh',
    hint: 'Khảo thí',
  },
  {
    label: 'Xem thời khóa biểu tuần',
    href: `${ROUTES.admin_schedules}?tab=timetable`,
    icon: 'calendar_month',
    group: 'Thao tác nhanh',
    hint: 'Link Meet',
  },
  {
    label: 'Đối soát giao dịch cần kiểm tra',
    href: `${ROUTES.admin_operations}?status=NEEDS_REVIEW`,
    icon: 'monitoring',
    group: 'Thao tác nhanh',
    hint: 'Vận hành',
  },
]

export default function PortalCommandBar() {
  const pathname = usePathname() || ''
  const router = useRouter()
  const { role } = useRole()
  const roleKey = getAcademicRoleMeta(role).key
  const portal = getPortalMeta(roleKey)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)

  const items = useMemo<QuickItem[]>(() => {
    const seen = new Set<string>()
    const list: QuickItem[] = []
    if (roleKey === 'ADMIN') {
      for (const action of ADMIN_QUICK_ACTIONS) {
        list.push(action)
        seen.add(action.href)
      }
    }
    for (const section of portal.sections) {
      for (const item of section.items) {
        if (!item.href || seen.has(item.href)) continue
        seen.add(item.href)
        list.push({ label: item.label, href: item.href, icon: item.icon, group: section.title })
      }
    }
    list.push({ ...PROFILE_PAGE_TITLE, icon: 'manage_accounts', group: 'Tài khoản' })
    return list
  }, [portal, roleKey])

  const currentTitle = useMemo(() => {
    let best: QuickItem | null = null
    for (const item of items) {
      if (item.href.includes('?')) continue
      const match =
        item.href === '/dashboard'
          ? pathname === '/dashboard'
          : pathname === item.href || pathname.startsWith(`${item.href}/`)
      if (match && (!best || item.href.length > best.href.length)) best = item
    }
    if (best?.label) return best.label
    if (pathname.startsWith('/dashboard/instructor/lesson-builder')) return 'Trình soạn bài giảng'
    if (pathname.startsWith('/dashboard/instructor/cockpit')) return 'Buồng lái giảng dạy'
    if (pathname.startsWith('/dashboard/learn/')) return 'Phòng học bài giảng'
    if (pathname.startsWith('/dashboard/courses/')) return 'Chi tiết khóa học'
    if (pathname.startsWith('/dashboard/admin/schedules/')) return 'Chi tiết lớp học phần'
    return 'Trang hiện tại'
  }, [items, pathname])

  const results = useMemo(() => {
    const trimmed = query.trim()
    const q = normalize(trimmed)
    const filtered = !q
      ? items
      : items.filter((item) => normalize(`${item.label} ${item.group} ${item.hint || ''}`).includes(q))
    if (trimmed.length > 0) {
      return [
        ...filtered,
        {
          label: `Tìm khóa học “${trimmed}”`,
          href: `${ROUTES.courses}?q=${encodeURIComponent(trimmed)}`,
          icon: 'search',
          group: 'Tìm danh mục',
        },
      ]
    }
    return filtered
  }, [items, query])

  const close = useCallback(() => {
    setOpen(false)
    setQuery('')
    setCursor(0)
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen((value) => !value)
      } else if (event.key === 'Escape') {
        close()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close])

  useEffect(() => {
    if (!open) return
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0)
    return () => {
      window.clearTimeout(timer)
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [open])

  const go = (href: string) => {
    close()
    router.push(href)
  }

  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <nav aria-label="Đường dẫn" className="hidden lg:flex items-center gap-1.5 text-[13px] min-w-0 shrink-0">
        <span className="font-semibold whitespace-nowrap" style={{ color: portal.accent }}>
          {portal.name}
        </span>
        <span className="text-[#8392A5]" aria-hidden="true">›</span>
        <span
          className="truncate max-w-[190px] font-semibold text-[#182033] dark:text-slate-100"
          aria-current="page"
        >
          {currentTitle}
        </span>
      </nav>

      {/* Unified Command Search Trigger — gọn, không tràn hoặc chồng lấn ở 768px */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Mở tìm kiếm và điều hướng nhanh (Ctrl+K)"
        className="group inline-flex min-w-0 items-center justify-between gap-2 h-9 rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#F4F7FB] dark:bg-[#172130] px-2.5 sm:px-3 text-[12.5px] font-medium text-[#5F6B7E] dark:text-slate-300 hover:border-[#106C3B]/45 hover:bg-white dark:hover:bg-[#1B283B] active:scale-[0.98] transition-[color,background-color,border-color,transform] duration-150 motion-reduce:transition-none sm:w-full sm:max-w-[260px] xl:max-w-[320px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#106C3B]"
      >
        <span className="flex min-w-0 items-center gap-2">
          <DuotoneIcon name="search" size={16} className="text-[#74859A] group-hover:text-[#106C3B] dark:text-slate-400" />
          <span className="hidden sm:inline truncate">
            {roleKey === 'ADMIN' ? 'Tìm trang, thao tác quản trị...' : 'Tìm trang, khóa học...'}
          </span>
        </span>
        <kbd className="hidden sm:inline-flex whitespace-nowrap shrink-0 rounded-md border border-[#DCE4DF] dark:border-white/15 bg-white dark:bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-[#64748B] dark:text-slate-300">
          ⌘K / Ctrl K
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[80] flex items-start justify-center bg-slate-950/50 backdrop-blur-[1px] px-4 pt-[11vh]"
          onMouseDown={close}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={`Điều hướng nhanh ${portal.name}`}
            onMouseDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key !== 'Tab') return
              const controls = dialogRef.current?.querySelectorAll<HTMLElement>(
                'input:not([disabled]), button:not([disabled]), a[href], [tabindex="0"]'
              )
              if (!controls?.length) return
              const first = controls[0]
              const last = controls[controls.length - 1]
              if (event.shiftKey && document.activeElement === first) {
                event.preventDefault()
                last.focus()
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault()
                first.focus()
              }
            }}
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#E4EAF2] dark:border-white/12 bg-white dark:bg-[#111A27] shadow-[0_24px_64px_rgba(15,23,42,0.32)]"
          >
            <div className="flex items-center gap-2.5 border-b border-[#EBF0F4] dark:border-white/10 px-4">
              <DuotoneIcon name="search" size={18} className="text-[#106C3B] dark:text-[#83D6A4]" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setCursor(0)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowDown') {
                    event.preventDefault()
                    setCursor((c) => Math.min(c + 1, Math.max(0, results.length - 1)))
                  } else if (event.key === 'ArrowUp') {
                    event.preventDefault()
                    setCursor((c) => Math.max(c - 1, 0))
                  } else if (event.key === 'Enter' && results[cursor]) {
                    event.preventDefault()
                    go(results[cursor].href)
                  }
                }}
                aria-label="Tìm trang hoặc thao tác nhanh"
                placeholder={`Đi tới trang hoặc thao tác trong ${portal.name}...`}
                className="h-12 w-full bg-transparent text-sm text-[#182033] dark:text-white placeholder:text-[#8392A5] focus:outline-none"
              />
              <button
                type="button"
                onClick={close}
                aria-label="Đóng bảng tìm kiếm"
                className="rounded-lg border border-[#E4EAF2] dark:border-white/10 px-2 py-0.5 text-[11px] font-semibold text-[#64748B] dark:text-slate-400 hover:text-[#182033] dark:hover:text-white"
              >
                Esc
              </button>
            </div>
            <ul role="listbox" className="max-h-[54vh] overflow-y-auto py-2">
              {results.length === 0 && (
                <li className="px-4 py-8 text-center text-sm text-[#5F6B7E] dark:text-slate-400">
                  Không có trang hoặc thao tác phù hợp.
                </li>
              )}
              {results.map((item, index) => (
                <li key={`${item.group}-${item.href}`} role="option" aria-selected={index === cursor}>
                  <button
                    type="button"
                    onClick={() => go(item.href)}
                    onMouseEnter={() => setCursor(index)}
                    className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                      index === cursor ? 'bg-[#EAF4EE] dark:bg-[#153B2C]' : ''
                    }`}
                  >
                    <span
                      className={`grid size-8 shrink-0 place-items-center rounded-lg ${
                        item.group === 'Thao tác nhanh'
                          ? 'bg-[#FFF0E7] text-[#C2410C] dark:bg-[#F05A28]/20 dark:text-[#FF9C73]'
                          : 'bg-[#F1F5FA] text-[#106C3B] dark:bg-white/[0.06] dark:text-[#83D6A4]'
                      }`}
                    >
                      <DuotoneIcon name={item.icon || 'arrow_forward'} size={17} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-semibold text-[#182033] dark:text-slate-100">
                        {item.label}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full border border-[#E4EAF2] dark:border-white/10 bg-white/80 dark:bg-white/[0.04] px-2 py-0.5 text-[10.5px] font-semibold text-[#5F6B7E] dark:text-slate-400">
                      {item.group}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between border-t border-[#EBF0F4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/[0.02] px-4 py-2 text-[11px] text-[#5F6B7E] dark:text-slate-400">
              <span>Dùng ↑ ↓ để chọn · Enter để mở</span>
              <span>{portal.name}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
