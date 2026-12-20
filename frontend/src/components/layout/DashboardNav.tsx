'use client'

import { isLearningNotice } from '@/lib/legacyPayments'
import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ROUTES, getAcademicRoleMeta } from '@/lib/constants'
import { useRole } from '@/context/RoleContext'
import { useTheme } from '@/context/ThemeContext'
import {
  fetchNotifications as fetchCachedNotifications,
  invalidateClientCache,
} from '@/lib/clientCache'

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Tổng quan',
  '/dashboard/my-courses': 'Khóa học của tôi',
  '/dashboard/courses': 'Khám phá khóa học',
  '/dashboard/schedule': 'Lịch học',
  '/dashboard/assignments': 'Bài tập',
  '/dashboard/exams': 'Thi thử & Kiểm tra',
  '/dashboard/grades': 'Điểm số',
  '/dashboard/questions': 'Hỏi đáp học tập',
  '/dashboard/recordings': 'Video buổi học',
  '/dashboard/documents': 'Kho tài liệu',
  '/dashboard/attendance': 'Xin vắng mặt',
  '/dashboard/notifications': 'Thông báo',
  '/dashboard/orders': 'Đơn hàng',
  '/dashboard/affiliate': 'Giới thiệu bạn bè',
  '/dashboard/profile': 'Hồ sơ cá nhân',
  '/dashboard/instructor/schedule': 'Lịch dạy',
  '/dashboard/instructor/grading': 'Chấm bài & Sổ điểm',
  '/dashboard/instructor/exams': 'Đề thi & Câu hỏi',
  '/dashboard/admin/courses': 'Quản lý khóa học',
  '/dashboard/admin/schedules': 'Lịch học & Lớp học phần',
  '/dashboard/admin/operations': 'Doanh thu & Vận hành',
  '/dashboard/admin/referrals': 'Hoa hồng giới thiệu',
  '/dashboard/admin/users': 'Thành viên',
  '/dashboard/admin/vouchers': 'Mã giảm giá',
  '/dashboard/admin/blog': 'Bài viết',
  '/dashboard/admin/supports': 'Hỗ trợ & Email',
  '/dashboard/admin/live-chat': 'Live Chat',
  '/dashboard/admin/settings': 'Cài đặt hệ thống',
}

