'use client'

import Link from 'next/link'
import { useState } from 'react'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import { formatVnd } from '@/components/store/CourseCard'
import { useCourses } from '@/hooks/useCourses'
import { useRole } from '@/context/RoleContext'
import { useCart } from '@/lib/cart'
import { canSelfEnroll } from '@/lib/constants'
import { createCourseOrder, MY_ORDERS_HREF, ORDER_SENT_MESSAGE, useMyCourseOrders } from '@/lib/courseOrders'
import { publicCourseTitle } from '@/lib/publicCourseTitle'

export default function CartPage() {
  const { courses, purchasedCourseIds, coursesLoading, coursesError, isLoaded, refreshCourses } =
    useCourses({ status: 'active' })
  const { user, isLoading: isRoleLoading } = useRole()
  const cart = useCart()
  const myOrders = useMyCourseOrders(user)
  const [submitting, setSubmitting] = useState(false)
  const [voucherCode, setVoucherCode] = useState('')
  const [results, setResults] = useState<{ id: string; title: string; ok: boolean; text: string }[]>([])
  const canOrder = !user || canSelfEnroll(user.role)

  const loading = !cart.ready || (!courses.length && (coursesLoading || !isLoaded))
  const items = cart.ids.map((id) => ({ id, course: courses.find((c) => c.id === id && c.status === 'active') }))
  const total = items.reduce(
    (sum, item) => sum + (item.course && !purchasedCourseIds.has(item.id) ? Number(item.course.salePrice) || 0 : 0),
    0
  )
  const orderable = items.filter(({ id, course }) => course && !purchasedCourseIds.has(id) && !myOrders.pendingCourseIds.has(id))

  const sendOrders = async () => {
    setSubmitting(true)
    setResults([])
    for (const { id, course } of orderable) {
      const result = await createCourseOrder({ courseId: id, voucherCode })
      if (result.ok) cart.remove(id)
      setResults((prev) => [...prev, {
        id,
        title: publicCourseTitle(course!.title),
        ok: result.ok,
        text: result.ok ? ORDER_SENT_MESSAGE : result.error,
      }])
    }
    await myOrders.reload()
    setSubmitting(false)
  }

  return (
    <div className="min-h-screen flex flex-col">
      <TopNavbar />
      <main className="tqs tqs-container flex-1">
        <div className="tqs-section-head">
          <div>
            <h1>Giỏ hàng</h1>
            <p>Các khóa bạn đã chọn, lưu trên trình duyệt này.</p>
          </div>
          <Link href="/academy">Chọn thêm khóa ↗</Link>
        </div>
        {results.length > 0 && (
          <div role="status" style={{ marginBottom: 20 }}>
            <ul className="tqs-rows">
              {results.map((r) => (
                <li key={r.id} className="tqs-row">
                  <div>
                    <h3>{r.title}</h3>
                    <p className={r.ok ? 'tqs-success' : 'tqs-error'}>{r.text}</p>
                  </div>
                </li>
              ))}
            </ul>
            {results.some((r) => r.ok) && (
              <div className="tqs-actions"><Link href={MY_ORDERS_HREF} className="tqs-btn secondary">Xem đơn đặt mua của tôi</Link></div>
            )}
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
            <div className="tqs-actions"><Link href="/academy" className="tqs-btn green">Khám phá khóa học</Link></div>
          </div>
        ) : (
          <div className="tqs-cart">
            <ul className="tqs-rows">
              {items.map(({ id, course }) => {
                return (
                  <li key={id} className="tqs-row">
                    <div>
                      {course ? (
                        <>
                          <h3><Link href={`/academy/${encodeURIComponent(id)}`}>{publicCourseTitle(course.title)}</Link></h3>
                          <p><span className="tqs-price">{formatVnd(Number(course.salePrice) || 0)}</span></p>
                          {purchasedCourseIds.has(id) ? (
                            <Link href="/dashboard/my-courses" className="tqs-link">Đã ghi danh · Vào lớp ↗</Link>
                          ) : myOrders.pendingCourseIds.has(id) ? (
                            <Link href={MY_ORDERS_HREF} className="tqs-link">Đang chờ duyệt · Xem đơn ↗</Link>
                          ) : null}
                        </>
                      ) : (
                        <h3>Khóa học không còn mở</h3>
                      )}
                    </div>
                    <button type="button" className="tqs-btn secondary small" aria-label={`Xóa ${course ? publicCourseTitle(course.title) : 'khóa không còn mở'} khỏi giỏ`} onClick={() => cart.remove(id)}>Xóa</button>
                  </li>
                )
              })}
            </ul>
            <aside className="tqs-buy">
              <p className="tqs-muted">Tạm tính (giá niêm yết)</p>
              <span className="tqs-price">{formatVnd(total)}</span>
              <p className="tqs-muted">
                Sau khi gửi đơn đặt mua, bạn có thể quét QR thanh toán tự động (SePay/payOS) hoặc chờ quản trị viên duyệt cấp quyền học.
              </p>
              {user && canOrder && (
                <label className="tqs-label">
                  Mã giảm giá (nếu có)
                  <input
                    type="text"
                    className="tqs-field"
                    value={voucherCode}
                    onChange={(e) => setVoucherCode(e.target.value)}
                    disabled={submitting}
                    placeholder="Ví dụ: TQ20OFF"
                  />
                </label>
              )}
              {!user && !isRoleLoading ? (
                <Link href="/login?redirect=/cart" className="tqs-btn">Gửi yêu cầu đặt mua</Link>
              ) : canOrder ? (
                <button type="button" className="tqs-btn" disabled={submitting || isRoleLoading || myOrders.loading || !isLoaded || !orderable.length} onClick={sendOrders}>
                  {submitting ? 'Đang gửi…' : 'Gửi yêu cầu đặt mua'}
                </button>
              ) : (
                <p className="tqs-muted">Chỉ tài khoản học viên mới đặt mua được khóa học.</p>
              )}
              <Link href="/contact" className="tqs-btn secondary">Liên hệ học vụ</Link>
            </aside>
          </div>
        )}
      </main>
      <Footer />
    </div>
  )
}
