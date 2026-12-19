'use client'

import React, { useEffect, useState } from 'react'
import { apiFetch } from './types'

interface Instructor {
  id: string
  name: string
  email: string
}

// Chỉ dùng cho quản trị viên: máy chủ từ chối /api/admin/instructors với vai trò khác.
export default function ClassTeacherSelect({
  value,
  onChange,
  courseInstructor,
  currentName,
  className,
}: {
  value: string
  onChange: (teacherId: string) => void
  courseInstructor?: string | null
  currentName?: string | null
  className: string
}) {
  const [instructors, setInstructors] = useState<Instructor[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    apiFetch<{ instructors: Instructor[] }>('/api/admin/instructors')
      .then((res) => {
        if (active) setInstructors(res.instructors || [])
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Lỗi tải danh sách.')
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <>
      <select
        aria-label="Giảng viên của lớp"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={className}
      >
        <option value="">
          Theo giảng viên khóa học{courseInstructor ? ` (${courseInstructor})` : ''}
        </option>
        {value && !instructors?.some((i) => i.id === value) && (
          <option value={value}>{currentName || 'Giảng viên đang phân công'}</option>
        )}
        {instructors?.map((i) => (
          <option key={i.id} value={i.id}>
            {i.name} — {i.email}
          </option>
        ))}
      </select>
      {error && (
        <p role="alert" className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
          Không tải được danh sách giảng viên: {error}
        </p>
      )}
    </>
  )
}
