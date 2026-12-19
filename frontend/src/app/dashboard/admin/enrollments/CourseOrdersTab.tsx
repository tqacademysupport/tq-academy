'use client'

import { useCallback, useEffect, useState } from 'react'
import Swal from 'sweetalert2'
import PaginationControls from '@/components/PaginationControls'
import { formatVnd } from '@/components/store/CourseCard'
import { usePaginatedList } from '@/hooks/usePaginatedList'
import { invalidateClientCache } from '@/lib/clientCache'
import { courseOrderStatus, type CourseOrder } from '@/lib/courseOrders'
import { deliveryModeLabel } from '@/lib/courseDelivery'

type AdminOrder = CourseOrder & {
  user?: { name?: string; email?: string } | null
  course?: { deliveryMode?: CourseOrder['deliveryMode'] } | null
}

const PAGE_SIZE = 20
const FILTERS = [
  ['ALL', 'Tất cả'],
  ['pending', 'Chờ duyệt'],
  ['completed', 'Đã duyệt'],
  ['cancelled', 'Đã hủy / Từ chối'],
] as const

const ERROR_TEXT: Record<string, string> = {
  CLASS_FULL: 'Lớp đã đủ sĩ số. Hãy tăng sĩ số lớp hoặc từ chối đơn để học viên đặt lại lớp khác.',
  CLASS_UNAVAILABLE: 'Lớp học viên chọn không còn tồn tại. Hãy từ chối đơn để học viên đặt lại.',
  ORDER_NOT_PENDING: 'Đơn này đã được xử lý hoặc học viên đã hủy.',
  ALREADY_ENROLLED: 'Học viên đã được ghi danh khóa này. Bạn có thể từ chối đơn để đóng lại.',
}

type CourseRevenueSummary = {
  totalRevenue: number
  monthRevenue: number
  totalDiscount: number
  byStatus: { pending: number; completed: number; cancelled: number }
  byChannel: { manual: number; payos: number; sepay: number }
}

