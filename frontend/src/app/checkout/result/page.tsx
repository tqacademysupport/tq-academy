'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense, useCallback, useEffect, useState } from 'react'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import SurfaceLink from '@/components/SurfaceLink'
import CelebrationBurst from '@/components/ui/CelebrationBurst'
import { useRole } from '@/context/RoleContext'
import { ROUTES } from '@/lib/constants'
import { formatVnd } from '@/components/store/CourseCard'
import { PLACEMENT_MESSAGE } from '@/lib/courseOrders'

interface CheckoutOrderItem {
  id: string
  courseId: string
  courseTitle: string
  scheduleName: string | null
  deliveryMode: string
  unitPriceVnd: number
}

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
  items: CheckoutOrderItem[]
}

function statusMeta(status: string) {
  if (status === 'PAID') return { label: 'Đã thanh toán', tone: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' }
  if (status === 'NEEDS_REVIEW') return { label: 'Đang đối soát · Học vụ sẽ hỗ trợ', tone: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' }
  if (status === 'CANCELLED' || status === 'EXPIRED' || status === 'FAILED') {
    return { label: 'Đã hủy / Chưa hoàn tất', tone: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' }
  }
  return { label: 'Đang xác nhận thanh toán', tone: 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300' }
}

// Kết quả theo từng khóa: khóa có lịch chờ trung tâm xếp lớp, khóa tự học mở quyền ngay.
function itemResult(status: string, deliveryMode: string) {
  if (status === 'PAID') return deliveryMode === 'SELF_PACED' ? 'Đã mở quyền học' : 'Chờ xếp lớp'
  return statusMeta(status).label
}

function CheckoutResultContent() {
  const searchParams = useSearchParams()
  const { refreshUser } = useRole()
  const orderId = searchParams.get('orderId') || ''
  const [order, setOrder] = useState<CheckoutOrder | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [cancelling, setCancelling] = useState(false)

  const loadOrder = useCallback(async () => {
    if (!orderId) {
      setError('Thiếu mã đơn hàng.')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const token = localStorage.getItem('tq_token')
      if (!token) {
        setError('Vui lòng đăng nhập để xem trạng thái đơn hàng.')
        return
      }
      const res = await fetch(`/api/checkout/orders/${encodeURIComponent(orderId)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(payload?.error || 'Không tìm thấy đơn hàng.')
      setOrder(payload)
      if (payload?.status === 'PAID' || payload?.status === 'NEEDS_REVIEW') {
        void refreshUser()
      }
    } catch (err: any) {
      setError(err?.message || 'Không thể tải trạng thái đơn hàng.')
    } finally {
      setLoading(false)
    }
  }, [orderId, refreshUser])

  useEffect(() => {
    void loadOrder()
  }, [loadOrder])

  const handleCancel = async () => {
    if (!order || cancelling) return
    setCancelling(true)
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/checkout/orders/${encodeURIComponent(order.id)}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) await loadOrder()
    } finally {
      setCancelling(false)
    }
  }

  return (
    <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-10 space-y-6">
      <CelebrationBurst active={order?.status === 'PAID'} />
      {loading ? (
        <div className="h-56 rounded-2xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] animate-pulse" />
      ) : error || !order ? (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-white dark:bg-[#111822] p-8 text-center space-y-3">
          <h1 className="text-lg font-bold text-[#1B2124] dark:text-white">{error || 'Không tìm thấy đơn hàng'}</h1>
          <SurfaceLink surface="lms" href={ROUTES.orders} className="inline-flex rounded-xl bg-[#146B34] px-4 py-2 text-xs font-bold text-white">
            Xem lịch sử đơn hàng
          </SurfaceLink>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-6 space-y-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EBF2F5] dark:border-white/10 pb-4">
            <div>
              <p className="text-xs font-semibold text-[#77878F]">Mã đơn hàng #{order.orderCode}</p>
              <h1 className="text-xl font-bold text-[#1B2124] dark:text-white mt-0.5">
                Kết quả đặt mua khóa học
              </h1>
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${statusMeta(order.status).tone}`}>
              {statusMeta(order.status).label}
            </span>
          </div>

          <div className="space-y-2.5">
            {order.items.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EBF2F5] dark:border-white/10 bg-[#FAFCFE] dark:bg-white/[0.03] px-4 py-3 text-sm"
              >
                <div className="min-w-0">
                  <div className="font-bold text-[#1B2124] dark:text-white">{item.courseTitle}</div>
                  <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusMeta(order.status).tone}`}>
                    {itemResult(order.status, item.deliveryMode)}
                  </span>
                </div>
                <span className="font-bold tabular-nums text-[#1B2124] dark:text-white">
                  {formatVnd(item.unitPriceVnd)}
                </span>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-[#EBF2F5] dark:border-white/10 p-4 space-y-1.5 text-sm">
            <div className="flex justify-between text-[#4D595E] dark:text-slate-400">
              <span>Tạm tính</span>
              <span className="tabular-nums">{formatVnd(order.subtotalVnd)}</span>
            </div>
            {order.discountVnd > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-300">
                <span>Giảm giá {order.voucherCode ? `(${order.voucherCode})` : ''}</span>
                <span className="tabular-nums">-{formatVnd(order.discountVnd)}</span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-[#EBF2F5] dark:border-white/10 font-bold text-base text-[#1B2124] dark:text-white">
              <span>Tổng thanh toán</span>
              <span className="tabular-nums">{formatVnd(order.totalVnd)}</span>
            </div>
          </div>

          {order.status === 'PAID' && order.items.some((item) => item.deliveryMode !== 'SELF_PACED') && (
            <p className="text-sm text-[#4D595E] dark:text-slate-400">{PLACEMENT_MESSAGE}</p>
          )}
          {order.status === 'NEEDS_REVIEW' && (
            <p className="text-sm text-[#4D595E] dark:text-slate-400">
              Bạn không cần thanh toán lại. <Link href="/contact" className="font-semibold text-[#3385F0] hover:underline">Liên hệ học vụ</Link>
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            {order.status === 'PENDING' && order.checkoutUrl && (
              <a
                href={order.checkoutUrl}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0872b6] hover:bg-[#065d95] px-5 py-2.5 text-xs sm:text-sm font-bold text-white"
              >
                Tiếp tục thanh toán payOS
              </a>
            )}
            {order.status === 'PENDING' && (
              <>
                <button
                  type="button"
                  onClick={() => void loadOrder()}
                  className="rounded-xl border border-[#DBE6EB] dark:border-white/15 px-4 py-2.5 text-xs font-semibold text-[#1B2124] dark:text-white"
                >
                  Kiểm tra lại trạng thái
                </button>
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => void handleCancel()}
                  className="rounded-xl border border-rose-300 dark:border-rose-500/40 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300 disabled:opacity-50"
                >
                  {cancelling ? 'Đang hủy...' : 'Hủy đơn'}
                </button>
              </>
            )}
            <SurfaceLink
              surface="lms"
              href={ROUTES.my_courses}
              className="rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-5 py-2.5 text-xs sm:text-sm font-bold text-white"
            >
              Vào Khóa học của tôi
            </SurfaceLink>
            {(order.status === 'PAID' || order.status === 'NEEDS_REVIEW') && (
              <>
                <SurfaceLink
                  surface="lms"
                  href={ROUTES.schedule}
                  className="rounded-xl border border-[#DBE6EB] dark:border-white/15 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#1B2124] dark:text-white"
                >
                  Xem lịch học
                </SurfaceLink>
              </>
            )}
            <SurfaceLink
              surface="lms"
              href={ROUTES.orders}
              className="ml-auto text-xs font-semibold text-[#3385F0] hover:underline"
            >
              Lịch sử đơn hàng →
            </SurfaceLink>
          </div>
        </div>
      )}
    </main>
  )
}

export default function CheckoutResultPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F4F8FB] dark:bg-[#0B111A]">
      <TopNavbar />
      <Suspense fallback={<div className="flex-1" />}>
        <CheckoutResultContent />
      </Suspense>
      <Footer />
    </div>
  )
}
