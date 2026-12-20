'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ATTENDANCE_STATUS_OPTIONS,
  AttendanceStatus,
  OverrideResponse,
  SessionCompletionResponse,
  SessionDetailResponse,
  SessionOverrideType,
  TIME_SLOTS_15M,
  TimetableSession,
  apiFetch,
  formatDateTimeVi,
  formatDateVi,
  formatEmailSummaryText,
  getSessionBadgeInfo,
  getSessionCode,
  getSessionDateIso,
  getWeekdayViFromIso,
  invalidateAllScheduleCaches,
  parseTimeRange,
} from './types'
import { SessionAssignmentsTab, SessionDocumentsTab } from './SessionResourceTabs'

interface SessionDetailModalProps {
  session: TimetableSession | null
  onClose: () => void
  onMutated: () => void
}

type DetailTab = 'attendance' | 'completion' | 'recordings' | 'documents' | 'assignments' | 'absences' | 'override'

interface AttendanceDraftRow {
  status: AttendanceStatus
  note: string
}

export default function SessionDetailModal({ session, onClose, onMutated }: SessionDetailModalProps) {
  if (!session) return null

  return (
    <SessionDetailPanel
      key={`${session.scheduleId}/${getSessionDateIso(session)}`}
      session={session}
      onClose={onClose}
      onMutated={onMutated}
    />
  )
}

