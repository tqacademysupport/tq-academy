'use client'

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useRole } from '@/context/RoleContext'
import Spinner from '@/components/ui/Spinner'

export default function InstructorLayout({ children }: { children: React.ReactNode }) {
  const { role, isLoading } = useRole()
  const router = useRouter()
  const [authorized, setAuthorized] = useState(false)

  useEffect(() => {
    if (!isLoading) {
      if (role === 'ADMIN' || role === 'INSTRUCTOR') {
        setAuthorized(true)
      } else {
        router.push('/dashboard')
      }
    }
  }, [role, isLoading, router])

  if (isLoading || !authorized) {
    return (
      <div className="flex justify-center items-center h-[60vh]">
        <Spinner size={36} className="text-[#0A54C2] dark:text-[#8EC5FF]" label="Đang xác thực quyền giảng viên" />
      </div>
    )
  }

  return <>{children}</>
}
