'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import Sidebar from '@/components/layout/Sidebar'
import DashboardNav from '@/components/layout/DashboardNav'
import TopNavbar from '@/components/layout/TopNavbar'
import SurfaceLink from '@/components/SurfaceLink'
import { useRole } from '@/context/RoleContext'

const BUYER_ALLOWED_DASHBOARD_PATHS = ['/dashboard/orders', '/dashboard/profile']

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const pathname = usePathname()
  const { isLoading, user, hasLmsAccess, logout } = useRole()

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-screen bg-background">
        <span className="material-symbols-outlined animate-spin text-4xl text-primary">progress_activity</span>
      </div>
    )
  }

  // Nếu không có user (tức là token không hợp lệ hoặc đã bị xoá), không render nội dung bên trong
  if (!user) {
    return null
  }

  // Tài khoản chưa mua khóa học và chưa được Ban Đào tạo cấp khóa: không được vào giao diện Học viên LMS.
  if (!hasLmsAccess) {
    const isBuyerSelfService = BUYER_ALLOWED_DASHBOARD_PATHS.some(
      (allowed) => pathname === allowed || pathname.startsWith(`${allowed}/`)
    )

    if (isBuyerSelfService) {
      return (
        <div className="min-h-[100dvh] flex flex-col bg-[#F6F9FC] dark:bg-[#0B111A] text-on-background">
          <TopNavbar />
          <main className="flex-1 w-full max-w-[1100px] mx-auto px-4 py-6 sm:px-6 lg:px-8 flex flex-col gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] px-5 py-3.5 text-sm shadow-xs">
              <p className="text-[#4D595E] dark:text-slate-300 leading-relaxed">
                Tài khoản <strong className="text-[#1B2124] dark:text-white">{user.name || user.email}</strong> chưa kích hoạt giao diện Học viên. Hoàn tất mua khóa hoặc chờ Ban Đào tạo cấp khóa để mở Cổng LMS.
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <SurfaceLink
                  surface="storefront"
                  href="/academy"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0872b6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#065d96] no-underline whitespace-nowrap"
                >
                  Xem khóa học
                </SurfaceLink>
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/30 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/50 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">logout</span>
                  Đăng xuất
                </button>
              </div>
            </div>
            {children}
          </main>
        </div>
      )
    }

    return (
      <div className="min-h-[100dvh] flex flex-col bg-[#F6F9FC] dark:bg-[#0B111A] text-[#1B2124] dark:text-slate-100">
        <TopNavbar />
        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <section className="max-w-lg w-full rounded-2xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-8 shadow-sm text-center space-y-5">
            <div className="mx-auto size-14 rounded-2xl bg-[#EAF3FD] dark:bg-[#143560] text-[#0872b6] dark:text-[#7DB1F5] flex items-center justify-center">
              <span className="material-symbols-outlined text-3xl">lock</span>
            </div>
            <div className="space-y-2">
              <h1 className="text-xl font-bold text-[#1B2124] dark:text-white">
                Chưa mở quyền vào giao diện Học viên
              </h1>
              <p className="text-sm leading-relaxed text-[#4D595E] dark:text-slate-300">
                Tài khoản <strong>{user.email}</strong> hiện chưa ghi danh khóa học nào. Bạn chỉ có thể truy cập Cổng Học viên LMS sau khi mua khóa học (được thanh toán/duyệt) hoặc được Ban Đào tạo cấp khóa.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <SurfaceLink
                surface="storefront"
                href="/academy"
                className="inline-flex items-center gap-2 rounded-xl bg-[#0872b6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#065d96] no-underline"
              >
                Xem &amp; mua khóa học
              </SurfaceLink>
              <Link
                href="/dashboard/orders"
                className="inline-flex items-center gap-2 rounded-xl border border-[#DBE6EB] dark:border-white/15 px-4 py-2.5 text-sm font-semibold text-[#1B2124] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 no-underline"
              >
                Theo dõi đơn hàng
              </Link>
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-medium text-[#4D595E] dark:text-slate-400 hover:text-[#1B2124] dark:hover:text-white"
              >
                Đăng xuất
              </button>
            </div>
          </section>
        </main>
      </div>
    )
  }

  return (
    <div className="academy-dashboard-shell flex min-h-[100dvh] overflow-hidden bg-background text-on-background selection:bg-primary-container">
      <Sidebar 
        isCollapsed={isSidebarCollapsed} 
        toggleSidebar={() => setIsSidebarCollapsed(!isSidebarCollapsed)} 
        isMobileOpen={isMobileSidebarOpen}
        closeMobile={() => setIsMobileSidebarOpen(false)}
      />
      <div className={`flex-1 min-w-0 flex flex-col h-[100dvh] overflow-hidden relative motion-safe:transition-[margin] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${isSidebarCollapsed ? 'md:ml-[72px]' : 'md:ml-64'}`}>
        <DashboardNav menuOpen={isMobileSidebarOpen} onMenuClick={() => setIsMobileSidebarOpen(true)} />
        <main className="flex-1 overflow-y-auto overflow-x-hidden px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pt-8 relative flex flex-col">
          <div className="academy-dashboard-content max-w-[1400px] mx-auto min-w-0 flex flex-col gap-6 w-full flex-1">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