function SessionDetailPanel({
  session,
  onClose,
  onMutated,
}: Omit<SessionDetailModalProps, 'session'> & { session: TimetableSession }) {
  const [activeTab, setActiveTab] = useState<DetailTab>('attendance')
  const [detail, setDetail] = useState<SessionDetailResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [banner, setBanner] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  // Attendance state
  const [attendanceMap, setAttendanceMap] = useState<Record<string, AttendanceDraftRow>>({})
  const [savingAttendance, setSavingAttendance] = useState(false)
  const [selectedCompletionIds, setSelectedCompletionIds] = useState<Set<string>>(() => new Set())
  const [savingCompletion, setSavingCompletion] = useState(false)

  // Recording form state
  const [recTitle, setRecTitle] = useState('')
  const [recUrl, setRecUrl] = useState('')
  const [recDuration, setRecDuration] = useState('')
  const [recSummary, setRecSummary] = useState('')
  const [recNotify, setRecNotify] = useState(true)
  const [savingRec, setSavingRec] = useState(false)

  // Absence review state
  const [absenceNoteMap, setAbsenceNoteMap] = useState<Record<string, string>>({})
  const [reviewingId, setReviewingId] = useState<string | null>(null)

  // Override form state
  const [overrideType, setOverrideType] = useState<SessionOverrideType>('RESCHEDULED')
  const [ovDate, setOvDate] = useState('')
  const [ovStartTime, setOvStartTime] = useState('19:30')
  const [ovEndTime, setOvEndTime] = useState('21:30')
  const [ovRoom, setOvRoom] = useState('')
  const [ovMeetLink, setOvMeetLink] = useState('')
  const [ovNote, setOvNote] = useState('')
  const [ovNotifyEmail, setOvNotifyEmail] = useState(true)
  const [savingOverride, setSavingOverride] = useState(false)
  const [deletingOverride, setDeletingOverride] = useState(false)

  const sessionDateIso = getSessionDateIso(session)
  const scheduleId = session?.scheduleId || ''

  const loadDetail = useCallback(async (schedId: string, dateIso: string, keepDrafts = false) => {
    setLoading(true)
    setError(null)
    try {
      const data = await apiFetch<SessionDetailResponse>(
        `/api/admin/schedules/${encodeURIComponent(schedId)}/session-detail?date=${encodeURIComponent(dateIso)}`
      )
      setDetail(data)
      if (keepDrafts) return

      // Initialize attendance map
      const attDraft: Record<string, AttendanceDraftRow> = {}
      for (const st of data.students || []) {
        attDraft[st.userId] = {
          status: (st.attendanceStatus as AttendanceStatus) || 'PRESENT',
          note: st.attendanceNote || '',
        }
      }
      setAttendanceMap(attDraft)

      // Initialize absence review notes
      const absNotes: Record<string, string> = {}
      for (const req of data.absenceRequests || []) {
        absNotes[req.id] = req.instructorNote || ''
      }
      setAbsenceNoteMap(absNotes)

      // Initialize recording title & override defaults
      const parsedTime = parseTimeRange(data.session?.time || data.schedule?.time || '19:30 - 21:30')
      setOvDate(data.sessionDate || dateIso)
      setOvStartTime(parsedTime.start)
      setOvEndTime(parsedTime.end)
      setOvRoom(data.session?.room || data.schedule?.room || 'Online · Google Meet')
      setOvMeetLink(data.session?.meetLink || data.schedule?.meetLink || '')
      setOvNote(data.session?.note || '')
      setRecTitle(
        `Buổi học ${formatDateVi(data.sessionDate || dateIso)} — ${
          data.schedule?.code || data.schedule?.name || ''
        }`.trim()
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải chi tiết buổi học.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (scheduleId && sessionDateIso) void loadDetail(scheduleId, sessionDateIso)
  }, [scheduleId, sessionDateIso, loadDetail])

  const attendanceCounts = useMemo(() => {
    const counts = { PRESENT: 0, LATE: 0, EXCUSED: 0, ABSENT: 0 }
    Object.values(attendanceMap).forEach((row) => {
      if (counts[row.status] !== undefined) counts[row.status] += 1
    })
    return counts
  }, [attendanceMap])

  const activeSession = detail?.session || session
  const activeSchedule = detail?.schedule
  const badge = getSessionBadgeInfo(activeSession)
  const displayDate = detail?.sessionDate || sessionDateIso

  useEffect(() => {
    setSelectedCompletionIds(new Set())
  }, [displayDate])

  const pendingAbsencesCount = (detail?.absenceRequests || []).filter(
    (r) => r.status === 'PENDING'
  ).length
  const students = detail?.students ?? []
  const selectedStudents = students.filter(
    (student) => student.completionStatus !== 'VERIFIED' && selectedCompletionIds.has(student.userId)
  )

  const handleMarkAllPresent = () => {
    setAttendanceMap((prev) => {
      const next: Record<string, AttendanceDraftRow> = {}
      for (const [uid, val] of Object.entries(prev)) {
        next[uid] = { ...val, status: 'PRESENT' }
      }
      return next
    })
  }

  const handleSaveAttendance = async () => {
    if (!scheduleId || !displayDate) return
    setSavingAttendance(true)
    setBanner(null)
    try {
      const records = (detail?.students || []).map((st) => ({
        userId: st.userId,
        status: attendanceMap[st.userId]?.status || 'PRESENT',
        note: attendanceMap[st.userId]?.note || '',
      }))
      await apiFetch(`/api/admin/schedules/${encodeURIComponent(scheduleId)}/attendance`, {
        method: 'PUT',
        body: { sessionDate: displayDate, records },
      })
      setBanner({
        tone: 'success',
        text: `Đã lưu điểm danh cho ${records.length} học viên buổi ${formatDateVi(displayDate)}.`,
      })
      await loadDetail(scheduleId, displayDate)
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Không thể lưu điểm danh.',
      })
    } finally {
      setSavingAttendance(false)
    }
  }

  const handleSaveCompletion = async (userIds: string[], completed: boolean) => {
    if (!detail || !scheduleId || !displayDate || savingCompletion || userIds.length === 0) return
    setSavingCompletion(true)
    setBanner(null)
    try {
      const result = await apiFetch<SessionCompletionResponse>(
        `/api/admin/schedules/${encodeURIComponent(scheduleId)}/session-completion`,
        {
          method: 'PUT',
          body: {
            sessionDate: displayDate,
            sessionId: activeSession.sessionId ?? undefined,
            sessionNumber: activeSession.sessionNumber ?? undefined,
            curriculumIndex: activeSession.curriculumIndex ?? undefined,
            records: userIds.map((userId) => ({ userId, completed })),
          },
        }
      )
      if (!result?.success) throw new Error('Không nhận được kết quả xác nhận từ máy chủ.')
      setSelectedCompletionIds((previous) => {
        const next = new Set(previous)
        for (const userId of userIds) next.delete(userId)
        return next
      })
      setBanner({
        tone: 'success',
        text: completed
          ? `Đã xác nhận hoàn thành cho ${result.verifiedCount} học viên.`
          : `Đã hủy xác nhận cho ${result.revokedCount} học viên.`,
      })
      await loadDetail(scheduleId, displayDate, true)
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Không thể cập nhật xác nhận hoàn thành.',
      })
    } finally {
      setSavingCompletion(false)
    }
  }

  const handlePostRecording = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!recTitle.trim() || !recUrl.trim()) {
      setBanner({ tone: 'error', text: 'Vui lòng nhập tiêu đề và đường dẫn video buổi học.' })
      return
    }
    const courseId = activeSchedule?.courseId || activeSession.courseId
    if (!courseId) {
      setBanner({ tone: 'error', text: 'Thiếu mã khóa học để đăng video buổi học.' })
      return
    }
    setSavingRec(true)
    setBanner(null)
    try {
      const res = await apiFetch<{ emailSummary?: any }>('/api/recordings', {
        method: 'POST',
        body: {
          courseId,
          scheduleId,
          title: recTitle.trim(),
          sessionDate: displayDate,
          videoUrl: recUrl.trim(),
          duration: recDuration.trim(),
          summary: recSummary.trim(),
          notifyEmail: recNotify,
        },
      })
      const mailText = res?.emailSummary ? ` (${formatEmailSummaryText(res.emailSummary)})` : ''
      setBanner({ tone: 'success', text: `Đã đăng video buổi học thành công.${mailText}` })
      setRecUrl('')
      setRecDuration('')
      setRecSummary('')
      await loadDetail(scheduleId, displayDate)
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Không thể đăng video buổi học.',
      })
    } finally {
      setSavingRec(false)
    }
  }

  const handleReviewAbsence = async (requestId: string, nextStatus: 'APPROVED' | 'REJECTED') => {
    setReviewingId(requestId)
    setBanner(null)
    try {
      const res = await apiFetch<{ emailSummary?: any }>(
        `/api/absence-requests/${encodeURIComponent(requestId)}/review`,
        {
          method: 'PATCH',
          body: {
            status: nextStatus,
            instructorNote: absenceNoteMap[requestId] || '',
          },
        }
      )
      const mailText = res?.emailSummary ? ` (${formatEmailSummaryText(res.emailSummary)})` : ''
      setBanner({
        tone: 'success',
        text: `${
          nextStatus === 'APPROVED' ? 'Đã duyệt đơn xin vắng.' : 'Đã từ chối đơn xin vắng.'
        }${mailText}`,
      })
      await loadDetail(scheduleId, displayDate)
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Không thể xử lý đơn xin vắng.',
      })
    } finally {
      setReviewingId(null)
    }
  }

  const handleCreateOverride = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ovDate) {
      setBanner({ tone: 'error', text: 'Vui lòng chọn ngày áp dụng.' })
      return
    }
    const timeStr = `${ovStartTime} - ${ovEndTime}`
    if (overrideType !== 'CANCELLED' && ovEndTime <= ovStartTime) {
      setBanner({ tone: 'error', text: 'Giờ kết thúc phải lớn hơn giờ bắt đầu.' })
      return
    }
    setSavingOverride(true)
    setBanner(null)
    try {
      const payload = {
        type: overrideType,
        originalDate: overrideType === 'MAKEUP' ? undefined : displayDate,
        sessionDate: overrideType === 'CANCELLED' ? displayDate : ovDate,
        time: timeStr,
        room: ovRoom.trim() || undefined,
        meetLink: ovMeetLink.trim() || undefined,
        note: ovNote.trim() || undefined,
        notifyEmail: ovNotifyEmail,
      }
      const res = await apiFetch<OverrideResponse>(
        `/api/admin/schedules/${encodeURIComponent(scheduleId)}/overrides`,
        {
          method: 'POST',
          body: payload,
        }
      )
      const actionLabel =
        overrideType === 'RESCHEDULED'
          ? 'Đã dời lịch buổi học'
          : overrideType === 'CANCELLED'
            ? 'Đã hủy buổi học'
            : 'Đã tạo buổi học bù'
      const mailText = res.emailSummary ? ` · ${formatEmailSummaryText(res.emailSummary)}` : ''
      setBanner({ tone: 'success', text: `${actionLabel}.${mailText}` })
      invalidateAllScheduleCaches()
      onMutated()
      const nextDateToLoad = overrideType === 'RESCHEDULED' ? ovDate : displayDate
      await loadDetail(scheduleId, nextDateToLoad)
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Không thể lưu thay đổi buổi học.',
      })
    } finally {
      setSavingOverride(false)
    }
  }

  const handleDeleteOverride = async () => {
    const overrideId = activeSession.overrideId
    if (!overrideId) return
    setDeletingOverride(true)
    setBanner(null)
    try {
      await apiFetch(
        `/api/admin/schedules/${encodeURIComponent(scheduleId)}/overrides/${encodeURIComponent(overrideId)}`,
        { method: 'DELETE' }
      )
      setBanner({ tone: 'success', text: 'Đã hoàn tác điều chỉnh buổi học về lịch mặc định.' })
      invalidateAllScheduleCaches()
      onMutated()
      await loadDetail(scheduleId, activeSession.originalDate || displayDate)
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Không thể xóa điều chỉnh buổi học.',
      })
    } finally {
      setDeletingOverride(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Chi tiết buổi học"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 flex h-full w-full max-w-3xl flex-col border-l border-outline-variant bg-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-outline-variant px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-[#BFDCFB] dark:border-[#244E86] bg-[#EAF3FD] dark:bg-[#143560] px-2 py-0.5 font-mono text-xs font-bold text-[#2B71CC] dark:text-[#7DB1F5]">
                {getSessionCode(activeSession)}
              </span>
              {badge.label && (
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.badgeClass}`}
                >
                  {badge.label}
                </span>
              )}
              <span className="text-xs font-semibold text-on-surface-variant tabular-nums">
                {getWeekdayViFromIso(displayDate)}, {formatDateVi(displayDate)} ·{' '}
                {activeSession.time}
              </span>
            </div>
            <h2 className="mt-1.5 text-lg font-bold text-on-surface truncate">
              {activeSession.courseTitle || activeSchedule?.course?.title || 'Chi tiết buổi học'}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-on-surface-variant">
              <span>Phòng: {activeSession.room || activeSchedule?.room || 'Online'}</span>
              {activeSession.meetLink && (
                <a
                  href={activeSession.meetLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                >
                  <span className="material-symbols-outlined text-[15px]">videocam</span>
                  Vào Google Meet
                </a>
              )}
              {activeSession.originalDate && activeSession.originalDate !== displayDate && (
                <span className="text-amber-700 dark:text-amber-300">
                  Dời từ ngày {formatDateVi(activeSession.originalDate)}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-outline-variant text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Action Tabs */}
        <div className="flex flex-wrap items-center gap-x-1 border-b border-outline-variant px-5 pt-2">
          {(
            [
              {
                id: 'attendance',
                label: 'Điểm danh',
                icon: 'how_to_reg',
                count: detail?.students?.length ?? 0,
              },
              {
                id: 'completion',
                label: 'Xác nhận hoàn thành',
                icon: 'verified',
              },
              {
                id: 'recordings',
                label: 'Video buổi học',
                icon: 'video_library',
                count: detail?.recordings?.length ?? 0,
              },
              {
                id: 'documents',
                label: 'Tài liệu',
                icon: 'folder',
                count: detail?.documents?.length,
              },
              {
                id: 'assignments',
                label: 'Bài tập',
                icon: 'assignment',
                count: detail?.assignments?.length,
              },
              {
                id: 'absences',
                label: 'Đơn xin vắng',
                icon: 'event_busy',
                count: detail?.absenceRequests?.length ?? 0,
                highlight: pendingAbsencesCount > 0,
              },
              {
                id: 'override',
                label: 'Dời / Hủy / Học bù',
                icon: 'edit_calendar',
              },
            ] as {
              id: DetailTab
              label: string
              icon: string
              count?: number
              highlight?: boolean
            }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={activeTab === tab.id}
              disabled={(savingCompletion && tab.id !== 'completion') ||
                (tab.id === 'completion' && (savingAttendance || savingRec || Boolean(reviewingId) || savingOverride || deletingOverride))}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 py-2.5 text-xs font-bold transition-colors ${
                activeTab === tab.id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">{tab.icon}</span>
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    tab.highlight
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                      : 'bg-surface-container text-on-surface-variant'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {banner && (
            <div
              role={banner.tone === 'error' ? 'alert' : 'status'}
              className={`flex items-start justify-between gap-2 rounded-xl border p-3 text-xs font-medium ${
                banner.tone === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200'
                  : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200'
              }`}
            >
              <span>{banner.text}</span>
              <button
                type="button"
                onClick={() => setBanner(null)}
                className="shrink-0 opacity-70 hover:opacity-100"
              >
                ✕
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-14 rounded-xl border border-outline-variant bg-surface-container/60 animate-pulse"
                />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/60 dark:bg-rose-950/20 p-6 text-center space-y-3">
              <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">{error}</p>
              <button
                type="button"
                onClick={() => loadDetail(scheduleId, displayDate, Boolean(detail) && activeTab === 'completion')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface px-4 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[15px]">refresh</span>
                Thử lại
              </button>
            </div>
          ) : activeTab === 'attendance' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-outline-variant bg-surface-container/40 px-4 py-3">
                <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                    Có mặt: {attendanceCounts.PRESENT}
                  </span>
                  <span className="font-semibold text-amber-700 dark:text-amber-300">
                    Đi muộn: {attendanceCounts.LATE}
                  </span>
                  <span className="font-semibold text-[#2B71CC] dark:text-[#7DB1F5]">
                    Có phép: {attendanceCounts.EXCUSED}
                  </span>
                  <span className="font-semibold text-rose-700 dark:text-rose-300">
                    Vắng: {attendanceCounts.ABSENT}
                  </span>
                </div>
                {(detail?.students?.length ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllPresent}
                    className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1 text-xs font-semibold text-on-surface hover:bg-surface-container"
                  >
                    Đánh dấu tất cả Có mặt
                  </button>
                )}
              </div>

              {(detail?.students?.length ?? 0) === 0 ? (
                <div className="rounded-xl border border-dashed border-outline-variant p-8 text-center text-xs text-on-surface-variant">
                  Chưa có học viên nào trong lớp này để điểm danh.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {(detail?.students || []).map((st) => {
                    const row = attendanceMap[st.userId] || { status: 'PRESENT', note: '' }
                    return (
                      <div
                        key={st.userId}
                        className="rounded-xl border border-outline-variant bg-surface p-3.5 space-y-2.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-on-surface truncate">
                              {st.name}
                            </div>
                            <div className="text-xs text-on-surface-variant truncate">
                              {st.email}
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {ATTENDANCE_STATUS_OPTIONS.map((opt) => {
                              const isSelected = row.status === opt.value
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() =>
                                    setAttendanceMap((prev) => ({
                                      ...prev,
                                      [st.userId]: { ...row, status: opt.value },
                                    }))
                                  }
                                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                                    isSelected
                                      ? opt.activeClass
                                      : 'border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface'
                                  }`}
                                >
                                  {opt.shortLabel}
                                </button>
                              )
                            })}
                          </div>
                        </div>
                        <input
                          type="text"
                          value={row.note}
                          onChange={(e) =>
                            setAttendanceMap((prev) => ({
                              ...prev,
                              [st.userId]: { ...row, note: e.target.value },
                            }))
                          }
                          placeholder="Ghi chú điểm danh (tùy chọn)..."
                          className="w-full rounded-lg border border-outline-variant bg-surface-container/30 px-3 py-1.5 text-xs text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary"
                        />
                      </div>
                    )
                  })}

                  <div className="flex justify-end pt-2">
                    <button
                      type="button"
                      disabled={savingAttendance}
                      onClick={handleSaveAttendance}
                      className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-[16px]">save</span>
                      {savingAttendance ? 'Đang lưu...' : 'Lưu bảng điểm danh'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : activeTab === 'completion' ? (
            <section className="space-y-3" aria-labelledby="session-completion-heading">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-container/40 px-4 py-3">
                <div>
                  <h3 id="session-completion-heading" className="text-sm font-bold text-on-surface">
                    Mã lớp {activeSchedule?.code || getSessionCode(activeSession)}
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    {students.filter((student) => student.completionStatus === 'VERIFIED').length}/{students.length} học viên đã được xác nhận
                  </p>
                </div>
                {students.length > 0 && (
                  <button
                    type="button"
                    disabled={savingCompletion || selectedStudents.length === 0}
                    onClick={() => handleSaveCompletion(selectedStudents.map((student) => student.userId), true)}
                    className="btn-primary rounded-xl px-4 py-2.5 text-xs font-bold disabled:opacity-50"
                  >
                    {savingCompletion ? 'Đang lưu...' : 'Xác nhận hoàn thành đã chọn'}
                    {selectedStudents.length > 0 && ` (${selectedStudents.length})`}
                  </button>
                )}
              </div>
              {students.length === 0 ? (
                <p className="rounded-xl border border-dashed border-outline-variant p-8 text-center text-sm text-on-surface-variant">
                  Chưa có học viên nào trong lớp này.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {students.map((student) => {
                    const isVerified = student.completionStatus === 'VERIFIED'
                    return (
                      <li key={student.userId} className="flex items-start gap-3 rounded-xl border border-outline-variant bg-surface p-3.5">
                        {!isVerified && (
                          <input
                            type="checkbox"
                            aria-label={`Chọn học viên ${student.name} (${student.studentCode || student.email})`}
                            checked={selectedCompletionIds.has(student.userId)}
                            disabled={savingCompletion}
                            onChange={(event) => {
                              const checked = event.target.checked
                              setSelectedCompletionIds((previous) => {
                                const next = new Set(previous)
                                if (checked) next.add(student.userId)
                                else next.delete(student.userId)
                                return next
                              })
                            }}
                            className="mt-1 h-4 w-4 shrink-0 rounded border-outline-variant text-primary focus:ring-primary"
                          />
                        )}
                        <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="break-words text-sm font-semibold text-on-surface">{student.name}</p>
                            <p className="text-xs text-on-surface-variant">Mã học viên: {student.studentCode || 'Chưa có mã'}</p>
                            <p className="break-all text-xs text-on-surface-variant">{student.email}</p>
                            <p className={`mt-2 inline-flex items-center gap-1 text-xs font-semibold ${isVerified ? 'text-emerald-700 dark:text-emerald-300' : 'text-on-surface-variant'}`}>
                              <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
                                {isVerified ? 'check_circle' : 'pending'}
                              </span>
                              {isVerified ? 'Đã xác nhận' : 'Chưa xác nhận'}
                            </p>
                            {isVerified && (
                              <div className="space-y-1 text-xs text-on-surface-variant">
                                {student.verifiedByName && <p>Người xác nhận: {student.verifiedByName}</p>}
                                {student.verifiedAt && (
                                  <p>Thời điểm: <time dateTime={student.verifiedAt}>{formatDateTimeVi(student.verifiedAt)}</time></p>
                                )}
                                {student.completionNote && <p className="break-words">Ghi chú: {student.completionNote}</p>}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            aria-label={`${isVerified ? 'Hủy xác nhận' : 'Xác nhận hoàn thành'} cho ${student.name}`}
                            disabled={savingCompletion}
                            onClick={() => handleSaveCompletion([student.userId], !isVerified)}
                            className="rounded-lg border border-outline-variant px-3 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container disabled:opacity-50"
                          >
                            {isVerified ? 'Hủy xác nhận' : 'Xác nhận hoàn thành'}
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          ) : activeTab === 'recordings' ? (
            <div className="space-y-5">
              {/* Existing recordings */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                  Video đã đăng cho buổi này ({detail?.recordings?.length ?? 0})
                </h3>
                {(detail?.recordings?.length ?? 0) === 0 ? (
                  <div className="rounded-xl border border-dashed border-outline-variant p-5 text-center text-xs text-on-surface-variant">
                    Chưa có video nào được đăng cho buổi học ngày {formatDateVi(displayDate)}.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {(detail?.recordings || []).map((rec) => (
                      <div
                        key={rec.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface p-3.5"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-on-surface">{rec.title}</div>
                          <div className="text-xs text-on-surface-variant mt-0.5">
                            {rec.duration ? `Thời lượng: ${rec.duration} · ` : ''}
                            Ngày {formatDateVi(rec.sessionDate)}
                          </div>
                          {rec.summary && (
                            <p className="text-xs text-on-surface-variant mt-1 line-clamp-2">
                              {rec.summary}
                            </p>
                          )}
                        </div>
                        <a
                          href={rec.videoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-primary inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                        >
                          <span className="material-symbols-outlined text-[16px]">play_circle</span>
                          Mở video
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Post new recording form */}
              <form
                onSubmit={handlePostRecording}
                className="rounded-xl border border-outline-variant bg-surface-container/35 p-4 space-y-3.5"
              >
                <h3 className="text-sm font-bold text-on-surface">Đăng video buổi học mới</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-on-surface mb-1">
                      Tiêu đề video <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={recTitle}
                      onChange={(e) => setRecTitle(e.target.value)}
                      placeholder="VD: Buổi 4 — Ngữ pháp HSK2 & Luyện nghe"
                      className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-on-surface mb-1">
                      Đường dẫn video (YouTube / Google Drive) <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="url"
                      required
                      value={recUrl}
                      onChange={(e) => setRecUrl(e.target.value)}
                      placeholder="https://drive.google.com/file/d/... hoặc https://youtu.be/..."
                      className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-on-surface mb-1">
                      Thời lượng
                    </label>
                    <input
                      type="text"
                      value={recDuration}
                      onChange={(e) => setRecDuration(e.target.value)}
                      placeholder="VD: 1h 45p"
                      className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-on-surface mb-1">
                      Ngày buổi học
                    </label>
                    <input
                      type="text"
                      disabled
                      value={formatDateVi(displayDate)}
                      className="w-full rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-xs tabular-nums text-on-surface-variant"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-on-surface mb-1">
                      Tóm tắt nội dung buổi học
                    </label>
                    <textarea
                      rows={2}
                      value={recSummary}
                      onChange={(e) => setRecSummary(e.target.value)}
                      placeholder="Các điểm kiến thức trọng tâm, bài tập về nhà..."
                      className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-on-surface cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recNotify}
                      onChange={(e) => setRecNotify(e.target.checked)}
                      className="rounded border-outline-variant text-primary focus:ring-primary"
                    />
                    Gửi email báo có video mới cho học viên trong lớp
                  </label>
                  <button
                    type="submit"
                    disabled={savingRec}
                    className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[16px]">upload</span>
                    {savingRec ? 'Đang đăng...' : 'Đăng video buổi học'}
                  </button>
                </div>
              </form>
            </div>
          ) : activeTab === 'absences' ? (
            <div className="space-y-3">
              {(detail?.absenceRequests?.length ?? 0) === 0 ? (
                <div className="rounded-xl border border-dashed border-outline-variant p-8 text-center text-xs text-on-surface-variant">
                  Không có đơn xin vắng nào cho buổi học ngày {formatDateVi(displayDate)}.
                </div>
              ) : (
                (detail?.absenceRequests || []).map((req) => (
                  <div
                    key={req.id}
                    className="rounded-xl border border-outline-variant bg-surface p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-on-surface">{req.studentName}</div>
                        {req.studentEmail && (
                          <div className="text-xs text-on-surface-variant">{req.studentEmail}</div>
                        )}
                      </div>
                      <span
                        className={`inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          req.status === 'APPROVED'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                            : req.status === 'REJECTED'
                              ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300'
                              : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300'
                        }`}
                      >
                        {req.status === 'APPROVED'
                          ? 'Đã duyệt'
                          : req.status === 'REJECTED'
                            ? 'Đã từ chối'
                            : 'Chờ duyệt'}
                      </span>
                    </div>

                    <div className="rounded-lg bg-surface-container/50 px-3 py-2 text-xs text-on-surface">
                      <span className="font-semibold">Lý do:</span> {req.reason}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={absenceNoteMap[req.id] ?? ''}
                        onChange={(e) =>
                          setAbsenceNoteMap((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        placeholder="Phản hồi của giảng viên (tùy chọn)..."
                        className="flex-1 rounded-lg border border-outline-variant bg-surface px-3 py-1.5 text-xs text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={reviewingId === req.id}
                          onClick={() => handleReviewAbsence(req.id, 'APPROVED')}
                          className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                        >
                          Duyệt
                        </button>
                        <button
                          type="button"
                          disabled={reviewingId === req.id}
                          onClick={() => handleReviewAbsence(req.id, 'REJECTED')}
                          className="rounded-lg border border-rose-300 dark:border-rose-500/40 px-3 py-1.5 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50"
                        >
                          Từ chối
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : activeTab === 'documents' ? (
            <SessionDocumentsTab
              documents={detail?.documents}
              courseId={activeSchedule?.courseId || activeSession.courseId || ''}
              scheduleId={activeSession.scheduleId}
              classLabel={activeSchedule?.code || activeSchedule?.name || 'lớp này'}
              onSaved={(text) => {
                setBanner({ tone: 'success', text })
                void loadDetail(activeSession.scheduleId, displayDate, true)
              }}
            />
          ) : activeTab === 'assignments' ? (
            <SessionAssignmentsTab
              assignments={detail?.assignments}
              scheduleId={activeSession.scheduleId}
              classLabel={activeSchedule?.code || activeSchedule?.name || 'lớp này'}
              sessionDate={displayDate}
              onSaved={(text) => {
                setBanner({ tone: 'success', text })
                void loadDetail(activeSession.scheduleId, displayDate, true)
              }}
            />
          ) : (
            <div className="space-y-5">
              {activeSession.overrideId && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs">
                  <div>
                    <p className="font-bold text-amber-900 dark:text-amber-200">
                      Buổi học này đang có điều chỉnh riêng ({badge.label || activeSession.overrideType})
                    </p>
                    {activeSession.note && (
                      <p className="text-amber-800 dark:text-amber-300 mt-0.5">
                        Ghi chú: {activeSession.note}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={deletingOverride}
                    onClick={handleDeleteOverride}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400 bg-surface px-3 py-1.5 font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100/50 disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[15px]">undo</span>
                    {deletingOverride ? 'Đang hoàn tác...' : 'Hoàn tác về lịch gốc'}
                  </button>
                </div>
              )}

              <form
                onSubmit={handleCreateOverride}
                className="rounded-xl border border-outline-variant bg-surface-container/35 p-4 space-y-4"
              >
                <div>
                  <label className="block text-xs font-bold text-on-surface mb-2">
                    Chọn thao tác điều chỉnh buổi học
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(
                      [
                        {
                          value: 'RESCHEDULED',
                          label: 'Dời lịch buổi này',
                          desc: 'Chuyển sang ngày/giờ mới',
                          icon: 'schedule_send',
                        },
                        {
                          value: 'CANCELLED',
                          label: 'Hủy buổi học',
                          desc: 'Báo nghỉ buổi ngày này',
                          icon: 'event_busy',
                        },
                        {
                          value: 'MAKEUP',
                          label: 'Tạo buổi học bù',
                          desc: 'Thêm 1 buổi bổ sung',
                          icon: 'add_circle',
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setOverrideType(opt.value)}
                        className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${
                          overrideType === opt.value
                            ? 'border-primary bg-primary-container/60 text-on-surface'
                            : 'border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <span className="material-symbols-outlined text-[16px] text-primary">
                            {opt.icon}
                          </span>
                          {opt.label}
                        </div>
                        <span className="text-[11px] opacity-80">{opt.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {overrideType !== 'CANCELLED' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-on-surface mb-1">
                        {overrideType === 'RESCHEDULED' ? 'Ngày học mới' : 'Ngày học bù'} *
                      </label>
                      <input
                        type="date"
                        required
                        value={ovDate}
                        onChange={(e) => setOvDate(e.target.value)}
                        className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs tabular-nums text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-on-surface mb-1">
                        Giờ bắt đầu
                      </label>
                      <select
                        value={ovStartTime}
                        onChange={(e) => setOvStartTime(e.target.value)}
                        className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs tabular-nums text-on-surface"
                      >
                        {TIME_SLOTS_15M.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-on-surface mb-1">
                        Giờ kết thúc
                      </label>
                      <select
                        value={ovEndTime}
                        onChange={(e) => setOvEndTime(e.target.value)}
                        className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs tabular-nums text-on-surface"
                      >
                        {TIME_SLOTS_15M.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-on-surface mb-1">
                        Phòng học
                      </label>
                      <input
                        type="text"
                        value={ovRoom}
                        onChange={(e) => setOvRoom(e.target.value)}
                        className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-on-surface mb-1">
                        Link Meet (nếu đổi phòng)
                      </label>
                      <input
                        type="url"
                        value={ovMeetLink}
                        onChange={(e) => setOvMeetLink(e.target.value)}
                        placeholder="https://meet.google.com/..."
                        className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">
                    Lý do / Ghi chú gửi học viên
                  </label>
                  <textarea
                    rows={2}
                    value={ovNote}
                    onChange={(e) => setOvNote(e.target.value)}
                    placeholder="VD: Dời buổi học sang Thứ 7 do trùng lịch nghỉ lễ..."
                    className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-on-surface cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ovNotifyEmail}
                      onChange={(e) => setOvNotifyEmail(e.target.checked)}
                      className="rounded border-outline-variant text-primary focus:ring-primary"
                    />
                    Gửi email thông báo thay đổi lịch cho học viên trong lớp
                  </label>
                  <button
                    type="submit"
                    disabled={savingOverride}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-50 ${
                      overrideType === 'CANCELLED'
                        ? 'bg-rose-600 hover:bg-rose-700'
                        : 'btn-primary'
                    }`}
                  >
                    {savingOverride
                      ? 'Đang xử lý...'
                      : overrideType === 'RESCHEDULED'
                        ? 'Xác nhận dời lịch'
                        : overrideType === 'CANCELLED'
                          ? 'Xác nhận hủy buổi'
                          : 'Tạo buổi học bù'}
                  </button>
                </div>
              </form>

              {/* Recent email logs */}
              {(detail?.recentEmailLogs?.length ?? 0) > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                    Lịch sử email gần đây
                  </h4>
                  <div className="divide-y divide-outline-variant rounded-xl border border-outline-variant bg-surface text-xs">
                    {(detail?.recentEmailLogs || []).slice(0, 6).map((log, i) => (
                      <div key={log.id || i} className="flex items-center justify-between gap-2 px-3.5 py-2">
                        <div className="min-w-0">
                          <div className="font-medium text-on-surface truncate">
                            {log.subject || 'Thông báo lịch học'}
                          </div>
                          <div className="text-[11px] text-on-surface-variant truncate">
                            {log.recipient || log.to || '—'} ·{' '}
                            {formatDateTimeVi(log.sentAt || log.createdAt)}
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-surface-container px-2 py-0.5 text-[10px] font-semibold text-on-surface-variant">
                          {log.status || 'LOGGED'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
