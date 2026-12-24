'use client'

import { useCallback, useEffect, useState } from 'react'
import SurfaceLink from '@/components/SurfaceLink'
import { ROUTES } from '@/lib/constants'
import { formatVnd } from '@/components/store/CourseCard'
import { cancelCourseOrder, courseOrderStatus, type CourseOrder as LegacyCourseOrder } from '@/lib/courseOrders'

interface CheckoutOrder {
  id: string
  orderCode: number
  status: string
  paymentMethod: string
  subtotalVnd: number
  discountVnd: number
  totalVnd: number
  voucherCode: string | null
  checkoutUrl: string | null
  paidAt: string | null
  createdAt: string
  items: { id: string; courseId: string; courseTitle: string; scheduleName: string | null; unitPriceVnd: number }[]
}

function formatDateVi(value?: string | null) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d)
}

function checkoutBadge(status: string) {
  if (status === 'PAID') return { label: 'Đã thanh toán', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' }
  if (status === 'NEEDS_REVIEW') return { label: 'Đang kiểm tra / Xếp lớp', cls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300' }
  if (status === 'CANCELLED' || status === 'EXPIRED' || status === 'FAILED') {
    return { label: 'Đã hủy', cls: 'bg-slate-500/15 text-slate-600 dark:text-slate-300' }
  }
  return { label: 'Chờ thanh toán', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' }
}

export default function StudentOrdersPage() {
  const [checkoutOrders, setCheckoutOrders] = useState<CheckoutOrder[]>([])
  const [legacyOrders, setLegacyOrders] = useState<LegacyCourseOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const token = localStorage.getItem('tq_token')
      const headers = { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      const [coRes, legRes] = await Promise.all([
        fetch('/api/checkout/orders/mine', { credentials: 'include', headers, cache: 'no-store' }),
        fetch('/api/course-orders/mine', { credentials: 'include', headers, cache: 'no-store' }),
      ])
      if (coRes.ok) {
        const data = await coRes.json().catch(() => [])
        setCheckoutOrders(Array.isArray(data) ? data : [])
      }
      if (legRes.ok) {
        const data = await legRes.json().catch(() => [])
        setLegacyOrders(Array.isArray(data) ? data : [])
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const cancelCheckout = async (id: string) => {
    setBusyId(id)
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/checkout/orders/${encodeURIComponent(id)}/cancel`, { credentials: 'include',
        method: 'POST',
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      })
      if (res.ok) await loadAll()
    } finally {
      setBusyId(null)
    }
  }

  const cancelLegacy = async (id: string) => {
    setBusyId(id)
    try {
      const res = await cancelCourseOrder(id)
      if (res.ok) await loadAll()
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6 min-w-0">
      <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#1B2124] dark:text-white">Đơn hàng &amp; Thanh toán</h1>
          <p className="text-xs sm:text-sm text-[#4D595E] dark:text-slate-400 mt-0.5">
            Theo dõi lịch sử đặt mua khóa học, mã QR SePay / liên kết thanh toán và trạng thái cấp quyền.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <SurfaceLink surface="storefront" href="/cart" className="rounded-xl border border-[#DBE6EB] dark:border-white/15 px-3.5 py-2 text-xs font-semibold text-[#1B2124] dark:text-white no-underline">
            Mở giỏ hàng
          </SurfaceLink>
          <SurfaceLink surface="storefront" href={ROUTES.academy} className="rounded-xl bg-[#146B34] px-3.5 py-2 text-xs font-bold text-white no-underline">
            Khám phá khóa học
          </SurfaceLink>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-28 rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] animate-pulse" />
          ))}
        </div>
      ) : checkoutOrders.length === 0 && legacyOrders.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#111822] p-10 text-center space-y-2">
          <span className="material-symbols-outlined text-4xl text-[#77878F]">receipt_long</span>
          <p className="text-sm font-bold text-[#1B2124] dark:text-white">Bạn chưa có đơn hàng nào</p>
          <p className="text-xs text-[#77878F]">Thêm khóa học vào giỏ và thanh toán để bắt đầu học ngay.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {checkoutOrders.map((order) => {
            const badge = checkoutBadge(order.status)
            return (
              <div key={order.id} className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs sm:text-sm font-bold text-[#1B2124] dark:text-white">
                    Đơn #{order.orderCode} · <span className="font-normal text-[#77878F]">{formatDateVi(order.createdAt)}</span>
                  </div>
                  <span className={`rounded-full px-3 py-0.5 text-xs font-bold ${badge.cls}`}>{badge.label}</span>
                </div>
                <div className="space-y-1.5">
                  {order.items.map((item) => (
                    <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                      <span className="font-medium text-[#1B2124] dark:text-slate-200">
                        {item.courseTitle}{item.scheduleName ? ` · Lớp ${item.scheduleName}` : ''}
                      </span>
                      <span className="tabular-nums font-semibold text-[#4D595E] dark:text-slate-300">{formatVnd(item.unitPriceVnd)}</span>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#EBF2F5] dark:border-white/10">
                  <div className="text-xs sm:text-sm font-bold text-[#1B2124] dark:text-white tabular-nums">
                    Tổng: {formatVnd(order.totalVnd)}
                    {order.discountVnd > 0 && <span className="ml-2 text-xs font-normal text-emerald-700 dark:text-emerald-300">(Đã giảm {formatVnd(order.discountVnd)})</span>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <SurfaceLink
                      surface="storefront"
                      href={`/checkout/result?orderId=${encodeURIComponent(order.id)}`}
                      className="rounded-lg border border-[#DBE6EB] dark:border-white/15 px-3 py-1.5 text-xs font-semibold text-[#1B2124] dark:text-white no-underline"
                    >
                      Chi tiết
                    </SurfaceLink>
                    {order.status === 'PENDING' && order.paymentMethod === 'SEPAY' && (
                      <SurfaceLink
                        surface="storefront"
                        href={`/checkout/result?orderId=${encodeURIComponent(order.id)}`}
                        className="rounded-lg bg-[#0A54C2] px-3 py-1.5 text-xs font-bold text-white no-underline"
                      >
                        Quét QR SePay
                      </SurfaceLink>
                    )}
                    {order.status === 'PENDING' && order.checkoutUrl && (
                      <a
                        href={order.checkoutUrl}
                        className="rounded-lg bg-[#0872b6] px-3 py-1.5 text-xs font-bold text-white"
                      >
                        Thanh toán payOS
                      </a>
                    )}
                    {order.status === 'PENDING' && (
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => void cancelCheckout(order.id)}
                        className="rounded-lg border border-rose-300 dark:border-rose-500/40 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 disabled:opacity-50"
                      >
                        Hủy
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}

          {legacyOrders.map((order) => {
            const st = courseOrderStatus(order)
            return (
              <div key={order.id} className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-4 sm:p-5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs sm:text-sm font-bold text-[#1B2124] dark:text-white">
                    {order.courseTitle}{order.scheduleName ? ` · ${order.scheduleName}` : ''}
                  </div>
                  <span className={`rounded-full px-3 py-0.5 text-xs font-bold ${st.className}`}>{st.label}</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#77878F]">
                  <span>{formatDateVi(order.createdAt)} · {formatVnd(order.totalNum)}</span>
                  {order.status === 'pending' && (
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => void cancelLegacy(order.id)}
                      className="rounded-lg border border-rose-300 dark:border-rose-500/40 px-3 py-1 font-semibold text-rose-700 dark:text-rose-300 disabled:opacity-50"
                    >
                      Hủy yêu cầu
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
