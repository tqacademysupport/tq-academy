'use client'

import Link from 'next/link'
import { EmptyBlock, ErrorBlock, SkeletonBlock } from '@/components/ui/StateBlocks'
import { ROUTES } from '@/lib/constants'
import {
  fmtNumber,
  fmtVnd,
  type AdminAnalyticsResponse,
  type AdminScheduleCapacityItem,
  type CompetencyOverviewResponse,
  type LoadState,
} from './types'

interface Props {
  state: LoadState
  onRetry: () => void
  competency: CompetencyOverviewResponse | null
  analytics: AdminAnalyticsResponse | null
  schedules: AdminScheduleCapacityItem[]
}

function getLevelColor(pct: number | null) {
  if (pct === null) return { bar: '#94A3B8', text: 'text-[#5F6B7E] dark:text-slate-400' }
  if (pct >= 80) return { bar: '#0E7A5F', text: 'text-[#0E7A5F] dark:text-[#6EE7B7]' }
  if (pct >= 60) return { bar: '#086FB5', text: 'text-[#086FB5] dark:text-[#8EC5FF]' }
  return { bar: '#F05A28', text: 'text-[#C2410C] dark:text-[#FF9C73]' }
}

export default function AdminTrainingAnalytics({ state, onRetry, competency, analytics, schedules }: Props) {
  const topicBars = (() => {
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
  })()

  const prePost = competency?.prePostComparison
  const prePostDeltaPoints =
    prePost && typeof prePost.preAvgPercent === 'number' && typeof prePost.postAvgPercent === 'number'
      ? Math.round((prePost.postAvgPercent - prePost.preAvgPercent) * 10) / 10
      : null
  const prePostRelativePct =
    prePost &&
    typeof prePost.preAvgPercent === 'number' &&
    typeof prePost.postAvgPercent === 'number' &&
    prePost.preAvgPercent > 0
      ? Math.round(((prePost.postAvgPercent - prePost.preAvgPercent) / prePost.preAvgPercent) * 100)
      : null

  // Chỉ hiển thị % tăng trưởng thành viên khi API trả về mốc kỳ trước (baseline) > 0 xác thực; baseline 0 hoặc thiếu không bịa %.
  const verifiedUsersTrend = (() => {
    const prevUsers = analytics?.baseline?.prevUsers
    const currentUsers = analytics?.baseline?.currentUsers
    if (typeof prevUsers === 'number' && prevUsers > 0 && typeof currentUsers === 'number') {
      const pct = Math.round(((currentUsers - prevUsers) / prevUsers) * 1000) / 10
      return `${pct > 0 ? '+' : ''}${pct}%`
    }
    return null
  })()

  const monthly = analytics?.monthlyData || []
  const maxMonthlyVal = Math.max(
    1,
    ...monthly.map((m) => Number(m.users ?? m.enrollments ?? m.orders ?? m.income ?? m.revenue ?? 0))
  )

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      {/* Left: Chất lượng học tập & Năng lực — phẳng, không lồng card thừa */}
      <section aria-labelledby="admin-comp-chart-title" className="tq-surface flex min-w-0 flex-col justify-between p-5">
        <div className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="admin-comp-chart-title" className="mb-0 text-[15px] font-bold tracking-tight text-[#182033] dark:text-white">
              Chất lượng khảo thí &amp; Năng lực
            </h2>
            <Link
              href={ROUTES.competency}
              className="shrink-0 text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline"
            >
              Chi tiết →
            </Link>
          </div>

          {state === 'loading' ? (
            <SkeletonBlock rows={3} className="h-12" />
          ) : state === 'error' ? (
            <ErrorBlock message="Chưa tải được dữ liệu năng lực." onRetry={onRetry} />
          ) : topicBars.length === 0 ? (
            <EmptyBlock
              icon="analytics"
              title="Chưa có dữ liệu năng lực theo chủ đề"
              hint="Dữ liệu sẽ tự cập nhật khi có lượt thi được chấm và công bố."
            />
          ) : (
            <div className="space-y-4">
              {/* Hairline Pre -> Post Strip (flat, zero nested cards, exact percentage-point unit) */}
              {prePost && typeof prePost.preAvgPercent === 'number' && typeof prePost.postAvgPercent === 'number' && (
                <div className="border-y border-[#EDF1F7] dark:border-white/[0.08] py-3 space-y-2">
                  <div className="grid grid-cols-[minmax(0,0.82fr)_minmax(0,0.82fr)_minmax(0,1.36fr)] divide-x divide-[#EDF1F7] dark:divide-white/[0.08]">
                    <div className="pr-2.5">
                      <div className="whitespace-nowrap text-[11px] font-medium text-[#5F6B7E] dark:text-slate-400">Đầu vào TB</div>
                      <div className="mt-1 text-lg font-bold leading-none text-[#182033] dark:text-white tabular-nums">
                        {prePost.preAvgPercent}%
                      </div>
                    </div>
                    <div className="px-2.5">
                      <div className="whitespace-nowrap text-[11px] font-medium text-[#5F6B7E] dark:text-slate-400">Đầu ra TB</div>
                      <div className="mt-1 text-lg font-bold leading-none text-[#0E7A5F] dark:text-[#6EE7B7] tabular-nums">
                        {prePost.postAvgPercent}%
                      </div>
                    </div>
                    <div
                      className="pl-2.5 min-w-0"
                      title="Chênh lệch tuyệt đối tính theo điểm phần trăm (Đầu ra − Đầu vào), phân biệt với tăng trưởng tương đối."
                    >
                      <div className="whitespace-nowrap text-[11px] font-medium text-[#5F6B7E] dark:text-slate-400">Chênh lệch</div>
                      <div
                        data-prepost-delta="points"
                        className={`mt-1 whitespace-nowrap text-[15px] font-bold leading-none tabular-nums ${
                          (prePostDeltaPoints ?? 0) >= 0
                            ? 'text-[#0E7A5F] dark:text-[#6EE7B7]'
                            : 'text-[#C2410C] dark:text-[#FF9C73]'
                        }`}
                      >
                        {(prePostDeltaPoints ?? 0) > 0
                          ? `+${prePostDeltaPoints} điểm %`
                          : `${prePostDeltaPoints ?? 0} điểm %`}
                      </div>
                      {prePostRelativePct !== null && (
                        <div className="mt-1 whitespace-nowrap text-[10.5px] font-medium text-[#5F6B7E] dark:text-slate-400 tabular-nums">
                          {prePostRelativePct > 0
                            ? `Tăng ${prePostRelativePct}% tương đối`
                            : prePostRelativePct < 0
                            ? `Giảm ${Math.abs(prePostRelativePct)}% tương đối`
                            : 'Không đổi'}
                        </div>
                      )}
                    </div>
                  </div>
                  {prePost.smallSampleWarning?.active && (
                    <p className="mb-0 text-[11px] text-[#5F6B7E] dark:text-slate-400">
                      {prePost.smallSampleWarning.message}
                    </p>
                  )}
                </div>
              )}

              {/* SVG Horizontal Mastery Bars */}
              <div className="space-y-3" role="list" aria-label="Biểu đồ tỷ lệ đạt theo chủ đề">
                {topicBars.slice(0, 5).map((topic) => {
                  const meta = getLevelColor(topic.pct)
                  const widthPct = topic.pct === null ? 0 : Math.max(4, Math.min(100, topic.pct))
                  return (
                    <div key={topic.label} role="listitem" className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-[#182033] dark:text-slate-100">
                          {topic.label}
                        </span>
                        <span className={`shrink-0 text-[11.5px] font-bold tabular-nums ${meta.text}`}>
                          {topic.pct === null ? 'Chưa thi' : `${topic.pct}% (${topic.attempts} lượt)`}
                        </span>
                      </div>
                      <svg
                        width="100%"
                        height="6"
                        viewBox="0 0 100 6"
                        preserveAspectRatio="none"
                        className="block rounded-full overflow-hidden"
                        role="img"
                        aria-label={`${topic.label}: ${topic.pct === null ? 'Chưa có dữ liệu' : `${topic.pct}%`}`}
                      >
                        <rect x="0" y="0" width="100" height="6" rx="3" className="fill-[#E9EFF6] dark:fill-white/10" />
                        {widthPct > 0 && <rect x="0" y="0" width={widthPct} height="6" rx="3" fill={meta.bar} />}
                      </svg>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Right: Sức chứa lớp mở & Vận hành — phẳng, thống nhất nhịp hairline */}
      <section aria-labelledby="admin-capacity-title" className="tq-surface flex min-w-0 flex-col justify-between p-5">
        <div className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="admin-capacity-title" className="mb-0 text-[15px] font-bold tracking-tight text-[#182033] dark:text-white">
              Sức chứa lớp &amp; Vận hành
            </h2>
            <Link
              href={ROUTES.admin_analytics}
              className="shrink-0 text-xs font-semibold text-[#086FB5] dark:text-[#8EC5FF] hover:underline"
            >
              Phân tích →
            </Link>
          </div>

          {state === 'loading' ? (
            <SkeletonBlock rows={3} className="h-12" />
          ) : state === 'error' ? (
            <ErrorBlock message="Chưa tải được dữ liệu lớp và vận hành." onRetry={onRetry} />
          ) : (
            <div className="space-y-4">
              {/* Hairline 3-metric row from /api/admin/analytics */}
              <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,0.85fr)_minmax(0,0.95fr)] divide-x divide-[#EDF1F7] dark:divide-white/[0.08] border-y border-[#EDF1F7] dark:border-white/[0.08] py-3">
                <div className="pr-2.5 min-w-0">
                  <div className="whitespace-nowrap text-[11px] font-medium text-[#5F6B7E] dark:text-slate-400">Học viên &amp; GV</div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-lg font-bold leading-none text-[#182033] dark:text-white tabular-nums">
                      {fmtNumber(analytics?.stats?.totalUsers)}
                    </span>
                    {verifiedUsersTrend && (
                      <span
                        data-users-trend="verified"
                        className="text-[10.5px] font-bold text-[#0E7A5F] dark:text-[#6EE7B7] tabular-nums"
                      >
                        {verifiedUsersTrend}
                      </span>
                    )}
                  </div>
                </div>
                <div className="px-2.5 min-w-0">
                  <div className="whitespace-nowrap text-[11px] font-medium text-[#5F6B7E] dark:text-slate-400">Đơn hàng</div>
                  <div className="mt-1 text-lg font-bold leading-none text-[#182033] dark:text-white tabular-nums">
                    {fmtNumber(analytics?.stats?.totalOrders)}
                  </div>
                </div>
                <div className="pl-2.5 min-w-0">
                  <div className="whitespace-nowrap text-[11px] font-medium text-[#5F6B7E] dark:text-slate-400">Doanh thu</div>
                  <div className="mt-1 truncate text-lg font-bold leading-none text-[#182033] dark:text-white tabular-nums">
                    {fmtVnd(analytics?.stats?.totalIncome)}
                  </div>
                </div>
              </div>

              {/* Monthly SVG Bar Chart when real monthlyData exists */}
              {monthly.length > 0 && (
                <div>
                  <div className="mb-2 text-[11.5px] font-semibold text-[#5F6B7E] dark:text-slate-400">
                    Biến động theo tháng
                  </div>
                  <svg
                    width="100%"
                    height="84"
                    viewBox={`0 0 ${monthly.length * 44} 84`}
                    role="img"
                    aria-label="Biểu đồ hoạt động theo tháng"
                    className="overflow-visible"
                  >
                    {monthly.map((m, i) => {
                      const val = Number(m.users ?? m.enrollments ?? m.orders ?? m.income ?? m.revenue ?? 0)
                      const h = Math.max(4, Math.round((val / maxMonthlyVal) * 56))
                      const x = i * 44 + 8
                      return (
                        <g key={m.month || m.label || i}>
                          <rect x={x} y={62 - h} width="26" height={h} rx="4" fill="#086FB5" />
                          <text
                            x={x + 13}
                            y="78"
                            textAnchor="middle"
                            fontSize="9.5"
                            className="fill-[#5F6B7E] dark:fill-slate-400"
                          >
                            {m.month || m.label || `T${i + 1}`}
                          </text>
                        </g>
                      )
                    })}
                  </svg>
                </div>
              )}

              {/* Live Class Capacity list (flat hairline rows) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-[#5F6B7E] dark:text-slate-400">
                  <span>Lớp học đang mở ({fmtNumber(schedules.length)})</span>
                  <Link href={ROUTES.admin_schedules} className="text-[#086FB5] dark:text-[#8EC5FF] hover:underline">
                    Quản lý lớp
                  </Link>
                </div>

                {schedules.length === 0 ? (
                  <EmptyBlock
                    icon="calendar_month"
                    title="Chưa có lớp học nào được mở"
                    hint="Tạo lớp học mới trong mục Lịch & Lớp học để trung tâm xếp ca."
                  />
                ) : (
                  <ul className="m-0 list-none divide-y divide-[#EDF1F7] dark:divide-white/[0.08] p-0">
                    {schedules.slice(0, 4).map((sc) => {
                      const max = Math.max(1, Number(sc.maxStudents || 30))
                      const enrolled = Number(sc.enrolledCount || 0)
                      const fillPct = Math.min(100, Math.round((enrolled / max) * 100))
                      const isHigh = fillPct >= 85
                      return (
                        <li key={sc.id} className="py-2.5 first:pt-1 last:pb-0">
                          <Link href={ROUTES.admin_schedules} className="block space-y-1.5 no-underline group">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-1.5">
                                {sc.code && <span className="tq-badge shrink-0">{sc.code}</span>}
                                <span className="truncate text-xs font-semibold text-[#182033] dark:text-white group-hover:text-[#086FB5] dark:group-hover:text-[#8EC5FF]">
                                  {sc.name}
                                </span>
                              </div>
                              <span className="shrink-0 text-xs font-bold text-[#086FB5] dark:text-[#8EC5FF] tabular-nums">
                                {enrolled}/{max} HV ({fillPct}%)
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E6EEF6] dark:bg-white/10">
                              <div
                                className="h-full rounded-full transition-[width] duration-300"
                                style={{
                                  width: `${Math.max(fillPct, enrolled > 0 ? 5 : 0)}%`,
                                  backgroundColor: isHigh ? '#F05A28' : '#086FB5',
                                }}
                              />
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#5F6B7E] dark:text-slate-400">
                              <span className="truncate">
                                {sc.days || 'Lịch linh hoạt'} · {sc.time || '—'}
                              </span>
                              {sc.isOverduePublish ? (
                                <span className="font-semibold text-[#C2410C] dark:text-[#FF9C73]">
                                  Chưa công bố lịch
                                </span>
                              ) : (
                                <span>{sc.isPublished ? 'Đã công bố' : 'Bản nháp'}</span>
                              )}
                            </div>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
