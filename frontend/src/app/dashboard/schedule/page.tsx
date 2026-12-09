'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRole } from '@/context/RoleContext'

interface ScheduleItem {
  id: string
  name: string
  days: string
  time: string
  meetLink: string
}

interface MyScheduleCourse {
  enrollmentId: string
  courseId: string
  courseTitle: string
  instructor: string
  thumbnail?: string
  assignedSchedules: ScheduleItem[]
  allCourseSchedules: ScheduleItem[]
}

interface StudentOption {
  id: string
  name: string
  email: string
}

interface CourseOption {
  id: string
  title: string
  instructor: string
  schedules: ScheduleItem[]
}

interface AssignedEnrollment {
  id: string
  userId: string
  studentName: string
  studentEmail: string
  courseId: string
  courseTitle: string
  assignedScheduleIds: string[]
  assignedSchedules: ScheduleItem[]
  updatedAt: string
}

export default function SchedulePage() {
  const { role } = useRole()
  const isStaff = role === 'ADMIN' || role === 'INSTRUCTOR'

  const [isLoading, setIsLoading] = useState(true)
  const [mySchedule, setMySchedule] = useState<MyScheduleCourse[]>([])

  // Staff assignment state
  const [students, setStudents] = useState<StudentOption[]>([])
  const [courses, setCourses] = useState<CourseOption[]>([])
  const [enrollments, setEnrollments] = useState<AssignedEnrollment[]>([])
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [selectedCourseId, setSelectedCourseId] = useState('')
  const [selectedScheduleIds, setSelectedScheduleIds] = useState<string[]>([])
  const [notifyEmail, setNotifyEmail] = useState(true)
  const [filterCourseId, setFilterCourseId] = useState('ALL')
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [remindingKey, setRemindingKey] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    const token = localStorage.getItem('tq_token')
    if (!token) return
    setIsLoading(true)
    try {
      const headers = { Authorization: `Bearer ${token}` }
      if (isStaff) {
        const res = await fetch('/api/academic/students', { headers, cache: 'no-store' })
        if (res.ok) {
          const data = await res.json()
          setStudents(data.students || [])
          setCourses(data.courses || [])
          setEnrollments(data.enrollments || [])
        }
      } else {
        const res = await fetch('/api/academic/my-schedule', { headers, cache: 'no-store' })
        if (res.ok) {
          const data = await res.json()
          setMySchedule(Array.isArray(data) ? data : [])
        }
      }
    } catch (err) {
      console.error('Failed to load schedule data', err)
    } finally {
      setIsLoading(false)
    }
  }, [isStaff])

  useEffect(() => {
    loadData()
  }, [loadData])

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) || null,
    [courses, selectedCourseId]
  )

  const filteredEnrollments = useMemo(() => {
    if (filterCourseId === 'ALL') return enrollments
    return enrollments.filter((e) => e.courseId === filterCourseId)
  }, [enrollments, filterCourseId])

  const handleToggleShift = (scheduleId: string) => {
    setSelectedScheduleIds((prev) =>
      prev.includes(scheduleId) ? prev.filter((id) => id !== scheduleId) : [...prev, scheduleId]
    )
  }

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    if (!selectedStudentId || !selectedCourseId) {
      setFeedback({ type: 'error', text: 'Vui lòng chọn học viên và lớp học.' })
      return
    }

    const token = localStorage.getItem('tq_token')
    if (!token) return
    setIsSaving(true)
    try {
      const res = await fetch('/api/academic/assign-student', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          userId: selectedStudentId,
          courseId: selectedCourseId,
          scheduleIds: selectedScheduleIds,
          notifyEmail,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Không thể xếp lớp/ca.' })
        return
      }
      const mailNote = data.emailSummary
        ? data.emailSummary.sent > 0
          ? ' Đã gửi Gmail báo lịch học cho học viên.'
          : data.emailSummary.reason
          ? ` (${data.emailSummary.reason})`
          : ''
        : ''
      setFeedback({ type: 'success', text: `Đã cập nhật xếp lớp & ca học thành công.${mailNote}` })
      await loadData()
    } catch {
      setFeedback({ type: 'error', text: 'Lỗi kết nối tới máy chủ.' })
    } finally {
      setIsSaving(false)
    }
  }

  const handleEditRow = (row: AssignedEnrollment) => {
    setSelectedStudentId(row.userId)
    setSelectedCourseId(row.courseId)
    setSelectedScheduleIds(row.assignedScheduleIds || [])
    setFeedback(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleRemindShift = async (courseId: string, scheduleId?: string) => {
    const token = localStorage.getItem('tq_token')
    if (!token) return
    const key = `${courseId}_${scheduleId || 'all'}`
    setRemindingKey(key)
    setFeedback(null)
    try {
      const res = await fetch('/api/academic/remind-schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ courseId, scheduleId }),
      })
      const data = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Không thể gửi nhắc lịch.' })
        return
      }
      const sum = data.emailSummary
      if (sum?.total === 0) {
        setFeedback({ type: 'error', text: 'Lớp/ca này chưa có học viên nào được xếp để gửi nhắc lịch.' })
      } else if (sum?.sent > 0) {
        setFeedback({ type: 'success', text: `Đã gửi Gmail nhắc lịch học tới ${sum.sent}/${sum.total} học viên.` })
      } else {
        setFeedback({
          type: 'error',
          text: sum?.reason || `Đã ghi nhận nhắc lịch cho ${sum?.total || 0} học viên nhưng chưa gửi được Gmail (kiểm tra SMTP_EMAIL/SMTP_PASSWORD).`,
        })
      }
    } catch {
      setFeedback({ type: 'error', text: 'Lỗi kết nối khi gửi nhắc lịch.' })
    } finally {
      setRemindingKey(null)
    }
  }

  if (isStaff) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
              Xếp học viên vào Lớp &amp; Ca học
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Phân công từng học viên vào đúng lớp, đúng ca học cố định và tự động gửi lịch qua Gmail.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/dashboard/recordings"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50"
            >
              <span className="material-symbols-outlined text-[16px]">video_library</span>
              Đăng Recording
            </Link>
            <Link
              href="/dashboard/attendance"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50"
            >
              <span className="material-symbols-outlined text-[16px]">event_busy</span>
              Duyệt xin vắng
            </Link>
          </div>
        </div>

        {feedback && (
          <div
            className={`p-4 rounded-xl border text-sm font-medium ${
              feedback.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                : 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Assignment Form */}
        <form
          onSubmit={handleAssign}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5"
        >
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            Xếp lớp &amp; ca học cho học viên
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Chọn học viên *
              </label>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                required
              >
                <option value="">-- Chọn học viên --</option>
                {students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} ({st.email})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Chọn lớp học *
              </label>
              <select
                value={selectedCourseId}
                onChange={(e) => {
                  setSelectedCourseId(e.target.value)
                  setSelectedScheduleIds([])
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                required
              >
                <option value="">-- Chọn khóa học / lớp --</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} (GV: {c.instructor})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedCourse && (
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Chọn ca học trong lớp ({selectedCourse.schedules.length} ca hiện có)
              </label>
              {selectedCourse.schedules.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Lớp này chưa tạo ca học. Bạn có thể thêm ca học trong mục Khóa học &amp; Giáo trình.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {selectedCourse.schedules.map((sched) => {
                    const checked = selectedScheduleIds.includes(sched.id)
                    return (
                      <label
                        key={sched.id}
                        className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-emerald-50/70 dark:bg-emerald-500/15 border-emerald-500/60'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleShift(sched.id)}
                          className="mt-1 rounded text-emerald-700 focus:ring-emerald-600"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-white">{sched.name}</div>
                          <div className="text-xs text-slate-600 dark:text-slate-300">
                            {sched.days || 'Lịch cố định'} · {sched.time}
                          </div>
                        </div>
                      </label>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={notifyEmail}
                onChange={(e) => setNotifyEmail(e.target.checked)}
                className="rounded text-emerald-700"
              />
              Gửi Gmail báo lịch học &amp; link phòng Meet cho học viên
            </label>

            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-[#18392A] hover:bg-emerald-900 text-white text-sm font-bold transition-colors disabled:opacity-50"
            >
              {isSaving ? 'Đang lưu...' : 'Lưu xếp lớp & ca học'}
            </button>
          </div>
        </form>

        {/* Assigned Students Table */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Danh sách học viên đã xếp lớp ({filteredEnrollments.length})
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filterCourseId}
                onChange={(e) => setFilterCourseId(e.target.value)}
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100"
              >
                <option value="ALL">Tất cả lớp học</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
              {filterCourseId !== 'ALL' && (
                <button
                  onClick={() => handleRemindShift(filterCourseId)}
                  disabled={remindingKey === `${filterCourseId}_all`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                >
                  <span className="material-symbols-outlined text-[15px]">mail</span>
                  {remindingKey === `${filterCourseId}_all` ? 'Đang gửi...' : 'Nhắc lịch cả lớp qua Gmail'}
                </button>
              )}
            </div>
          </div>

          {isLoading ? (
            <div className="p-10 text-center text-sm text-slate-500">Đang tải danh sách...</div>
          ) : filteredEnrollments.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Chưa có học viên nào được xếp vào lớp. Dùng biểu mẫu phía trên để xếp lớp và ca học ngay.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-bold">Học viên</th>
                    <th className="px-5 py-3 font-bold">Lớp học</th>
                    <th className="px-5 py-3 font-bold">Ca học đã xếp</th>
                    <th className="px-5 py-3 font-bold text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredEnrollments.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="px-5 py-3.5">
                        <div className="font-bold text-slate-900 dark:text-white">{row.studentName}</div>
                        <div className="text-xs text-slate-500">{row.studentEmail}</div>
                      </td>
                      <td className="px-5 py-3.5 font-medium text-slate-800 dark:text-slate-200">
                        {row.courseTitle}
                      </td>
                      <td className="px-5 py-3.5">
                        {row.assignedSchedules.length === 0 ? (
                          <span className="text-xs text-amber-700 dark:text-amber-400 font-semibold">
                            Chưa xếp ca cụ thể
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {row.assignedSchedules.map((s) => (
                              <span
                                key={s.id}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 text-xs font-semibold"
                              >
                                {s.name} ({s.days} · {s.time})
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          onClick={() => handleEditRow(row)}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          Đổi ca
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    )
  }

  // STUDENT VIEW: LỊCH HỌC CỦA TÔI
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Lịch học của tôi</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Xem các lớp và ca học đã được giảng viên xếp, vào phòng Google Meet hoặc gửi đơn xin vắng mặt khi bận.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/dashboard/attendance"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold"
          >
            <span className="material-symbols-outlined text-[16px]">event_busy</span>
            Xin vắng mặt
          </Link>
          <Link
            href="/dashboard/recordings"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#18392A] hover:bg-emerald-900 text-white text-xs font-bold"
          >
            <span className="material-symbols-outlined text-[16px]">video_library</span>
            Xem lại Recording
          </Link>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[1, 2].map((i) => (
            <div key={i} className="h-48 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
          ))}
        </div>
      ) : mySchedule.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <span className="material-symbols-outlined text-5xl text-slate-400">calendar_month</span>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Bạn chưa có lịch học nào được xếp
          </h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Sau khi đăng ký khóa học hoặc được giảng viên xếp vào lớp/ca, thời khóa biểu và link phòng học sẽ hiển thị ngay tại đây.
          </p>
          <Link
            href="/dashboard/courses"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#18392A] text-white text-sm font-bold"
          >
            Xem danh sách khóa học
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {mySchedule.map((item) => (
            <div
              key={item.enrollmentId}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      Lớp đang theo học
                    </span>
                    <h2 className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {item.courseTitle}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">Giảng viên: {item.instructor}</p>
                  </div>
                </div>

                {item.assignedSchedules.length === 0 ? (
                  <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200">
                    Giảng viên chưa xếp ca cố định cho bạn ở lớp này. Bạn có thể chọn ca trong mục{' '}
                    <Link href="/dashboard/my-courses" className="underline font-bold">
                      Lớp học của tôi
                    </Link>
                    .
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {item.assignedSchedules.map((sched) => (
                      <div
                        key={sched.id}
                        className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-bold text-slate-900 dark:text-white">{sched.name}</div>
                          <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                            {sched.days || 'Lịch học'} · {sched.time}
                          </div>
                        </div>
                        {sched.meetLink && (
                          <button
                            onClick={() => window.open(sched.meetLink, '_blank', 'noopener,noreferrer')}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#18392A] hover:bg-emerald-900 text-white text-xs font-bold shrink-0"
                          >
                            <span className="material-symbols-outlined text-[16px]">videocam</span>
                            Vào phòng học
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <Link
                  href={`/dashboard/attendance?courseId=${item.courseId}`}
                  className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-400 hover:underline"
                >
                  <span className="material-symbols-outlined text-[15px]">event_busy</span>
                  Xin vắng mặt lớp này
                </Link>
                <Link
                  href={`/dashboard/recordings?courseId=${item.courseId}`}
                  className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  <span className="material-symbols-outlined text-[15px]">smart_display</span>
                  Xem lại Recording
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
