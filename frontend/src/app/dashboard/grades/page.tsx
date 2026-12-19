'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ROUTES } from '@/lib/constants'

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
  const [courseFilter, setCourseFilter] = useState('ALL')

  const loadGrades = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const token = localStorage.getItem('tq_token')
      if (!token) {
        setError('Vui lòng đăng nhập lại để xem bảng điểm.')
        return
      }
      const res = await fetch('/api/my/grades', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(payload?.error || 'Không tải được bảng điểm.')
      setData(payload)
    } catch (err: any) {
      setError(err?.message || 'Không thể kết nối máy chủ.')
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
    <div className="space-y-6 min-w-0">
      <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold text-[#1B2124] dark:text-white">
            Điểm số &amp; Nhận xét
          </h1>
          <p className="text-xs sm:text-sm text-[#4D595E] dark:text-slate-400">
            Theo dõi điểm chấm bài tập và phản hồi chi tiết từ giảng viên cho các lớp bạn theo học.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {courseOptions.length > 0 && (
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              aria-label="Lọc theo khóa học"
              className="w-full sm:w-auto max-w-full min-w-0 rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs font-semibold text-[#1B2124] dark:text-white"
            >
              <option value="ALL">Tất cả khóa học</option>
              {courseOptions.map(([id, title]) => (
                <option key={id} value={id}>{title}</option>
              ))}
            </select>
          )}
          <Link
            href={ROUTES.assignments}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DBE6EB] dark:border-white/15 px-3.5 py-2 text-xs font-semibold text-[#1B2124] dark:text-white hover:bg-[#F4F8FB] dark:hover:bg-white/5"
          >
            <span className="material-symbols-outlined text-[16px]">assignment</span>
            Mở bài tập
          </Link>
        </div>
      </div>

      {/* KPI Summary */}
      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-4">
          <dt className="text-xs font-semibold text-[#4D595E] dark:text-slate-400">Điểm trung bình (thang 10)</dt>
          <dd className="mt-2 text-2xl font-bold tabular-nums text-[#146B34] dark:text-emerald-300">
            {data?.summary.averageScore10 !== null && data?.summary.averageScore10 !== undefined
              ? data.summary.averageScore10.toFixed(2)
              : '—'}
          </dd>
        </div>
        <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-4">
          <dt className="text-xs font-semibold text-[#4D595E] dark:text-slate-400">Bài đã có điểm</dt>
          <dd className="mt-2 text-2xl font-bold tabular-nums text-[#1B2124] dark:text-white">
            {data?.summary.gradedCount ?? 0}
          </dd>
        </div>
        <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-4">
          <dt className="text-xs font-semibold text-[#4D595E] dark:text-slate-400">Đang chờ giảng viên chấm</dt>
          <dd className="mt-2 text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-300">
            {data?.summary.pendingCount ?? 0}
          </dd>
        </div>
      </dl>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 p-6 text-center space-y-2">
          <p className="text-sm font-bold text-rose-800 dark:text-rose-200">{error}</p>
          <button
            type="button"
            onClick={() => void loadGrades()}
            className="rounded-xl bg-[#146B34] px-4 py-2 text-xs font-semibold text-white"
          >
            Thử lại
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#111822] p-10 text-center space-y-2">
          <span className="material-symbols-outlined text-4xl text-[#77878F]">grading</span>
          <p className="text-sm font-bold text-[#1B2124] dark:text-white">Chưa có bài nộp hoặc điểm số nào</p>
          <p className="text-xs text-[#77878F] dark:text-slate-400">
            Sau khi bạn nộp bài và giảng viên chấm điểm, kết quả sẽ hiển thị chi tiết tại đây.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => {
            const isGraded = item.status === 'GRADED' || Boolean(item.grade?.trim())
            return (
              <div
                key={item.submissionId}
                className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.scheduleCode && (
                        <span className="rounded border border-[#BBE4D5] dark:border-emerald-700/40 bg-[#E6F5F0] dark:bg-emerald-950/60 px-2 py-0.5 font-mono text-[11px] font-bold text-[#146B34] dark:text-emerald-300">
                          {item.scheduleCode}
                        </span>
                      )}
                      <span className="text-xs font-medium text-[#77878F] dark:text-slate-400 truncate">
                        {item.courseTitle}
                      </span>
                    </div>
                    <h2 className="text-sm sm:text-base font-bold text-[#1B2124] dark:text-white break-words">
                      {item.assignmentTitle}
                    </h2>
                    <div className="text-[11px] text-[#77878F] dark:text-slate-400 tabular-nums">
                      Nộp lúc: {formatDateTimeVi(item.submittedAt)}
                      {item.gradedAt ? ` · Chấm lúc: ${formatDateTimeVi(item.gradedAt)}` : ''}
                      {item.gradedByName ? ` · GV: ${item.gradedByName}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {isGraded ? (
                      <span className="rounded-full bg-[#146B34] px-3.5 py-1 text-xs font-bold text-white tabular-nums">
                        {item.grade || (item.score !== null ? `${item.score}/${item.maxScore ?? 10}` : 'Đã chấm')}
                      </span>
                    ) : (
                      <span className="rounded-full border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 px-3 py-1 text-xs font-bold text-amber-800 dark:text-amber-300">
                        Chờ chấm
                      </span>
                    )}
                  </div>
                </div>

                {item.feedback && (
                  <div className="rounded-lg border border-emerald-200/70 dark:border-emerald-500/20 bg-emerald-50/60 dark:bg-emerald-950/25 px-3.5 py-2.5 text-xs sm:text-sm text-[#1B2124] dark:text-emerald-100 whitespace-pre-wrap">
                    <span className="font-bold text-[#146B34] dark:text-emerald-300">Nhận xét: </span>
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
