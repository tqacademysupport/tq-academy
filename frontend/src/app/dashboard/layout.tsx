'use client'

import { useState } from 'react'
import Sidebar from '@/components/layout/Sidebar'
import DashboardNav from '@/components/layout/DashboardNav'
import { useRole } from '@/context/RoleContext'

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const { isLoading, user } = useRole()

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

  return (
    <div className="academy-dashboard-shell flex h-[100dvh] flex-col overflow-hidden bg-background text-on-background selection:bg-primary-container">
      <DashboardNav menuOpen={isMobileSidebarOpen} onMenuClick={() => setIsMobileSidebarOpen(true)} />
      <div className="mx-auto flex min-h-0 w-full max-w-[1320px] flex-1 md:gap-[22px] md:px-6">
        <Sidebar 
          isCollapsed={isSidebarCollapsed} 
          toggleSidebar={() => setIsSidebarCollapsed(!isSidebarCollapsed)} 
          isMobileOpen={isMobileSidebarOpen}
          closeMobile={() => setIsMobileSidebarOpen(false)}
        />
        <main className="relative flex min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden px-4 pt-5 pb-24 sm:px-6 md:px-0 md:pt-6">
          <div className="academy-dashboard-content min-w-0 flex flex-col gap-6 w-full flex-1">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
