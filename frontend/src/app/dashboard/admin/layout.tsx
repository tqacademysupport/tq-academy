'use client'

import React, { useEffect, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { useRole } from '@/context/RoleContext'
import Spinner from '@/components/ui/Spinner'

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { role, isLoading } = useRole()
  const router = useRouter()
  const pathname = usePathname()
  const [authorized, setAuthorized] = useState(false)

  useEffect(() => {
    if (!isLoading) {
      const isAnalytics = pathname === '/dashboard/admin/analytics'
      if (role === 'ADMIN') {
        setAuthorized(true)
      } else if (role === 'HOC_VIEN' && isAnalytics) {
        // Học viên chỉ xem phân tích tiến độ cá nhân
        setAuthorized(true)
      } else if (role === 'INSTRUCTOR') {
        // Giảng viên được phép vào quản lý khóa học/giáo trình của mình và lịch học/lớp học phần
        if (
          isAnalytics ||
          pathname === '/dashboard/admin/courses' ||
          pathname.startsWith('/dashboard/admin/courses/') ||
          pathname === '/dashboard/admin/schedules' ||
          pathname.startsWith('/dashboard/admin/schedules/')
        ) {
          setAuthorized(true)
        } else {
          router.push('/dashboard')
        }
      } else if (role === 'TECHNICIAN') {
        if (
          pathname === '/dashboard/admin/live-chat' ||
          pathname.startsWith('/dashboard/admin/live-chat/')
        ) {
          setAuthorized(true)
        } else {
          router.push('/dashboard')
        }
      } else {
        // Các role khác không được vào admin
        router.push('/dashboard')
      }
    }
  }, [role, isLoading, router, pathname])

  if (isLoading || !authorized) {
    return (
      <div className="flex justify-center items-center h-[60vh]">
        <Spinner size={36} className="text-[#0A54C2] dark:text-[#8EC5FF]" label="Đang xác thực quyền quản trị" />
      </div>
    )
  }

  return <>{children}</>
}
