'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Sidebar from '@/components/layout/Sidebar'
import DashboardNav from '@/components/layout/DashboardNav'
import MyCourseOrders from '@/app/dashboard/my-courses/MyCourseOrders'
import { useRole } from '@/context/RoleContext'

const STAFF_ROLES = new Set(['ADMIN', 'INSTRUCTOR', 'TECHNICIAN'])

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const { isLoading, user, logout, refreshUser } = useRole()
  const [checkingAccess, setCheckingAccess] = useState(false)

  useEffect(() => {
    if (!user || STAFF_ROLES.has(user.role) || user.hasPurchasedCourse) return
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('payos') === 'success') {
      void refreshUser()
    }
  }, [user, refreshUser])

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-screen bg-background">
        <span className="material-symbols-outlined animate-spin text-4xl text-primary">progress_activity</span>
      </div>
    )
  }

  // Nếu không có user (tức là token không hợp lệ hoặc đã bị xoá), không render nội dung bên trong
  if (!user) {
    return null;
  }

  // Chỉ học viên đã mua / được cấp quyền ít nhất 1 khóa học (hoặc Admin/GV/KTV) mới được vào cổng học viên
  if (!STAFF_ROLES.has(user.role) && !user.hasPurchasedCourse) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-background text-on-background px-4 py-10">
        <div className="max-w-xl w-full space-y-5">
          <div className="rounded-2xl border border-outline-variant/60 bg-surface p-6 sm:p-8 text-center space-y-4 shadow-sm">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-2xl">lock</span>
            </div>
            <h1 className="text-xl font-bold text-on-surface">Chưa kích hoạt cổng học viên</h1>
            <p className="text-sm text-on-surface-variant leading-relaxed">
              Chỉ tài khoản đã mua hoặc được quản trị viên cấp quyền ít nhất một khóa học mới có thể truy cập trang học viên.
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-2 justify-center">
              <Link
                href="/academy"
                className="rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-on-primary hover:opacity-90"
              >
                Khám phá &amp; mua khóa học
              </Link>
              <button
                type="button"
                disabled={checkingAccess}
                onClick={async () => {
                  setCheckingAccess(true)
                  await refreshUser()
                  setCheckingAccess(false)
                }}
                className="rounded-xl border border-outline-variant px-5 py-2.5 text-sm font-semibold text-on-surface hover:bg-surface-variant/40 disabled:opacity-50"
              >
                {checkingAccess ? 'Đang kiểm tra…' : 'Kiểm tra lại quyền học'}
              </button>
            </div>
            <button
              type="button"
              onClick={logout}
              className="text-xs text-on-surface-variant underline hover:text-on-surface pt-1"
            >
              Đăng xuất tài khoản ({user.email})
            </button>
          </div>
          <MyCourseOrders />
        </div>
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
      <div className={`flex-1 min-w-0 flex flex-col h-[100dvh] overflow-hidden relative ${isSidebarCollapsed ? 'md:ml-[80px]' : 'md:ml-64'}`}>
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
