'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useRole } from '@/context/RoleContext'
import { useCourses } from '@/hooks/useCourses'
import { teachesClass } from '@/lib/courseDelivery'

interface RecordingItem {
  id: string
  courseId: string
  courseTitle: string
  scheduleId?: string | null
  title: string
  sessionDate: string
  videoUrl: string
  duration?: string | null
  summary?: string | null
  instructorId?: string | null
  instructorName: string
  createdAt: string
}

function getEmbedUrl(url: string): string | null {
  if (!url) return null
  const yt = url.match(/^.*(youtu\.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/)
  if (yt && yt[2] && yt[2].length === 11) {
    return `https://www.youtube.com/embed/${yt[2]}?rel=0`
  }
  const drive = url.match(/drive\.google\.com\/file\/d\/([^/]+)/)
  if (drive && drive[1]) {
    return `https://drive.google.com/file/d/${drive[1]}/preview`
  }
  return null
}

export default function RecordingsPage() {
  const { user, role } = useRole()
  const { courses } = useCourses()
  const isStaff = role === 'ADMIN' || role === 'INSTRUCTOR'
  // Giảng viên đăng được cho khóa mình phụ trách, hoặc khóa có lớp mình dạy riêng.
  const ownCourses = role !== 'INSTRUCTOR'
    ? courses
    : courses.filter((c) => (user?.id && c.instructorId === user.id) || c.schedules?.some((s) => teachesClass(s, c, user?.id)))

  const [recordings, setRecordings] = useState<RecordingItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [selectedCourseFilter, setSelectedCourseFilter] = useState('ALL')
  const [activeVideo, setActiveVideo] = useState<RecordingItem | null>(null)

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editing, setEditing] = useState<RecordingItem | null>(null)
  const [courseId, setCourseId] = useState('')
  const [scheduleIdParam, setScheduleIdParam] = useState<string>('')
  const [dateParam, setDateParam] = useState<string>('')
  const [title, setTitle] = useState('')
  const [sessionDate, setSessionDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [videoUrl, setVideoUrl] = useState('')
  const [duration, setDuration] = useState('')
  const [summary, setSummary] = useState('')
  const [notifyEmail, setNotifyEmail] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const fetchRecordings = useCallback(async () => {
    const token = localStorage.getItem('tq_token')
    if (!token) return
    setIsLoading(true)
    try {
      const res = await fetch('/api/recordings', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      if (res.ok) {
        const data = await res.json()
        setRecordings(Array.isArray(data) ? data : [])
      }
    } catch (err) {
      console.error('Failed to fetch recordings', err)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchRecordings()
  }, [fetchRecordings])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const qCourseId = params.get('courseId')
    const qScheduleId = params.get('scheduleId')
    const qDate = params.get('date')
    if (qCourseId) {
      setSelectedCourseFilter(qCourseId)
      setCourseId(qCourseId)
    }
    if (qScheduleId) {
      setScheduleIdParam(qScheduleId)
    }
    if (qDate && /^\d{4}-\d{2}-\d{2}$/.test(qDate)) {
      setDateParam(qDate)
      setSessionDate(qDate)
    }
  }, [])

  const formCourse = courses.find((c) => c.id === courseId)
  const formClasses = (formCourse?.schedules ?? []).filter(
    (s) => role !== 'INSTRUCTOR' || teachesClass(s, formCourse!, user?.id)
  )
  // Không phụ trách khóa thì máy chủ chỉ cho đăng vào lớp mình dạy.
  const classRequired = role === 'INSTRUCTOR' && formCourse?.instructorId !== user?.id
  const formScheduleId = formClasses.some((s) => s.id === scheduleIdParam)
    ? scheduleIdParam
    : classRequired && formClasses.length === 1 ? formClasses[0].id : ''

  const sessionDateFilter = isStaff ? '' : dateParam
  const filteredRecordings = useMemo(() => recordings.filter((recording) => {
    if (selectedCourseFilter !== 'ALL' && recording.courseId !== selectedCourseFilter) return false
    if (!sessionDateFilter) return true
    return recording.sessionDate.slice(0, 10) === sessionDateFilter &&
      (!scheduleIdParam || recording.scheduleId === scheduleIdParam)
  }), [recordings, selectedCourseFilter, sessionDateFilter, scheduleIdParam])

  const openCreate = () => {
    setEditing(null)
    setCourseId(
      ownCourses.some((c) => c.id === selectedCourseFilter) ? selectedCourseFilter : ownCourses[0]?.id || ''
    )
    setTitle('')
    setSessionDate(dateParam || new Date().toISOString().slice(0, 10))
    setVideoUrl('')
    setDuration('')
    setSummary('')
    setNotifyEmail(true)
    setFeedback(null)
    setIsModalOpen(true)
  }

  const openEdit = (rec: RecordingItem) => {
    setEditing(rec)
    setCourseId(rec.courseId)
    setTitle(rec.title)
    setSessionDate(rec.sessionDate)
    setVideoUrl(rec.videoUrl)
    setDuration(rec.duration || '')
    setSummary(rec.summary || '')
    setNotifyEmail(false)
    setFeedback(null)
    setIsModalOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    const token = localStorage.getItem('tq_token')
    if (!token) return
    setIsSaving(true)
    setFeedback(null)
    try {
      const url = editing ? `/api/recordings/${editing.id}` : '/api/recordings'
      const method = editing ? 'PUT' : 'POST'
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          courseId,
          scheduleId: editing ? undefined : formScheduleId || undefined,
          title,
          sessionDate,
          videoUrl,
          duration,
          summary,
          notifyEmail,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Không thể lưu video buổi học.' })
        return
      }
      setIsModalOpen(false)
      const mailNote =
        data.emailSummary && data.emailSummary.total > 0
          ? data.emailSummary.sent > 0
            ? ` Đã gửi Gmail báo cho ${data.emailSummary.sent} học viên trong lớp.`
            : data.emailSummary.reason
            ? ` (${data.emailSummary.reason})`
            : ''
          : ''
      setFeedback({
        type: 'success',
        text: `${editing ? 'Đã cập nhật buổi Recording.' : 'Đã đăng buổi Recording mới.'}${mailNote}`,
      })
      await fetchRecordings()
    } catch {
      setFeedback({ type: 'error', text: 'Lỗi kết nối tới máy chủ.' })
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async (rec: RecordingItem) => {
    if (!confirm(`Xóa video buổi học "${rec.title}"?`)) return
    const token = localStorage.getItem('tq_token')
    if (!token) return
    try {
      const res = await fetch(`/api/recordings/${rec.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) {
        if (activeVideo?.id === rec.id) setActiveVideo(null)
        await fetchRecordings()
      }
    } catch (err) {
      console.error(err)
    }
  }

  const canModify = (rec: RecordingItem) => {
    if (role === 'ADMIN') return true
    if (role === 'INSTRUCTOR' && rec.instructorId === user?.id) return ownCourses.some((c) => c.id === rec.courseId)
    return false
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="academy-page-title text-on-surface">
            Video buổi học (Recording)
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {isStaff
              ? 'Đăng lại video ghi hình các buổi học để học viên vắng mặt hoặc ôn bài có thể xem lại ngay.'
              : 'Xem lại toàn bộ video ghi hình các buổi học của lớp bạn đang theo học.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto min-w-0">
          {ownCourses.length > 0 && (
            <select
              value={selectedCourseFilter}
              onChange={(event) => {
                setSelectedCourseFilter(event.target.value)
                if (sessionDateFilter) {
                  setDateParam('')
                  setActiveVideo(null)
                }
              }}
              className="w-full sm:w-auto max-w-full min-w-0 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              <option value="ALL">Tất cả lớp học</option>
              {ownCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          )}

          {isStaff && (
            <button
              onClick={openCreate}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#18392A] hover:bg-emerald-900 text-white text-sm font-bold"
            >
              <span className="material-symbols-outlined text-[18px]">video_call</span>
              Đăng buổi Recording
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Active Embedded Video Player */}
      {activeVideo && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                {activeVideo.courseTitle} · Ngày {activeVideo.sessionDate}
              </div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                {activeVideo.title}
              </h2>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={activeVideo.videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Mở tab mới
              </a>
              <button
                onClick={() => setActiveVideo(null)}
                className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
          </div>
          <div className="aspect-video bg-black">
            {getEmbedUrl(activeVideo.videoUrl) ? (
              <iframe
                src={getEmbedUrl(activeVideo.videoUrl)!}
                className="w-full h-full"
                allow="autoplay; fullscreen"
                allowFullScreen
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-white p-6 text-center gap-3">
                <span className="material-symbols-outlined text-5xl text-slate-400">smart_display</span>
                <p className="text-sm text-slate-300">
                  Liên kết video này mở trực tiếp trên trình duyệt ngoài.
                </p>
                <a
                  href={activeVideo.videoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-bold"
                >
                  Mở video buổi học
                </a>
              </div>
            )}
          </div>
          {activeVideo.summary && (
            <div className="p-4 text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/40">
              <strong className="text-slate-900 dark:text-white">Tóm tắt buổi học: </strong>
              {activeVideo.summary}
            </div>
          )}
        </div>
      )}

      {sessionDateFilter && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-outline-variant bg-surface px-4 py-2 text-sm">
          <p className="font-semibold">Video ngày {sessionDateFilter.split('-').reverse().join('/')}</p>
          <button type="button" onClick={() => setDateParam('')}
            className="min-h-10 rounded-md px-2 font-semibold text-on-surface underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
            Xem các buổi khác
          </button>
        </div>
      )}

      {/* Recordings Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-48 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
          ))}
        </div>
      ) : filteredRecordings.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center space-y-2">
          <span className="material-symbols-outlined text-5xl text-slate-400">video_library</span>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {sessionDateFilter ? 'Chưa có video cho buổi học này' : 'Chưa có video buổi học nào'}
          </h3>
          <p className="text-sm text-slate-500">
            {isStaff
              ? 'Bấm "Đăng buổi Recording" để tải link buổi học cho học viên xem lại.'
              : 'Khi giảng viên đăng video ghi hình cho lớp bạn đang học, video sẽ xuất hiện ngay tại đây.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredRecordings.map((rec) => (
            <div
              key={rec.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-emerald-700/40 transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-bold truncate">
                    {rec.courseTitle}
                  </span>
                  <span className="text-slate-500 shrink-0">{rec.sessionDate}</span>
                </div>

                <h3 className="text-base font-extrabold text-slate-900 dark:text-white line-clamp-2">
                  {rec.title}
                </h3>

                <div className="flex items-center gap-3 text-xs text-slate-500">
                  <span>GV: {rec.instructorName}</span>
                  {rec.duration && <span>· {rec.duration}</span>}
                </div>

                {rec.summary && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                    {rec.summary}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <button
                  onClick={() => {
                    setActiveVideo(rec)
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#18392A] hover:bg-emerald-900 text-white text-xs font-bold"
                >
                  <span className="material-symbols-outlined text-[16px]">play_circle</span>
                  Xem buổi học
                </button>

                {canModify(rec) && (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEdit(rec)}
                      className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Sửa"
                    >
                      <span className="material-symbols-outlined text-[16px]">edit</span>
                    </button>
                    <button
                      onClick={() => handleDelete(rec)}
                      className="w-8 h-8 rounded-lg border border-red-200 dark:border-red-900/50 flex items-center justify-center text-red-600 hover:bg-red-50"
                      title="Xóa"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Upload / Edit Recording Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {editing ? 'Chỉnh sửa buổi Recording' : 'Đăng video Recording buổi học'}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              {!editing && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Khóa học *
                  </label>
                  <select
                    value={courseId}
                    onChange={(e) => {
                      setCourseId(e.target.value)
                      setScheduleIdParam('')
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                    required
                  >
                    <option value="">-- Chọn khóa học --</option>
                    {ownCourses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {!editing && formCourse && (formClasses.length > 0 || classRequired) && (
                <div>
                  <label htmlFor="recording-class" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Lớp học{classRequired ? ' *' : ''}
                  </label>
                  <select
                    id="recording-class"
                    value={formScheduleId}
                    onChange={(e) => setScheduleIdParam(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                    required={classRequired}
                  >
                    <option value="">{classRequired ? '-- Chọn lớp --' : 'Cả khóa (không gắn lớp)'}</option>
                    {formClasses.map((s) => (
                      <option key={s.id} value={s.id}>
                        {[s.name, s.days, s.time].filter(Boolean).join(' · ')}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Tiêu đề buổi học *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: Buổi 4 — Thực hành đọc chỉ số & tối ưu ngân sách"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Ngày học *
                  </label>
                  <input
                    type="date"
                    value={sessionDate}
                    onChange={(e) => setSessionDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Thời lượng (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    placeholder="Ví dụ: 01:45:00"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Link video (Google Drive / YouTube không công khai / link video) *
                </label>
                <input
                  type="url"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://drive.google.com/file/d/... hoặc https://www.youtube.com/watch?v=..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Tóm tắt nội dung buổi học &amp; bài tập về nhà
                </label>
                <textarea
                  rows={3}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Ghi chú các điểm trọng tâm để học viên vắng mặt dễ theo kịp..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>

              {!editing && (
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyEmail}
                    onChange={(e) => setNotifyEmail(e.target.checked)}
                    className="rounded text-emerald-700"
                  />
                  Tự động gửi Gmail thông báo có video buổi học mới cho học viên trong lớp
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 rounded-xl bg-[#18392A] hover:bg-emerald-900 text-white text-sm font-bold disabled:opacity-50"
                >
                  {isSaving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Đăng buổi Recording'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
