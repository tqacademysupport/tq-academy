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
import { openSchedules, useMyCourseOrders } from '@/lib/courseOrders'
import { publicCourseTitle } from '@/lib/publicCourseTitle'

export default function CartPage() {
  const router = useRouter()
  const { courses, purchasedCourseIds, coursesLoading, coursesError, isLoaded, refreshCourses } =
    useCourses({ status: 'active' })
  const { user, isLoading: isRoleLoading } = useRole()
  const cart = useCart()
  const myOrders = useMyCourseOrders(user)
  const [selectedSchedules, setSelectedSchedules] = useState<Record<string, string>>({})
  const [voucherCode, setVoucherCode] = useState('')
  const [voucherDiscount, setVoucherDiscount] = useState(0)
  const [voucherMessage, setVoucherMessage] = useState('')
  const [payosEnabled, setPayosEnabled] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
  const canOrder = !user || canSelfEnroll(user.role)

  useEffect(() => {
    fetch('/api/payments/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setPayosEnabled(Boolean(d?.enabled)))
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
        const nextSchedules: Record<string, string> = {}
        for (const row of data.items) {
          if (row.courseId && !cart.ids.includes(row.courseId)) cart.add(row.courseId)
          if (row.courseId && row.scheduleId) nextSchedules[row.courseId] = row.scheduleId
        }
        if (Object.keys(nextSchedules).length) {
          setSelectedSchedules((prev) => ({ ...nextSchedules, ...prev }))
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

  const handleSelectSchedule = (courseId: string, scheduleId: string) => {
    setSelectedSchedules((prev) => ({ ...prev, [courseId]: scheduleId }))
    if (user && canSelfEnroll(user.role)) {
      const token = localStorage.getItem('tq_token')
      if (token) {
        void fetch('/api/cart/items', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ courseId, scheduleId: scheduleId || null }),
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
          items: orderable.map(({ id }) => ({
            courseId: id,
            scheduleId: selectedSchedules[id] || null,
          })),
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
            <p>Chọn lớp phù hợp (nếu có), áp dụng mã ưu đãi và thanh toán an toàn.</p>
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
                const classes = course ? openSchedules(course) : []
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
                          ) : classes.length > 0 ? (
                            <div style={{ marginTop: 8 }}>
                              <select
                                aria-label={`Chọn lớp cho ${publicCourseTitle(course.title)}`}
                                value={selectedSchedules[id] || ''}
                                onChange={(e) => handleSelectSchedule(id, e.target.value)}
                                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                                style={{ maxWidth: '100%' }}
                              >
                                <option value="">Xếp lớp sau khi duyệt/thanh toán</option>
                                {classes.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.name} ({s.days} · {s.time})
                                  </option>
                                ))}
                              </select>
                            </div>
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
              <p className="tqs-muted">Tạm tính (giá máy chủ)</p>
              <span className="tqs-price">{formatVnd(finalTotal)}</span>
              {voucherDiscount > 0 && (
                <p className="tqs-success" style={{ fontSize: 13 }}>
                  Đã giảm {formatVnd(voucherDiscount)} từ tạm tính {formatVnd(subtotal)}
                </p>
              )}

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
                {payosEnabled
                  ? 'Thanh toán qua payOS (QR/Chuyển khoản) sẽ tự động cấp quyền học ngay sau khi xác nhận.'
                  : 'Hệ thống đang mở đặt mua duyệt tay: đơn hàng sẽ được tạo ngay để quản trị viên xác nhận và cấp quyền học.'}
              </p>

              {!user && !isRoleLoading ? (
                <Link href="/login?redirect=/cart" className="tqs-btn">Đăng nhập để thanh toán</Link>
              ) : canOrder ? (
                <button
                  type="button"
                  className="tqs-btn"
                  disabled={submitting || isRoleLoading || myOrders.loading || !isLoaded || !orderable.length}
                  onClick={() => void handleCheckout()}
                >
                  {submitting ? 'Đang tạo đơn…' : payosEnabled ? 'Thanh toán qua payOS' : 'Tạo đơn đặt mua'}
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
