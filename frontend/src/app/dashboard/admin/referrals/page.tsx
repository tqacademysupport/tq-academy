'use client'

import { useEffect, useMemo, useState } from 'react'
import Swal from 'sweetalert2'
import withReactContent from 'sweetalert2-react-content'

const MySwal = withReactContent(Swal)

function AdminReferralsPage() {
  const [loading, setLoading] = useState(true)
  const [rewards, setRewards] = useState<any[]>([])
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'COMPLETED' | 'REJECTED'>('ALL')

  useEffect(() => {
    fetchRewards()
  }, [])

  const fetchRewards = async () => {
    try {
      const res = await fetch('/api/admin/referrals', { credentials: 'include',
        headers: { ...(localStorage.getItem('tq_token') ? { Authorization: `Bearer ${localStorage.getItem('tq_token')}` } : {}) },
      })
      const d = await res.json()
      if (Array.isArray(d)) setRewards(d)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const updateStatus = async (id: string, newStatus: string) => {
    try {
      let reason = ''
      if (newStatus === 'REJECTED') {
        const { value } = await MySwal.fire({
          title: 'Nhập lý do từ chối',
          input: 'text',
          showCancelButton: true,
          confirmButtonText: 'Từ chối',
          cancelButtonText: 'Hủy',
        })
        if (!value) return
        reason = value
      }

      const res = await fetch(`/api/admin/referrals/${id}`, { credentials: 'include',
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(localStorage.getItem('tq_token') ? { Authorization: `Bearer ${localStorage.getItem('tq_token')}` } : {}),
        },
        body: JSON.stringify({ status: newStatus, reason }),
      })
      const data = await res.json()
      if (data.success) {
        setRewards((prev) =>
          prev.map((r) => (r.id === id ? { ...r, status: newStatus, reason } : r))
        )
        MySwal.fire('Thành công', 'Đã cập nhật trạng thái hoa hồng', 'success')
      } else {
        MySwal.fire('Lỗi', 'Không thể cập nhật', 'error')
      }
    } catch {
      MySwal.fire('Lỗi', 'Lỗi hệ thống', 'error')
    }
  }

  const fmt = (val: number) => new Intl.NumberFormat('vi-VN').format(Number(val) || 0)

  const summary = useMemo(() => {
    const completed = rewards.filter((r) => r.status === 'COMPLETED')
    const pending = rewards.filter((r) => r.status === 'PENDING')
    const totalPaid = completed.reduce((acc, r) => acc + (Number(r.amount) || 0), 0)
    return {
      total: rewards.length,
      completedCount: completed.length,
      pendingCount: pending.length,
      totalPaid,
    }
  }, [rewards])

  const visibleRewards = useMemo(() => {
    if (statusFilter === 'ALL') return rewards
    return rewards.filter((r) => r.status === statusFilter)
  }, [rewards, statusFilter])

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="h-24 tq-card animate-pulse" />
        <div className="h-64 tq-card animate-pulse" />
      </div>
    )
  }

  return (
    <div className="space-y-5 min-w-0">
      <div className="tq-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="academy-page-title text-on-surface">Quản lý Hoa hồng giới thiệu</h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
            Theo dõi các lượt giới thiệu học viên mới, kiểm tra trùng IP và xét duyệt thưởng.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {([
            ['ALL', 'Tất cả'],
            ['PENDING', 'Chờ duyệt'],
            ['COMPLETED', 'Đã duyệt'],
            ['REJECTED', 'Từ chối'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${
                statusFilter === key
                  ? 'border-[#086fb5] bg-[#eaf2ff] dark:bg-[#086fb5]/20 text-[#086fb5] dark:text-[#7dc1ff]'
                  : 'border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="tq-kpi">
          <span className="text-xs font-medium text-on-surface-variant">Tổng lượt giới thiệu</span>
          <strong className="mt-1.5 block text-2xl font-bold tabular-nums text-on-surface">
            {summary.total}
          </strong>
        </div>
        <div className="tq-kpi">
          <span className="text-xs font-medium text-on-surface-variant">Đang chờ duyệt</span>
          <strong className="mt-1.5 block text-2xl font-bold tabular-nums text-[#f05a28]">
            {summary.pendingCount}
          </strong>
        </div>
        <div className="tq-kpi">
          <span className="text-xs font-medium text-on-surface-variant">Đã cộng thưởng</span>
          <strong className="mt-1.5 block text-2xl font-bold tabular-nums text-[#086fb5] dark:text-[#7dc1ff]">
            {summary.completedCount}
          </strong>
        </div>
        <div className="tq-kpi">
          <span className="text-xs font-medium text-on-surface-variant">Tổng hoa hồng đã duyệt</span>
          <strong className="mt-1.5 block text-2xl font-bold tabular-nums text-on-surface">
            {fmt(summary.totalPaid)} đ
          </strong>
        </div>
      </div>

      <div className="tq-card overflow-hidden">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="border-b border-outline-variant bg-surface-container/60 text-xs font-semibold text-on-surface-variant">
                <th className="px-4 py-3">Thời gian</th>
                <th className="px-4 py-3">Người giới thiệu</th>
                <th className="px-4 py-3">Người đăng ký mới</th>
                <th className="px-4 py-3">IP Đăng ký</th>
                <th className="px-4 py-3">Hoa hồng</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-right">Cập nhật</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/60 text-sm">
              {visibleRewards.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-on-surface-variant">
                    Chưa có dữ liệu hoa hồng phù hợp.
                  </td>
                </tr>
              ) : (
                visibleRewards.map((r) => (
                  <tr key={r.id} className="hover:bg-surface-container/35 transition-colors">
                    <td className="px-4 py-3 text-xs text-on-surface-variant tabular-nums whitespace-nowrap">
                      {new Date(r.createdAt).toLocaleString('vi-VN')}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#086fb5] dark:text-[#7dc1ff]">
                        {r.referrer?.name || '—'}
                      </div>
                      <div className="text-xs text-on-surface-variant">{r.referrer?.email}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-on-surface">
                        {r.referredUser?.name || '—'}
                      </div>
                      <div className="text-xs text-on-surface-variant">{r.referredUser?.email}</div>
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-on-surface-variant">
                      {r.ipAddress || '—'}
                    </td>
                    <td className="px-4 py-3 font-bold tabular-nums text-on-surface whitespace-nowrap">
                      {fmt(r.amount)} đ
                    </td>
                    <td className="px-4 py-3">
                      {r.status === 'COMPLETED' && (
                        <span className="inline-flex items-center rounded-full bg-[#eaf2ff] dark:bg-[#086fb5]/20 px-2.5 py-0.5 text-xs font-semibold text-[#086fb5] dark:text-[#7dc1ff]">
                          Đã duyệt
                        </span>
                      )}
                      {r.status === 'PENDING' && (
                        <span className="inline-flex items-center rounded-full bg-[#fff0e7] dark:bg-[#f05a28]/15 px-2.5 py-0.5 text-xs font-semibold text-[#c9471a] dark:text-[#ff9c78]">
                          Chờ duyệt
                        </span>
                      )}
                      {r.status === 'REJECTED' && (
                        <div className="flex flex-col gap-0.5">
                          <span className="inline-flex w-fit items-center rounded-full bg-rose-50 dark:bg-rose-950/40 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                            Từ chối
                          </span>
                          {r.reason && (
                            <span className="text-[11px] text-on-surface-variant max-w-[180px] truncate" title={r.reason}>
                              {r.reason}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <select
                        className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs font-medium text-on-surface focus:border-[#086fb5] focus:outline-none"
                        value={r.status}
                        onChange={(e) => updateStatus(r.id, e.target.value)}
                      >
                        <option value="PENDING">Chờ duyệt</option>
                        <option value="COMPLETED">Đã duyệt</option>
                        <option value="REJECTED">Từ chối</option>
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export default AdminReferralsPage
