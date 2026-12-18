'use client'

import Link from 'next/link'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import { formatVnd } from '@/components/store/CourseCard'
import { useCourses } from '@/hooks/useCourses'
import { useRole } from '@/context/RoleContext'
import { useCart } from '@/lib/cart'
import { canSelfEnroll, CONTACT_TO_ENROLL_LABEL, isPaidCourse, ROUTES } from '@/lib/constants'
import { publicCourseTitle } from '@/lib/publicCourseTitle'

export default function CartPage() {
  const { courses, purchasedCourseIds, coursesLoading, coursesError, isLoaded, refreshCourses } =
    useCourses({ status: 'active' })
  const { user } = useRole()
  const cart = useCart()

  const loading = !cart.ready || (!courses.length && (coursesLoading || !isLoaded))
  const items = cart.ids.map((id) => ({ id, course: courses.find((c) => c.id === id && c.status === 'active') }))
  const total = items.reduce(
    (sum, item) => sum + (item.course && !purchasedCourseIds.has(item.id) ? Number(item.course.salePrice) || 0 : 0),
    0
  )

  return (
    <div className="furniro-public min-h-screen flex flex-col">
      <TopNavbar />
      <main className="tqs tqs-container flex-1">
        <div className="tqs-section-head">
          <div>
            <h1>Giỏ hàng</h1>
            <p>Các khóa bạn đã chọn, lưu trên trình duyệt này.</p>
          </div>
          <Link href="/academy">Chọn thêm khóa ↗</Link>
        </div>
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
                const target = `/dashboard/courses?courseId=${encodeURIComponent(id)}`
                return (
                  <li key={id} className="tqs-row">
                    <div>
                      {course ? (
                        <>
                          <h3><Link href={`/academy/${encodeURIComponent(id)}`}>{publicCourseTitle(course.title)}</Link></h3>
                          <p><span className="tqs-price">{formatVnd(Number(course.salePrice) || 0)}</span></p>
                          {purchasedCourseIds.has(id) ? (
                            <Link href="/dashboard/my-courses" className="tqs-link">Đã ghi danh · Vào lớp ↗</Link>
                          ) : isPaidCourse(course) ? (
                            <Link href={ROUTES.contact} className="tqs-link">{CONTACT_TO_ENROLL_LABEL} ↗</Link>
                          ) : !user || canSelfEnroll(user.role) ? (
                            <Link href={user ? target : `/login?redirect=${encodeURIComponent(target)}`} className="tqs-link">Đăng ký học ↗</Link>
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
                Website chưa có thanh toán trực tuyến. Khóa có phí cần liên hệ học vụ để đăng ký; giỏ hàng chỉ lưu lựa chọn trên trình duyệt này.
              </p>
              <Link href={ROUTES.contact} className="tqs-btn">Liên hệ học vụ</Link>
            </aside>
          </div>
        )}
      </main>
      <Footer />
    </div>
  )
}
