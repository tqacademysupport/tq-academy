'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { useRole } from '@/context/RoleContext'
import { ROUTES } from '@/lib/constants'
import { LmsApiError, authHeaders, formatDateTimeVi, lmsFetch } from '@/lib/lmsFetch'
import DuotoneIcon from '@/components/ui/DuotoneIcon'
import { ApiErrorBlock, EmptyBlock, ForbiddenBlock, SkeletonBlock, btnGhost, inputCls } from '@/components/ui/StateBlocks'

interface Kpis {
  activeLearners: number | null
  attendanceRate: number | null
  attendedCount: number | null
  totalAttendanceRecords: number | null
  onTimeSubmissionRate: number | null
  onTimeSubmissions: number | null
  totalSubmissions: number | null
  lessonCompletionRate: number | null
  completedLessons: number | null
  totalExpectedLessons: number | null
  averageScore10: number | null
  gradedSubmissionsCount: number | null
  ungradedSubmissionsCount: number | null
  examPassRate: number | null
  passedExamAttempts: number | null
  releasedExamAttempts: number | null
}

interface CourseRow {
  courseId: string
  courseTitle: string
  learners: number | null
  attendanceRate: number | null
  averageScore10: number | null
  completionRate: number | null
}

interface TrendPoint {
  date: string
  label?: string
  attendanceRate: number | null
  submissionsCount: number | null
  completedLessons: number | null
}

interface HardQuestion {
  questionId: string
  prompt: string
  examTitle: string
  correctRate: number | null
  attempts: number | null
}

interface AtRisk {
  userId: string
  name: string
  studentCode?: string | null
  courseId: string
  courseTitle: string
  reasons: string[]
  attendanceRate: number | null
  averageScore10: number | null
  overdueCount: number | null
}

interface Overview {
  role: string
  computedAt: string
  filters: { days: number; courseId?: string | null; scheduleId?: string | null }
  kpis: Kpis
  courses: CourseRow[]
  trends?: TrendPoint[]
  hardestQuestions: HardQuestion[]
  atRiskLearners: AtRisk[]
  availableCourses: { id?: string; courseId?: string; title?: string; courseTitle?: string }[]
  availableSchedules: { id?: string; scheduleId?: string; title?: string; label?: string; name?: string; courseId?: string }[]
}

const RANGES = [7, 30, 90, 365] as const

const nf = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })
const pct = (v?: number | null) => (v === null || v === undefined ? '—' : `${nf.format(v)}%`)
const num = (v?: number | null) => (v === null || v === undefined ? '—' : nf.format(v))
const frac = (a?: number | null, b?: number | null) => (a === null || a === undefined || b === null || b === undefined ? '' : `${nf.format(a)}/${nf.format(b)}`)

