'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useRole } from '@/context/RoleContext'
import DuotoneIcon from '@/components/ui/DuotoneIcon'
import { getAcademicRoleMeta, getPortalMeta, PROFILE_PAGE_TITLE } from '@/lib/constants'

interface QuickItem {
  label: string
  href: string
  icon?: string
  group: string
}

function normalize(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
}

export default function PortalCommandBar() {
  const pathname = usePathname() || ''
  const router = useRouter()
  const { role } = useRole()
  const portal = getPortalMeta(getAcademicRoleMeta(role).key)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  // Chỉ các route hợp lệ của đúng Portal hiện tại.
  const items = useMemo<QuickItem[]>(() => {
    const seen = new Set<string>()
    const list: QuickItem[] = []
    for (const section of portal.sections) {
      for (const item of section.items) {
        if (!item.href || seen.has(item.href)) continue
        seen.add(item.href)
        list.push({ label: item.label, href: item.href, icon: item.icon, group: section.title })
      }
    }
    list.push({ ...PROFILE_PAGE_TITLE, icon: 'manage_accounts', group: 'Tài khoản' })
    return list
  }, [portal])

  const currentTitle = useMemo(() => {
    let best: QuickItem | null = null
    for (const item of items) {
      const match = item.href === '/dashboard' ? pathname === '/dashboard' : pathname === item.href || pathname.startsWith(`${item.href}/`)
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
    const q = normalize(query.trim())
    if (!q) return items
    return items.filter((item) => normalize(`${item.label} ${item.group}`).includes(q))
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
    if (open) window.setTimeout(() => inputRef.current?.focus(), 0)
  }, [open])

  const go = (href: string) => {
    close()
    router.push(href)
  }

  return (
    <>
      <nav aria-label="Đường dẫn" className="hidden lg:flex items-center gap-1.5 text-[13px] min-w-0 shrink-0">
        <span className="font-semibold" style={{ color: portal.accent }}>{portal.name}</span>
        <span className="text-[#8392A5]" aria-hidden="true">›</span>
        <span className="truncate max-w-[200px] font-medium text-[#182033] dark:text-slate-100" aria-current="page">{currentTitle}</span>
      </nav>

      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Mở điều hướng nhanh (Ctrl+K)"
        className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 h-9 rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#F4F7FB] dark:bg-[#172130] px-2.5 text-[12.5px] font-medium text-[#64748B] dark:text-slate-300 hover:border-[#0A54C2]/40 active:scale-[0.98] transition-[color,background-color,border-color,transform] duration-150 motion-reduce:transition-none"
      >
        <DuotoneIcon name="bolt" size={16} />
        <span className="hidden xl:inline whitespace-nowrap">Đi nhanh</span>
        <kbd className="hidden md:inline whitespace-nowrap shrink-0 rounded border border-[#DCE6F2] dark:border-white/15 bg-white dark:bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-[#64748B] dark:text-slate-300">Ctrl K</kbd>
      </button>

      {open && (
        <div className="fixed inset-0 z-[80] flex items-start justify-center bg-slate-950/45 px-4 pt-[12vh]" onMouseDown={close}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Điều hướng nhanh ${portal.name}`}
            onMouseDown={(event) => event.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#131C2B] shadow-[0_24px_64px_rgba(15,23,42,0.28)]"
          >
            <div className="flex items-center gap-2 border-b border-[#EBF0F4] dark:border-white/10 px-4">
              <DuotoneIcon name="search" size={18} className="text-[#8392A5]" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => { setQuery(event.target.value); setCursor(0) }}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowDown') { event.preventDefault(); setCursor((c) => Math.min(c + 1, results.length - 1)) }
                  else if (event.key === 'ArrowUp') { event.preventDefault(); setCursor((c) => Math.max(c - 1, 0)) }
                  else if (event.key === 'Enter' && results[cursor]) { event.preventDefault(); go(results[cursor].href) }
                }}
                aria-label="Tìm trang trong cổng"
                placeholder={`Đi tới trang trong ${portal.name}...`}
                className="h-12 w-full bg-transparent text-sm text-[#182033] dark:text-white placeholder:text-[#8392A5] focus:outline-none"
              />
            </div>
            <ul role="listbox" className="max-h-[50vh] overflow-y-auto py-1.5">
              {results.length === 0 && <li className="px-4 py-6 text-center text-sm text-[#64748B]">Không có trang phù hợp.</li>}
              {results.map((item, index) => (
                <li key={item.href} role="option" aria-selected={index === cursor}>
                  <button
                    type="button"
                    onClick={() => go(item.href)}
                    onMouseEnter={() => setCursor(index)}
                    className={`flex w-full items-center gap-3 px-4 py-2.5 text-left ${index === cursor ? 'bg-[#EAF2FF] dark:bg-white/[0.07]' : ''}`}
                  >
                    <DuotoneIcon name={item.icon || 'arrow_forward'} size={19} className="text-[#64748B] dark:text-slate-400" />
                    <span className="flex-1 text-[13.5px] font-medium text-[#182033] dark:text-slate-100">{item.label}</span>
                    <span className="text-[11px] text-[#8392A5]">{item.group}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  )
}
