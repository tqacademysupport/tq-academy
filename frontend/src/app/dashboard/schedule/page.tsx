'use client'

import React from 'react'
import { useRole } from '@/context/RoleContext'
import InstructorScheduleWorkspace from '@/components/schedule/InstructorScheduleWorkspace'
import StudentTimetableView from '@/components/schedule/StudentTimetableView'

export default function SchedulePage() {
  const { role, isLoading } = useRole()

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-12 w-72 rounded-xl bg-surface-container/60 animate-pulse" />
        <div className="h-28 rounded-2xl bg-surface-container/50 animate-pulse" />
        <div className="h-72 rounded-2xl bg-surface-container/50 animate-pulse" />
      </div>
    )
  }

  const isStaff = role === 'ADMIN' || role === 'INSTRUCTOR'
  if (isStaff) {
    return <InstructorScheduleWorkspace />
  }

  return <StudentTimetableView />
}
