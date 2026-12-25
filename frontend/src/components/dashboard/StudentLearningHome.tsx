'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ROUTES } from '@/lib/constants'
import { apiFetch } from '@/components/schedule/types'
import StudentDashboardSchedule from '@/components/schedule/StudentDashboardSchedule'
import SurfaceLink from '@/components/SurfaceLink'
import DuotoneIcon from '@/components/ui/DuotoneIcon'
import { EmptyBlock, ErrorBlock, SkeletonBlock } from '@/components/ui/StateBlocks'
import MiniMonthCalendar from './shared/MiniMonthCalendar'
import { fmtNumber, type CompetencyProfileItem, type LoadState } from './admin/types'

interface PracticeOverviewResponse {
  summary?: {
    totalSessions?: number
    completedSessions?: number
    totalAnswered?: number
    totalCorrect?: number
    overallAccuracyPercent?: number | null
    wrongPoolCount?: number
    activeRemindersCount?: number
    note?: string
  }
}

interface StudentCompetencyResponse {
  competencyProfile?: CompetencyProfileItem[]
  prePostComparison?: {
    preAvgPercent?: number | null
    postAvgPercent?: number | null
    deltaPercent?: number | null
  } | null
  scoreHistory?: Array<{
    attemptId?: string
    examId?: string
    examTitle?: string
    score?: number | null
    maxScore?: number | null
    percent?: number | null
    passed?: boolean | null
    releasedAt?: string | null
  }>
  appeals?: Array<{
    id: string
    examTitle?: string
    status?: string
    previousScore?: number | null
    revisedScore?: number | null
  }>
}

interface StudentCertificatesResponse {
  items?: Array<{ id: string; code?: string; courseTitle?: string; issuedAt?: string }>
  courses?: Array<{ courseId: string; courseTitle: string; percent?: number; eligible?: boolean }>
}

interface PracticeReminderItem {
  id: string
  title: string
  status?: string
  frequency?: string
  remindAt?: string
  scheduledAt?: string
  targetQuestionCount?: number
}

interface Props {
  user: any
  isLoaded: boolean
  myEnrolledCourses: any[]
  enrollments: any[]
  studentProgress: { totalLessons: number; completedLessons: number; percent: number }
  progressByCourse: Record<string, { percent: number; completed?: number; total?: number }>
  notifications: any[]
}

const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#086FB5] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0B1120]'

function formatTodayVn() {
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date())
}