export default function CourseOrdersTab({ onApproved }: { onApproved: () => void }) {
  const [status, setStatus] = useState<string>('pending')
  const [page, setPage] = useState(1)
  const [busyId, setBusyId] = useState('')
  const [revenue, setRevenue] = useState<CourseRevenueSummary | null>(null)
  const loadRevenue = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/course-revenue', {
        headers: { Authorization: `Bearer ${localStorage.getItem('tq_token')}` },
        cache: 'no-store',
      })
      if (res.ok) setRevenue(await res.json())
    } catch {
      // Giữ im lặng nếu chưa tải được thống kê
    }
  }, [])
  useEffect(() => { void loadRevenue() }, [loadRevenue])
  const keepAll = useCallback((items: AdminOrder[]) => items, [])
  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) })
  if (status !== 'ALL') params.set('status', status)
  const { result, loading, error, refresh } = usePaginatedList<AdminOrder>(
    '/api/admin/course-orders?' + params, page, PAGE_SIZE, keepAll, setPage,
  )
  const orders = result?.items ?? []

  const send = async (order: AdminOrder, action: 'approve' | 'reject', body?: unknown) => {
    setBusyId(order.id)
    try {
      const res = await fetch(`/api/admin/course-orders/${encodeURIComponent(order.id)}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('tq_token')}` },
        body: body ? JSON.stringify(body) : undefined,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        await Swal.fire({
          icon: 'error',
          title: action === 'approve' ? 'Chưa duyệt được đơn' : 'Chưa từ chối được đơn',
          text: ERROR_TEXT[data.code] || data.error || 'Vui lòng thử lại.',
        })
        return
      }
      if (action === 'approve') {
        invalidateClientCache('/api/academic/students')
        invalidateClientCache('/api/admin/stats')
        invalidateClientCache('/api/courses')
        onApproved()
      }
      void loadRevenue()
      await Swal.fire({
        icon: 'success',
        title: action === 'approve' ? 'Đã duyệt và cấp quyền học' : 'Đã từ chối đơn',
        timer: 1800,
        showConfirmButton: false,
      })
    } catch {
      await Swal.fire({ icon: 'error', title: 'Lỗi kết nối máy chủ', text: 'Vui lòng tải lại để kiểm tra trạng thái đơn.' })
    } finally {
      setBusyId('')
      refresh()
    }
  }

  const approve = async (order: AdminOrder) => {
    const answer = await Swal.fire({
      icon: 'question',
      title: 'Duyệt và cấp quyền học?',
      text: `${order.user?.name || order.user?.email || 'Học viên'} · ${order.courseTitle}`,
      showCancelButton: true,
      confirmButtonText: 'Duyệt & cấp quyền',
      cancelButtonText: 'Đóng',
    })
    if (answer.isConfirmed) await send(order, 'approve')
  }

  const reject = async (order: AdminOrder) => {
    const answer = await Swal.fire({
      title: 'Từ chối đơn đặt mua?',
      input: 'textarea',
      inputLabel: 'Lý do (không bắt buộc, học viên sẽ thấy)',
      inputAttributes: { maxlength: '500' },
      showCancelButton: true,
      confirmButtonText: 'Từ chối đơn',
      cancelButtonText: 'Đóng',
    })
    if (answer.isConfirmed) await send(order, 'reject', { reason: String(answer.value || '').trim() || undefined })
  }

  return (
    <div className="w-full space-y-4">
      {revenue && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-outline-variant bg-surface p-3.5">
            <p className="text-[11px] font-semibold text-on-surface-variant">Tổng doanh thu khóa học</p>
            <p className="text-lg font-bold text-on-surface mt-1">{formatVnd(revenue.totalRevenue)}</p>
            <p className="text-[11px] text-on-surface-variant mt-0.5">
              SePay: {formatVnd(revenue.byChannel.sepay)} · payOS: {formatVnd(revenue.byChannel.payos)}
            </p>
          </div>
          <div className="rounded-xl border border-outline-variant bg-surface p-3.5">
            <p className="text-[11px] font-semibold text-on-surface-variant">Doanh thu tháng này</p>
            <p className="text-lg font-bold text-primary mt-1">{formatVnd(revenue.monthRevenue)}</p>
            <p className="text-[11px] text-on-surface-variant mt-0.5">Duyệt tay: {formatVnd(revenue.byChannel.manual)}</p>
          </div>
          <div className="rounded-xl border border-outline-variant bg-surface p-3.5">
            <p className="text-[11px] font-semibold text-on-surface-variant">Đơn đã duyệt / Chờ duyệt</p>
            <p className="text-lg font-bold text-on-surface mt-1">
              {revenue.byStatus.completed} <span className="text-sm font-normal text-on-surface-variant">/ {revenue.byStatus.pending} chờ</span>
            </p>
            <p className="text-[11px] text-on-surface-variant mt-0.5">Hủy / từ chối: {revenue.byStatus.cancelled}</p>
          </div>
          <div className="rounded-xl border border-outline-variant bg-surface p-3.5">
            <p className="text-[11px] font-semibold text-on-surface-variant">Tổng giảm giá Voucher</p>
            <p className="text-lg font-bold text-emerald-700 dark:text-emerald-300 mt-1">{formatVnd(revenue.totalDiscount)}</p>
            <p className="text-[11px] text-on-surface-variant mt-0.5">Tính trên các đơn đã duyệt</p>
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {FILTERS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={status === key}
            onClick={() => { setStatus(key); setPage(1) }}
            className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${status === key ? 'border-primary bg-primary/15 text-primary' : 'border-outline-variant text-on-surface-variant'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="bg-surface border border-outline-variant rounded-xl p-3 sm:p-5">
        {loading ? (
          <p role="status" className="py-12 text-center text-on-surface-variant">Đang tải đơn đặt mua…</p>
        ) : error ? (
          <p role="alert" className="py-12 text-center">Không thể tải đơn đặt mua. <button type="button" onClick={refresh} className="underline">Thử lại</button></p>
        ) : orders.length === 0 ? (
          <p className="py-12 text-center text-on-surface-variant">Không có đơn nào.</p>
        ) : (
          <ul className="space-y-3">
            {orders.map((order) => {
              const state = courseOrderStatus(order)
              return (
                <li key={order.id} className="rounded-xl border border-outline-variant/60 p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1 text-xs text-on-surface-variant">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded px-2 py-0.5 font-bold ${state.className}`}>{state.label}</span>
                      <span>{new Date(order.createdAt).toLocaleString('vi-VN')}</span>
                    </div>
                    <p className="text-sm font-bold text-on-surface break-words">{order.user?.name || 'Học viên'} · <span className="font-normal">{order.user?.email}</span></p>
                    <p className="text-sm text-on-surface">{order.courseTitle}</p>
                    <p>
                      {deliveryModeLabel(order.course?.deliveryMode ?? order.deliveryMode)} · Lớp dự kiến: {order.scheduleName || 'Chưa chọn'} · Giá:{' '}
                      <strong className="text-on-surface">{formatVnd(order.totalNum)}</strong>
                      {order.voucherCode && (order.discountAmount ?? 0) > 0 && (
                        <span className="ml-1.5 text-emerald-700 dark:text-emerald-300 font-semibold">
                          (Mã {order.voucherCode}: -{formatVnd(order.discountAmount ?? 0)})
                        </span>
                      )}
                    </p>
                    {order.note && <p className="break-words">Ghi chú: {order.note}</p>}
                    {order.rejectReason && <p className="break-words text-red-700 dark:text-red-300">Lý do từ chối: {order.rejectReason}</p>}
                    <p className="font-mono break-all">Mã đơn: {order.id}</p>
                  </div>
                  {order.status === 'pending' && (
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button type="button" disabled={Boolean(busyId)} onClick={() => void approve(order)} className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-on-primary disabled:opacity-50">
                        {busyId === order.id ? 'Đang xử lý…' : 'Duyệt & cấp quyền'}
                      </button>
                      <button type="button" disabled={Boolean(busyId)} onClick={() => void reject(order)} className="rounded-xl border border-red-500/40 px-4 py-2 text-xs font-bold text-red-700 dark:text-red-300 disabled:opacity-50">
                        Từ chối
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {!error && <PaginationControls result={result} onPageChange={setPage} busy={loading} />}
      </div>
    </div>
  )
}
