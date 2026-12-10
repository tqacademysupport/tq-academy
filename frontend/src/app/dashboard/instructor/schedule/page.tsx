'use client'

import React, { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useRole } from '@/context/RoleContext'
import InstructorScheduleWorkspace from '@/components/schedule/InstructorScheduleWorkspace'

export default function InstructorSchedulePage() {
  const { role, isLoading } = useRole()
  const router = useRouter()
  const isStaff = role === 'INSTRUCTOR' || role === 'ADMIN'

  useEffect(() => {
    if (!isLoading && !isStaff) {
      router.replace('/dashboard/schedule')
    }
  }, [isLoading, isStaff, router])

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-12 w-72 rounded-xl bg-surface-container/60 animate-pulse" />
        <div className="h-20 rounded-2xl bg-surface-container/50 animate-pulse" />
        <div className="h-72 rounded-2xl bg-surface-container/50 animate-pulse" />
      </div>
    )
  }

  if (!isStaff) return null

  return <InstructorScheduleWorkspace />
}
