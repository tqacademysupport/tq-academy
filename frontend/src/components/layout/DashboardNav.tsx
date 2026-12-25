'use client'

import DuotoneIcon from '@/components/ui/DuotoneIcon'
import { isLearningNotice } from '@/lib/legacyPayments'
import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { ROUTES, getAcademicRoleMeta } from '@/lib/constants'
import PortalCommandBar from '@/components/layout/PortalCommandBar'
import { usePathname, useRouter } from 'next/navigation'
import { useRole } from '@/context/RoleContext'
import { useTheme } from '@/context/ThemeContext'
import {
  fetchNotifications as fetchCachedNotifications,
  invalidateClientCache,
} from '@/lib/clientCache'

export default function DashboardNav({ onMenuClick, menuOpen }: { onMenuClick?: () => void; menuOpen?: boolean }) {
  const pathname = usePathname()
  const router = useRouter()
  const { role, user, logout } = useRole()
  const { theme, toggleTheme } = useTheme()
  const roleMeta = getAcademicRoleMeta(role)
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

  const loadNotifications = async () => {
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch('/api/my/notifications?limit=10', {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        cache: 'no-store',
      })
      if (!res.ok) {
        if (!token) return
        const adminData = await fetchCachedNotifications({ token })
        if (!adminData) return
        const fallback = adminData
          .filter(isLearningNotice)
          .slice(0, 10)
          .map((a: any) => ({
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
        setNotifications(fallback)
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
      setNotifications(formatted.slice(0, 10))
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
    try {
      const res = await fetch(`/api/my/notifications/${encodeURIComponent(notificationId)}/read`, {
        method: 'POST',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      })
      if (res.ok) {
        const data = await res.json().catch(() => ({}))
        setNotifications((prev) => prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n)))
        if (typeof data?.unreadCount === 'number') setUnreadCount(data.unreadCount)
        invalidateClientCache('/api/notifications')
      }
    } catch {}
  }

  const markAllRead = async () => {
    const token = localStorage.getItem('tq_token')
    try {
      const res = await fetch('/api/my/notifications/read-all', {
        method: 'POST',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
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
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setShowProfileMenu(false)
    }
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowNotifs(false)
        setShowProfileMenu(false)
      }
    }
    document.addEventListener('mousedown', handler)
    window.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', handler)
      window.removeEventListener('keydown', onEsc)
    }
  }, [])

  const handleLogout = () => {
    invalidateClientCache()
    localStorage.removeItem('tq_user')
    logout()
  }

  return (
    <header className="sticky top-0 z-40 flex h-16 w-full shrink-0 items-center justify-between gap-2 border-b border-[#E4EAF2] dark:border-white/10 bg-white/95 dark:bg-[#0F1725]/95 backdrop-blur-md px-3.5 sm:px-5 lg:px-7">
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
        {pathname !== '/dashboard' && (
          <button
            type="button"
            aria-label="Quay lại"
            onClick={() => router.back()}
            className="md:hidden grid size-9 shrink-0 place-items-center rounded-xl text-[#475569] dark:text-slate-300 hover:bg-[#F1F5FA] dark:hover:bg-white/[0.06] transition-colors"
          >
            <DuotoneIcon name="arrow_back" size={19} />
          </button>
        )}
        <button
          type="button"
          aria-label="Mở thanh điều hướng"
          aria-controls="dashboard-navigation"
          aria-expanded={menuOpen}
          onClick={onMenuClick}
          className="md:hidden grid size-9 shrink-0 place-items-center rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#F7F9FC] dark:bg-[#172130] text-[#182033] dark:text-slate-200 hover:border-[#0A54C2]/40 transition-colors"
        >
          <DuotoneIcon name="menu" size={19} />
        </button>

        <PortalCommandBar />
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          aria-label={theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}
          className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#172130] text-[#5F6B7E] dark:text-slate-300 hover:border-[#0A54C2]/40 hover:text-[#0A54C2] dark:hover:text-[#8EC5FF] active:scale-95 transition-[color,background-color,border-color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A54C2]"
        >
          <DuotoneIcon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} size={18} />
        </button>

        <div className="relative shrink-0" ref={notifRef}>
          <button
            type="button"
            aria-label="Thông báo"
            aria-expanded={showNotifs}
            onClick={() => {
              if (typeof window !== 'undefined' && window.innerWidth < 640) {
                router.push('/dashboard/notifications')
                return
              }
              if (!showNotifs) loadNotifications()
              setShowNotifs(!showNotifs)
            }}
            className="relative flex size-9 shrink-0 items-center justify-center rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#172130] text-[#5F6B7E] dark:text-slate-300 hover:border-[#0A54C2]/40 hover:text-[#0A54C2] dark:hover:text-[#8EC5FF] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A54C2]"
          >
            <DuotoneIcon name="notifications" size={18} />
            {unreadCount > 0 && (
              <span
                aria-label={`${unreadCount} thông báo chưa đọc`}
                className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F05A28] text-white text-[10px] font-bold flex items-center justify-center tabular-nums"
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {showNotifs && (
            <div className="fixed left-4 right-4 top-[72px] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 bg-white dark:bg-[#111A27] border border-[#E4EAF2] dark:border-white/10 rounded-2xl shadow-[0_20px_60px_rgba(15,23,42,0.22)] overflow-hidden z-50">
              <div className="px-4 py-3.5 border-b border-[#EBF0F4] dark:border-white/10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-[#182033] dark:text-white">Thông báo</h3>
                  <span className="text-[10.5px] font-bold bg-[#EAF2FF] text-[#086FB5] dark:bg-[#132A47] dark:text-[#8EC5FF] px-2 py-0.5 rounded-full tabular-nums">
                    {unreadCount} chưa đọc
                  </span>
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void markAllRead()}
                    className="text-[11px] font-semibold text-[#0A54C2] dark:text-[#8EC5FF] hover:underline"
                  >
                    Đọc tất cả
                  </button>
                )}
              </div>
              <div className="max-h-80 overflow-y-auto custom-scrollbar">
                {notifications.length === 0 ? (
                  <div className="px-5 py-8 text-center text-[#5F6B7E] dark:text-slate-400 text-xs">
                    Không có thông báo học vụ mới.
                  </div>
                ) : (
                  notifications.map((n: any, i: number) => {
                    const isAdminPromo = n.type === 'ADMIN' || n.type === 'ADMIN_PROMO'
                    const isAdminInfo = n.type === 'ADMIN_INFO'
                    const isAdminWarn = n.type === 'ADMIN_WARN'
                    const isAdminSuccess = n.type === 'ADMIN_SUCCESS'
                    const isAdmin = isAdminPromo || isAdminInfo || isAdminWarn || isAdminSuccess

                    let icon = 'notifications'
                    let color = 'text-[#5F6B7E] dark:text-slate-400'
                    let bg = 'bg-[#F1F5FA] dark:bg-white/[0.06]'
                    let sideColor = 'bg-[#F05A28]'

                    if (isAdminPromo) {
                      icon = 'campaign'
                      color = 'text-[#C2410C] dark:text-[#FF9C73]'
                      bg = 'bg-[#FFF0E7] dark:bg-[#F05A28]/15'
                      sideColor = 'bg-[#F05A28]'
                    } else if (isAdminInfo) {
                      icon = 'info'
                      color = 'text-[#086FB5] dark:text-[#8EC5FF]'
                      bg = 'bg-[#EAF2FF] dark:bg-[#086FB5]/20'
                      sideColor = 'bg-[#086FB5]'
                    } else if (isAdminWarn) {
                      icon = 'warning'
                      color = 'text-amber-700 dark:text-amber-300'
                      bg = 'bg-amber-50 dark:bg-amber-500/15'
                      sideColor = 'bg-amber-500'
                    } else if (isAdminSuccess) {
                      icon = 'check_circle'
                      color = 'text-[#0E7A5F] dark:text-[#6EE7B7]'
                      bg = 'bg-[#E9F7F3] dark:bg-[#0E7A5F]/20'
                      sideColor = 'bg-[#0E7A5F]'
                    }

                    return (
                      <div
                        key={n.id || i}
                        onClick={() => {
                          if (!n.isRead && n.id) void markNotificationRead(n.id)
                          setShowNotifs(false)
                          router.push('/dashboard/notifications')
                        }}
                        className={`px-4 py-3 hover:bg-[#F7F9FC] dark:hover:bg-white/[0.04] transition-colors cursor-pointer flex items-start gap-3 border-b border-[#EBF0F4] dark:border-white/10 last:border-0 relative ${
                          !n.isRead ? 'bg-[#EAF2FF]/45 dark:bg-[#086FB5]/10' : ''
                        }`}
                      >
                        {isAdmin && <span className={`absolute left-0 top-0 bottom-0 w-1 ${sideColor}`} />}
                        <div className={`size-8 rounded-lg ${bg} flex items-center justify-center shrink-0`}>
                          <DuotoneIcon name={icon} size={17} className={color} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold truncate text-[#182033] dark:text-slate-100">{n.desc}</p>
                          {isAdmin && n.content && (
                            <p className="text-[11.5px] text-[#5F6B7E] dark:text-slate-400 mt-0.5 line-clamp-2">{n.content}</p>
                          )}
                          <p className="text-[10.5px] text-[#7A899D] dark:text-slate-500 mt-1 tabular-nums">{n.time}</p>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
              <div className="px-4 py-2.5 border-t border-[#EBF0F4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/[0.02]">
                <Link
                  href="/dashboard/notifications"
                  onClick={() => setShowNotifs(false)}
                  className="block w-full text-center text-xs font-semibold text-[#0A54C2] dark:text-[#8EC5FF] hover:underline"
                >
                  Xem tất cả thông báo
                </Link>
              </div>
            </div>
          )}
        </div>

        <div className="relative shrink-0" ref={profileRef}>
          <button
            type="button"
            aria-label="Tùy chọn tài khoản"
            aria-expanded={showProfileMenu}
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#172130] px-1.5 xl:pr-2.5 hover:border-[#0A54C2]/40 active:scale-[0.98] transition-[background-color,border-color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A54C2]"
          >
            <span
              className="grid size-6.5 place-items-center rounded-lg bg-[#EAF2FF] dark:bg-[#132A47] text-[11px] font-bold text-[#086FB5] dark:text-[#8EC5FF]"
              aria-hidden="true"
            >
              {initials}
            </span>
            <span className="hidden xl:inline max-w-[130px] truncate text-[12.5px] font-semibold text-[#182033] dark:text-slate-100">
              {user?.name || 'Tài khoản'}
            </span>
            <DuotoneIcon
              name="expand_more"
              size={15}
              className={`hidden xl:inline text-[#64748B] transition-transform duration-150 ${showProfileMenu ? 'rotate-180' : ''}`}
            />
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 top-full mt-2 w-64 origin-top-right rounded-2xl bg-white dark:bg-[#111A27] shadow-[0_16px_48px_rgba(15,23,42,0.18)] overflow-hidden z-50 border border-[#E4EAF2] dark:border-white/10">
              <div className="px-4 py-3.5 border-b border-[#EBF0F4] dark:border-white/10">
                <p className="text-sm font-semibold text-[#182033] dark:text-white truncate">
                  {user?.name || 'Thành viên TQ Academy'}
                </p>
                {user?.email && (
                  <p className="text-xs text-[#5F6B7E] dark:text-slate-400 truncate mt-0.5">{user.email}</p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center rounded-md bg-[#EAF2FF] dark:bg-[#132A47] px-2 py-0.5 text-[11px] font-semibold text-[#086FB5] dark:text-[#8EC5FF]">
                    {roleMeta.label}
                  </span>
                  {user?.studentCode && (
                    <span className="inline-flex items-center rounded-md border border-[#DCE6F2] dark:border-white/10 bg-[#F4F7FB] dark:bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] font-bold text-[#182033] dark:text-slate-200 tabular-nums">
                      Mã HV: {user.studentCode}
                    </span>
                  )}
                </div>
              </div>
              <div className="py-1.5">
                <Link
                  href={ROUTES.profile}
                  onClick={() => setShowProfileMenu(false)}
                  className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#F5F8FB] dark:hover:bg-white/[0.05] transition-colors"
                >
                  <DuotoneIcon name="account_circle" size={18} className="text-[#5F6B7E] dark:text-slate-400" />
                  <span className="text-[13px] font-medium text-[#182033] dark:text-slate-100">Hồ sơ cá nhân</span>
                </Link>
                {role === 'INSTRUCTOR' ? (
                  <>
                    <Link
                      href={ROUTES.instructor_schedule}
                      onClick={() => setShowProfileMenu(false)}
                      className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#F5F8FB] dark:hover:bg-white/[0.05] transition-colors"
                    >
                      <DuotoneIcon name="event_available" size={18} className="text-[#5F6B7E] dark:text-slate-400" />
                      <span className="text-[13px] font-medium text-[#182033] dark:text-slate-100">Lịch dạy của tôi</span>
                    </Link>
                    <Link
                      href={ROUTES.admin_schedules}
                      onClick={() => setShowProfileMenu(false)}
                      className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#F5F8FB] dark:hover:bg-white/[0.05] transition-colors"
                    >
                      <DuotoneIcon name="calendar_view_week" size={18} className="text-[#5F6B7E] dark:text-slate-400" />
                      <span className="text-[13px] font-medium text-[#182033] dark:text-slate-100">Quản lý Ca học</span>
                    </Link>
                  </>
                ) : role === 'ADMIN' ? (
                  <>
                    <Link
                      href={ROUTES.admin_courses}
                      onClick={() => setShowProfileMenu(false)}
                      className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#F5F8FB] dark:hover:bg-white/[0.05] transition-colors"
                    >
                      <DuotoneIcon name="play_lesson" size={18} className="text-[#5F6B7E] dark:text-slate-400" />
                      <span className="text-[13px] font-medium text-[#182033] dark:text-slate-100">Quản lý khóa học</span>
                    </Link>
                    <Link
                      href={ROUTES.admin_schedules}
                      onClick={() => setShowProfileMenu(false)}
                      className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#F5F8FB] dark:hover:bg-white/[0.05] transition-colors"
                    >
                      <DuotoneIcon name="calendar_view_week" size={18} className="text-[#5F6B7E] dark:text-slate-400" />
                      <span className="text-[13px] font-medium text-[#182033] dark:text-slate-100">Quản lý Ca học</span>
                    </Link>
                  </>
                ) : (
                  <>
                    <Link
                      href={ROUTES.my_courses}
                      onClick={() => setShowProfileMenu(false)}
                      className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#F5F8FB] dark:hover:bg-white/[0.05] transition-colors"
                    >
                      <DuotoneIcon name="local_library" size={18} className="text-[#5F6B7E] dark:text-slate-400" />
                      <span className="text-[13px] font-medium text-[#182033] dark:text-slate-100">Lớp học của tôi</span>
                    </Link>
                    <Link
                      href={ROUTES.assignments}
                      onClick={() => setShowProfileMenu(false)}
                      className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#F5F8FB] dark:hover:bg-white/[0.05] transition-colors"
                    >
                      <DuotoneIcon name="assignment" size={18} className="text-[#5F6B7E] dark:text-slate-400" />
                      <span className="text-[13px] font-medium text-[#182033] dark:text-slate-100">Bài tập của tôi</span>
                    </Link>
                  </>
                )}
              </div>
              <div className="py-1.5 border-t border-[#EBF0F4] dark:border-white/10">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50/70 dark:hover:bg-rose-950/30 transition-colors"
                >
                  <DuotoneIcon name="logout" size={18} />
                  <span className="text-[13px] font-semibold">Đăng xuất</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleLogout}
          title="Đăng xuất tài khoản"
          aria-label="Đăng xuất"
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#172130] px-2.5 text-[#5F6B7E] dark:text-slate-200 hover:border-rose-300 dark:hover:border-rose-500/40 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-300 text-xs font-semibold transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A54C2]"
        >
          <DuotoneIcon name="logout" size={17} />
          <span className="hidden xl:inline whitespace-nowrap">Đăng xuất</span>
        </button>
      </div>
    </header>
  )
}
