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
      <div className="flex h-screen items-center justify-center bg-background">
        <span className="material-symbols-outlined animate-spin text-3xl text-primary">
          progress_activity
        </span>
      </div>
    )
  }

  if (!user) {
    return null
  }

  return (
    <div className="academy-dashboard-shell flex h-[100dvh] w-full overflow-hidden bg-background text-on-background">
      <Sidebar
        isCollapsed={isSidebarCollapsed}
        toggleSidebar={() => setIsSidebarCollapsed((prev) => !prev)}
        isMobileOpen={isMobileSidebarOpen}
        closeMobile={() => setIsMobileSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <DashboardNav
          menuOpen={isMobileSidebarOpen}
          onMenuClick={() => setIsMobileSidebarOpen(true)}
        />
        <main className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-6 sm:px-6 lg:px-8">
          <div className="academy-dashboard-content mx-auto flex w-full max-w-[1180px] flex-col gap-6 pb-16">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
