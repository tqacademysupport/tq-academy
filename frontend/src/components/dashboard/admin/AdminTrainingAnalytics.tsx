'use client'

import Link from 'next/link'
import DuotoneIcon from '@/components/ui/DuotoneIcon'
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
  if (pct === null) return { bar: '#94A3B8', text: 'text-[#5F6B7E] dark:text-slate-400', label: 'Chưa có dữ liệu' }
  if (pct >= 80) return { bar: '#0E7A5F', text: 'text-[#0E7A5F] dark:text-[#6EE7B7]', label: 'Đạt chuẩn' }
  if (pct >= 60) return { bar: '#086FB5', text: 'text-[#086FB5] dark:text-[#8EC5FF]', label: 'Đang tiến bộ' }
  return { bar: '#F05A28', text: 'text-[#C2410C] dark:text-[#FF9C73]', label: 'Cần hỗ trợ' }
}

export default function AdminTrainingAnalytics({ state, onRetry, competency, analytics, schedules }: Props) {
  // Gom năng lực theo chủ đề (gộp nhiều mức Bloom thành 1 thanh trực quan theo chủ đề)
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
  const monthly = analytics?.monthlyData || []
  const maxMonthlyVal = Math.max(
    1,
    ...monthly.map((m) => Number(m.users ?? m.enrollments ?? m.orders ?? m.income ?? m.revenue ?? 0))
  )

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      {/* Left: Chất lượng đào tạo & Năng lực */}
      <section aria-labelledby="admin-comp-chart-title" className="tq-surface flex flex-col justify-between p-5">
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 id="admin-comp-chart-title" className="tq-section-title mb-0">
                Chất lượng học tập &amp; Năng lực
              </h2>
              <p className="mb-0 mt-0.5 text-xs text-[#5F6B7E] dark:text-slate-400">
                Tỷ lệ đạt theo chủ đề từ bài kiểm tra chính thức &amp; đối chiếu Đầu vào / Đầu ra.
              </p>
            </div>
            <Link
              href={ROUTES.competency}
              className="shrink-0 text-xs font-semibold text-[#0A54C2] dark:text-[#8EC5FF] hover:underline"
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
            <>
              {prePost && typeof prePost.preAvgPercent === 'number' && typeof prePost.postAvgPercent === 'number' && (
                <div className="rounded-xl border border-[#D4E6FA] dark:border-[#244975] bg-[#F2F7FE] dark:bg-[#10233C] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#182033] dark:text-white">
                      <DuotoneIcon name="insights" size={16} className="text-[#086FB5] dark:text-[#8EC5FF]" />
                      <span>Tiến bộ Đầu vào → Đầu ra</span>
                    </div>
                    <span className="tq-status-ok rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums">
                      {(prePost.deltaPercent ?? 0) >= 0 ? `+${prePost.deltaPercent}%` : `${prePost.deltaPercent}%`}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-lg bg-white/90 dark:bg-white/[0.04] px-3 py-2 border border-[#E4EAF2] dark:border-white/10">
                      <div className="text-[10.5px] text-[#5F6B7E] dark:text-slate-400">Pre-test TB</div>
                      <div className="mt-0.5 text-base font-bold text-[#182033] dark:text-white tabular-nums">
                        {prePost.preAvgPercent}%
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/90 dark:bg-white/[0.04] px-3 py-2 border border-[#E4EAF2] dark:border-white/10">
                      <div className="text-[10.5px] text-[#5F6B7E] dark:text-slate-400">Post-test TB</div>
                      <div className="mt-0.5 text-base font-bold text-[#0E7A5F] dark:text-[#6EE7B7] tabular-nums">
                        {prePost.postAvgPercent}%
                      </div>
                    </div>
                  </div>
                  {prePost.smallSampleWarning?.active && (
                    <p className="mb-0 mt-2 text-[10.5px] text-[#5F6B7E] dark:text-slate-400">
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
                    <div key={topic.label} role="listitem" className="space-y-1">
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
                        height="8"
                        viewBox="0 0 100 8"
                        preserveAspectRatio="none"
                        className="block rounded-full overflow-hidden"
                        role="img"
                        aria-label={`${topic.label}: ${topic.pct === null ? 'Chưa có dữ liệu' : `${topic.pct}%`}`}
                      >
                        <rect x="0" y="0" width="100" height="8" rx="4" className="fill-[#E9EFF6] dark:fill-white/10" />
                        {widthPct > 0 && <rect x="0" y="0" width={widthPct} height="8" rx="4" fill={meta.bar} />}
                      </svg>
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </div>
      </section>

      {/* Right: Xu hướng vận hành & Tỷ lệ lấp đầy lớp */}
      <section aria-labelledby="admin-capacity-title" className="tq-surface flex flex-col justify-between p-5">
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 id="admin-capacity-title" className="tq-section-title mb-0">
                Sức chứa lớp mở &amp; Vận hành
              </h2>
              <p className="mb-0 mt-0.5 text-xs text-[#5F6B7E] dark:text-slate-400">
                Tỷ lệ lấp đầy thực tế các lớp đang mở và chỉ số tăng trưởng từ hệ thống.
              </p>
            </div>
            <Link
              href={ROUTES.admin_analytics}
              className="shrink-0 text-xs font-semibold text-[#0A54C2] dark:text-[#8EC5FF] hover:underline"
            >
              Analytics →
            </Link>
          </div>

          {state === 'loading' ? (
            <SkeletonBlock rows={3} className="h-12" />
          ) : state === 'error' ? (
            <ErrorBlock message="Chưa tải được dữ liệu lớp và vận hành." onRetry={onRetry} />
          ) : (
            <div className="space-y-4">
              {/* Real stats strip from /api/admin/analytics */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/[0.03] px-3 py-2.5">
                  <div className="text-[10.5px] font-medium text-[#5F6B7E] dark:text-slate-400">Thành viên</div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-base font-bold text-[#182033] dark:text-white tabular-nums">
                      {fmtNumber(analytics?.stats?.totalUsers)}
                    </span>
                    {analytics?.trends?.usersTrend && (
                      <span className="text-[10px] font-bold text-[#0E7A5F] dark:text-[#6EE7B7] tabular-nums">
                        {analytics.trends.usersTrend}
                      </span>
                    )}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/[0.03] px-3 py-2.5">
                  <div className="text-[10.5px] font-medium text-[#5F6B7E] dark:text-slate-400">Đơn hàng</div>
                  <div className="mt-1 text-base font-bold text-[#182033] dark:text-white tabular-nums">
                    {fmtNumber(analytics?.stats?.totalOrders)}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/[0.03] px-3 py-2.5">
                  <div className="text-[10.5px] font-medium text-[#5F6B7E] dark:text-slate-400">Doanh thu</div>
                  <div className="mt-1 truncate text-sm font-bold text-[#182033] dark:text-white tabular-nums">
                    {fmtVnd(analytics?.stats?.totalIncome)}
                  </div>
                </div>
              </div>

              {/* Monthly SVG Bar Chart when real monthlyData exists */}
              {monthly.length > 0 && (
                <div className="rounded-xl border border-[#E4EAF2] dark:border-white/10 p-3">
                  <div className="mb-2 text-[11px] font-semibold text-[#5F6B7E] dark:text-slate-400">
                    Biến động theo tháng
                  </div>
                  <svg
                    width="100%"
                    height="92"
                    viewBox={`0 0 ${monthly.length * 44} 92`}
                    role="img"
                    aria-label="Biểu đồ hoạt động theo tháng"
                    className="overflow-visible"
                  >
                    {monthly.map((m, i) => {
                      const val = Number(m.users ?? m.enrollments ?? m.orders ?? m.income ?? m.revenue ?? 0)
                      const h = Math.max(4, Math.round((val / maxMonthlyVal) * 62))
                      const x = i * 44 + 8
                      return (
                        <g key={m.month || m.label || i}>
                          <rect x={x} y={68 - h} width="26" height={h} rx="5" fill="#086FB5" />
                          <text
                            x={x + 13}
                            y="84"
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

              {/* Live Class Capacity Bars from /api/admin/schedules */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[11.5px] font-semibold text-[#5F6B7E] dark:text-slate-400">
                  <span>Tỷ lệ lấp đầy lớp mở ({fmtNumber(schedules.length)} lớp)</span>
                  <Link href={ROUTES.admin_schedules} className="text-[#0A54C2] dark:text-[#8EC5FF] hover:underline">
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
                  <div className="space-y-2.5">
                    {schedules.slice(0, 4).map((sc) => {
                      const max = Math.max(1, Number(sc.maxStudents || 30))
                      const enrolled = Number(sc.enrolledCount || 0)
                      const fillPct = Math.min(100, Math.round((enrolled / max) * 100))
                      const isHigh = fillPct >= 85
                      return (
                        <Link
                          key={sc.id}
                          href={ROUTES.admin_schedules}
                          className="block rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#FAFBFD] dark:bg-white/[0.02] p-3 no-underline hover:border-[#0A54C2]/40 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              {sc.code && <span className="tq-badge shrink-0">{sc.code}</span>}
                              <span className="truncate text-xs font-bold text-[#182033] dark:text-white">
                                {sc.name}
                              </span>
                            </div>
                            <span className="shrink-0 text-[11.5px] font-bold text-[#086FB5] dark:text-[#8EC5FF] tabular-nums">
                              {enrolled}/{max} HV ({fillPct}%)
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E6EEF6] dark:bg-white/10">
                            <div
                              className="h-full rounded-full transition-[width] duration-300"
                              style={{
                                width: `${Math.max(fillPct, enrolled > 0 ? 5 : 0)}%`,
                                backgroundColor: isHigh ? '#F05A28' : '#086FB5',
                              }}
                            />
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#5F6B7E] dark:text-slate-400">
                            <span className="truncate">
                              {sc.days || 'Lịch linh hoạt'} · {sc.time || '—'}
                            </span>
                            {sc.isOverduePublish ? (
                              <span className="font-semibold text-[#C2410C] dark:text-[#FF9C73]">Chưa công bố lịch</span>
                            ) : (
                              <span>{sc.isPublished ? 'Đã công bố' : 'Bản nháp'}</span>
                            )}
                          </div>
                        </Link>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
