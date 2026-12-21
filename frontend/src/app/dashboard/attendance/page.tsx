'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useRole } from '@/context/RoleContext'
import { useCourses, type Course, type Enrollment } from '@/hooks/useCourses'

interface AbsenceItem {
  id: string
  courseId: string
  courseTitle: string
  scheduleId?: string | null
  scheduleName?: string | null
  userId: string
  studentName: string
  studentEmail: string
  sessionDate: string
  reason: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  instructorNote?: string | null
  reviewedByName?: string | null
  reviewedAt?: string | null
  createdAt: string
}

export default function AttendancePage() {
  const { role } = useRole()
  const { enrollments } = useCourses()
  const isStaff = role === 'ADMIN' || role === 'INSTRUCTOR'

  const [requests, setRequests] = useState<AbsenceItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL')
  const [contextFilter, setContextFilter] = useState<{
    courseId?: string
    scheduleId?: string
    date?: string
  } | null>(null)

  // Student submit form
  const [courseId, setCourseId] = useState('')
  const [scheduleId, setScheduleId] = useState('')
  const [sessionDate, setSessionDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [reason, setReason] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Staff review note map
  const [noteMap, setNoteMap] = useState<Record<string, string>>({})
  const [reviewingId, setReviewingId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Chỉ khóa đã ghi danh và ca học đã được xếp (backend trả 403 cho phần còn lại).
  const studentCourses = useMemo(
    () =>
      (enrollments as (Enrollment & { course?: Course })[]).flatMap((enrollment) => {
        const course = enrollment.course
        if (!course) return []
        const assigned = new Set<unknown>([
          enrollment.registeredScheduleId,
          ...(enrollment.registeredSchedules || []),
        ])
        return [{ ...course, schedules: (course.schedules || []).filter((s) => assigned.has(s.id)) }]
      }),
    [enrollments]
  )

  const selectedCourse = useMemo(
    () => studentCourses.find((c) => c.id === courseId) || null,
    [studentCourses, courseId]
  )
  // Giá trị từ URL chỉ có hiệu lực khi thuộc danh sách được phép.
  const validCourseId = selectedCourse?.id ?? ''
  const validScheduleId = selectedCourse?.schedules.some((s) => s.id === scheduleId) ? scheduleId : ''

  const fetchRequests = useCallback(async () => {
    const token = localStorage.getItem('tq_token')
    setIsLoading(true)
    try {
      const res = await fetch('/api/absence-requests', { credentials: 'include',
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        cache: 'no-store',
      })
      if (res.ok) {
        const data = await res.json()
        setRequests(Array.isArray(data) ? data : [])
      }
    } catch (err) {
      console.error('Failed to fetch absence requests', err)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchRequests()
  }, [fetchRequests])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const qCourseId = params.get('courseId') || ''
    const qScheduleId = params.get('scheduleId') || ''
    const qDate = params.get('date') || ''
    if (qCourseId) setCourseId(qCourseId)
    if (qScheduleId) setScheduleId(qScheduleId)
    if (qDate && /^\d{4}-\d{2}-\d{2}$/.test(qDate)) setSessionDate(qDate)
    if (qCourseId || qScheduleId || qDate) {
      setContextFilter({
        courseId: qCourseId || undefined,
        scheduleId: qScheduleId || undefined,
        date: qDate || undefined,
      })
    }
  }, [])

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false
      if (isStaff && contextFilter) {
        if (contextFilter.courseId && r.courseId !== contextFilter.courseId) return false
        if (contextFilter.date && r.sessionDate !== contextFilter.date) return false
      }
      return true
    })
  }, [requests, statusFilter, isStaff, contextFilter])

  const handleSubmitAbsence = async (e: React.FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    if (!validCourseId || !sessionDate || !reason.trim()) {
      setFeedback({ type: 'error', text: 'Vui lòng chọn lớp, ngày nghỉ và nhập lý do xin vắng.' })
      return
    }
    const token = localStorage.getItem('tq_token')
    setIsSubmitting(true)
    try {
      const res = await fetch('/api/absence-requests', { credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          courseId: validCourseId,
          scheduleId: validScheduleId || null,
          sessionDate,
          reason: reason.trim(),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Không thể gửi đơn xin vắng.' })
        return
      }
      setReason('')
      setFeedback({
        type: 'success',
        text: 'Đã gửi đơn xin vắng mặt tới giảng viên. Khi giảng viên xác nhận, hệ thống sẽ báo qua Gmail của bạn.',
      })
      await fetchRequests()
    } catch {
      setFeedback({ type: 'error', text: 'Lỗi kết nối tới máy chủ.' })
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleReview = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    const token = localStorage.getItem('tq_token')
    setReviewingId(id)
    setFeedback(null)
    try {
      const res = await fetch(`/api/absence-requests/${id}/review`, { credentials: 'include',
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          status,
          instructorNote: noteMap[id] || '',
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Không thể xử lý đơn xin vắng.' })
        return
      }
      const mailNote =
        data.emailSummary?.sent > 0
          ? ' Đã gửi Gmail xác nhận về cho học viên.'
          : !data.emailSummary?.smtpConfigured
          ? ' (Đã lưu xác nhận trên hệ thống; cấu hình SMTP_EMAIL/SMTP_PASSWORD để tự gửi Gmail.)'
          : ''
      setFeedback({
        type: 'success',
        text: `${status === 'APPROVED' ? 'Đã xác nhận đơn xin vắng.' : 'Đã từ chối đơn xin vắng.'}${mailNote}`,
      })
      await fetchRequests()
    } catch {
      setFeedback({ type: 'error', text: 'Lỗi kết nối tới máy chủ.' })
    } finally {
      setReviewingId(null)
    }
  }

  const statusBadge = (status: AbsenceItem['status']) => {
    if (status === 'APPROVED') {
      return (
        <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
          Đã xác nhận
        </span>
      )
    }
    if (status === 'REJECTED') {
      return (
        <span className="px-2.5 py-0.5 rounded-full bg-rose-500/12 text-rose-700 dark:text-rose-300 text-[11px] font-bold">
          Từ chối
        </span>
      )
    }
    return (
      <span className="px-2.5 py-0.5 rounded-full bg-[#fff0e7] dark:bg-[#f05a28]/15 text-[#c9471a] dark:text-[#ff9c78] text-[11px] font-bold">
        Chờ xác nhận
      </span>
    )
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="academy-page-title text-on-surface">
          {isStaff ? 'Xác nhận đơn xin vắng mặt' : 'Xin vắng mặt buổi học'}
        </h1>
        <p className="text-[13px] text-on-surface-variant mt-1">
          {isStaff
            ? 'Xem danh sách học viên báo vắng từng buổi, xác nhận kèm lời nhắn và gửi phản hồi qua email.'
            : 'Báo trước cho giảng viên khi bận không thể tham gia buổi học; kết quả xác nhận sẽ gửi qua email.'}
        </p>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Student Absence Form */}
      {!isStaff && (
        <form onSubmit={handleSubmitAbsence} className="tq-card p-5 space-y-4">
          <h2 className="text-[14.5px] font-bold text-on-surface">Gửi đơn xin nghỉ buổi học</h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1.5">
                Khóa học *
              </label>
              <select
                value={validCourseId}
                onChange={(e) => {
                  setCourseId(e.target.value)
                  setScheduleId('')
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                required
              >
                <option value="">-- Chọn khóa học --</option>
                {studentCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1.5">
                Lớp đã xếp (nếu có)
              </label>
              <select
                value={validScheduleId}
                onChange={(e) => setScheduleId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary disabled:opacity-60"
                disabled={!selectedCourse || !selectedCourse.schedules?.length}
              >
                <option value="">-- Lớp học của bạn --</option>
                {(selectedCourse?.schedules || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.days} · {s.time})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1.5">
                Ngày xin vắng *
              </label>
              <input
                type="date"
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-on-surface-variant mb-1.5">
              Lý do xin vắng *
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ví dụ: Hôm nay em có lịch công tác đột xuất, xin phép nghỉ buổi tối nay và sẽ xem lại video Recording."
              className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
              required
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-primary h-9 px-5 rounded-xl text-xs font-semibold disabled:opacity-50"
            >
              {isSubmitting ? 'Đang gửi…' : 'Gửi đơn xin vắng'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs */}
      {isStaff && contextFilter && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary-container/40 px-4 py-2.5 text-xs">
          <span className="font-medium text-on-surface">
            Đang lọc theo buổi học từ Thời khóa biểu
            {contextFilter.date ? ` · Ngày ${contextFilter.date}` : ''}.
          </span>
          <button
            type="button"
            onClick={() => setContextFilter(null)}
            className="font-bold text-primary hover:underline"
          >
            Xem tất cả đơn
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'ALL' as const, label: `Tất cả (${requests.length})` },
          { id: 'PENDING' as const, label: `Chờ xác nhận (${requests.filter((r) => r.status === 'PENDING').length})` },
          { id: 'APPROVED' as const, label: `Đã xác nhận (${requests.filter((r) => r.status === 'APPROVED').length})` },
          { id: 'REJECTED' as const, label: `Từ chối (${requests.filter((r) => r.status === 'REJECTED').length})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setStatusFilter(t.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
              statusFilter === t.id
                ? 'bg-primary text-on-primary'
                : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Absence Requests List */}
      {isLoading ? (
        <div className="p-10 text-center text-xs text-on-surface-variant">Đang tải danh sách đơn…</div>
      ) : filteredRequests.length === 0 ? (
        <div className="tq-card p-10 text-center text-sm text-on-surface-variant">
          Chưa có đơn xin vắng mặt nào trong mục này.
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredRequests.map((req) => (
            <div key={req.id} className="tq-card p-5 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {statusBadge(req.status)}
                    <span className="text-xs font-semibold text-primary">{req.courseTitle}</span>
                    <span className="text-xs text-on-surface-variant">· Ngày nghỉ: {req.sessionDate}</span>
                  </div>
                  <div className="text-sm font-bold text-on-surface">
                    {req.studentName}{' '}
                    <span className="font-normal text-xs text-on-surface-variant">({req.studentEmail})</span>
                  </div>
                  {req.scheduleName && (
                    <div className="text-xs text-on-surface-variant">Lớp học: {req.scheduleName}</div>
                  )}
                </div>
                <span className="text-[11px] text-on-surface-variant shrink-0 tabular-nums">
                  Gửi lúc {new Date(req.createdAt).toLocaleString('vi-VN')}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-background border border-outline-variant/75 text-xs sm:text-sm text-on-surface">
                <strong>Lý do:</strong> {req.reason}
              </div>

              {req.instructorNote && (
                <div className="p-3.5 rounded-xl bg-primary-container/45 border border-primary/20 text-xs text-on-surface">
                  <strong className="text-primary">Phản hồi của {req.reviewedByName || 'Giảng viên'}:</strong>{' '}
                  {req.instructorNote}
                </div>
              )}

              {isStaff && req.status === 'PENDING' && (
                <div className="pt-3 border-t border-outline-variant/70 flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={noteMap[req.id] || ''}
                    onChange={(e) => setNoteMap((prev) => ({ ...prev, [req.id]: e.target.value }))}
                    placeholder="Ghi chú gửi học viên (vd: Đã duyệt, nhớ xem lại video buổi học nhé)..."
                    className="flex-1 px-3.5 py-2 rounded-xl bg-background border border-outline-variant text-xs text-on-surface focus:outline-none focus:border-primary"
                  />
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleReview(req.id, 'APPROVED')}
                      disabled={reviewingId === req.id}
                      className="btn-primary px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50"
                    >
                      Xác nhận &amp; báo Email
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReview(req.id, 'REJECTED')}
                      disabled={reviewingId === req.id}
                      className="px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold disabled:opacity-50"
                    >
                      Từ chối
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
