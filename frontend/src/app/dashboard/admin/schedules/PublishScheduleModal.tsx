'use client'

import React, { useMemo, useState } from 'react'
import type { AdminScheduleItem, PublishScheduleResult } from './types'
import { formatDateTimeVi } from './types'

interface PublishScheduleModalProps {
  open: boolean
  onClose: () => void
  schedules: AdminScheduleItem[]
  semesterFilter: string
  courseFilter: string
  scheduleFilter: string
  courseTitle?: string | null
  targetSingleSchedule?: AdminScheduleItem | null
  onPublished: (result: PublishScheduleResult) => Promise<void> | void
}

export default function PublishScheduleModal({
  open,
  onClose,
  schedules,
  semesterFilter,
  courseFilter,
  scheduleFilter,
  courseTitle,
  targetSingleSchedule,
  onPublished,
}: PublishScheduleModalProps) {
  const [publishMode, setPublishMode] = useState<'draft_only' | 'all_filtered'>('draft_only')
  const [notifyEmail, setNotifyEmail] = useState(true)
  const [isPublishing, setIsPublishing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<PublishScheduleResult | null>(null)

  const eligibleSchedules = useMemo(() => {
    if (targetSingleSchedule) {
      return targetSingleSchedule.status === 'CANCELLED' ? [] : [targetSingleSchedule]
    }
    return schedules.filter((s) => s.status !== 'CANCELLED')
  }, [schedules, targetSingleSchedule])

  const draftSchedules = useMemo(
    () => eligibleSchedules.filter((s) => !s.isPublished),
    [eligibleSchedules]
  )

  const targets = useMemo(() => {
    if (targetSingleSchedule) return eligibleSchedules
    if (publishMode === 'draft_only' && draftSchedules.length > 0) return draftSchedules
    return eligibleSchedules
  }, [targetSingleSchedule, publishMode, draftSchedules, eligibleSchedules])

  const totalRecipientsEstimate = useMemo(
    () => targets.reduce((sum, item) => sum + (item.enrolledCount || 0), 0),
    [targets]
  )

  if (!open) return null

  const scopeDescription = targetSingleSchedule
    ? `Lớp học phần ${targetSingleSchedule.code ? `[${targetSingleSchedule.code}] ` : ''}${targetSingleSchedule.name}`
    : [
        semesterFilter !== 'ALL' ? `Đợt ${semesterFilter}` : 'Tất cả đợt khai giảng',
        courseFilter !== 'ALL' && courseTitle ? `Khóa: ${courseTitle}` : 'Tất cả khóa học',
        scheduleFilter !== 'ALL' ? '1 lớp đang chọn' : null,
      ]
        .filter(Boolean)
        .join(' · ')

  const handlePublish = async () => {
    if (targets.length === 0) return
    const token = localStorage.getItem('tq_token')

    setIsPublishing(true)
    setError(null)
    try {
      const body: Record<string, unknown> = {
        notifyEmail,
      }

      if (targetSingleSchedule) {
        body.scheduleIds = [targetSingleSchedule.id]
      } else if (scheduleFilter !== 'ALL') {
        body.scheduleIds = [scheduleFilter]
      } else if (publishMode === 'draft_only' && draftSchedules.length > 0) {
        body.scheduleIds = draftSchedules.map((s) => s.id)
      } else {
        if (semesterFilter !== 'ALL') body.semester = semesterFilter
        if (courseFilter !== 'ALL') body.courseId = courseFilter
      }

      const res = await fetch('/api/admin/schedules/publish', { credentials: 'include',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data) {
        throw new Error(data?.error || 'Không thể công bố lịch học.')
      }
      setResult(data as PublishScheduleResult)
      await onPublished(data as PublishScheduleResult)
    } catch (err: any) {
      setError(err?.message || 'Lỗi kết nối khi công bố lịch học.')
    } finally {
      setIsPublishing(false)
    }
  }

  const handleClose = () => {
    setResult(null)
    setError(null)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="publish-schedule-modal-title"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-outline-variant bg-surface shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-outline-variant bg-surface-container-low flex items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
              <span className="material-symbols-outlined text-[16px]">campaign</span>
              Công bố thời khóa biểu chính thức
            </div>
            <h2
              id="publish-schedule-modal-title"
              className="text-lg font-semibold text-on-surface mt-0.5"
            >
              Xem trước &amp; Công bố lịch học
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5">{scopeDescription}</p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Đóng hộp thoại công bố lịch"
            className="rounded-lg p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-5">
          {result ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/35 p-5 text-emerald-950 dark:text-emerald-100 space-y-2">
                <div className="flex items-center gap-2 text-base font-semibold">
                  <span className="material-symbols-outlined text-emerald-600 dark:text-emerald-400">
                    check_circle
                  </span>
                  Đã công bố thành công {result.publishedCount} lớp học phần
                </div>
                <p className="text-xs opacity-85">
                  Thời điểm công bố: {formatDateTimeVi(result.publishedAt)}
                </p>
              </div>

              {result.emailSummary && (
                <div
                  className={`rounded-xl border p-4 text-sm space-y-1.5 ${
                    result.emailSummary.total === 0
                      ? 'border-outline-variant bg-surface-container-low text-on-surface'
                      : result.emailSummary.sent > 0
                        ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/60 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-200'
                        : 'border-amber-200 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    <span className="material-symbols-outlined text-[18px]">
                      {result.emailSummary.sent > 0 ? 'mark_email_read' : 'mail_outline'}
                    </span>
                    Kết quả gửi Email thông báo
                  </div>
                  {result.emailSummary.total === 0 ? (
                    <p className="text-xs opacity-85">
                      {notifyEmail
                        ? 'Các lớp vừa công bố chưa có học viên nào được xếp lớp nên chưa có email cần gửi.'
                        : 'Bạn đã tắt tùy chọn gửi email thông báo khi công bố.'}
                    </p>
                  ) : (
                    <p className="text-xs leading-relaxed">
                      Đã gửi thành công{' '}
                      <strong className="tabular-nums">
                        {result.emailSummary.sent} / {result.emailSummary.total}
                      </strong>{' '}
                      lượt email tới học viên.
                      {result.emailSummary.reason ? ` (${result.emailSummary.reason})` : ''}
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <>
              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-error/30 bg-error-container/60 px-4 py-3 text-sm text-on-error-container flex items-center gap-2"
                >
                  <span className="material-symbols-outlined text-[18px]">error</span>
                  <span>{error}</span>
                </div>
              )}

              {/* Preview Stats */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-outline-variant bg-surface-container-low p-3.5">
                  <p className="text-xs text-on-surface-variant">Số lớp sẽ công bố</p>
                  <p className="text-2xl font-bold tabular-nums text-on-surface mt-1">
                    {targets.length}
                  </p>
                  <p className="text-[11px] text-on-surface-variant mt-0.5">
                    {draftSchedules.length} bản nháp · {eligibleSchedules.length - draftSchedules.length} đã công bố
                  </p>
                </div>

                <div className="rounded-xl border border-outline-variant bg-surface-container-low p-3.5">
                  <p className="text-xs text-on-surface-variant">Lượt học viên nhận mail</p>
                  <p className="text-2xl font-bold tabular-nums text-primary mt-1">
                    {notifyEmail ? totalRecipientsEstimate : 0}
                  </p>
                  <p className="text-[11px] text-on-surface-variant mt-0.5">
                    {notifyEmail ? 'Tổng học viên đã xếp trong các lớp' : 'Đã tắt gửi email'}
                  </p>
                </div>

                <div className="rounded-xl border border-outline-variant bg-surface-container-low p-3.5">
                  <p className="text-xs text-on-surface-variant">Trạng thái sau công bố</p>
                  <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400 mt-1.5 inline-flex items-center gap-1">
                    <span className="material-symbols-outlined text-[18px]">verified</span>
                    Đã công bố
                  </p>
                  <p className="text-[11px] text-on-surface-variant mt-0.5">
                    Thay đổi sau này sẽ báo riêng từng lớp
                  </p>
                </div>
              </div>

              {/* Scope mode toggle when publishing in bulk and there are both drafts and published */}
              {!targetSingleSchedule &&
                scheduleFilter === 'ALL' &&
                draftSchedules.length > 0 &&
                draftSchedules.length < eligibleSchedules.length && (
                  <div className="rounded-xl border border-outline-variant bg-surface-container-low/60 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-on-surface">Phạm vi công bố:</span>
                    <div className="inline-flex rounded-lg border border-outline-variant bg-surface p-0.5">
                      <button
                        type="button"
                        onClick={() => setPublishMode('draft_only')}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                          publishMode === 'draft_only'
                            ? 'bg-primary text-on-primary'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        Chỉ lớp Bản nháp ({draftSchedules.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setPublishMode('all_filtered')}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                          publishMode === 'all_filtered'
                            ? 'bg-primary text-on-primary'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        Công bố lại tất cả ({eligibleSchedules.length})
                      </button>
                    </div>
                  </div>
                )}

              {/* Notify email checkbox */}
              <label className="flex items-start gap-3 rounded-xl border border-outline-variant bg-surface-container-low/60 p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyEmail}
                  onChange={(e) => setNotifyEmail(e.target.checked)}
                  className="mt-0.5 rounded border-outline-variant text-primary focus:ring-primary"
                />
                <div className="text-xs">
                  <p className="font-semibold text-on-surface">
                    Gửi email thông báo thời khóa biểu chính thức cho học viên
                  </p>
                  <p className="text-on-surface-variant mt-0.5 leading-relaxed">
                    Mỗi học viên đã được xếp lớp sẽ nhận thông tin lớp học phần, khung giờ, phòng học/link Meet và đường dẫn liên hệ trung tâm nếu lịch chưa phù hợp.
                  </p>
                </div>
              </label>

              {/* Preview List */}
              {targets.length === 0 ? (
                <div className="rounded-xl border border-dashed border-outline-variant p-8 text-center text-sm text-on-surface-variant">
                  Không có lớp học phần hợp lệ (không bị hủy) nào trong bộ lọc hiện tại để công bố.
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-on-surface-variant">
                    <span>Danh sách lớp xem trước ({targets.length})</span>
                    <span>Sĩ số hiện tại</span>
                  </div>
                  <div className="max-h-56 overflow-y-auto rounded-xl border border-outline-variant divide-y divide-outline-variant/60">
                    {targets.map((item) => (
                      <div
                        key={item.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-bold px-1.5 py-0.5 rounded bg-surface-container border border-outline-variant text-[11px] text-on-surface">
                              {item.code || 'CHƯA MÃ'}
                            </span>
                            <span className="font-semibold text-on-surface truncate">
                              {item.name}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                                item.isPublished
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                                  : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                              }`}
                            >
                              {item.isPublished ? 'Đã công bố' : 'Bản nháp'}
                            </span>
                          </div>
                          <p className="text-on-surface-variant mt-0.5 truncate">
                            {item.course?.title} · {item.days || 'Chưa xếp thứ'} · {item.time}
                          </p>
                        </div>
                        <span className="shrink-0 font-semibold tabular-nums text-on-surface">
                          {item.enrolledCount}/{item.maxStudents} HV
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-outline-variant bg-surface-container-low flex items-center justify-end gap-2.5">
          {result ? (
            <button
              type="button"
              onClick={handleClose}
              className="btn-primary rounded-lg px-5 py-2 text-sm font-semibold"
            >
              Hoàn tất
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleClose}
                disabled={isPublishing}
                className="rounded-lg border border-outline-variant bg-surface px-4 py-2 text-sm font-medium text-on-surface hover:bg-surface-container"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void handlePublish()}
                disabled={isPublishing || targets.length === 0}
                className="btn-primary inline-flex items-center gap-2 rounded-lg px-5 py-2 text-sm font-semibold disabled:opacity-50"
              >
                {isPublishing ? (
                  <span className="material-symbols-outlined animate-spin text-[17px]">
                    progress_activity
                  </span>
                ) : (
                  <span className="material-symbols-outlined text-[17px]">campaign</span>
                )}
                {isPublishing
                  ? 'Đang công bố...'
                  : notifyEmail
                    ? `Công bố ${targets.length} lớp & gửi mail`
                    : `Công bố ${targets.length} lớp`}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
