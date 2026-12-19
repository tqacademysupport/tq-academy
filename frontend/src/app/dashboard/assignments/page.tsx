'use client'

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useRole } from '@/context/RoleContext'
import {
  ApiError,
  ClassAssignmentItem,
  StudentMyAssignmentsResponse,
  StudentSubmissionRecord,
  apiFetch,
  formatDateTimeVi,
  getAssignmentStatusMeta,
  invalidateAllScheduleCaches,
} from '@/components/schedule/types'

type FilterKey = 'ALL' | 'NOT_SUBMITTED' | 'SUBMITTED' | 'OVERDUE'

function StudentAssignmentsContent() {
  const { user } = useRole()
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryAssignmentId = searchParams.get('id') || ''

  const [data, setData] = useState<StudentMyAssignmentsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<FilterKey>('ALL')

  // Selected assignment detail + submission modal/panel
  const [selectedId, setSelectedId] = useState<string>(queryAssignmentId)
  const [detailAssignment, setDetailAssignment] = useState<ClassAssignmentItem | null>(null)
  const [detailCanSubmit, setDetailCanSubmit] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [detailForbidden, setDetailForbidden] = useState(false)

  // Submit form state
  const [contentText, setContentText] = useState('')
  const [submissionUrl, setSubmissionUrl] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null)

  const loadMyAssignments = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await apiFetch<StudentMyAssignmentsResponse>('/api/academic/my-assignments')
      setData({
        studentCode: res?.studentCode || null,
        activeAssignments: Array.isArray(res?.activeAssignments) ? res.activeAssignments : [],
        pastSubmissions: Array.isArray(res?.pastSubmissions) ? res.pastSubmissions : [],
      })
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể tải danh sách bài tập của bạn.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadMyAssignments()
  }, [loadMyAssignments])

  const loadAssignmentDetail = useCallback(async (assignmentId: string) => {
    if (!assignmentId) {
      setDetailAssignment(null)
      setDetailError(null)
      setDetailForbidden(false)
      return
    }
    setDetailLoading(true)
    setDetailError(null)
    setDetailForbidden(false)
    setSubmitError(null)
    setSubmitSuccess(null)
    try {
      const res = await apiFetch<any>(
        `/api/academic/assignments/${encodeURIComponent(assignmentId)}`
      )
      const item: ClassAssignmentItem = res?.assignment || res
      setDetailAssignment(item)
      setDetailCanSubmit(res?.canSubmit !== false)
      const existingSub: StudentSubmissionRecord | null | undefined =
        item?.mySubmission || item?.submission || res?.mySubmission || res?.submission
      setContentText(existingSub?.contentText || '')
      setSubmissionUrl(existingSub?.submissionUrl || '')
    } catch (err) {
      setDetailAssignment(null)
      if (err instanceof ApiError && err.status === 403) {
        setDetailForbidden(true)
        setDetailError(
          err.message || 'Bạn không thuộc lớp học phần được giao bài tập này nên không thể truy cập.'
        )
      } else {
        setDetailError(
          err instanceof Error ? err.message : 'Không thể tải chi tiết bài tập.'
        )
      }
    } finally {
      setDetailLoading(false)
    }
  }, [])

  useEffect(() => {
    if (queryAssignmentId) {
      setSelectedId(queryAssignmentId)
    }
  }, [queryAssignmentId])

  useEffect(() => {
    if (selectedId) {
      void loadAssignmentDetail(selectedId)
    } else {
      setDetailAssignment(null)
      setDetailError(null)
      setDetailForbidden(false)
    }
  }, [selectedId, loadAssignmentDetail])

  const openAssignment = (id: string) => {
    setSelectedId(id)
    router.replace(`/dashboard/assignments?id=${encodeURIComponent(id)}`, { scroll: false })
  }

  const closeAssignment = () => {
    setSelectedId('')
    setDetailAssignment(null)
    setDetailError(null)
    setDetailForbidden(false)
    setSubmitError(null)
    setSubmitSuccess(null)
    router.replace('/dashboard/assignments', { scroll: false })
  }

  const handleSubmitAssignment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!detailAssignment) return
    setSubmitError(null)
    setSubmitSuccess(null)

    const cleanText = contentText.trim()
    const cleanUrl = submissionUrl.trim()

    if (!cleanText && !cleanUrl) {
      setSubmitError('Vui lòng nhập nội dung bài làm hoặc dán đường dẫn bài nộp.')
      return
    }
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
      setSubmitError('Đường dẫn bài nộp phải bắt đầu bằng http:// hoặc https://.')
      return
    }

    setSubmitting(true)
    try {
      await apiFetch(`/api/academic/assignments/${encodeURIComponent(detailAssignment.id)}/submit`, {
        method: 'POST',
        body: {
          contentText: cleanText,
          submissionUrl: cleanUrl,
        },
      })
      setSubmitSuccess('Đã nộp bài thành công! Giảng viên có thể xem bài làm của bạn ngay lập tức.')
      invalidateAllScheduleCaches()
      await Promise.all([loadAssignmentDetail(detailAssignment.id), loadMyAssignments()])
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Không thể nộp bài tập. Vui lòng thử lại.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  const activeAssignments = useMemo(() => data?.activeAssignments || [], [data])
  const pastSubmissions = useMemo(() => data?.pastSubmissions || [], [data])

  const filteredActive = useMemo(() => {
    if (statusFilter === 'ALL') return activeAssignments
    return activeAssignments.filter((asg) => {
      const key = getAssignmentStatusMeta(asg.submissionStatus).key
      if (statusFilter === 'SUBMITTED') {
        return key === 'SUBMITTED' || key === 'LATE' || key === 'GRADED'
      }
      return key === statusFilter
    })
  }, [activeAssignments, statusFilter])

  const counts = useMemo(() => {
    let notSubmitted = 0
    let submitted = 0
    let overdue = 0
    for (const asg of activeAssignments) {
      const key = getAssignmentStatusMeta(asg.submissionStatus).key
      if (key === 'OVERDUE') overdue += 1
      else if (key === 'SUBMITTED' || key === 'LATE' || key === 'GRADED') submitted += 1
      else notSubmitted += 1
    }
    return {
      all: activeAssignments.length,
      notSubmitted,
      submitted,
      overdue,
    }
  }, [activeAssignments])

  const displayStudentCode = data?.studentCode || user?.studentCode

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-outline-variant bg-surface p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="academy-page-title text-on-surface">
              Bài tập của tôi
            </h1>
            {displayStudentCode && (
              <span className="rounded-full border border-primary/25 dark:border-emerald-700/40 bg-primary-container dark:bg-primary/20 px-2.5 py-0.5 font-mono text-xs font-bold text-primary dark:text-primary">
                Mã HV: {displayStudentCode}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-on-surface-variant dark:text-slate-400">
            Xem đề bài, theo dõi hạn nộp và gửi bài làm cho các lớp bạn đang theo học.
          </p>
        </div>

        {/* Filter pills */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {(
            [
              { key: 'ALL', label: 'Tất cả', count: counts.all },
              { key: 'NOT_SUBMITTED', label: 'Chưa nộp', count: counts.notSubmitted },
              { key: 'SUBMITTED', label: 'Đã nộp', count: counts.submitted },
              { key: 'OVERDUE', label: 'Quá hạn', count: counts.overdue },
            ] as { key: FilterKey; label: string; count: number }[]
          ).map((pill) => (
            <button
              key={pill.key}
              type="button"
              onClick={() => setStatusFilter(pill.key)}
              className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === pill.key
                  ? 'border-primary bg-primary-container text-primary dark:bg-emerald-950/50 dark:text-primary'
                  : 'border-outline-variant dark:border-white/15 bg-white dark:bg-[#172130] text-on-surface-variant dark:text-slate-300 hover:text-on-surface'
              }`}
            >
              <span>{pill.label}</span>
              <span className="tabular-nums opacity-80">({pill.count})</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-outline-variant bg-surface animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-outline-variant bg-surface p-8 text-center space-y-3">
          <span className="material-symbols-outlined text-4xl text-rose-500">error_outline</span>
          <p className="text-sm font-bold text-on-surface dark:text-white">{error}</p>
          <button
            type="button"
            onClick={() => void loadMyAssignments()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary hover:bg-primary/90 px-4 py-2 text-xs font-semibold text-white"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            Thử lại
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Active Assignments Section */}
          <section className="space-y-3">
            <h2 className="text-base font-bold text-on-surface dark:text-white">
              Bài tập lớp hiện tại ({filteredActive.length})
            </h2>

            {filteredActive.length === 0 ? (
              <div className="rounded-xl border border-dashed border-outline-variant bg-surface p-8 text-center space-y-1.5">
                <span className="material-symbols-outlined text-4xl text-on-surface-variant">
                  assignment_turned_in
                </span>
                <p className="text-sm font-bold text-on-surface dark:text-white">
                  {activeAssignments.length === 0
                    ? 'Hiện chưa có bài tập nào được giao'
                    : 'Không có bài tập nào thuộc nhóm trạng thái này'}
                </p>
                <p className="text-xs text-on-surface-variant dark:text-slate-400">
                  Khi giảng viên giao bài cho lớp bạn đang theo học, bài tập và hạn nộp sẽ xuất hiện ngay tại đây.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredActive.map((asg) => {
                  const stMeta = getAssignmentStatusMeta(asg.submissionStatus)
                  const isSelected = selectedId === asg.id
                  const sub = asg.mySubmission || asg.submission
                  return (
                    <div
                      key={asg.id}
                      className={`rounded-xl border bg-white dark:bg-[#111822] p-4 flex flex-col justify-between gap-3 transition-all ${
                        isSelected
                          ? 'border-primary ring-1 ring-primary/30'
                          : 'border-outline-variant dark:border-white/10 hover:border-primary/50'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {asg.scheduleCode && (
                              <span className="rounded border border-primary/25 dark:border-emerald-700/40 bg-primary-container dark:bg-primary/20 px-2 py-0.5 font-mono text-[11px] font-bold text-primary dark:text-primary">
                                {asg.scheduleCode}
                              </span>
                            )}
                            {asg.courseTitle && (
                              <span className="text-xs font-medium text-on-surface-variant dark:text-slate-400 truncate max-w-[200px]">
                                {asg.courseTitle}
                              </span>
                            )}
                          </div>
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${stMeta.badgeClass}`}
                          >
                            {stMeta.label}
                          </span>
                        </div>

                        <h3 className="text-sm sm:text-base font-bold text-on-surface dark:text-white leading-snug">
                          {asg.title}
                        </h3>

                        {asg.description && (
                          <p className="text-xs text-on-surface-variant dark:text-slate-400 line-clamp-2">
                            {asg.description}
                          </p>
                        )}
                      </div>

                      <div className="pt-2 border-t border-outline-variant dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs text-on-surface-variant dark:text-slate-300 tabular-nums">
                          <span className="font-semibold text-amber-700 dark:text-amber-300">
                            Hạn: {formatDateTimeVi(asg.dueAt)}
                          </span>
                          {sub?.submittedAt && (
                            <div className="text-[11px] text-on-surface-variant dark:text-slate-400">
                              Đã nộp lúc {formatDateTimeVi(sub.submittedAt)}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => openAssignment(asg.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-primary hover:bg-primary/90 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                        >
                          <span className="material-symbols-outlined text-[15px]">
                            {sub && (sub.status === 'GRADED' || Boolean(sub.grade?.trim()))
                              ? 'grading'
                              : sub
                                ? 'edit_note'
                                : 'upload_file'}
                          </span>
                          {sub && (sub.status === 'GRADED' || Boolean(sub.grade?.trim()))
                            ? 'Xem kết quả'
                            : sub
                              ? 'Xem / Sửa bài nộp'
                              : 'Mở đề & Nộp bài'}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          {/* Past Submissions (Old Classes) Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-on-surface dark:text-white">
                  Lịch sử bài đã nộp (lớp cũ) ({pastSubmissions.length})
                </h2>
                <p className="text-xs text-on-surface-variant dark:text-slate-400">
                  Lưu trữ các bài tập bạn đã nộp trước khi chuyển sang lớp mới.
                </p>
              </div>
            </div>

            {pastSubmissions.length === 0 ? (
              <div className="rounded-xl border border-outline-variant bg-surface px-4 py-4 text-xs text-on-surface-variant dark:text-slate-400">
                Chưa có lịch sử bài đã nộp từ lớp cũ.
              </div>
            ) : (
              <div className="divide-y divide-outline-variant dark:divide-white/10 rounded-xl border border-outline-variant bg-surface">
                {pastSubmissions.map((sub) => {
                  const stMeta = getAssignmentStatusMeta(sub.displayStatus || sub.status)
                  return (
                    <div key={sub.id} className="p-4 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {sub.scheduleCode && (
                            <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700 dark:text-slate-300">
                              {sub.scheduleCode}
                            </span>
                          )}
                          <span className="text-sm font-bold text-on-surface dark:text-white">
                            {sub.assignmentTitle || 'Bài tập lớp cũ'}
                          </span>
                        </div>
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${stMeta.badgeClass}`}
                        >
                          {stMeta.label}
                        </span>
                      </div>
                      <div className="text-[11px] text-on-surface-variant dark:text-slate-400 tabular-nums">
                        {sub.courseTitle ? `${sub.courseTitle} · ` : ''}
                        Nộp lúc: {formatDateTimeVi(sub.submittedAt)}
                      </div>
                      {sub.contentText && (
                        <p className="rounded-lg bg-surface-container-low dark:bg-white/5 px-3 py-2 text-xs text-on-surface dark:text-slate-200 whitespace-pre-wrap">
                          {sub.contentText}
                        </p>
                      )}
                      {sub.submissionUrl && (
                        <a
                          href={sub.submissionUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#3385F0] hover:underline break-all"
                        >
                          <span className="material-symbols-outlined text-[14px]">link</span>
                          {sub.submissionUrl}
                        </a>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Assignment Detail & Submission Modal */}
      {selectedId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Chi tiết bài tập và nộp bài"
        >
          <div className="fixed inset-0" onClick={closeAssignment} aria-hidden="true" />
          <div className="relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-outline-variant dark:border-white/10 px-5 py-4">
              <div className="min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-primary dark:text-primary">
                  Chi tiết đề bài &amp; Nộp bài
                </span>
                <h2 className="mt-0.5 text-lg font-bold text-on-surface dark:text-white break-words">
                  {detailAssignment?.title || (detailLoading ? 'Đang tải bài tập...' : 'Bài tập')}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeAssignment}
                aria-label="Đóng"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-outline-variant dark:border-white/15 text-on-surface-variant dark:text-slate-300 hover:bg-surface-container-low"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {detailLoading ? (
                <div className="space-y-3">
                  <div className="h-6 w-48 rounded bg-surface-container dark:bg-white/10 animate-pulse" />
                  <div className="h-24 rounded-xl bg-surface-container-low dark:bg-white/5 animate-pulse" />
                  <div className="h-32 rounded-xl bg-surface-container-low dark:bg-white/5 animate-pulse" />
                </div>
              ) : detailError ? (
                <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 p-5 text-center space-y-2">
                  <span className="material-symbols-outlined text-3xl text-rose-600">
                    {detailForbidden ? 'lock' : 'error_outline'}
                  </span>
                  <p className="text-sm font-bold text-rose-800 dark:text-rose-200">
                    {detailForbidden ? 'Không có quyền truy cập bài tập này' : 'Không tải được đề bài'}
                  </p>
                  <p className="text-xs text-rose-700 dark:text-rose-300">{detailError}</p>
                </div>
              ) : detailAssignment ? (
                <>
                  {/* Meta Info */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {detailAssignment.scheduleCode && (
                      <span className="rounded border border-primary/25 dark:border-emerald-700/40 bg-primary-container dark:bg-primary/20 px-2 py-0.5 font-mono font-bold text-primary dark:text-primary">
                        Lớp {detailAssignment.scheduleCode}
                      </span>
                    )}
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                        getAssignmentStatusMeta(detailAssignment.submissionStatus).badgeClass
                      }`}
                    >
                      {getAssignmentStatusMeta(detailAssignment.submissionStatus).label}
                    </span>
                    <span className="font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                      Hạn nộp: {formatDateTimeVi(detailAssignment.dueAt)}
                    </span>
                  </div>

                  {/* Description & Attachment */}
                  <div className="rounded-xl border border-outline-variant dark:border-white/10 bg-surface-container-low dark:bg-white/[0.03] p-4 space-y-2.5 text-xs sm:text-sm">
                    <div className="font-bold text-on-surface dark:text-white">Yêu cầu đề bài</div>
                    <p className="text-on-surface-variant dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {detailAssignment.description || 'Không có mô tả chi tiết bổ sung.'}
                    </p>
                    {detailAssignment.attachmentUrl && (
                      <div className="pt-1">
                        <a
                          href={detailAssignment.attachmentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#BFDCFB] dark:border-[#244E86] bg-[#EAF3FD] dark:bg-[#143560] px-3 py-1.5 text-xs font-semibold text-[#2B71CC] dark:text-[#7DB1F5] hover:brightness-95"
                        >
                          <span className="material-symbols-outlined text-[15px]">attach_file</span>
                          Mở tài liệu đính kèm
                        </a>
                      </div>
                    )}
                  </div>

                  {/* Graded Result Banner */}
                  {(() => {
                    const activeSub = detailAssignment.mySubmission || detailAssignment.submission
                    const isGraded = Boolean(activeSub && (activeSub.status === 'GRADED' || activeSub.grade?.trim()))
                    if (!isGraded && !activeSub?.feedback?.trim()) return null
                    return (
                      <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/80 dark:bg-emerald-950/35 p-4 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-primary">
                            Kết quả chấm điểm
                          </span>
                          {activeSub?.grade?.trim() && (
                            <span className="rounded-full bg-emerald-600 px-3 py-0.5 text-xs font-bold text-white tabular-nums">
                              Điểm: {activeSub.grade}
                            </span>
                          )}
                        </div>
                        {activeSub?.feedback?.trim() && (
                          <p className="text-xs sm:text-sm text-emerald-950 dark:text-emerald-100 whitespace-pre-wrap leading-relaxed">
                            {activeSub.feedback}
                          </p>
                        )}
                      </div>
                    )
                  })()}

                  {/* Submission Form */}
                  {(() => {
                    const activeSub = detailAssignment.mySubmission || detailAssignment.submission
                    const isGraded = Boolean(activeSub && (activeSub.status === 'GRADED' || activeSub.grade?.trim()))
                    const canEditSubmission = detailCanSubmit && !isGraded
                    return (
                  <form onSubmit={handleSubmitAssignment} className="space-y-3">
                    <h3 className="text-sm font-bold text-on-surface dark:text-white">
                      Bài nộp của bạn
                    </h3>

                    {submitSuccess && (
                      <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-primary/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                        {submitSuccess}
                      </div>
                    )}
                    {submitError && (
                      <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:text-rose-200">
                        {submitError}
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-on-surface dark:text-slate-200 mb-1">
                        Nội dung trả lời / Ghi chú bài làm
                      </label>
                      <textarea
                        rows={4}
                        value={contentText}
                        onChange={(e) => setContentText(e.target.value)}
                        disabled={!canEditSubmission}
                        placeholder="Nhập câu trả lời trực tiếp hoặc ghi chú gửi giảng viên..."
                        className="w-full rounded-xl border border-outline-variant dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs sm:text-sm text-on-surface dark:text-white focus:border-primary focus:outline-none disabled:opacity-65 disabled:cursor-not-allowed"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-on-surface dark:text-slate-200 mb-1">
                        Đường dẫn bài làm (Google Drive, Docs, Figma, GitHub...)
                      </label>
                      <input
                        type="url"
                        value={submissionUrl}
                        onChange={(e) => setSubmissionUrl(e.target.value)}
                        disabled={!canEditSubmission}
                        placeholder="https://drive.google.com/..."
                        className="w-full rounded-xl border border-outline-variant dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs sm:text-sm text-on-surface dark:text-white focus:border-primary focus:outline-none disabled:opacity-65 disabled:cursor-not-allowed"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-outline-variant dark:border-white/10">
                      <button
                        type="button"
                        onClick={closeAssignment}
                        className="rounded-xl border border-outline-variant dark:border-white/15 px-4 py-2 text-xs font-semibold text-on-surface-variant dark:text-slate-300"
                      >
                        Đóng
                      </button>
                      {canEditSubmission ? (
                        <button
                          type="submit"
                          disabled={submitting}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-primary hover:bg-primary/90 px-5 py-2 text-xs font-bold text-white transition-colors disabled:opacity-50"
                        >
                          <span className="material-symbols-outlined text-[16px]">send</span>
                          {submitting
                            ? 'Đang nộp bài...'
                            : activeSub
                              ? 'Cập nhật bài nộp'
                              : 'Nộp bài'}
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-on-surface-variant dark:text-slate-400">
                          {isGraded ? 'Bài tập đã được chấm điểm' : 'Chỉ xem (bài tập lớp cũ)'}
                        </span>
                      )}
                    </div>
                  </form>
                    )
                  })()}
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function StudentAssignmentsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-24 rounded-xl bg-surface-container/60 animate-pulse" />
          <div className="h-48 rounded-xl bg-surface-container/50 animate-pulse" />
        </div>
      }
    >
      <StudentAssignmentsContent />
    </Suspense>
  )
}
