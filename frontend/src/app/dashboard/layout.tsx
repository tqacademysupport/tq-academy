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
