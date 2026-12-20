'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import SurfaceLink from '@/components/SurfaceLink'
import { formatVnd } from '@/components/store/CourseCard'
import { useCourses } from '@/hooks/useCourses'
import { useRole } from '@/context/RoleContext'
import { useCart } from '@/lib/cart'
import { canSelfEnroll, ROUTES } from '@/lib/constants'
import { deliveryModeLabel } from '@/lib/courseDelivery'
import { PLACEMENT_MESSAGE, SELF_PACED_MESSAGE, useMyCourseOrders } from '@/lib/courseOrders'
import { publicCourseTitle } from '@/lib/publicCourseTitle'

export default function CartPage() {
  const router = useRouter()
  const { courses, purchasedCourseIds, coursesLoading, coursesError, isLoaded, refreshCourses } =
    useCourses({ status: 'active' })
  const { user, isLoading: isRoleLoading } = useRole()
  const cart = useCart()
  const myOrders = useMyCourseOrders(user)
  const [voucherCode, setVoucherCode] = useState('')
  const [voucherDiscount, setVoucherDiscount] = useState(0)
  const [voucherMessage, setVoucherMessage] = useState('')
  const [activeProvider, setActiveProvider] = useState<'SEPAY' | 'PAYOS' | 'MANUAL'>('MANUAL')
  const [submitting, setSubmitting] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
  const canOrder = !user || canSelfEnroll(user.role)

  useEffect(() => {
    fetch('/api/payments/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.activeProvider === 'SEPAY' || d?.activeProvider === 'PAYOS') {
          setActiveProvider(d.activeProvider)
        } else if (d?.enabled) {
          setActiveProvider(d?.provider === 'sepay' ? 'SEPAY' : 'PAYOS')
        } else {
          setActiveProvider('MANUAL')
        }
      })
      .catch(() => {})
  }, [])

  // Đồng bộ giỏ hàng với máy chủ khi học viên đã đăng nhập
  useEffect(() => {
    if (!user || !canSelfEnroll(user.role) || !cart.ready) return
    const token = localStorage.getItem('tq_token')
    if (!token) return
    fetch('/api/cart', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!Array.isArray(data?.items)) return
        for (const row of data.items) {
          if (row.courseId && !cart.ids.includes(row.courseId)) cart.add(row.courseId)
        }
      })
      .catch(() => {})
  }, [user, cart.ready]) // eslint-disable-line react-hooks/exhaustive-deps

  const loading = !cart.ready || (!courses.length && (coursesLoading || !isLoaded))
  const items = cart.ids.map((id) => ({ id, course: courses.find((c) => c.id === id && c.status === 'active') }))
  const orderable = items.filter(({ id, course }) => course && !purchasedCourseIds.has(id) && !myOrders.pendingCourseIds.has(id))
  const subtotal = orderable.reduce((sum, item) => sum + (Number(item.course?.salePrice ?? item.course?.originalPrice) || 0), 0)
  const finalTotal = Math.max(0, subtotal - voucherDiscount)

  const handleRemove = (courseId: string) => {
    cart.remove(courseId)
    if (user && canSelfEnroll(user.role)) {
      const token = localStorage.getItem('tq_token')
      if (token) {
        void fetch(`/api/cart/items/${encodeURIComponent(courseId)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => {})
      }
    }
  }

  const handleApplyVoucher = async () => {
    setVoucherMessage('')
    setVoucherDiscount(0)
    const code = voucherCode.trim().toUpperCase()
    if (!code || subtotal <= 0) return
    const token = localStorage.getItem('tq_token')
    if (!token) {
      setVoucherMessage('Vui lòng đăng nhập để áp dụng mã giảm giá.')
      return
    }
    try {
      const res = await fetch('/api/vouchers/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          code,
          orderTotal: subtotal,
          applicableType: 'COURSES',
          itemId: orderable[0]?.id,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setVoucherMessage(data?.error || 'Mã giảm giá không hợp lệ.')
        return
      }
      const amt = Math.min(subtotal, Math.max(0, Math.round(Number(data?.discountAmount) || 0)))
      setVoucherDiscount(amt)
      setVoucherMessage(`Đã áp dụng mã ${code}: giảm ${formatVnd(amt)}.`)
    } catch {
      setVoucherMessage('Không kiểm tra được mã giảm giá.')
    }
  }

  const handleCheckout = async () => {
    if (submitting || !orderable.length) return
    setSubmitting(true)
    setCheckoutError('')
    try {
      const token = localStorage.getItem('tq_token')
      if (!token) {
        router.push('/login?redirect=/cart')
        return
      }
      const idempotencyKey = `cart-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          items: orderable.map(({ id }) => ({ courseId: id })),
          voucherCode: voucherCode.trim() ? voucherCode.trim().toUpperCase() : undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok && !data?.order) {
        setCheckoutError(data?.error || 'Không thể tạo đơn thanh toán. Vui lòng thử lại.')
        return
      }
      for (const { id } of orderable) cart.remove(id)
      const order = data.order
      if (order?.checkoutUrl) {
        window.location.href = order.checkoutUrl
        return
      }
      router.push(`/checkout/result?orderId=${encodeURIComponent(order.id)}`)
    } catch {
      setCheckoutError('Lỗi kết nối máy chủ. Vui lòng thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <TopNavbar />
      <main className="tqs tqs-container flex-1">
        <div className="tqs-section-head">
          <div>
            <h1>Giỏ hàng</h1>
            <p>Áp dụng mã ưu đãi và thanh toán an toàn. Trung tâm sẽ xếp lớp sau khi bạn đặt mua.</p>
          </div>
          <Link href="/academy">Chọn thêm khóa ↗</Link>
        </div>

        {checkoutError && (
          <div role="alert" className="tqs-error" style={{ marginBottom: 16 }}>
            {checkoutError}
          </div>
        )}

        {loading ? (
          <div className="tqs-empty" role="status">Đang tải giỏ hàng…</div>
        ) : coursesError && !courses.length ? (
          <div className="tqs-empty" role="alert">
            Không tải được thông tin khóa học. Giỏ hàng của bạn vẫn được giữ.
            <div className="tqs-actions">
              <button type="button" className="tqs-btn secondary" onClick={() => refreshCourses(true)}>Thử lại</button>
            </div>
          </div>
        ) : !items.length ? (
          <div className="tqs-empty">
            Giỏ hàng đang trống.
            <div className="tqs-actions">
              <Link href="/academy" className="tqs-btn green">Khám phá khóa học</Link>
              {user && <SurfaceLink surface="lms" href={ROUTES.orders} className="tqs-btn secondary">Xem đơn hàng của tôi</SurfaceLink>}
            </div>
          </div>
        ) : (
          <div className="tqs-cart">
            <ul className="tqs-rows">
              {items.map(({ id, course }) => {
                return (
                  <li key={id} className="tqs-row">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      {course ? (
                        <>
                          <h3><Link href={`/academy/${encodeURIComponent(id)}`}>{publicCourseTitle(course.title)}</Link></h3>
                          <p>
                            <span className="tqs-price">{formatVnd(Number(course.salePrice ?? course.originalPrice) || 0)}</span>
                            <span className="tqs-muted" style={{ marginLeft: 8 }}>· {deliveryModeLabel(course.deliveryMode)}</span>
                          </p>
                          {purchasedCourseIds.has(id) ? (
                            <SurfaceLink surface="lms" href="/dashboard/my-courses" className="tqs-link">Đã ghi danh · Vào lớp ↗</SurfaceLink>
                          ) : myOrders.pendingCourseIds.has(id) ? (
                            <SurfaceLink surface="lms" href={ROUTES.orders} className="tqs-link">Đang chờ duyệt · Xem đơn ↗</SurfaceLink>
                          ) : null}
                        </>
                      ) : (
                        <h3>Khóa học không còn mở</h3>
                      )}
                    </div>
                    <button
                      type="button"
                      className="tqs-btn secondary small"
                      aria-label={`Xóa ${course ? publicCourseTitle(course.title) : 'khóa không còn mở'} khỏi giỏ`}
                      onClick={() => handleRemove(id)}
                    >
                      Xóa
                    </button>
                  </li>
                )
              })}
            </ul>

            <aside className="tqs-buy">
              <dl style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '4px 12px', alignItems: 'baseline', margin: 0 }}>
                <dt className="tqs-muted">Tạm tính</dt>
                <dd style={{ margin: 0, textAlign: 'right' }}>{formatVnd(subtotal)}</dd>
                <dt className="tqs-muted">Mức giảm</dt>
                <dd style={{ margin: 0, textAlign: 'right' }}>{voucherDiscount > 0 ? `-${formatVnd(voucherDiscount)}` : '0đ'}</dd>
                <dt style={{ fontWeight: 700 }}>Tổng tiền</dt>
                <dd style={{ margin: 0, textAlign: 'right' }}><span className="tqs-price">{formatVnd(finalTotal)}</span></dd>
              </dl>

              {user && canOrder && orderable.length > 0 && (
                <div style={{ display: 'flex', gap: 8, marginTop: 8, marginBottom: 8 }}>
                  <input
                    type="text"
                    value={voucherCode}
                    onChange={(e) => setVoucherCode(e.target.value)}
                    placeholder="Mã giảm giá (nếu có)"
                    className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                  />
                  <button type="button" className="tqs-btn secondary small" onClick={() => void handleApplyVoucher()}>
                    Áp dụng
                  </button>
                </div>
              )}
              {voucherMessage && <p className="tqs-muted" style={{ fontSize: 12 }}>{voucherMessage}</p>}

              <p className="tqs-muted">
                {activeProvider === 'SEPAY'
                  ? 'Thanh toán chuyển khoản QR qua SePay sẽ tự động xác nhận và cấp quyền học ngay sau vài giây.'
                  : activeProvider === 'PAYOS'
                    ? 'Thanh toán qua payOS (QR/Chuyển khoản) sẽ tự động cấp quyền học ngay sau khi xác nhận.'
                    : 'Hệ thống đang mở đặt mua duyệt tay: đơn hàng sẽ được tạo ngay để quản trị viên xác nhận và cấp quyền học.'}
              </p>

              {orderable.length > 0 && (
                <p className="tqs-muted">
                  {orderable.every(({ course }) => course?.deliveryMode === 'SELF_PACED') ? SELF_PACED_MESSAGE : PLACEMENT_MESSAGE}
                </p>
              )}

              {!user && !isRoleLoading ? (
                <Link href="/login?redirect=/cart" className="tqs-btn">Đăng nhập để thanh toán</Link>
              ) : canOrder ? (
                <button
                  type="button"
                  className="tqs-btn"
                  disabled={submitting || isRoleLoading || myOrders.loading || !isLoaded || !orderable.length}
                  onClick={() => void handleCheckout()}
                >
                  {submitting
                    ? 'Đang tạo đơn…'
                    : activeProvider === 'SEPAY'
                      ? 'Thanh toán QR SePay'
                      : activeProvider === 'PAYOS'
                        ? 'Thanh toán qua payOS'
                        : 'Tạo đơn đặt mua'}
                </button>
              ) : (
                <p className="tqs-muted">Chỉ tài khoản học viên mới đặt mua được khóa học.</p>
              )}
              <SurfaceLink surface="lms" href={ROUTES.orders} className="tqs-btn secondary">Xem đơn hàng của tôi</SurfaceLink>
            </aside>
          </div>
        )}
      </main>
      <Footer />
    </div>
  )
}