export default function DashboardNav({
  onMenuClick,
  menuOpen,
}: {
  onMenuClick?: () => void
  menuOpen?: boolean
}) {
  const pathname = usePathname()
  const router = useRouter()
  const { role, user, logout } = useRole()
  const { theme, toggleTheme } = useTheme()
  const roleMeta = getAcademicRoleMeta(role)

  const [searchText, setSearchText] = useState('')
  const [showNotifs, setShowNotifs] = useState(false)
  const [showProfileMenu, setShowProfileMenu] = useState(false)
  const [notifications, setNotifications] = useState<any[]>([])
  const [unreadCount, setUnreadCount] = useState(0)

  const notifRef = useRef<HTMLDivElement>(null)
  const profileRef = useRef<HTMLDivElement>(null)

  const initials = (user?.name || user?.email || 'TQ')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()

  const pageTitle =
    ROUTE_TITLES[pathname] ||
    (pathname.startsWith('/dashboard/learn/')
      ? 'Phòng học trực tuyến'
      : pathname.startsWith('/dashboard/blog/')
        ? 'Chi tiết bài viết'
        : 'Cổng đào tạo')

  const loadNotifications = async () => {
    try {
      const token = localStorage.getItem('tq_token')
      if (!token) return
      const res = await fetch('/api/my/notifications?limit=10', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      if (!res.ok) {
        const adminData = await fetchCachedNotifications({ token })
        if (!Array.isArray(adminData)) return
        const fallback = adminData
          .filter(isLearningNotice)
          .map((a: any) => ({
            ...a,
            desc: a.title,
            type: a.type || 'ADMIN_PROMO',
            isRead: Boolean(a.isRead),
            dateObj: new Date(a.createdAt),
            time: new Intl.DateTimeFormat('vi-VN', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            }).format(new Date(a.createdAt)),
          }))
          .sort((a: any, b: any) => b.dateObj.getTime() - a.dateObj.getTime())
        setNotifications(fallback.slice(0, 8))
        return
      }

      const payload = await res.json()
      const rawItems = Array.isArray(payload?.items) ? payload.items : []
      const formatted = rawItems.filter(isLearningNotice).map((a: any) => ({
        ...a,
        desc: a.title,
        type: a.type || 'ADMIN_PROMO',
        isRead: Boolean(a.isRead),
        time: new Intl.DateTimeFormat('vi-VN', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date(a.createdAt)),
      }))
      setNotifications(formatted.slice(0, 8))
      setUnreadCount(
        typeof payload?.unreadCount === 'number'
          ? payload.unreadCount
          : formatted.filter((n: any) => !n.isRead).length
      )
    } catch (err) {
      console.error(err)
    }
  }

  const markNotificationRead = async (notificationId: string) => {
    const token = localStorage.getItem('tq_token')
    if (!token) return
    try {
      const res = await fetch(`/api/my/notifications/${encodeURIComponent(notificationId)}/read`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) {
        const data = await res.json().catch(() => ({}))
        setNotifications((prev) =>
          prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n))
        )
        if (typeof data?.unreadCount === 'number') setUnreadCount(data.unreadCount)
        else setUnreadCount((prev) => Math.max(0, prev - 1))
        invalidateClientCache('/api/notifications')
      }
    } catch {}
  }

  const markAllRead = async () => {
    const token = localStorage.getItem('tq_token')
    if (!token) return
    try {
      const res = await fetch('/api/my/notifications/read-all', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })))
        setUnreadCount(0)
        invalidateClientCache('/api/notifications')
      }
    } catch {}
  }

  useEffect(() => {
    if (user?.id) void loadNotifications()
  }, [user?.id])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setShowNotifs(false)
      if (profileRef.current && !profileRef.current.contains(e.target as Node))
        setShowProfileMenu(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    const target = roleMeta.key === 'ADMIN' ? ROUTES.admin_courses : ROUTES.courses
    const q = searchText.trim()
    router.push(q ? `${target}?q=${encodeURIComponent(q)}` : target)
  }

  return (
    <header className="sticky top-0 z-30 flex h-[60px] w-full shrink-0 items-center justify-between gap-4 border-b border-outline-variant/80 bg-surface/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      {/* Left: Mobile Menu + Breadcrumb */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          aria-label="Mở thanh điều hướng"
          aria-controls="dashboard-navigation"
          aria-expanded={menuOpen}
          onClick={onMenuClick}
          className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-xl border border-outline-variant bg-surface text-on-surface-variant hover:bg-surface-container"
        >
          <span className="material-symbols-outlined text-[20px]">menu</span>
        </button>

        <div className="flex items-center gap-2 min-w-0 text-[13.5px]">
          <Link
            href={ROUTES.dashboard}
            className="hidden sm:inline font-medium text-on-surface-variant hover:text-primary transition-colors"
          >
            TQ Academy
          </Link>
          <span className="hidden sm:inline text-outline-variant">/</span>
          <span className="truncate font-semibold text-on-surface">{pageTitle}</span>
        </div>
      </div>

      {/* Right: Search + Controls */}
      <div className="flex items-center gap-2 sm:gap-2.5">
        <form
          onSubmit={handleSearch}
          className="hidden md:flex items-center gap-2 h-9 w-64 lg:w-72 rounded-xl border border-outline-variant/90 bg-background/90 px-3 text-sm focus-within:border-primary focus-within:bg-surface transition-all"
        >
          <span className="material-symbols-outlined text-[17px] text-on-surface-variant/80">
            search
          </span>
          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Tìm khóa học, tài liệu..."
            className="w-full border-0 bg-transparent p-0 text-[13px] text-on-surface placeholder:text-on-surface-variant/75 focus:outline-none focus:ring-0"
          />
        </form>

        <button
          type="button"
          aria-label={theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-outline-variant/80 bg-surface text-on-surface-variant hover:border-primary/40 hover:bg-surface-container/60 hover:text-on-surface transition-colors"
        >
          <span className="material-symbols-outlined text-[19px]">
            {theme === 'dark' ? 'light_mode' : 'dark_mode'}
          </span>
        </button>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            aria-label="Thông báo"
            aria-expanded={showNotifs}
            onClick={() => {
              if (typeof window !== 'undefined' && window.innerWidth < 640) {
                router.push('/dashboard/notifications')
                return
              }
              if (!showNotifs) void loadNotifications()
              setShowNotifs(!showNotifs)
            }}
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-outline-variant/80 bg-surface text-on-surface-variant hover:border-primary/40 hover:bg-surface-container/60 hover:text-on-surface transition-colors"
          >
            <span className="material-symbols-outlined text-[19px]">notifications</span>
            {unreadCount > 0 && (
              <span
                aria-label={`${unreadCount} thông báo chưa đọc`}
                className="absolute -top-1.5 -right-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#f05a28] px-1 text-[10px] font-bold !text-white tabular-nums ring-2 ring-surface"
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {showNotifs && (
            <div className="absolute right-0 top-full mt-2 w-[340px] overflow-hidden rounded-2xl border border-outline-variant bg-surface shadow-xl z-50">
              <div className="flex items-center justify-between gap-2 border-b border-outline-variant/80 px-4 py-3">
                <div className="flex items-center gap-2">
                  <h3 className="text-[13.5px] font-bold text-on-surface">Thông báo học vụ</h3>
                  <span className="rounded-full bg-primary-container px-2 py-0.5 text-[11px] font-semibold text-on-primary-container tabular-nums">
                    {unreadCount} chưa đọc
                  </span>
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void markAllRead()}
                    className="text-[11.5px] font-semibold text-primary hover:underline"
                  >
                    Đọc tất cả
                  </button>
                )}
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-outline-variant/60">
                {notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center text-xs text-on-surface-variant">
                    Chưa có thông báo mới.
                  </div>
                ) : (
                  notifications.map((n: any, i: number) => (
                    <button
                      key={n.id || i}
                      type="button"
                      onClick={() => {
                        if (!n.isRead && n.id) void markNotificationRead(n.id)
                        setShowNotifs(false)
                        router.push('/dashboard/notifications')
                      }}
                      className={`w-full px-4 py-3 text-left hover:bg-surface-container/60 transition-colors ${!n.isRead ? 'bg-primary-container/30' : ''}`}
                    >
                      <div className="flex items-start gap-2.5">
                        {!n.isRead && (
                          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#086fb5]" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-semibold text-on-surface line-clamp-1">
                            {n.desc}
                          </p>
                          {n.content && (
                            <p className="mt-0.5 text-xs text-on-surface-variant line-clamp-2 leading-relaxed">
                              {n.content}
                            </p>
                          )}
                          <p className="mt-1 text-[11px] text-on-surface-variant/80">{n.time}</p>
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
              <div className="border-t border-outline-variant/80 bg-background/50 px-4 py-2.5 text-center">
                <Link
                  href="/dashboard/notifications"
                  onClick={() => setShowNotifs(false)}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Xem tất cả thông báo
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Account Menu */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            aria-label="Tùy chọn tài khoản"
            aria-expanded={showProfileMenu}
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className="flex h-9 items-center gap-2 rounded-xl border border-outline-variant/80 bg-surface pl-1.5 pr-2.5 text-xs font-semibold text-on-surface hover:border-primary/40 hover:bg-surface-container/60 transition-colors"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#086fb5] text-[11px] font-bold !text-white">
              {initials}
            </span>
            <span className="hidden sm:inline max-w-[148px] truncate">
              {user?.name?.trim() || roleMeta.shortLabel}
            </span>
            <span className="material-symbols-outlined text-[16px] text-on-surface-variant">
              expand_more
            </span>
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 top-full mt-2 w-64 overflow-hidden rounded-2xl border border-outline-variant bg-surface shadow-xl z-50">
              <div className="border-b border-outline-variant/80 px-4 py-3.5">
                <div className="truncate text-sm font-bold text-on-surface">
                  {user?.name || 'Thành viên'}
                </div>
                <div className="truncate text-xs text-on-surface-variant">{user?.email}</div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className={`inline-flex rounded-md border px-2 py-0.5 text-[10.5px] font-semibold ${roleMeta.badgeClass}`}>
                    {roleMeta.label}
                  </span>
                  {user?.studentCode && (
                    <span className="inline-flex rounded-md bg-surface-container px-2 py-0.5 text-[10.5px] font-mono font-semibold text-on-surface-variant">
                      {user.studentCode}
                    </span>
                  )}
                </div>
              </div>

              <div className="p-1.5">
                <Link
                  href={ROUTES.profile}
                  onClick={() => setShowProfileMenu(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-on-surface hover:bg-surface-container transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px] text-on-surface-variant">
                    account_circle
                  </span>
                  Hồ sơ cá nhân
                </Link>
                <Link
                  href={ROUTES.academy}
                  onClick={() => setShowProfileMenu(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-on-surface hover:bg-surface-container transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px] text-on-surface-variant">
                    storefront
                  </span>
                  Trang bán khóa học
                </Link>
              </div>

              <div className="border-t border-outline-variant/80 p-1.5">
                <button
                  type="button"
                  onClick={() => {
                    invalidateClientCache()
                    localStorage.removeItem('tq_user')
                    logout()
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30 transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">logout</span>
                  Đăng xuất
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