function Kpi({ label, value, sub, icon }: { label: string; value: string; sub?: string; icon: string }) {
  return (
    <div className="rounded-2xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#131C2B] p-4 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] font-medium text-[#5F6B7E] dark:text-slate-400">{label}</p>
        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF3FD] dark:bg-[#143560] text-[#0A54C2] dark:text-[#8EC5FF]">
          <DuotoneIcon name={icon} size={20} />
        </span>
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-[#182033] dark:text-white">{value}</p>
      <p className="mt-1 min-h-[16px] text-[12px] tabular-nums text-[#5F6B7E] dark:text-slate-400">{sub || ''}</p>
    </div>
  )
}

function Bar({ value, tone = 'bg-[#086FB5]' }: { value?: number | null; tone?: string }) {
  const w = value === null || value === undefined ? 0 : Math.min(100, Math.max(0, value))
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-[#E4EAF2] dark:bg-white/10" aria-hidden="true">
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${w}%` }} />
    </div>
  )
}

function TrendChart({ points }: { points: TrendPoint[] }) {
  const W = 960, H = 220, L = 42, R = 48, T = 14, B = 30
  const iw = W - L - R, ih = H - T - B
  const rawMax = Math.max(1, ...points.flatMap((p) => [p.submissionsCount ?? 0, p.completedLessons ?? 0]))
  const yMax = Math.max(4, Math.ceil(rawMax / 4) * 4)
  const step = iw / points.length
  const bw = Math.max(4, Math.min(18, step / 3))
  const y = (v: number) => T + ih - (v / yMax) * ih
  const yp = (v: number) => T + ih - (Math.min(100, Math.max(0, v)) / 100) * ih
  const cx = (i: number) => L + step * i + step / 2
  const line = points
    .map((p, i) => (p.attendanceRate === null || p.attendanceRate === undefined ? null : `${cx(i)},${yp(p.attendanceRate)}`))
    .filter(Boolean)
  const every = Math.max(1, Math.ceil(points.length / 8))
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-4 text-[12px] text-[#5F6B7E] dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#0A54C2]" />Bài hoàn thành</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#146B34]" />Bài nộp</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 bg-[#F05A28]" />% chuyên cần</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Biểu đồ xu hướng ${points.length} mốc: bài hoàn thành, bài nộp và tỷ lệ chuyên cần`} className="w-full max-h-[240px]">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={T + ih * (1 - t)} y2={T + ih * (1 - t)} className="stroke-[#E4EAF2] dark:stroke-white/10" strokeWidth="1" />
            <text x={L - 8} y={T + ih * (1 - t) + 4} textAnchor="end" fontSize="11" className="fill-[#5F6B7E] dark:fill-slate-400 tabular-nums">{Math.round(yMax * t)}</text>
            <text x={W - R + 8} y={T + ih * (1 - t) + 4} fontSize="11" className="fill-[#F05A28] tabular-nums">{Math.round(100 * t)}%</text>
          </g>
        ))}
        {points.map((p, i) => (
          <g key={p.date + i}>
            <rect x={cx(i) - bw - 1.5} width={bw} y={y(p.completedLessons ?? 0)} height={T + ih - y(p.completedLessons ?? 0)} rx="3" fill="#0A54C2" />
            <rect x={cx(i) + 1.5} width={bw} y={y(p.submissionsCount ?? 0)} height={T + ih - y(p.submissionsCount ?? 0)} rx="3" fill="#146B34" />
            {i % every === 0 && (
              <text x={cx(i)} y={H - 8} textAnchor="middle" fontSize="11" className="fill-[#5F6B7E] dark:fill-slate-400 tabular-nums">{p.label || p.date.slice(5)}</text>
            )}
          </g>
        ))}
        {line.length > 1 && <polyline points={line.join(' ')} fill="none" stroke="#F05A28" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />}
        {points.map((p, i) => p.attendanceRate === null || p.attendanceRate === undefined ? null : <circle key={i} cx={cx(i)} cy={yp(p.attendanceRate)} r="3.5" fill="#F05A28" />)}
      </svg>
      <details className="text-xs">
        <summary className="cursor-pointer font-semibold text-[#0A54C2] dark:text-[#8EC5FF]">Xem bảng số liệu</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[420px] text-left tabular-nums">
            <thead><tr className="border-b border-[#E4EAF2] dark:border-white/10 text-[#5F6B7E] dark:text-slate-400"><th className="py-1 pr-2">Mốc</th><th className="px-2 text-right">Hoàn thành</th><th className="px-2 text-right">Bài nộp</th><th className="pl-2 text-right">Chuyên cần</th></tr></thead>
            <tbody>
              {points.map((p, i) => (
                <tr key={p.date + i} className="border-b border-[#E4EAF2] last:border-0 dark:border-white/5">
                  <td className="py-1 pr-2">{p.label || p.date}</td>
                  <td className="px-2 text-right">{num(p.completedLessons)}</td>
                  <td className="px-2 text-right">{num(p.submissionsCount)}</td>
                  <td className="pl-2 text-right">{pct(p.attendanceRate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}

function CourseGroupChart({ rows, isStaff }: { rows: CourseRow[]; isStaff: boolean }) {
  return (
    <ul className="space-y-4" aria-label="Biểu đồ nhóm theo khóa học">
      {rows.map((c) => (
        <li key={c.courseId} className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 truncate text-sm font-medium text-[#182033] dark:text-white" title={c.courseTitle}>{c.courseTitle}</span>
            {isStaff && (
              <span className="flex shrink-0 gap-3 text-[12px] font-semibold">
                <Link href={`${ROUTES.admin_schedules}?courseId=${encodeURIComponent(c.courseId)}`} className="text-[#0A54C2] hover:underline dark:text-[#8EC5FF]">Xem lịch ›</Link>
                <Link href={`${ROUTES.instructor_grading}?courseId=${encodeURIComponent(c.courseId)}`} className="text-[#0A54C2] hover:underline dark:text-[#8EC5FF]">Chấm bài ›</Link>
              </span>
            )}
          </div>
          <svg viewBox="0 0 640 28" className="w-full max-h-[30px]" role="img" aria-label={`${c.courseTitle}: chuyên cần ${pct(c.attendanceRate)}, hoàn thành ${pct(c.completionRate)}`}>
            <rect x="0" y="2" width="640" height="10" rx="5" className="fill-[#E4EAF2] dark:fill-white/10" />
            <rect x="0" y="2" width={6.4 * Math.min(100, Math.max(0, c.attendanceRate ?? 0))} height="10" rx="5" fill="#F05A28" />
            <rect x="0" y="16" width="640" height="10" rx="5" className="fill-[#E4EAF2] dark:fill-white/10" />
            <rect x="0" y="16" width={6.4 * Math.min(100, Math.max(0, c.completionRate ?? 0))} height="10" rx="5" fill="#146B34" />
          </svg>
          <p className="flex flex-wrap gap-x-4 text-[12px] tabular-nums text-[#5F6B7E] dark:text-slate-400">
            <span>Chuyên cần {pct(c.attendanceRate)}</span><span>Hoàn thành {pct(c.completionRate)}</span><span>Điểm TB {c.averageScore10 == null ? '—' : nf.format(c.averageScore10)}</span><span>{num(c.learners)} học viên</span>
          </p>
        </li>
      ))}
    </ul>
  )
}

export default function LearningAnalyticsPage() {
  const { role, isLoading: roleLoading } = useRole()
  const [days, setDays] = useState<number>(30)
  const [courseId, setCourseId] = useState('')
  const [scheduleId, setScheduleId] = useState('')
  const [data, setData] = useState<Overview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<{ status?: number; message: string } | null>(null)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')

  const canView = role === 'ADMIN' || role === 'INSTRUCTOR' || role === 'HOC_VIEN'
  const isStaff = role === 'ADMIN' || role === 'INSTRUCTOR'

  const query = useCallback(() => {
    const p = new URLSearchParams({ days: String(days) })
    if (courseId) p.set('courseId', courseId)
    if (scheduleId) p.set('scheduleId', scheduleId)
    return p.toString()
  }, [days, courseId, scheduleId])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await lmsFetch<Overview>(`/api/analytics/overview?${query()}`)
      setData(res)
    } catch (err) {
      const e = err as LmsApiError
      setError({ status: e.status, message: e.message || 'Không tải được dữ liệu phân tích.' })
    } finally {
      setLoading(false)
    }
  }, [query])

  useEffect(() => {
    if (canView) void load()
  }, [canView, load])

  const exportCsv = async () => {
    setExporting(true)
    setExportError('')
    try {
      const res = await fetch(`/api/analytics/export?${query()}`, { credentials: 'include', cache: 'no-store', headers: authHeaders() })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body?.error || body?.message || `Xuất CSV thất bại (${res.status}).`)
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `learning-analytics-${days}d-${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err: any) {
      setExportError(err?.message || 'Không xuất được CSV.')
    } finally {
      setExporting(false)
    }
  }

  if (roleLoading) return <SkeletonBlock rows={2} />
  if (!canView) {
    return (
      <div className="mx-auto max-w-md space-y-3">
        <ForbiddenBlock message="Learning Analytics chỉ dành cho Ban Đào tạo, Giảng viên và Học viên." />
        <Link href={ROUTES.dashboard} className="block text-center text-sm font-semibold text-[#086FB5] hover:underline">Về tổng quan</Link>
      </div>
    )
  }

  const k = data?.kpis
  const courseOptions = (data?.availableCourses || []).map((c) => ({ id: c.id || c.courseId || '', title: c.title || c.courseTitle || 'Khóa học' })).filter((c) => c.id)
  const scheduleOptions = (data?.availableSchedules || [])
    .filter((s) => !courseId || !s.courseId || s.courseId === courseId)
    .map((s) => ({ id: s.id || s.scheduleId || '', title: s.title || s.label || s.name || 'Lớp học phần' }))
    .filter((s) => s.id)
  const isPersonal = role === 'HOC_VIEN'
  const ungraded = k?.ungradedSubmissionsCount

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#182033] dark:text-white">
            {isPersonal ? 'Phân tích học tập của tôi' : 'Learning Analytics'}
          </h1>
          <p className="mt-1 text-sm text-[#5F6B7E] dark:text-slate-400">
            {role === 'ADMIN' ? 'Toàn trung tâm' : role === 'INSTRUCTOR' ? 'Các lớp và khóa bạn phụ trách' : 'Tiến độ cá nhân của bạn'} · Cập nhật lúc{' '}
            <span className="tabular-nums">{formatDateTimeVi(data?.computedAt)}</span>
          </p>
        </div>
        {isStaff && (
          <button type="button" onClick={() => void exportCsv()} disabled={exporting || loading || !!error} className={`${btnGhost} inline-flex items-center gap-1.5`}>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">download</span>
            {exporting ? 'Đang xuất...' : 'Xuất CSV'}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#131C2B] p-3">
        <div className="inline-flex rounded-xl border border-[#E4EAF2] dark:border-white/10 p-1" role="group" aria-label="Khoảng thời gian">
          {RANGES.map((range) => (
            <button
              key={range}
              type="button"
              onClick={() => setDays(range)}
              aria-pressed={days === range}
              className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold tabular-nums transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] ${days === range ? 'bg-[#EAF2FF] text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]' : 'text-[#5F6B7E] hover:text-[#182033] dark:text-slate-300'}`}
            >
              {range} ngày
            </button>
          ))}
        </div>
        <label className="flex min-w-[160px] flex-1 flex-col gap-1 text-[11px] font-semibold text-[#5F6B7E] dark:text-slate-400">
          Khóa học
          <select value={courseId} onChange={(e) => { setCourseId(e.target.value); setScheduleId('') }} className={inputCls}>
            <option value="">Tất cả khóa học</option>
            {courseOptions.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
        {!isPersonal && (
          <label className="flex min-w-[160px] flex-1 flex-col gap-1 text-[11px] font-semibold text-[#5F6B7E] dark:text-slate-400">
            Lớp học phần
            <select value={scheduleId} onChange={(e) => setScheduleId(e.target.value)} className={inputCls}>
              <option value="">Tất cả lớp</option>
              {scheduleOptions.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
          </label>
        )}
      </div>

      {exportError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">{exportError}</p>}

      {error ? (
        <ApiErrorBlock error={error} onRetry={() => void load()} />
      ) : loading && !data ? (
        <SkeletonBlock rows={3} className="h-28" />
      ) : data && k ? (
        <div className={`space-y-6 ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
          <section aria-label="Chỉ số học tập" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Kpi icon="groups" label={isPersonal ? 'Khóa đang học' : 'Học viên hoạt động'} value={num(k.activeLearners)} sub={`trong ${data.filters?.days ?? days} ngày`} />
            <Kpi icon="task_alt" label="Tỷ lệ chuyên cần" value={pct(k.attendanceRate)} sub={k.totalAttendanceRecords ? `${frac(k.attendedCount, k.totalAttendanceRecords)} lượt điểm danh` : 'Chưa có dữ liệu điểm danh'} />
            <Kpi icon="assignment" label="Nộp bài đúng hạn" value={pct(k.onTimeSubmissionRate)} sub={k.totalSubmissions ? `${frac(k.onTimeSubmissions, k.totalSubmissions)} bài nộp` : 'Chưa có bài nộp'} />
            <Kpi icon="smart_display" label="Hoàn thành bài giảng" value={pct(k.lessonCompletionRate)} sub={k.totalExpectedLessons ? `${frac(k.completedLessons, k.totalExpectedLessons)} bài` : 'Chưa có bài giảng'} />
            <Kpi
              icon="grading"
              label="Điểm TB (thang 10)"
              value={k.averageScore10 === null || k.averageScore10 === undefined ? '—' : nf.format(k.averageScore10)}
              sub={`${num(k.gradedSubmissionsCount ?? 0)} bài đã chấm · ${num(ungraded ?? 0)} chưa chấm`}
            />
            <Kpi icon="quiz" label="Tỷ lệ đạt đề thi" value={pct(k.examPassRate)} sub={k.releasedExamAttempts ? `${frac(k.passedExamAttempts, k.releasedExamAttempts)} lượt đã công bố` : 'Chưa có lượt thi công bố'} />
          </section>

          <section aria-label="Xu hướng học tập" className="rounded-2xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#131C2B] p-4 sm:p-5">
            <h2 className="mb-3 text-base font-semibold text-[#182033] dark:text-white">Xu hướng theo thời gian</h2>
            {(data.trends ?? []).length === 0 ? (
              <EmptyBlock icon="insights" title="Chưa có dữ liệu xu hướng" hint="Dữ liệu sẽ xuất hiện khi có điểm danh, bài nộp hoặc bài giảng hoàn thành." />
            ) : (
              <TrendChart points={data.trends ?? []} />
            )}
          </section>

          {data.courses.length > 0 && (
            <section aria-label="Biểu đồ nhóm theo khóa học" className="rounded-2xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#131C2B] p-4 sm:p-5">
              <h2 className="mb-3 text-base font-semibold text-[#182033] dark:text-white">So sánh nhóm theo khóa học</h2>
              <CourseGroupChart rows={data.courses} isStaff={isStaff} />
            </section>
          )}

          <section aria-label="So sánh theo khóa học" className="rounded-2xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#131C2B] p-4 sm:p-5">
            <h2 className="mb-3 text-base font-semibold text-[#182033] dark:text-white">Tiến độ theo khóa học</h2>
            {data.courses.length === 0 ? (
              <EmptyBlock icon="menu_book" title="Chưa có khóa học trong phạm vi này" hint="Thử mở rộng khoảng thời gian hoặc bỏ bộ lọc khóa học." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E4EAF2] text-[12px] text-[#5F6B7E] dark:border-white/10 dark:text-slate-400">
                      <th className="py-2 pr-3 font-semibold">Khóa học</th>
                      <th className="px-3 py-2 text-right font-semibold">Học viên</th>
                      <th className="px-3 py-2 font-semibold">Chuyên cần</th>
                      <th className="px-3 py-2 font-semibold">Hoàn thành</th>
                      <th className="py-2 pl-3 text-right font-semibold">Điểm TB</th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {data.courses.map((c) => (
                      <tr key={c.courseId} className="border-b border-[#E4EAF2] last:border-0 dark:border-white/5">
                        <td className="max-w-[260px] truncate py-2.5 pr-3 font-medium text-[#182033] dark:text-white" title={c.courseTitle}>{c.courseTitle}</td>
                        <td className="px-3 py-2.5 text-right">{num(c.learners)}</td>
                        <td className="px-3 py-2.5"><div className="flex items-center gap-2"><div className="w-20"><Bar value={c.attendanceRate} /></div><span className="w-12 text-right">{pct(c.attendanceRate)}</span></div></td>
                        <td className="px-3 py-2.5"><div className="flex items-center gap-2"><div className="w-20"><Bar value={c.completionRate} tone="bg-[#146B34]" /></div><span className="w-12 text-right">{pct(c.completionRate)}</span></div></td>
                        <td className="py-2.5 pl-3 text-right">{c.averageScore10 === null || c.averageScore10 === undefined ? '—' : nf.format(c.averageScore10)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {isStaff && (
            <div className="grid gap-6 lg:grid-cols-2">
              <section aria-label="Học viên cần hỗ trợ" className="rounded-2xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#131C2B] p-4 sm:p-5">
                <h2 className="mb-3 text-base font-semibold text-[#182033] dark:text-white">Học viên cần hỗ trợ</h2>
                {data.atRiskLearners.length === 0 ? (
                  <EmptyBlock icon="sentiment_satisfied" title="Không có học viên nào cần hỗ trợ" hint="Chưa phát hiện học viên có nguy cơ trong phạm vi này." />
                ) : (
                  <ul className="space-y-2">
                    {data.atRiskLearners.map((l) => (
                      <li key={`${l.userId}-${l.courseId}`} className="rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/50 dark:bg-amber-950/20">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="font-semibold text-[#182033] dark:text-white">{l.name}{l.studentCode && <span className="ml-1.5 font-mono text-[11px] font-normal text-[#5F6B7E] dark:text-slate-400">{l.studentCode}</span>}</span>
                          <Link href={`${ROUTES.instructor_grading}?courseId=${encodeURIComponent(l.courseId)}`} className="text-[12px] font-semibold text-[#0A54C2] hover:underline dark:text-[#8EC5FF]">Xem lớp ›</Link>
                        </div>
                        <p className="truncate text-[12px] text-[#5F6B7E] dark:text-slate-400">{l.courseTitle}</p>
                        <ul className="mt-1.5 list-disc pl-4 text-[12px] text-amber-900 dark:text-amber-200">
                          {(l.reasons || []).map((r, i) => <li key={i}>{r}</li>)}
                        </ul>
                        <p className="mt-1.5 text-[12px] tabular-nums text-[#5F6B7E] dark:text-slate-400">
                          Chuyên cần {pct(l.attendanceRate)} · Điểm TB {l.averageScore10 === null || l.averageScore10 === undefined ? '—' : nf.format(l.averageScore10)} · Quá hạn {num(l.overdueCount ?? 0)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section aria-label="Câu hỏi khó nhất" className="rounded-2xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#131C2B] p-4 sm:p-5">
                <h2 className="mb-3 text-base font-semibold text-[#182033] dark:text-white">Câu hỏi khó nhất</h2>
                {data.hardestQuestions.length === 0 ? (
                  <EmptyBlock icon="quiz" title="Chưa có dữ liệu câu hỏi" hint="Cần có lượt thi đã công bố để thống kê." />
                ) : (
                  <ol className="space-y-3">
                    {data.hardestQuestions.map((q, i) => (
                      <li key={q.questionId} className="space-y-1.5">
                        <div className="flex items-start gap-2">
                          <span className="mt-0.5 w-5 shrink-0 text-right text-[12px] font-bold tabular-nums text-[#5F6B7E]">{i + 1}</span>
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-sm text-[#182033] dark:text-white">{q.prompt}</p>
                            <p className="truncate text-[12px] text-[#5F6B7E] dark:text-slate-400">{q.examTitle}</p>
                          </div>
                          <div className="shrink-0 text-right text-[12px] tabular-nums">
                            <div className="font-bold text-[#DC2626] dark:text-rose-300">{pct(q.correctRate)} đúng</div>
                            <div className="text-[#5F6B7E] dark:text-slate-400">{num(q.attempts ?? 0)} lượt</div>
                          </div>
                        </div>
                        <Bar value={q.correctRate} tone="bg-[#DC2626]" />
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </div>
          )}
        </div>
      ) : (
        <EmptyBlock icon="insights" title="Chưa có dữ liệu phân tích" />
      )}
    </div>
  )
}
