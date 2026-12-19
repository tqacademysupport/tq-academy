'use client'

import { isLearningNotice } from '@/lib/legacyPayments'
import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { ROUTES } from '@/lib/constants'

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
      if (!token) return;

      const res = await fetch('/api/my/notifications?limit=10', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!res.ok) {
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
    if (!token) return;
    try {
      const res = await fetch(`/api/my/notifications/${encodeURIComponent(notificationId)}/read`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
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
    if (!token) return;
    try {
      const res = await fetch('/api/my/notifications/read-all', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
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
        <header className="sticky top-0 z-40 flex h-16 w-full shrink-0 items-center justify-between border-b border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] px-4 md:px-7">
          <div className="flex-1 flex items-center gap-2 sm:gap-4 min-w-0">
            {pathname !== '/dashboard' && (
              <button type="button" aria-label="Quay lại" onClick={() => router.back()} className="md:hidden text-[#4D595E] p-2 hover:bg-[#EBF2F5] rounded-full transition-colors">
                <span className="material-symbols-outlined">arrow_back</span>
              </button>
            )}
            <button type="button" aria-label="Mở thanh điều hướng" aria-controls="dashboard-navigation" aria-expanded={menuOpen} onClick={onMenuClick} className="md:hidden text-[#4D595E] p-2 hover:bg-[#EBF2F5] rounded-full transition-colors">
              <span className="material-symbols-outlined">menu</span>
            </button>

            {/* Aurora Pill Search Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const trimmed = searchQuery.trim()
                router.push(trimmed ? `/dashboard/courses?q=${encodeURIComponent(trimmed)}` : '/dashboard/courses')
              }}
              className="hidden sm:flex items-center gap-2.5 w-full max-w-[380px] h-10 rounded-full bg-[#EBF2F5] dark:bg-[#172130] px-4 text-sm text-[#4D595E] dark:text-slate-300"
            >
              <span className="material-symbols-outlined text-[18px] text-[#77878F]">search</span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Tìm khóa học"
                placeholder="Tìm khóa học, giảng viên..."
                className="w-full bg-transparent border-0 p-0 text-sm text-[#1B2124] dark:text-white placeholder:text-[#77878F] focus:ring-0 focus:outline-none"
              />
            </form>
          </div>
          <div className="flex items-center gap-2.5">
        <button aria-label={theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'} onClick={toggleTheme} className="flex items-center justify-center h-9 w-9 rounded-lg border border-outline-variant/50 hover:bg-background transition-colors" title={theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}>
          <span className="material-symbols-outlined text-[20px] text-on-surface-variant hover:text-on-surface transition-colors">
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
            className="relative flex items-center justify-center h-9 w-9 rounded-lg border border-outline-variant/50 hover:bg-background transition-colors"
          >
            <span className="material-symbols-outlined text-[20px] text-on-surface-variant">notifications</span>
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
          <button type="button" aria-label="Tùy chọn tài khoản" aria-expanded={showProfileMenu} onClick={() => setShowProfileMenu(!showProfileMenu)} className="grid size-10 place-items-center rounded-full bg-primary-container text-sm font-semibold text-on-primary-container hover:ring-2 hover:ring-primary/30">
            <span aria-hidden="true">{initials}</span>
          </button>
          
          {showProfileMenu && (
            <div className="absolute right-0 top-full mt-3 w-56 glass-panel rounded-xl shadow-[0_10px_40px_rgba(0,0,0,0.15)] overflow-hidden z-50 border border-outline-variant/30">
              <div className="py-2">
                <Link href={ROUTES.profile} onClick={() => setShowProfileMenu(false)} className="flex items-center gap-3 px-5 py-2.5 hover:bg-surface-variant/50 transition-colors">
                  <span className="material-symbols-outlined text-[20px] text-on-surface-variant">account_circle</span>
                  <span className="text-[15px] text-on-surface">Hồ sơ cá nhân</span>
                </Link>
                {role === 'INSTRUCTOR' ? (
                  <>
                    <Link href={ROUTES.instructor_schedule} onClick={() => setShowProfileMenu(false)} className="flex items-center gap-3 px-5 py-2.5 hover:bg-surface-variant/50 transition-colors">
                      <span className="material-symbols-outlined text-[20px] text-on-surface-variant">event_available</span>
                      <span className="text-[15px] text-on-surface">Lịch dạy của tôi</span>
                    </Link>
                    <Link href={ROUTES.admin_schedules} onClick={() => setShowProfileMenu(false)} className="flex items-center gap-3 px-5 py-2.5 hover:bg-surface-variant/50 transition-colors">
                      <span className="material-symbols-outlined text-[20px] text-on-surface-variant">calendar_view_week</span>
                      <span className="text-[15px] text-on-surface">Quản lý Ca học</span>
                    </Link>
                  </>
                ) : role === 'ADMIN' ? (
                  <>
                    <Link href={ROUTES.admin_courses} onClick={() => setShowProfileMenu(false)} className="flex items-center gap-3 px-5 py-2.5 hover:bg-surface-variant/50 transition-colors">
                      <span className="material-symbols-outlined text-[20px] text-on-surface-variant">play_lesson</span>
                      <span className="text-[15px] text-on-surface">Quản lý khóa học</span>
                    </Link>
                    <Link href={ROUTES.admin_schedules} onClick={() => setShowProfileMenu(false)} className="flex items-center gap-3 px-5 py-2.5 hover:bg-surface-variant/50 transition-colors">
                      <span className="material-symbols-outlined text-[20px] text-on-surface-variant">calendar_view_week</span>
                      <span className="text-[15px] text-on-surface">Quản lý Ca học</span>
                    </Link>
                  </>
                ) : (
                  <>
                    <Link href={ROUTES.my_courses} onClick={() => setShowProfileMenu(false)} className="flex items-center gap-3 px-5 py-2.5 hover:bg-surface-variant/50 transition-colors">
                      <span className="material-symbols-outlined text-[20px] text-on-surface-variant">local_library</span>
                      <span className="text-[15px] text-on-surface">Lớp học của tôi</span>
                    </Link>
                    <Link href={ROUTES.assignments} onClick={() => setShowProfileMenu(false)} className="flex items-center gap-3 px-5 py-2.5 hover:bg-surface-variant/50 transition-colors">
                      <span className="material-symbols-outlined text-[20px] text-on-surface-variant">assignment</span>
                      <span className="text-[15px] text-on-surface">Bài tập của tôi</span>
                    </Link>
                  </>
                )}
              </div>
              <div className="py-2 border-t border-outline-variant/30">
                <button 
                  onClick={() => {
                    invalidateClientCache();
                    localStorage.removeItem('tq_user');
                    logout();
                  }}
                  className="w-full flex items-center gap-3 px-5 py-2.5 hover:bg-surface-variant/50 transition-colors"
                >
                  <span className="material-symbols-outlined text-[20px] text-on-surface-variant">logout</span>
                  <span className="text-[15px] text-on-surface">Đăng xuất</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
