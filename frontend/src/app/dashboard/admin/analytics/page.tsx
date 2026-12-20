'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRole } from '@/context/RoleContext'
import { ROUTES } from '@/lib/constants'

interface AdminStats {
  totalUsers?: number
  totalOrders?: number
  todayIncome?: number
  waitingClassCount?: number
  openScheduleConflictsCount?: number
  upcomingMissingLinkCount?: number
  needsReviewOrdersCount?: number
  revenueVnd?: number
}

interface AnalyticsPayload {
  stats?: { totalUsers?: number; totalOrders?: number; totalIncome?: number; totalProfit?: number }
  trends?: { incomeTrend?: string; usersTrend?: string; profitTrend?: string }
  monthlyData?: { name: string; income: number }[]
}

const RANGES = [7, 30, 90] as const
const money = (value?: number) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value || 0)
const count = (value?: number) => new Intl.NumberFormat('vi-VN').format(value || 0)

function authInit(): RequestInit {
  const token = typeof window !== 'undefined' ? localStorage.getItem('tq_token') : null
  return { credentials: 'include', cache: 'no-store', headers: token ? { Authorization: `Bearer ${token}` } : undefined }
}

export default function AdminAnalyticsPage() {
  const { role, isLoading: roleLoading } = useRole()
  const [days, setDays] = useState<(typeof RANGES)[number]>(30)
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [statsRes, analyticsRes] = await Promise.all([
        fetch('/api/admin/stats', authInit()),
        fetch(`/api/admin/analytics?days=${days}`, authInit()),
      ])
      if (!statsRes.ok || !analyticsRes.ok) throw new Error(`Máy chủ trả lỗi ${!statsRes.ok ? statsRes.status : analyticsRes.status}`)
      setStats(await statsRes.json())
      setAnalytics(await analyticsRes.json())
    } catch (err: any) {
      setError(err?.message || 'Không tải được dữ liệu phân tích.')
    } finally {
      setLoading(false)
    }
  }, [days])

  useEffect(() => {
    if (role === 'ADMIN') void load()
  }, [role, load])

  const series = analytics?.monthlyData || []
  const maxIncome = useMemo(() => Math.max(1, ...series.map((point) => point.income || 0)), [series])

  if (roleLoading) return <div className="p-8 text-sm text-[#5F6B7E]">Đang tải...</div>
  if (role !== 'ADMIN') {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-[#E4EAF2] bg-white dark:bg-[#131C2B] dark:border-white/10 p-8 text-center">
        <h1 className="text-lg font-semibold text-[#182033] dark:text-white">Chỉ dành cho Ban Đào tạo</h1>
        <p className="mt-2 text-sm text-[#5F6B7E]">Bạn không có quyền xem Learning Analytics.</p>
        <Link href={ROUTES.dashboard} className="mt-4 inline-block text-sm font-semibold text-[#086FB5] hover:underline">Về tổng quan</Link>
      </div>
    )
  }

  const kpis = [
    { label: 'Người dùng', value: count(analytics?.stats?.totalUsers ?? stats?.totalUsers), trend: analytics?.trends?.usersTrend },
    { label: `Lượt ghi danh (${days} ngày)`, value: count(analytics?.stats?.totalOrders), trend: undefined },
    { label: `Doanh thu (${days} ngày)`, value: money(analytics?.stats?.totalIncome), trend: analytics?.trends?.incomeTrend },
    { label: 'Doanh thu hôm nay', value: money(stats?.todayIncome), trend: undefined },
  ]

  const queues = [
    { label: 'Chờ xếp lớp', value: stats?.waitingClassCount, href: ROUTES.admin_schedules, icon: 'hourglass_top' },
    { label: 'Phản hồi lịch cần xử lý', value: stats?.openScheduleConflictsCount, href: ROUTES.admin_schedules, icon: 'event_busy' },
    { label: 'Buổi học thiếu link', value: stats?.upcomingMissingLinkCount, href: ROUTES.admin_schedules, icon: 'link_off' },
    { label: 'Đơn cần đối soát', value: stats?.needsReviewOrdersCount, href: ROUTES.admin_operations, icon: 'fact_check' },
  ]

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#182033] dark:text-white">Learning Analytics</h1>
          <p className="mt-1 text-sm text-[#5F6B7E] dark:text-slate-400">Số liệu thực từ hệ thống đào tạo và ghi danh.</p>
        </div>
        <div className="inline-flex rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#131C2B] p-1" role="group" aria-label="Khoảng thời gian">
          {RANGES.map((range) => (
            <button
              key={range}
              type="button"
              onClick={() => setDays(range)}
              aria-pressed={days === range}
              className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold transition-colors ${days === range ? 'bg-[#EAF2FF] text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]' : 'text-[#5F6B7E] hover:text-[#182033] dark:text-slate-300'}`}
            >
              {range} ngày
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-900 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          <span>{error}</span>
          <button type="button" onClick={() => void load()} className="font-semibold underline">Thử lại</button>
        </div>
      )}

      <section aria-label="Chỉ số đào tạo" className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-4 ${loading ? 'opacity-60' : ''}`}>
        {kpis.map((kpi) => (
          <div key={kpi.label} className="rounded-2xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#131C2B] p-4">
            <p className="text-[12px] font-medium text-[#5F6B7E] dark:text-slate-400">{kpi.label}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-[#182033] dark:text-white">{kpi.value}</p>
            {kpi.trend && <p className="mt-1 text-[12px] font-medium text-[#5F6B7E] dark:text-slate-400">So với kỳ trước: {kpi.trend}</p>}
          </div>
        ))}
      </section>

      <section aria-label="Học vụ cần xử lý">
        <h2 className="mb-3 text-base font-semibold text-[#182033] dark:text-white">Học vụ cần xử lý</h2>
        <div className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-4 ${loading ? 'opacity-60' : ''}`}>
          {queues.map((queue) => {
            const value = Number(queue.value || 0)
            return (
              <Link
                key={queue.label}
                href={queue.href}
                className={`group flex items-center gap-3 rounded-2xl border p-4 transition-colors ${value > 0 ? 'border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/20' : 'border-[#E4EAF2] bg-white dark:border-white/10 dark:bg-[#131C2B]'} hover:border-[#0A54C2]/40`}
              >
                <span className="material-symbols-outlined text-[22px] text-[#475569] dark:text-slate-300" aria-hidden="true">{queue.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-2xl font-semibold tabular-nums text-[#182033] dark:text-white">{count(value)}</span>
                  <span className="block truncate text-[12px] text-[#5F6B7E] dark:text-slate-400">{queue.label}</span>
                </span>
                <span className="text-[12px] font-semibold text-[#0A54C2] dark:text-[#8EC5FF]">Xử lý ›</span>
              </Link>
            )
          })}
        </div>
      </section>

      <section aria-label="Xu hướng doanh thu ghi danh" className="rounded-2xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#131C2B] p-5">
        <div className="mb-4 flex items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-[#182033] dark:text-white">Doanh thu ghi danh theo ngày</h2>
          <span className="text-[12px] text-[#5F6B7E] dark:text-slate-400">Lợi nhuận kỳ này: {money(analytics?.stats?.totalProfit)}</span>
        </div>
        {series.length === 0 ? (
          <p className="py-10 text-center text-sm text-[#5F6B7E]">{loading ? 'Đang tải...' : 'Chưa có dữ liệu trong khoảng này.'}</p>
        ) : (
          <div className="flex h-44 items-end gap-[3px]" role="img" aria-label={`Biểu đồ doanh thu ${series.length} ngày, cao nhất ${money(maxIncome)}`}>
            {series.map((point) => (
              <div
                key={point.name}
                title={`${point.name}: ${money(point.income)}`}
                className="flex-1 rounded-t bg-[#086FB5]/80 hover:bg-[#086FB5]"
                style={{ height: `${Math.max(2, (point.income / maxIncome) * 100)}%` }}
              />
            ))}
          </div>
        )}
        <div className="mt-2 flex justify-between text-[11px] text-[#8392A5]">
          <span>{series[0]?.name}</span>
          <span>{series[series.length - 1]?.name}</span>
        </div>
      </section>

      <div className="flex flex-wrap gap-2 text-[13px]">
        {[
          { label: 'Đơn hàng & Doanh thu', href: ROUTES.admin_operations },
          { label: 'Lịch & Lớp học', href: ROUTES.admin_schedules },
          { label: 'Học viên & GV', href: ROUTES.users },
        ].map((shortcut) => (
          <Link key={shortcut.href} href={shortcut.href} className="rounded-full border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#131C2B] px-3.5 py-1.5 font-semibold text-[#0A54C2] dark:text-[#8EC5FF] hover:border-[#0A54C2]/40">
            {shortcut.label}
          </Link>
        ))}
      </div>
    </div>
  )
}
