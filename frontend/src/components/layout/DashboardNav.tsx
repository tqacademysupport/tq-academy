'use client'

import { isLearningNotice } from '@/lib/legacyPayments'
import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { ROUTES } from '@/lib/constants'
import PortalCommandBar from '@/components/layout/PortalCommandBar'

import { usePathname, useRouter } from 'next/navigation'

import { useRole } from '@/context/RoleContext'
import { useTheme } from '@/context/ThemeContext'
import { getAcademicRoleMeta } from '@/lib/constants'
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
  const [searchQuery, setSearchQuery] = useState('')
  const notifRef = useRef<HTMLDivElement>(null)
  const profileRef = useRef<HTMLDivElement>(null)
  const initials = (user?.name || user?.email || 'TQ').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()

  const loadNotifications = async () => {
    try {
      const token = localStorage.getItem('tq_token');

      const res = await fetch('/api/my/notifications?limit=10', {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        cache: 'no-store',
      });
      if (!res.ok) {
        if (!token) return;
        const adminData = await fetchCachedNotifications({ token });
        if (!adminData) return;
        const fallback = adminData.filter(isLearningNotice).slice(0, 10).map((a: any) => ({
          ...a,
          desc: a.title,
          type: a.type || 'ADMIN_PROMO',
          isRead: Boolean(a.isRead),
          time: new Intl.DateTimeFormat('vi-VN', {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
          }).format(new Date(a.createdAt))
        }));
        setNotifications(fallback);
        return;
      }

      const payload = await res.json();
      const rawItems = Array.isArray(payload?.items) ? payload.items : [];
      const formatted = rawItems.filter(isLearningNotice).map((a: any) => ({
        ...a,
        desc: a.title,
        type: a.type || 'ADMIN_PROMO',
        isRead: Boolean(a.isRead),
        time: new Intl.DateTimeFormat('vi-VN', {
          day: '2-digit', month: '2-digit', year: 'numeric',
          hour: '2-digit', minute: '2-digit'
        }).format(new Date(a.createdAt))
      }));
      setNotifications(formatted.slice(0, 10));
      setUnreadCount(typeof payload?.unreadCount === 'number' ? payload.unreadCount : formatted.filter((n: any) => !n.isRead).length);
    } catch (err) {
      console.error(err);
    }
  };

  const markNotificationRead = async (notificationId: string) => {
    const token = localStorage.getItem('tq_token');
    try {
      const res = await fetch(`/api/my/notifications/${encodeURIComponent(notificationId)}/read`, {
        method: 'POST',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setNotifications((prev) => prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n)));
        if (typeof data?.unreadCount === 'number') setUnreadCount(data.unreadCount);
        invalidateClientCache('/api/notifications');
      }
    } catch {}
  };

  const markAllRead = async () => {
    const token = localStorage.getItem('tq_token');
    try {
      const res = await fetch('/api/my/notifications/read-all', {
        method: 'POST',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
        invalidateClientCache('/api/notifications');
      }
    } catch {}
  };

  useEffect(() => {
    if (user?.id) void loadNotifications();
  }, [user?.id]);

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (pathname === '/dashboard/courses') {
      const q = new URLSearchParams(window.location.search).get('q') || ''
      setSearchQuery(q)
    }
  }, [pathname])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setShowNotifs(false)
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setShowProfileMenu(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

      return (
        <header className="sticky top-0 z-40 flex h-16 w-full shrink-0 items-center justify-between border-b border-[#E6EEF5] dark:border-white/10 bg-white/95 dark:bg-[#111822]/95 backdrop-blur-md px-4 md:px-7">
          <div className="flex-1 flex items-center gap-2 sm:gap-4 min-w-0">
            {pathname !== '/dashboard' && (
              <button type="button" aria-label="Quay lại" onClick={() => router.back()} className="md:hidden text-[#4D595E] p-2 hover:bg-[#EBF2F5] rounded-full transition-colors">
                <span className="material-symbols-outlined">arrow_back</span>
              </button>
            )}
            <button type="button" aria-label="Mở thanh điều hướng" aria-controls="dashboard-navigation" aria-expanded={menuOpen} onClick={onMenuClick} className="md:hidden text-[#4D595E] p-2 hover:bg-[#EBF2F5] rounded-full transition-colors">
              <span className="material-symbols-outlined">menu</span>
            </button>

            <PortalCommandBar />

            {/* Refined Search Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const trimmed = searchQuery.trim()
                router.push(trimmed ? `/dashboard/courses?q=${encodeURIComponent(trimmed)}` : '/dashboard/courses')
              }}
              className="hidden sm:flex items-center gap-2.5 w-full max-w-[300px] h-9 rounded-xl bg-[#F4F7FB] dark:bg-[#172130] border border-[#E6EEF5] dark:border-white/10 focus-within:border-[#0A54C2]/45 focus-within:bg-white dark:focus-within:bg-[#1A2638] px-3.5 text-sm text-[#475569] dark:text-slate-300 transition-colors"
            >
              <span className="material-symbols-outlined text-[17px] text-[#8392A5]" style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}>search</span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Tìm khóa học"
                placeholder="Tìm khóa học, giảng viên..."
                className="w-full bg-transparent border-0 p-0 text-[13px] text-[#0F2350] dark:text-white placeholder:text-[#8392A5] focus:ring-0 focus:outline-none"
              />
            </form>
          </div>
          <div className="flex items-center gap-2">
        <button aria-label={theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'} onClick={toggleTheme} className="flex items-center justify-center h-9 w-9 rounded-full border border-[#E6EEF5] dark:border-white/10 hover:bg-[#F4F8FC] dark:hover:bg-white/[0.06] active:scale-95 transition-[background-color,transform] duration-150" title={theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}>
          <span className="material-symbols-outlined text-[19px] text-on-surface-variant hover:text-on-surface transition-colors" style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}>
            {theme === 'dark' ? 'light_mode' : 'dark_mode'}
          </span>
        </button>

        <div className="relative" ref={notifRef}>
          <button 
            aria-label="Thông báo"
            aria-expanded={showNotifs}
            onClick={() => {
              if (typeof window !== 'undefined' && window.innerWidth < 640) {
                router.push('/dashboard/notifications');
                return;
              }
              if (!showNotifs) loadNotifications()
              setShowNotifs(!showNotifs)
            }} 
            className="relative flex items-center justify-center h-9 w-9 rounded-full border border-[#E6EEF5] dark:border-white/10 hover:bg-[#F4F8FC] dark:hover:bg-white/[0.06] transition-colors"
          >
            <span className="material-symbols-outlined text-[19px] text-on-surface-variant" style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}>notifications</span>
            {unreadCount > 0 && (
              <span
                aria-label={`${unreadCount} thông báo chưa đọc`}
                className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums"
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>
          {showNotifs && (
            <div className="fixed left-4 right-4 top-[72px] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 bg-surface border border-outline-variant/50 rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.2)] overflow-hidden z-50">
              <div className="px-5 py-4 border-b border-outline-variant/30 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-on-surface">Thông báo</h3>
                  <span className="text-[10px] font-bold bg-secondary/20 text-secondary px-2 py-0.5 rounded-full tabular-nums">
                    {unreadCount} chưa đọc
                  </span>
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void markAllRead()}
                    className="text-[11px] font-semibold text-[#3385F0] hover:underline"
                  >
                    Đọc tất cả
                  </button>
                )}
              </div>
              <div className="max-h-80 overflow-y-auto custom-scrollbar">
                {notifications.length === 0 ? (
                  <div className="px-5 py-8 text-center text-on-surface-variant text-sm">
                    Không có thông báo nào.
                  </div>
                ) : notifications.map((n: any, i: number) => {
                  const isAdminPromo = n.type === 'ADMIN' || n.type === 'ADMIN_PROMO';
                  const isAdminInfo = n.type === 'ADMIN_INFO';
                  const isAdminWarn = n.type === 'ADMIN_WARN';
                  const isAdminSuccess = n.type === 'ADMIN_SUCCESS';
                  const isAdmin = isAdminPromo || isAdminInfo || isAdminWarn || isAdminSuccess;
                  
                  let icon = 'notifications';
                  let color = 'text-gray-600 dark:text-gray-400';
                  let bg = 'bg-gray-500/10';
                  let sideColor = 'bg-orange-500';
                  let titleColor = 'text-orange-600 dark:text-orange-400';
                  
                  if (isAdminPromo) {
                    icon = 'campaign'; color = 'text-orange-600 dark:text-orange-400'; bg = 'bg-orange-500/10'; sideColor = 'bg-orange-500'; titleColor = 'text-orange-600 dark:text-orange-400';
                  } else if (isAdminInfo) {
                    icon = 'info'; color = 'text-blue-600 dark:text-blue-400'; bg = 'bg-blue-500/10'; sideColor = 'bg-blue-500'; titleColor = 'text-blue-600 dark:text-blue-400';
                  } else if (isAdminWarn) {
                    icon = 'warning'; color = 'text-yellow-600 dark:text-yellow-400'; bg = 'bg-yellow-500/10'; sideColor = 'bg-yellow-500'; titleColor = 'text-yellow-600 dark:text-yellow-400';
                  } else if (isAdminSuccess) {
                    icon = 'check_circle'; color = 'text-emerald-600 dark:text-emerald-400'; bg = 'bg-emerald-500/10'; sideColor = 'bg-emerald-500'; titleColor = 'text-emerald-600 dark:text-emerald-400';
                  }

                  return (
                    <div 
                      key={i} 
                      onClick={() => {
                        if (!n.isRead && n.id) void markNotificationRead(n.id);
                        setShowNotifs(false);
                        router.push('/dashboard/notifications');
                      }}
                      className={`px-5 py-3.5 hover:bg-surface-variant/50 transition-colors cursor-pointer flex items-start gap-3 border-b border-outline-variant/20 last:border-0 relative ${!n.isRead ? 'bg-primary/5' : ''}`}
                    >
                      {isAdmin && <span className={`absolute left-0 top-0 bottom-0 w-1 ${sideColor} rounded-r-md`}></span>}
                      <div className={`w-9 h-9 rounded-xl ${bg} flex items-center justify-center shrink-0`}>
                        <span className={`material-symbols-outlined text-[18px] ${color}`}>{icon}</span>
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col">
                        <p className={`text-sm font-medium truncate ${isAdmin ? titleColor : 'text-on-surface/90'}`}>{n.desc}</p>
                        {isAdmin && <p className="text-xs text-on-surface mt-1 line-clamp-2">{n.content}</p>}
                        <p className="text-xs text-on-surface-variant mt-1">{n.time}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="px-5 py-3 border-t border-outline-variant/30">
                <Link href="/dashboard/notifications" onClick={() => setShowNotifs(false)} className="block w-full text-center text-xs font-semibold text-secondary hover:brightness-110 transition-colors">Xem tất cả thông báo</Link>
              </div>
            </div>
          )}
        </div>
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            aria-label="Tùy chọn tài khoản"
            aria-expanded={showProfileMenu}
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className="inline-flex items-center gap-2 h-10 rounded-full border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#172130] pl-1.5 pr-2.5 hover:bg-[#F6F9FC] dark:hover:bg-white/[0.06] active:scale-[0.98] transition-[background-color,transform] duration-150"
          >
            <span className="grid size-7 place-items-center rounded-full bg-primary-container text-xs font-bold text-on-primary-container" aria-hidden="true">
              {initials}
            </span>
            <span className="hidden md:inline max-w-[140px] truncate text-[13px] font-semibold text-[#182033] dark:text-slate-100">
              {user?.name || 'Tài khoản'}
            </span>
            <span
              className={`hidden md:inline material-symbols-outlined text-[18px] text-[#64748B] transition-transform duration-150 ${showProfileMenu ? 'rotate-180' : ''}`}
              aria-hidden="true"
            >
              expand_more
            </span>
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 top-full mt-2 w-64 origin-top-right rounded-2xl bg-white dark:bg-[#131C2B] shadow-[0_16px_48px_rgba(15,23,42,0.16)] overflow-hidden z-50 border border-[#DBE6EB] dark:border-white/10">
              <div className="px-4 py-3.5 border-b border-[#EBF0F4] dark:border-white/10">
                <p className="text-sm font-semibold text-[#182033] dark:text-white truncate">
                  {user?.name || 'Thành viên TQ Academy'}
                </p>
                {user?.email && (
                  <p className="text-xs text-[#64748B] dark:text-slate-400 truncate mt-0.5">
                    {user.email}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center rounded-md bg-primary-container px-2 py-0.5 text-[11px] font-semibold text-on-primary-container">
                    {roleMeta.label}
                  </span>
                  {user?.studentCode && (
                    <span className="inline-flex items-center rounded-md border border-[#DCE6F2] dark:border-white/10 bg-[#F4F7FB] dark:bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0F2350] dark:text-slate-200 tabular-nums">
                      Mã HV: {user.studentCode}
                    </span>
                  )}
                </div>
              </div>
              <div className="py-1.5">
                <Link href={ROUTES.profile} onClick={() => setShowProfileMenu(false)} className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#F5F8FB] dark:hover:bg-white/[0.05] transition-colors">
                  <span className="material-symbols-outlined text-[19px] text-[#64748B] dark:text-slate-400">account_circle</span>
                  <span className="text-[13.5px] font-medium text-[#182033] dark:text-slate-100">Hồ sơ cá nhân</span>
                </Link>
                {role === 'INSTRUCTOR' ? (
                  <>
                    <Link href={ROUTES.instructor_schedule} onClick={() => setShowProfileMenu(false)} className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#F5F8FB] dark:hover:bg-white/[0.05] transition-colors">
                      <span className="material-symbols-outlined text-[19px] text-[#64748B] dark:text-slate-400">event_available</span>
                      <span className="text-[13.5px] font-medium text-[#182033] dark:text-slate-100">Lịch dạy của tôi</span>
                    </Link>
                    <Link href={ROUTES.admin_schedules} onClick={() => setShowProfileMenu(false)} className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#F5F8FB] dark:hover:bg-white/[0.05] transition-colors">
                      <span className="material-symbols-outlined text-[19px] text-[#64748B] dark:text-slate-400">calendar_view_week</span>
                      <span className="text-[13.5px] font-medium text-[#182033] dark:text-slate-100">Quản lý Ca học</span>
                    </Link>
                  </>
                ) : role === 'ADMIN' ? (
                  <>
                    <Link href={ROUTES.admin_courses} onClick={() => setShowProfileMenu(false)} className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#F5F8FB] dark:hover:bg-white/[0.05] transition-colors">
                      <span className="material-symbols-outlined text-[19px] text-[#64748B] dark:text-slate-400">play_lesson</span>
                      <span className="text-[13.5px] font-medium text-[#182033] dark:text-slate-100">Quản lý khóa học</span>
                    </Link>
                    <Link href={ROUTES.admin_schedules} onClick={() => setShowProfileMenu(false)} className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#F5F8FB] dark:hover:bg-white/[0.05] transition-colors">
                      <span className="material-symbols-outlined text-[19px] text-[#64748B] dark:text-slate-400">calendar_view_week</span>
                      <span className="text-[13.5px] font-medium text-[#182033] dark:text-slate-100">Quản lý Ca học</span>
                    </Link>
                  </>
                ) : (
                  <>
                    <Link href={ROUTES.my_courses} onClick={() => setShowProfileMenu(false)} className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#F5F8FB] dark:hover:bg-white/[0.05] transition-colors">
                      <span className="material-symbols-outlined text-[19px] text-[#64748B] dark:text-slate-400">local_library</span>
                      <span className="text-[13.5px] font-medium text-[#182033] dark:text-slate-100">Lớp học của tôi</span>
                    </Link>
                    <Link href={ROUTES.assignments} onClick={() => setShowProfileMenu(false)} className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#F5F8FB] dark:hover:bg-white/[0.05] transition-colors">
                      <span className="material-symbols-outlined text-[19px] text-[#64748B] dark:text-slate-400">assignment</span>
                      <span className="text-[13.5px] font-medium text-[#182033] dark:text-slate-100">Bài tập của tôi</span>
                    </Link>
                  </>
                )}
              </div>
              <div className="py-1.5 border-t border-[#EBF0F4] dark:border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    invalidateClientCache();
                    localStorage.removeItem('tq_user');
                    logout();
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50/70 dark:hover:bg-rose-950/30 transition-colors"
                >
                  <span className="material-symbols-outlined text-[19px]">logout</span>
                  <span className="text-[13.5px] font-medium">Đăng xuất</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            invalidateClientCache();
            localStorage.removeItem('tq_user');
            logout();
          }}
          title="Đăng xuất tài khoản"
          aria-label="Đăng xuất"
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-[#E6EEF5] dark:border-white/10 bg-white dark:bg-[#172130] text-[#475569] dark:text-slate-200 hover:border-rose-300 dark:hover:border-rose-500/40 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-300 text-xs font-semibold transition-colors active:scale-[0.98]"
        >
          <span className="material-symbols-outlined text-[17px]" style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }} aria-hidden="true">logout</span>
          <span className="hidden sm:inline">Đăng xuất</span>
        </button>
      </div>
    </header>
  )
}
