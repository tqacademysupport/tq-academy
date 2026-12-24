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
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="academy-page-title text-on-surface">
              Bài tập của tôi
            </h1>
            {displayStudentCode && (
              <span className="rounded-lg border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#172130] px-2.5 py-0.5 font-mono text-xs font-bold text-[#0F2350] dark:text-slate-200 tabular-nums">
                Mã HV: {displayStudentCode}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-[13px] text-on-surface-variant">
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
              className={`inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-semibold transition-colors ${
                statusFilter === pill.key
                  ? 'bg-[#0F2350] text-white dark:bg-[#3B9EFF] dark:text-[#0B1120]'
                  : 'border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#172130] text-[#475569] dark:text-slate-300 hover:text-[#0F2350]'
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
              className="h-24 rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#111822] animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#111822] p-8 text-center space-y-3">
          <span className="material-symbols-outlined text-4xl text-rose-500">error_outline</span>
          <p className="text-sm font-bold text-[#1B2124] dark:text-white">{error}</p>
          <button
            type="button"
            onClick={() => void loadMyAssignments()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A54C2] hover:bg-[#08439c] px-4 py-2 text-xs font-semibold text-white transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98]"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            Thử lại
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Active Assignments Section */}
          <section className="space-y-3">
            <h2 className="text-base font-bold text-[#1B2124] dark:text-white">
              Bài tập lớp hiện tại ({filteredActive.length})
            </h2>

            {filteredActive.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#111822] p-8 text-center space-y-1.5">
                <span className="material-symbols-outlined text-4xl text-[#77878F]">
                  assignment_turned_in
                </span>
                <p className="text-sm font-bold text-[#1B2124] dark:text-white">
                  {activeAssignments.length === 0
                    ? 'Hiện chưa có bài tập nào được giao'
                    : 'Không có bài tập nào thuộc nhóm trạng thái này'}
                </p>
                <p className="text-xs text-[#77878F] dark:text-slate-400">
                  Khi giảng viên giao bài cho lớp bạn đang theo học, bài tập và hạn nộp sẽ xuất hiện ngay tại đây.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredActive.map((asg) => {
                  const stMeta = getAssignmentStatusMeta(displayStatus(asg))
                  const isSelected = selectedId === asg.id
                  const sub = asg.mySubmission || asg.submission
                  return (
                    <div
                      key={asg.id}
                      className={`tq-card p-4 flex flex-col justify-between gap-3 transition-all ${
                        isSelected
                          ? 'border-[#0A54C2] ring-1 ring-[#0A54C2]/25'
                          : 'hover:border-[#BFD7F5]'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {asg.scheduleCode && (
                              <span className="rounded-md bg-[#EAF3FD] dark:bg-[#143560] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0A54C2] dark:text-[#8EC5FF]">
                                {asg.scheduleCode}
                              </span>
                            )}
                            {asg.courseTitle && (
                              <span className="text-xs font-medium text-[#77878F] dark:text-slate-400 truncate max-w-[200px]">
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

                        <h3 className="text-sm sm:text-base font-bold text-[#1B2124] dark:text-white leading-snug">
                          {asg.title}
                        </h3>

                        {asg.description && (
                          <p className="text-xs text-[#4D595E] dark:text-slate-400 line-clamp-2">
                            {asg.description}
                          </p>
                        )}
                      </div>

                      <div className="pt-2 border-t border-[#E4EAF2] dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs text-[#4D595E] dark:text-slate-300 tabular-nums">
                          <span className="font-semibold text-amber-700 dark:text-amber-300">
                            {asg.dueAt ? `Hạn: ${formatDateTimeVi(asg.dueAt)}` : 'Không có hạn nộp'}
                          </span>
                          {sub?.submittedAt && (
                            <div className="text-[11px] text-[#77878F] dark:text-slate-400">
                              Đã nộp lúc {formatDateTimeVi(sub.submittedAt)}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => openAssignment(asg.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#146B34] hover:bg-[#0F5428] px-3 py-1.5 text-xs font-semibold text-white transition-colors"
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
                <h2 className="text-base font-bold text-[#1B2124] dark:text-white">
                  Lịch sử bài đã nộp (lớp cũ) ({pastSubmissions.length})
                </h2>
                <p className="text-xs text-[#77878F] dark:text-slate-400">
                  Lưu trữ các bài tập bạn đã nộp trước khi chuyển sang lớp mới.
                </p>
              </div>
            </div>

            {pastSubmissions.length === 0 ? (
              <div className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#111822] px-4 py-4 text-xs text-[#77878F] dark:text-slate-400">
                Chưa có lịch sử bài đã nộp từ lớp cũ.
              </div>
            ) : (
              <div className="divide-y divide-[#E4EAF2] dark:divide-white/10 rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#111822]">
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
                          <span className="text-sm font-bold text-[#1B2124] dark:text-white">
                            {sub.assignmentTitle || 'Bài tập lớp cũ'}
                          </span>
                        </div>
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${stMeta.badgeClass}`}
                        >
                          {stMeta.label}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#77878F] dark:text-slate-400 tabular-nums">
                        {sub.courseTitle ? `${sub.courseTitle} · ` : ''}
                        Nộp lúc: {formatDateTimeVi(sub.submittedAt)}
                      </div>
                      {sub.contentText && (
                        <p className="rounded-lg bg-[#F4F8FB] dark:bg-white/5 px-3 py-2 text-xs text-[#1B2124] dark:text-slate-200 whitespace-pre-wrap">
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
          <div className="relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#111822] shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E4EAF2] dark:border-white/10 px-5 py-4">
              <div className="min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#146B34] dark:text-emerald-300">
                  Chi tiết đề bài &amp; Nộp bài
                </span>
                <h2 className="mt-0.5 text-lg font-bold text-[#1B2124] dark:text-white break-words">
                  {detailAssignment?.title || (detailLoading ? 'Đang tải bài tập...' : 'Bài tập')}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeAssignment}
                aria-label="Đóng"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E4EAF2] dark:border-white/15 text-[#4D595E] dark:text-slate-300 hover:bg-[#F4F8FB]"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {detailLoading ? (
                <div className="space-y-3">
                  <div className="h-6 w-48 rounded bg-[#E4EAF2] dark:bg-white/10 animate-pulse" />
                  <div className="h-24 rounded-xl bg-[#F4F8FB] dark:bg-white/5 animate-pulse" />
                  <div className="h-32 rounded-xl bg-[#F4F8FB] dark:bg-white/5 animate-pulse" />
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
                      <span className="rounded border border-[#BBE4D5] dark:border-emerald-700/40 bg-[#E6F5F0] dark:bg-emerald-950/60 px-2 py-0.5 font-mono font-bold text-[#146B34] dark:text-emerald-300">
                        Lớp {detailAssignment.scheduleCode}
                      </span>
                    )}
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                        getAssignmentStatusMeta(displayStatus(detailAssignment)).badgeClass
                      }`}
                    >
                      {getAssignmentStatusMeta(displayStatus(detailAssignment)).label}
                    </span>
                    <span className="font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                      {detailAssignment.dueAt ? `Hạn nộp: ${formatDateTimeVi(detailAssignment.dueAt)}` : 'Không có hạn nộp'}
                    </span>
                  </div>

                  {/* Description & Attachment */}
                  <div className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#FAFCFE] dark:bg-white/[0.03] p-4 space-y-2.5 text-xs sm:text-sm">
                    <div className="font-bold text-[#1B2124] dark:text-white">Yêu cầu đề bài</div>
                    <p className="text-[#4D595E] dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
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
                    const rb = detailAssignment.rubric
                    const crits = rb?.criteria ?? []
                    if (!rb || crits.length === 0) return null
                    const total = rb.totalPoints ?? crits.reduce((a, c) => a + Number(c.maxPoints ?? c.maxScore ?? 0), 0)
                    return (
                      <section aria-label="Tiêu chí chấm điểm" className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-white/[0.03] p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-[#0A54C2] dark:text-sky-300">
                            Tiêu chí chấm điểm (Rubric){rb.name || rb.title ? `: ${rb.name || rb.title}` : ''}
                          </h4>
                          <span className="text-xs font-bold tabular-nums text-[#182033] dark:text-white">Tổng {total} điểm</span>
                        </div>
                        <ul className="divide-y divide-[#E4EAF2] dark:divide-white/10">
                          {crits.map((c, i) => (
                            <li key={c.id ?? i} className="flex items-start justify-between gap-3 py-2">
                              <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-semibold text-[#182033] dark:text-white">{c.name || c.title}</p>
                                {c.description && <p className="text-[11px] text-[#64748B] dark:text-slate-400">{c.description}</p>}
                              </div>
                              <span className="shrink-0 rounded-md border border-[#E4EAF2] dark:border-white/10 px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#182033] dark:text-slate-200">
                                tối đa {c.maxPoints ?? c.maxScore ?? 0}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )
                  })()}
                  {(() => {
                    const sub = detailAssignment.mySubmission || detailAssignment.submission
                    const max = detailAssignment.maxAttempts ?? 0
                    const hist = sub?.submissionHistory ?? []
                    if (!(max >= 2) && !sub?.version && hist.length === 0) return null
                    return (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                          {sub?.version ? <span className="rounded-md border border-[#0A54C2]/30 bg-[#0A54C2]/10 px-2 py-0.5 tabular-nums text-[#0A54C2] dark:text-sky-300">Lần nộp #{sub.version}</span> : null}
                          {max >= 2 ? <span className="rounded-md border border-[#E4EAF2] dark:border-white/10 px-2 py-0.5 tabular-nums text-[#475569] dark:text-slate-300">tối đa {max} lần</span> : null}
                        </div>
                        {hist.length > 0 && (
                          <details className="rounded-xl border border-[#E4EAF2] dark:border-white/10 p-3 text-xs">
                            <summary className="cursor-pointer font-semibold text-[#182033] dark:text-white">Xem lại các lần nộp trước ({hist.length})</summary>
                            <ul className="mt-2 space-y-2">
                              {hist.map((h, i) => (
                                <li key={h.id ?? i} className="rounded-lg border border-[#E4EAF2] dark:border-white/10 p-2.5 space-y-1">
                                  <div className="flex justify-between gap-2 font-semibold tabular-nums text-[#182033] dark:text-white">
                                    <span>Lần nộp #{h.version ?? i + 1}</span>
                                    <span className="font-normal text-[#64748B] dark:text-slate-400">{h.submittedAt ? formatDateTimeVi(h.submittedAt) : ''}</span>
                                  </div>
                                  {h.contentText && <p className="whitespace-pre-wrap text-[#475569] dark:text-slate-300">{h.contentText}</p>}
                                  {h.submissionUrl && <a href={h.submissionUrl} target="_blank" rel="noreferrer" className="text-[#0A54C2] underline">{h.submissionUrl}</a>}
                                  {h.grade && <p className="font-semibold tabular-nums">Điểm: {h.grade}</p>}
                                  {h.feedback && <p className="text-[#64748B] dark:text-slate-400">{h.feedback}</p>}
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                      </div>
                    )
                  })()}
                  {(() => {
                    const activeSub = detailAssignment.mySubmission || detailAssignment.submission
                    const isGraded = Boolean(activeSub && (activeSub.status === 'GRADED' || activeSub.grade?.trim()))
                    if (!isGraded && !activeSub?.feedback?.trim()) return null
                    return (
                      <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/80 dark:bg-emerald-950/35 p-4 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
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
                    <h3 className="text-sm font-bold text-[#1B2124] dark:text-white">
                      Bài nộp của bạn
                    </h3>

                    {submitSuccess && (
                      <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                        {submitSuccess}
                      </div>
                    )}
                    {submitError && (
                      <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:text-rose-200">
                        {submitError}
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-[#1B2124] dark:text-slate-200 mb-1">
                        Nội dung trả lời / Ghi chú bài làm
                      </label>
                      <textarea
                        rows={4}
                        value={contentText}
                        onChange={(e) => setContentText(e.target.value)}
                        disabled={!canEditSubmission}
                        placeholder="Nhập câu trả lời trực tiếp hoặc ghi chú gửi giảng viên..."
                        className="w-full rounded-xl border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs sm:text-sm text-[#1B2124] dark:text-white focus:border-[#146B34] focus:outline-none disabled:opacity-65 disabled:cursor-not-allowed"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#1B2124] dark:text-slate-200 mb-1">
                        Đường dẫn bài làm (Google Drive, Docs, Figma, GitHub...)
                      </label>
                      <input
                        type="url"
                        value={submissionUrl}
                        onChange={(e) => setSubmissionUrl(e.target.value)}
                        disabled={!canEditSubmission}
                        placeholder="https://drive.google.com/..."
                        className="w-full rounded-xl border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs sm:text-sm text-[#1B2124] dark:text-white focus:border-[#146B34] focus:outline-none disabled:opacity-65 disabled:cursor-not-allowed"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E4EAF2] dark:border-white/10">
                      <button
                        type="button"
                        onClick={closeAssignment}
                        className="rounded-xl border border-[#E4EAF2] dark:border-white/15 px-4 py-2 text-xs font-semibold text-[#4D595E] dark:text-slate-300"
                      >
                        Đóng
                      </button>
                      {canEditSubmission ? (
                        <button
                          type="submit"
                          disabled={submitting}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-5 py-2 text-xs font-bold text-white transition-colors disabled:opacity-50"
                        >
                          <span className="material-symbols-outlined text-[16px]">send</span>
                          {submitting
                            ? 'Đang nộp bài...'
                            : activeSub
                              ? 'Cập nhật bài nộp'
                              : 'Nộp bài'}
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-[#77878F] dark:text-slate-400">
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

// Điểm đã công bố thì hiển thị "Đã chấm"; còn lại theo trạng thái nộp từ API.
function displayStatus(asg: {
  submissionStatus?: string | null
  mySubmission?: { status?: string | null } | null
  submission?: { status?: string | null } | null
}) {
  return (asg.mySubmission || asg.submission)?.status === 'GRADED' ? 'GRADED' : asg.submissionStatus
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