export default function StudentLearningHome({
  user,
  isLoaded,
  myEnrolledCourses,
  enrollments,
  studentProgress,
  progressByCourse,
  notifications,
}: Props) {
  const [todayLabel, setTodayLabel] = useState('')
  const [dataState, setDataState] = useState<LoadState>('loading')
  const [practice, setPractice] = useState<PracticeOverviewResponse | null>(null)
  const [competency, setCompetency] = useState<StudentCompetencyResponse | null>(null)
  const [examsCount, setExamsCount] = useState<number>(0)
  const [certificates, setCertificates] = useState<StudentCertificatesResponse | null>(null)
  const [reminders, setReminders] = useState<PracticeReminderItem[]>([])

  useEffect(() => {
    setTodayLabel(formatTodayVn())
  }, [])

  const loadStudentData = useCallback(async () => {
    setDataState('loading')
    try {
      const [pRes, cRes, eRes, certRes, remRes] = await Promise.all([
        apiFetch<PracticeOverviewResponse>('/api/practice/overview').catch(() => null),
        apiFetch<StudentCompetencyResponse>('/api/my/competency').catch(() => null),
        apiFetch<any>('/api/my/exams').catch(() => null),
        apiFetch<StudentCertificatesResponse>('/api/my/certificates').catch(() => null),
        apiFetch<PracticeReminderItem[] | { reminders?: PracticeReminderItem[]; items?: PracticeReminderItem[] }>(
          '/api/practice/reminders'
        ).catch(() => null),
      ])
      if (!pRes && !cRes && !eRes && !certRes && !remRes) {
        setDataState('error')
        return
      }
      setPractice(pRes)
      setCompetency(cRes)
      const exList = Array.isArray(eRes) ? eRes : Array.isArray(eRes?.exams) ? eRes.exams : []
      setExamsCount(exList.length)
      setCertificates(certRes)
      const rList = Array.isArray(remRes)
        ? remRes
        : Array.isArray(remRes?.reminders)
        ? remRes.reminders
        : Array.isArray(remRes?.items)
        ? remRes.items
        : []
      setReminders(rList.filter((r) => !r.status || r.status === 'ACTIVE' || r.status === 'PENDING'))
      setDataState('ok')
    } catch {
      setDataState('error')
    }
  }, [])

  useEffect(() => {
    void loadStudentData()
  }, [loadStudentData])

  const topicBars = useMemo(() => {
    const raw = competency?.competencyProfile || []
    const byTopic = new Map<string, { label: string; attempts: number; correct: number }>()
    for (const item of raw) {
      const key = item.topic || item.label
      const cur = byTopic.get(key) || { label: key, attempts: 0, correct: 0 }
      cur.attempts += item.attemptCount || 0
      cur.correct += item.correctCount || 0
      byTopic.set(key, cur)
    }
    return [...byTopic.values()].map((t) => ({
      label: t.label,
      attempts: t.attempts,
      pct: t.attempts > 0 ? Math.round((t.correct / t.attempts) * 100) : null,
    }))
  }, [competency])

  const scheduleDayStrings = useMemo(() => {
    return myEnrolledCourses.flatMap((c) => (c.schedules || []).map((s: any) => s.days || '')).filter(Boolean)
  }, [myEnrolledCourses])

  const primaryCourse = myEnrolledCourses[0] || null
  const wrongPoolCount = practice?.summary?.wrongPoolCount ?? 0
  const accuracyPct = practice?.summary?.overallAccuracyPercent
  const completedSessions = practice?.summary?.completedSessions ?? 0
  const scoreHistory = competency?.scoreHistory || []
  const issuedCertsCount = certificates?.items?.length ?? 0
  const prePost = competency?.prePostComparison

  const kpis = [
    {
      label: 'Tiến độ học tập',
      value: `${studentProgress.percent}%`,
      icon: 'school',
      sub: `${fmtNumber(studentProgress.completedLessons)}/${fmtNumber(studentProgress.totalLessons)} buổi đã hoàn thành`,
      hot: false,
      href: ROUTES.my_courses,
    },
    {
      label: 'Luyện tập cá nhân',
      value: typeof accuracyPct === 'number' ? `${Math.round(accuracyPct)}%` : `${fmtNumber(completedSessions)} phiên`,
      icon: 'insights',
      sub: `${fmtNumber(completedSessions)} phiên xong · ${fmtNumber(wrongPoolCount)} câu cần ôn`,
      hot: wrongPoolCount > 0,
      href: ROUTES.practice,
    },
    {
      label: 'Bài thi & Kiểm tra',
      value: fmtNumber(examsCount),
      icon: 'quiz',
      sub: `${fmtNumber(scoreHistory.length)} kết quả đã công bố`,
      hot: false,
      href: ROUTES.exams,
    },
    {
      label: 'Chứng nhận & Tiến bộ',
      value:
        prePost && typeof prePost.deltaPercent === 'number'
          ? `${prePost.deltaPercent >= 0 ? '+' : ''}${prePost.deltaPercent}%`
          : fmtNumber(issuedCertsCount),
      icon: 'workspace_premium',
      sub: `${fmtNumber(issuedCertsCount)} chứng nhận đã cấp`,
      hot: false,
      href: ROUTES.competency,
    },
  ]

  return (
    <div className="space-y-5">
      {/* Learning Hero Strip */}
      <header className="tq-surface flex flex-col justify-between gap-4 px-5 py-4 lg:flex-row lg:items-center">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="tq-status-info inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold">
              <span className="size-1.5 rounded-full bg-[#086FB5] dark:bg-[#8EC5FF]" aria-hidden="true" />
              Student Portal · Không gian học tập
            </span>
            {user?.studentCode && (
              <span className="inline-flex items-center rounded-md border border-[#DCE6F2] dark:border-white/12 bg-[#F7F9FC] dark:bg-[#172130] px-2 py-0.5 font-mono text-[11px] font-bold text-[#182033] dark:text-slate-200 tabular-nums">
                Mã HV: {user.studentCode}
              </span>
            )}
            {todayLabel && (
              <span className="text-xs font-medium capitalize text-[#5F6B7E] dark:text-slate-400 tabular-nums">
                {todayLabel}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h1 className="academy-page-title mb-0 text-[#182033] dark:text-white">
              Không gian học tập của bạn
            </h1>
            <span className="text-xs text-[#5F6B7E] dark:text-slate-400 tabular-nums">
              <strong className="font-bold text-[#182033] dark:text-slate-100">{fmtNumber(myEnrolledCourses.length)}</strong> lớp đang theo học · Lịch do trung tâm sắp xếp
            </span>
          </div>
        </div>

        <div className="flex flex-wrap shrink-0 items-center gap-2">
          <Link
            href={primaryCourse ? `/dashboard/learn/${encodeURIComponent(primaryCourse.id)}` : ROUTES.my_courses}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#086FB5] px-4 text-xs font-semibold text-white no-underline hover:bg-[#065A94] active:scale-[0.98] transition-[background-color,transform] duration-150 ${FOCUS}`}
          >
            <DuotoneIcon name="play_lesson" size={16} />
            Tiếp tục bài học
          </Link>
          <Link
            href={ROUTES.practice}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E4EAF2] dark:border-white/12 bg-white dark:bg-[#172130] px-3.5 text-xs font-semibold text-[#182033] dark:text-slate-100 no-underline hover:border-[#086FB5]/45 hover:text-[#086FB5] active:scale-[0.98] transition-[color,border-color,transform] duration-150 ${FOCUS}`}
          >
            <DuotoneIcon name="school" size={16} />
            Luyện tập cá nhân
          </Link>
        </div>
      </header>

      {/* Row 1: Learning KPI Strip */}
      <section aria-label="Tổng quan tiến độ học tập" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className={`group relative flex min-w-0 flex-col justify-between gap-2.5 rounded-2xl border p-4 no-underline transition-[border-color,transform] duration-150 active:scale-[0.99] ${FOCUS} ${
              item.hot
                ? 'border-[#F05A28]/40 bg-white dark:bg-[#111A27] hover:border-[#F05A28]'
                : 'border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#111A27] hover:border-[#086FB5]/45'
            }`}
          >
            {item.hot && (
              <span aria-hidden="true" className="absolute inset-x-4 top-0 h-[3px] rounded-b-full bg-[#F05A28]" />
            )}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`grid size-8 shrink-0 place-items-center rounded-xl ${
                    item.hot
                      ? 'bg-[#FFF0E7] text-[#C2410C] dark:bg-[#F05A28]/20 dark:text-[#FF9C73]'
                      : 'bg-[#EAF2FF] text-[#086FB5] dark:bg-[#132A47] dark:text-[#8EC5FF]'
                  }`}
                >
                  <DuotoneIcon name={item.icon} size={18} />
                </span>
                <span className="truncate text-xs font-semibold text-[#5F6B7E] dark:text-slate-300">
                  {item.label}
                </span>
              </div>
              <DuotoneIcon name="chevron_right" size={15} className="shrink-0 text-[#94A3B8] group-hover:text-[#086FB5]" />
            </div>

            <div
              className={`text-[28px] font-bold leading-none tabular-nums ${
                item.hot ? 'text-[#C2410C] dark:text-[#FF8A5C]' : 'text-[#182033] dark:text-white'
              }`}
            >
              {dataState === 'loading' && item.label !== 'Tiến độ học tập' ? '…' : item.value}
            </div>

            <p className="mb-0 truncate border-t border-[#EDF2F7] dark:border-white/[0.08] pt-2 text-[11px] text-[#5F6B7E] dark:text-slate-400">
              {item.sub}
            </p>
          </Link>
        ))}
      </section>

      {/* Row 2: 2-Zone Learning Workspace (Main Learning Column | Right Calendar & Reminders Rail) */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.85fr)_minmax(310px,1fr)]">
        <div className="min-w-0 space-y-5">
          {/* A. Khóa học của tôi (Clean Course Progress Grid — không cho tự chọn ca học) */}
          <section aria-labelledby="student-courses-title" className="tq-surface p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="student-courses-title" className="tq-section-title mb-0">
                  Lớp học của tôi
                </h2>
                <p className="mb-0 mt-0.5 text-xs text-[#5F6B7E] dark:text-slate-400">
                  Tiếp tục bài giảng và theo dõi tiến độ thực tế từng khóa học đã ghi danh.
                </p>
              </div>
              <Link
                href={ROUTES.my_courses}
                className="text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline"
              >
                Xem tất cả →
              </Link>
            </div>

            {!isLoaded ? (
              <SkeletonBlock rows={2} className="h-24" />
            ) : myEnrolledCourses.length === 0 ? (
              <EmptyBlock
                icon="local_library"
                title="Bạn chưa ghi danh lớp học nào"
                hint="Xem chương trình đào tạo và đăng ký khóa học phù hợp; trung tâm sẽ chủ động xếp lớp cho bạn."
                action={
                  <SurfaceLink
                    surface="storefront"
                    href="/academy"
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#086FB5] hover:bg-[#065A94] px-4 text-xs font-semibold text-white no-underline"
                  >
                    Khám phá khóa học trên TQ Academy ↗
                  </SurfaceLink>
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {myEnrolledCourses.map((course) => {
                  const enr = enrollments.find((e) => e.courseId === course.id)
                  const pct = enr?.progressPercent ?? 0
                  const cleanTitle = String(course.title || '')
                    .replace(/\s+/g, ' ')
                    .replace(/\(\s+/g, '(')
                    .replace(/\s+\)/g, ')')
                    .trim()
                  return (
                    <article
                      key={course.id}
                      className="flex flex-col justify-between gap-3.5 rounded-2xl border border-[#E4EAF2] dark:border-white/10 bg-[#FAFBFD] dark:bg-white/[0.03] p-4 hover:border-[#086FB5]/40 transition-colors"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <span className="tq-status-info rounded-full px-2 py-0.5 text-[10.5px] font-semibold">
                            Đang theo học
                          </span>
                          <span className="text-xs font-bold text-[#086FB5] dark:text-[#8EC5FF] tabular-nums">
                            {pct}%
                          </span>
                        </div>
                        <h3 className="mb-0 line-clamp-2 text-sm font-bold text-[#182033] dark:text-white">
                          {cleanTitle}
                        </h3>
                        <p className="mb-0 truncate text-xs text-[#5F6B7E] dark:text-slate-400">
                          Giảng viên: {course.instructor || 'Đội ngũ TQ Academy'}
                        </p>
                        <div
                          className="h-1.5 w-full overflow-hidden rounded-full bg-[#E6EEF6] dark:bg-white/10"
                          role="progressbar"
                          aria-valuenow={pct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`Tiến độ ${cleanTitle}`}
                        >
                          <div
                            className="h-full rounded-full bg-[#086FB5] dark:bg-[#7DC1FF] transition-[width] duration-300"
                            style={{ width: `${Math.max(pct, pct > 0 ? 4 : 0)}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <Link
                          href={`/dashboard/learn/${encodeURIComponent(course.id)}`}
                          className={`inline-flex h-8.5 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0E7A5F] px-3 text-xs font-semibold !text-white no-underline hover:bg-[#0B634D] ${FOCUS}`}
                        >
                          <DuotoneIcon name="play_lesson" size={15} />
                          Tiếp tục học
                        </Link>
                        <Link
                          href={ROUTES.my_courses}
                          className={`inline-flex h-8.5 items-center justify-center rounded-xl border border-[#E4EAF2] dark:border-white/12 bg-white dark:bg-[#172130] px-3 text-xs font-semibold text-[#182033] dark:text-slate-200 no-underline hover:border-[#086FB5]/40 ${FOCUS}`}
                        >
                          Chi tiết
                        </Link>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>

          {/* B. Hồ sơ năng lực & Kết quả khảo thí cá nhân */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Năng lực theo chủ đề */}
            <section aria-labelledby="student-comp-title" className="tq-surface p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 id="student-comp-title" className="tq-section-title mb-0">
                  Hồ sơ năng lực cá nhân
                </h2>
                <Link
                  href={ROUTES.competency}
                  className="text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline"
                >
                  Chi tiết →
                </Link>
              </div>

              {dataState === 'loading' ? (
                <SkeletonBlock rows={3} className="h-10" />
              ) : dataState === 'error' ? (
                <ErrorBlock message="Chưa tải được hồ sơ năng lực." onRetry={loadStudentData} />
              ) : topicBars.length === 0 ? (
                <EmptyBlock
                  icon="analytics"
                  title="Chưa có dữ liệu năng lực"
                  hint="Hoàn thành bài kiểm tra hoặc phiên luyện tập để xem biểu đồ thành thạo theo chủ đề."
                />
              ) : (
                <div className="space-y-3">
                  {prePost && typeof prePost.deltaPercent === 'number' && (
                    <div className="flex items-center justify-between rounded-xl border border-[#BCE6D9] dark:border-[#1E594A] bg-[#E9F7F3] dark:bg-[#0E2F27] px-3 py-2 text-xs">
                      <span className="font-semibold text-[#182033] dark:text-slate-100">
                        Đầu vào {prePost.preAvgPercent}% → Đầu ra {prePost.postAvgPercent}%
                      </span>
                      <span className="font-bold text-[#0E7A5F] dark:text-[#6EE7B7] tabular-nums">
                        {prePost.deltaPercent >= 0 ? `+${prePost.deltaPercent}%` : `${prePost.deltaPercent}%`}
                      </span>
                    </div>
                  )}

                  {topicBars.slice(0, 4).map((t) => {
                    const color =
                      t.pct === null ? '#94A3B8' : t.pct >= 80 ? '#0E7A5F' : t.pct >= 60 ? '#086FB5' : '#F05A28'
                    const w = t.pct === null ? 0 : Math.max(4, Math.min(100, t.pct))
                    return (
                      <div key={t.label} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="truncate font-semibold text-[#182033] dark:text-slate-100">{t.label}</span>
                          <span className="shrink-0 text-[11px] font-bold text-[#5F6B7E] dark:text-slate-300 tabular-nums">
                            {t.pct === null ? 'Chưa làm' : `${t.pct}%`}
                          </span>
                        </div>
                        <svg width="100%" height="7" viewBox="0 0 100 7" preserveAspectRatio="none" className="block rounded-full overflow-hidden">
                          <rect x="0" y="0" width="100" height="7" rx="3.5" className="fill-[#E9EFF6] dark:fill-white/10" />
                          {w > 0 && <rect x="0" y="0" width={w} height="7" rx="3.5" fill={color} />}
                        </svg>
                      </div>
                    )
                  })}

                  {practice?.summary?.note && (
                    <p className="mb-0 pt-1 text-[11px] text-[#5F6B7E] dark:text-slate-400">
                      {practice.summary.note}
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* Kết quả thi gần đây & Phúc khảo */}
            <section aria-labelledby="student-exams-title" className="tq-surface p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 id="student-exams-title" className="tq-section-title mb-0">
                  Kết quả thi gần đây
                </h2>
                <Link
                  href={ROUTES.exams}
                  className="text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline"
                >
                  Phòng thi →
                </Link>
              </div>

              {dataState === 'loading' ? (
                <SkeletonBlock rows={3} className="h-12" />
              ) : scoreHistory.length === 0 ? (
                <EmptyBlock
                  icon="quiz"
                  title="Chưa có bài thi đã công bố"
                  hint="Kết quả kiểm tra chính thức sẽ xuất hiện tại đây sau khi giảng viên công bố."
                  action={
                    <Link
                      href={ROUTES.exams}
                      className="inline-flex h-8.5 items-center rounded-xl bg-[#086FB5] px-3.5 text-xs font-semibold text-white no-underline"
                    >
                      Mở phòng thi
                    </Link>
                  }
                />
              ) : (
                <ul className="m-0 list-none divide-y divide-[#EDF2F7] dark:divide-white/[0.08] p-0">
                  {scoreHistory.slice(0, 4).map((item, idx) => (
                    <li key={item.attemptId || item.examId || idx} className="flex items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0">
                        <p className="mb-0 truncate text-xs font-bold text-[#182033] dark:text-white">
                          {item.examTitle || 'Bài kiểm tra'}
                        </p>
                        <span
                          className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            item.passed ? 'tq-status-ok' : 'tq-status-hot'
                          }`}
                        >
                          {item.passed ? 'Đạt' : 'Cần ôn thêm'}
                        </span>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <div className="text-sm font-bold text-[#182033] dark:text-white">
                          {typeof item.score === 'number' && typeof item.maxScore === 'number'
                            ? `${item.score}/${item.maxScore}`
                            : '—'}
                        </div>
                        {typeof item.percent === 'number' && (
                          <div className="text-[11px] font-semibold text-[#086FB5] dark:text-[#8EC5FF]">
                            {Math.round(item.percent)}%
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* C. Lịch học & Mốc thời gian hiện hữu (bảo toàn 100% chức năng LMS 3.0–3.2) */}
          <StudentDashboardSchedule compact progressByCourse={progressByCourse} />
        </div>

        {/* Right Rail: Calendar + Practice Reminders + Notices */}
        <aside aria-label="Lịch học, nhắc ôn tập và bảng tin" className="min-w-0 space-y-5">
          <MiniMonthCalendar scheduleDayStrings={scheduleDayStrings} accentColor="#086FB5" title="Lịch học của tôi" />

          {/* Nhắc lịch ôn tập cá nhân */}
          <section aria-labelledby="student-reminders-title" className="tq-surface p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 id="student-reminders-title" className="tq-section-title mb-0">
                  Nhắc lịch ôn tập
                </h2>
                {reminders.length > 0 && <span className="tq-badge">{fmtNumber(reminders.length)}</span>}
              </div>
              <Link
                href={ROUTES.practice}
                className="text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline"
              >
                Quản lý
              </Link>
            </div>

            {reminders.length === 0 ? (
              <p className="mb-0 rounded-xl border border-dashed border-[#DCE6F2] dark:border-white/10 p-3 text-xs text-[#5F6B7E] dark:text-slate-400">
                Chưa có lịch nhắc ôn tập đang bật. Tạo kế hoạch ôn tập trong mục Luyện tập cá nhân.
              </p>
            ) : (
              <ul className="m-0 list-none space-y-2 p-0">
                {reminders.slice(0, 4).map((rem) => (
                  <li
                    key={rem.id}
                    className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#FAFBFD] dark:bg-white/[0.03] p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-[#182033] dark:text-white">{rem.title}</span>
                      {rem.frequency && <span className="tq-badge shrink-0">{rem.frequency}</span>}
                    </div>
                    {(rem.remindAt || rem.scheduledAt) && (
                      <div className="text-[11px] text-[#5F6B7E] dark:text-slate-400 tabular-nums">
                        {new Date((rem.remindAt || rem.scheduledAt) as string).toLocaleString('vi-VN')}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Bảng tin học vụ */}
          <section aria-labelledby="student-notice-title" className="tq-surface p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 id="student-notice-title" className="tq-section-title mb-0">
                Bảng tin học vụ
              </h2>
              <Link
                href={ROUTES.notifications}
                className="text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline"
              >
                Tất cả
              </Link>
            </div>
            {notifications.length === 0 ? (
              <p className="mb-0 rounded-xl border border-dashed border-[#DCE6F2] dark:border-white/10 p-3 text-xs text-[#5F6B7E] dark:text-slate-400">
                Hiện chưa có thông báo học vụ mới.
              </p>
            ) : (
              <div className="divide-y divide-[#EDF2F7] dark:divide-white/[0.08]">
                {notifications.slice(0, 4).map((n) => (
                  <div key={n.id} className="py-2.5 space-y-1">
                    <h3 className="mb-0 text-xs font-bold text-[#182033] dark:text-white">{n.title}</h3>
                    <p className="mb-0 line-clamp-2 text-[11.5px] text-[#5F6B7E] dark:text-slate-400">{n.content}</p>
                    <div className="text-[10.5px] text-[#7A899D] dark:text-slate-500 tabular-nums">
                      {new Date(n.createdAt).toLocaleDateString('vi-VN')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  )
}
