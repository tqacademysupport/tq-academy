'use client'

import React, { useCallback, useEffect, useState } from 'react'
import {
  PublishPreviewResponse,
  PublishResponse,
  apiFetch,
  formatDateTimeVi,
  invalidateAllScheduleCaches,
} from './types'

interface PublishPreviewModalProps {
  open: boolean
  semester?: string
  courseId?: string
  scheduleIds?: string[]
  scopeLabel?: string
  onClose: () => void
  onPublished: (result: PublishResponse) => void
}

export default function PublishPreviewModal({
  open,
  semester,
  courseId,
  scheduleIds,
  scopeLabel,
  onClose,
  onPublished,
}: PublishPreviewModalProps) {
  const [preview, setPreview] = useState<PublishPreviewResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notifyEmail, setNotifyEmail] = useState(true)
  const [publishing, setPublishing] = useState(false)
  const [publishResult, setPublishResult] = useState<PublishResponse | null>(null)

  const scheduleIdsKey = (scheduleIds || []).join(',')

  const loadPreview = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (semester && semester !== 'ALL') params.set('semester', semester)
      if (courseId && courseId !== 'ALL') params.set('courseId', courseId)
      if (scheduleIdsKey) params.set('scheduleIds', scheduleIdsKey)

      const data = await apiFetch<PublishPreviewResponse>(
        `/api/admin/schedules/publish-preview?${params.toString()}`
      )
      setPreview(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu xem trước công bố lịch.')
    } finally {
      setLoading(false)
    }
  }, [semester, courseId, scheduleIdsKey])

  useEffect(() => {
    if (!open) return
    setPublishResult(null)
    setNotifyEmail(true)
    void loadPreview()
  }, [open, loadPreview])

  if (!open) return null

  const blockingErrors = (preview?.issues || []).filter((i) => i.severity === 'error')
  const warnings = (preview?.issues || []).filter((i) => i.severity !== 'error')

  const handlePublish = async () => {
    setPublishing(true)
    setError(null)
    try {
      const body: Record<string, any> = { notifyEmail }
      if (scheduleIds && scheduleIds.length > 0) {
        body.scheduleIds = scheduleIds
      } else {
        if (semester && semester !== 'ALL') body.semester = semester
        if (courseId && courseId !== 'ALL') body.courseId = courseId
      }

      const res = await apiFetch<PublishResponse>('/api/admin/schedules/publish', {
        method: 'POST',
        body,
      })
      setPublishResult(res)
      invalidateAllScheduleCaches()
      onPublished(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể công bố lịch học.')
    } finally {
      setPublishing(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Xem trước và Công bố lịch"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-outline-variant px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-on-surface">Xem trước &amp; Công bố lịch</h2>
            <p className="text-xs text-on-surface-variant mt-0.5">
              {scopeLabel ||
                'Kiểm tra tổng quan số lớp, số buổi học và cảnh báo trước khi hiển thị lịch chính thức tới học viên.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-outline-variant text-on-surface-variant hover:bg-surface-container"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {publishResult ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 p-4 space-y-2">
                <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-bold text-sm">
                  <span className="material-symbols-outlined text-[20px]">check_circle</span>
                  <span>
                    Đã công bố thành công {publishResult.publishedCount} lớp học phần
                  </span>
                </div>
                {publishResult.publishedAt && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-300">
                    Thời điểm công bố: {formatDateTimeVi(publishResult.publishedAt)}
                  </p>
                )}
              </div>

              {publishResult.emailSummary && (
                <div className="rounded-xl border border-outline-variant bg-surface-container/40 p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                    Kết quả gửi email thông báo
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                    <div className="rounded-lg border border-outline-variant bg-surface p-2.5">
                      <div className="text-[11px] text-on-surface-variant">Tổng cộng</div>
                      <div className="text-lg font-bold tabular-nums text-on-surface">
                        {publishResult.emailSummary.total ?? 0}
                      </div>
                    </div>
                    <div className="rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20 p-2.5">
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-300">Đã gửi</div>
                      <div className="text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                        {publishResult.emailSummary.sent ?? 0}
                      </div>
                    </div>
                    <div className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/50 dark:bg-rose-950/20 p-2.5">
                      <div className="text-[11px] text-rose-700 dark:text-rose-300">Thất bại</div>
                      <div className="text-lg font-bold tabular-nums text-rose-700 dark:text-rose-300">
                        {publishResult.emailSummary.failed ?? 0}
                      </div>
                    </div>
                    <div className="rounded-lg border border-outline-variant bg-surface p-2.5">
                      <div className="text-[11px] text-on-surface-variant">Bỏ qua</div>
                      <div className="text-lg font-bold tabular-nums text-on-surface">
                        {publishResult.emailSummary.skipped ?? 0}
                      </div>
                    </div>
                  </div>
                  {publishResult.emailSummary.reason && (
                    <p className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                      Ghi chú hệ thống gửi mail: {publishResult.emailSummary.reason}
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : loading ? (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-20 rounded-xl border border-outline-variant bg-surface-container/60 animate-pulse"
                  />
                ))}
              </div>
              <div className="h-28 rounded-xl border border-outline-variant bg-surface-container/60 animate-pulse" />
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/60 dark:bg-rose-950/20 p-6 text-center space-y-3">
              <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">{error}</p>
              <button
                type="button"
                onClick={loadPreview}
                className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface px-4 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[15px]">refresh</span>
                Thử lại
              </button>
            </div>
          ) : preview ? (
            <>
              {/* KPI Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-outline-variant bg-surface-container/35 p-3.5">
                  <div className="text-xs text-on-surface-variant">Số lớp học phần</div>
                  <div className="mt-1 text-2xl font-bold tabular-nums text-on-surface">
                    {preview.classCount}
                  </div>
                  <div className="mt-1 text-[11px] text-on-surface-variant">
                    {preview.draftCount} bản nháp · {preview.publishedCount} đã công bố
                  </div>
                </div>
                <div className="rounded-xl border border-outline-variant bg-surface-container/35 p-3.5">
                  <div className="text-xs text-on-surface-variant">Tổng số buổi học</div>
                  <div className="mt-1 text-2xl font-bold tabular-nums text-primary">
                    {preview.sessionCount}
                  </div>
                  <div className="mt-1 text-[11px] text-on-surface-variant">
                    Hiển thị trên thời khóa biểu
                  </div>
                </div>
                <div className="rounded-xl border border-outline-variant bg-surface-container/35 p-3.5">
                  <div className="text-xs text-on-surface-variant">Học viên nhận lịch</div>
                  <div className="mt-1 text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {preview.studentCount}
                  </div>
                  <div className="mt-1 text-[11px] text-on-surface-variant">
                    Đã được xếp vào các lớp này
                  </div>
                </div>
              </div>

              {/* Issues */}
              {blockingErrors.length > 0 && (
                <div className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-rose-800 dark:text-rose-200">
                    <span className="material-symbols-outlined text-[16px]">error</span>
                    Cần xử lý trước khi công bố ({blockingErrors.length})
                  </div>
                  <ul className="space-y-1 text-xs text-rose-700 dark:text-rose-300 list-disc pl-5">
                    {blockingErrors.map((issue, idx) => (
                      <li key={idx}>
                        {issue.code ? <strong>[{issue.code}] </strong> : null}
                        {issue.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {warnings.length > 0 && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/25 p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-200">
                    <span className="material-symbols-outlined text-[16px]">warning</span>
                    Cảnh báo cần lưu ý ({warnings.length})
                  </div>
                  <ul className="space-y-1 text-xs text-amber-800 dark:text-amber-300 list-disc pl-5">
                    {warnings.map((issue, idx) => (
                      <li key={idx}>
                        {issue.code ? <strong>[{issue.code}] </strong> : null}
                        {issue.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Classes list */}
              {(preview.classes?.length ?? 0) > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                    Danh sách lớp trong phạm vi công bố ({preview.classes.length})
                  </h3>
                  <div className="max-h-52 overflow-y-auto divide-y divide-outline-variant rounded-xl border border-outline-variant bg-surface text-xs">
                    {preview.classes.map((cls) => (
                      <div
                        key={cls.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-on-surface truncate">
                            {cls.code ? `[${cls.code}] ` : ''}
                            {cls.name}
                          </div>
                          <div className="text-[11px] text-on-surface-variant truncate">
                            {cls.courseTitle || cls.course?.title || ''}
                            {cls.days ? ` · ${cls.days}` : ''}
                            {cls.time ? ` (${cls.time})` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="tabular-nums text-on-surface-variant">
                            {cls.enrolledCount ?? 0}/{cls.maxStudents ?? 0} HV
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                              cls.isPublished
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                                : 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {cls.isPublished ? 'Đã công bố' : 'Bản nháp'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Notify email checkbox */}
              <label className="flex items-center gap-2.5 rounded-xl border border-outline-variant bg-surface-container/35 px-4 py-3 text-xs font-medium text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyEmail}
                  onChange={(e) => setNotifyEmail(e.target.checked)}
                  className="rounded border-outline-variant text-primary focus:ring-primary"
                />
                <span>
                  Gửi email thông báo thời khóa biểu chính thức tới toàn bộ học viên đã xếp lớp
                </span>
              </label>
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-outline-variant bg-surface-container/30 px-5 py-3.5">
          {publishResult ? (
            <button
              type="button"
              onClick={onClose}
              className="btn-primary rounded-xl px-5 py-2 text-sm font-semibold"
            >
              Hoàn tất
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                disabled={publishing}
                className="rounded-xl border border-outline-variant bg-surface px-4 py-2 text-sm font-semibold text-on-surface hover:bg-surface-container"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={
                  loading ||
                  publishing ||
                  !preview ||
                  preview.classCount === 0 ||
                  blockingErrors.length > 0
                }
                onClick={handlePublish}
                className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2 text-sm font-semibold disabled:opacity-50"
              >
                {publishing ? (
                  <span className="material-symbols-outlined text-[16px] animate-spin">
                    progress_activity
                  </span>
                ) : (
                  <span className="material-symbols-outlined text-[17px]">publish</span>
                )}
                {publishing ? 'Đang công bố...' : 'Công bố lịch'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
