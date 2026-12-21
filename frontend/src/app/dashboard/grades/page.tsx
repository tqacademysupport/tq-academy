'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ROUTES } from '@/lib/constants'
import { lmsFetch, LmsApiError } from '@/lib/lmsFetch'
import { ForbiddenBlock } from '@/components/ui/StateBlocks'

interface GradeItem {
  submissionId: string
  assignmentId: string
  assignmentTitle: string
  dueAt: string
  courseId: string
  courseTitle: string
  scheduleId: string
  scheduleCode: string
  scheduleName: string
  status: string
  score: number | null
  maxScore: number | null
  grade: string
  feedback: string
  gradedByName: string | null
  gradedAt: string | null
  submittedAt: string
  weight?: number | null
  isDraftGrade?: boolean
  rubricScores?: {
    criterionId: string
    title?: string
    criterionTitle?: string
    points: number | null
    maxPoints: number
    comment?: string | null
  }[]
}

interface GradesResponse {
  items: GradeItem[]
  summary: {
    totalSubmissions: number
    gradedCount: number
    pendingCount: number
    averageScore10: number | null
  }
}

function formatDateTimeVi(value?: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export default function StudentGradesPage() {
  const [data, setData] = useState<GradesResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [forbidden, setForbidden] = useState(false)
  const [openRubric, setOpenRubric] = useState<string | null>(null)
  const [courseFilter, setCourseFilter] = useState('ALL')

  const loadGrades = useCallback(async () => {
    setLoading(true)
    setError('')
    setForbidden(false)
    try {
      const payload = await lmsFetch<GradesResponse>('/api/my/grades')
      setData(payload)
    } catch (err) {
      const e = err as LmsApiError
      if (e.status === 403) setForbidden(true)
      setError(e.message || 'Không thể kết nối máy chủ.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadGrades()
  }, [loadGrades])

  const courseOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of data?.items ?? []) {
      map.set(item.courseId, item.courseTitle)
    }
    return [...map.entries()]
  }, [data])

  const filteredItems = useMemo(() => {
    const items = data?.items ?? []
    if (courseFilter === 'ALL') return items
    return items.filter((item) => item.courseId === courseFilter)
  }, [data, courseFilter])

  return (
    <div className="space-y-5 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="academy-page-title text-on-surface">Điểm số &amp; Nhận xét</h1>
          <p className="text-[13px] text-on-surface-variant mt-1">
            Theo dõi điểm chấm bài tập và phản hồi chi tiết từ giảng viên.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {courseOptions.length > 0 && (
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              aria-label="Lọc theo khóa học"
              className="w-full sm:w-auto max-w-full min-w-0 rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs font-semibold text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="ALL">Tất cả khóa học</option>
              {courseOptions.map(([id, title]) => (
                <option key={id} value={id}>{title}</option>
              ))}
            </select>
          )}
          <Link
            href={ROUTES.assignments}
            className="w-full sm:w-auto inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-outline-variant bg-surface px-3.5 text-xs font-semibold text-on-surface hover:border-primary hover:text-primary transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">assignment</span>
            Mở bài tập
          </Link>
        </div>
      </div>

      {/* KPI Summary */}
      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="tq-kpi p-4">
          <dt className="text-xs font-semibold text-on-surface-variant">Điểm trung bình (thang 10)</dt>
          <dd className="mt-2 text-2xl font-bold tabular-nums text-primary">
            {data?.summary.averageScore10 !== null && data?.summary.averageScore10 !== undefined
              ? data.summary.averageScore10.toFixed(2)
              : '—'}
          </dd>
        </div>
        <div className="tq-kpi p-4">
          <dt className="text-xs font-semibold text-on-surface-variant">Bài đã có điểm</dt>
          <dd className="mt-2 text-2xl font-bold tabular-nums text-on-surface">
            {data?.summary.gradedCount ?? 0}
          </dd>
        </div>
        <div className="tq-kpi p-4">
          <dt className="text-xs font-semibold text-on-surface-variant">Đang chờ giảng viên chấm</dt>
          <dd className="mt-2 text-2xl font-bold tabular-nums text-[#f05a28]">
            {data?.summary.pendingCount ?? 0}
          </dd>
        </div>
      </dl>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-xl border border-outline-variant bg-surface animate-pulse" />
          ))}
        </div>
      ) : forbidden ? (
        <ForbiddenBlock message="Bảng điểm chỉ dành cho học viên đã được cấp quyền học." />
      ) : error ? (
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 p-6 text-center space-y-2">
          <p className="text-sm font-bold text-rose-800 dark:text-rose-200">{error}</p>
          <button
            type="button"
            onClick={() => void loadGrades()}
            className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white"
          >
            Thử lại
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-outline-variant bg-surface p-10 text-center space-y-2">
          <span className="material-symbols-outlined text-4xl text-on-surface-variant">grading</span>
          <p className="text-sm font-bold text-on-surface dark:text-white">Chưa có bài nộp hoặc điểm số nào</p>
          <p className="text-xs text-on-surface-variant dark:text-slate-400">
            Sau khi bạn nộp bài và giảng viên chấm điểm, kết quả sẽ hiển thị chi tiết tại đây.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => {
            // Tuyệt đối không hiển thị điểm nháp: chỉ coi là đã chấm khi đã công bố.
            const isGraded = !item.isDraftGrade && (item.status === 'GRADED' || Boolean(item.grade?.trim()))
            const rubricRows = isGraded ? item.rubricScores ?? [] : []
            const rubricOpen = openRubric === item.submissionId
            return (
                <div
                  key={item.submissionId}
                  className="tq-card p-5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.scheduleCode && (
                          <span className="rounded-md bg-primary-container px-2 py-0.5 font-mono text-[11px] font-bold text-on-primary-container">
                            {item.scheduleCode}
                          </span>
                        )}
                        <span className="text-xs font-medium text-on-surface-variant truncate">
                          {item.courseTitle}
                        </span>
                      </div>
                      <h2 className="text-sm sm:text-base font-bold text-on-surface break-words">
                        {item.assignmentTitle}
                      </h2>
                      <div className="text-[11px] text-on-surface-variant tabular-nums">
                        Nộp lúc: {formatDateTimeVi(item.submittedAt)}
                        {item.gradedAt ? ` · Chấm lúc: ${formatDateTimeVi(item.gradedAt)}` : ''}
                        {item.gradedByName ? ` · GV: ${item.gradedByName}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isGraded ? (
                        <span className="rounded-full bg-[#086fb5] px-3.5 py-1 text-xs font-bold !text-white tabular-nums">
                          {item.grade || (item.score !== null ? `${item.score}/${item.maxScore ?? 10}` : 'Đã chấm')}
                        </span>
                      ) : (
                        <span className="rounded-full bg-[#fff0e7] dark:bg-[#f05a28]/15 px-3 py-1 text-xs font-bold text-[#c9471a] dark:text-[#ff9c78]">
                          Chờ chấm
                        </span>
                      )}
                    </div>
                  </div>

                  {isGraded && (item.weight != null || item.maxScore != null) && (
                    <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold text-on-surface-variant tabular-nums">
                      {item.score !== null && <span className="rounded-md bg-surface-container px-2 py-0.5">Điểm: {item.score}/{item.maxScore ?? 10}</span>}
                      {item.weight != null && <span className="rounded-md bg-surface-container px-2 py-0.5">Trọng số: {item.weight}</span>}
                    </div>
                  )}

                  {rubricRows.length > 0 && (
                    <div className="rounded-xl border border-outline-variant">
                      <button
                        type="button"
                        onClick={() => setOpenRubric(rubricOpen ? null : item.submissionId)}
                        aria-expanded={rubricOpen}
                        className="flex w-full items-center justify-between px-3.5 py-2 text-xs font-bold text-on-surface"
                      >
                        Chi tiết tiêu chí Rubric
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{rubricOpen ? 'expand_less' : 'expand_more'}</span>
                      </button>
                      {rubricOpen && (
                        <ul className="divide-y divide-outline-variant border-t border-outline-variant">
                          {rubricRows.map((r) => (
                            <li key={r.criterionId} className="px-3.5 py-2 text-xs space-y-0.5">
                              <div className="flex justify-between gap-2">
                                <span className="font-semibold text-on-surface">{r.title || r.criterionTitle || 'Tiêu chí'}</span>
                                <span className="shrink-0 font-bold tabular-nums text-on-surface">{r.points ?? '—'}/{r.maxPoints}</span>
                              </div>
                              {r.comment && <p className="text-on-surface-variant whitespace-pre-wrap">{r.comment}</p>}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {isGraded && item.feedback && (
                    <div className="rounded-xl border border-primary/20 bg-primary-container/40 px-3.5 py-2.5 text-xs sm:text-sm text-on-surface whitespace-pre-wrap">
                      <span className="font-bold text-primary">Nhận xét: </span>
                      {item.feedback}
                    </div>
                  )}
                </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
