'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import { CoursePrice, CourseThumb } from '@/components/store/CourseCard'
import { useCourses } from '@/hooks/useCourses'
import { useRole } from '@/context/RoleContext'
import { useCart } from '@/lib/cart'
import { canSelfEnroll, CONTACT_TO_ENROLL_LABEL, isPaidCourse, ROUTES } from '@/lib/constants'
import { publicCourseTitle } from '@/lib/publicCourseTitle'

export default function CourseDetailPage() {
  const { id: rawId } = useParams<{ id: string }>()
  const id = decodeURIComponent(rawId)
  const { courses, purchasedCourseIds, coursesLoading, coursesError, isLoaded, refreshCourses } =
    useCourses({ status: 'active' })
  const { user } = useRole()
  const cart = useCart()
  const course = courses.find((c) => c.id === id && c.status === 'active')
  const enrollTarget = `/dashboard/courses?courseId=${encodeURIComponent(id)}`

  return (
    <div className="furniro-public min-h-screen flex flex-col">
      <TopNavbar />
      <main className="tqs tqs-container flex-1">
        <p className="tqs-muted" style={{ marginBottom: 20 }}>
          <Link href="/academy">Khóa học</Link> / {course ? publicCourseTitle(course.title) : 'Chi tiết'}
        </p>
        {!course ? (
          <div className="tqs-empty" role="status">
            {coursesLoading || !isLoaded
              ? 'Đang tải khóa học…'
              : coursesError
                ? 'Không tải được khóa học.'
                : 'Khóa học không tồn tại hoặc đã đóng.'}
            <div className="tqs-actions">
              {coursesError && (
                <button type="button" className="tqs-btn secondary" onClick={() => refreshCourses(true)}>Thử lại</button>
              )}
              <Link href="/academy" className="tqs-btn secondary">Về danh sách khóa</Link>
            </div>
          </div>
        ) : (
          <div className="tqs-detail">
            <div>
              <span className="tqs-eyebrow">{course.type === 'combo' ? 'Lộ trình combo' : 'Khóa lẻ'}</span>
              <h1>{publicCourseTitle(course.title)}</h1>
              {course.instructor && <p className="tqs-muted" style={{ marginTop: 10 }}>Giảng viên: {course.instructor}</p>}
              <p style={{ marginTop: 18, whiteSpace: 'pre-line' }}>
                {course.description?.trim() || 'Nội dung giới thiệu đang được cập nhật.'}
              </p>
              {course.videoDemo && /^https?:\/\//.test(course.videoDemo) && (
                <p style={{ marginTop: 14 }}>
                  <a className="tqs-btn secondary" href={course.videoDemo} target="_blank" rel="noopener noreferrer">
                    ▷ Xem video giới thiệu
                  </a>
                </p>
              )}

              <section className="tqs-section">
                <h2>Chương trình học</h2>
                {course.curriculum?.length ? (
                  <ol className="tqs-list">
                    {course.curriculum.map((lesson, index) => (
                      <li key={index}><span>Buổi {index + 1}: {lesson}</span></li>
                    ))}
                  </ol>
                ) : (
                  <p className="tqs-muted">Chương trình đang được cập nhật.</p>
                )}
              </section>

              <section className="tqs-section">
                <h2>Lịch học</h2>
                {course.schedules?.length ? (
                  <ul className="tqs-list">
                    {course.schedules.map((s) => (
                      <li key={s.id}>
                        <span><strong>{s.name}</strong><br /><span className="tqs-muted">{[s.days, s.time].filter(Boolean).join(' · ')}</span></span>
                        <span className="tqs-muted">
                          {s.status === 'FULL' || (s.availableSlots !== undefined && s.availableSlots <= 0)
                            ? 'Lớp đã đủ sĩ số'
                            : s.availableSlots !== undefined ? `Còn ${s.availableSlots} chỗ` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="tqs-muted">Chưa có lịch khai giảng.</p>
                )}
              </section>
            </div>

            <aside className="tqs-buy">
              <CourseThumb course={course} />
              <CoursePrice course={course} />
              {purchasedCourseIds.has(course.id) ? (
                <Link href="/dashboard/my-courses" className="tqs-btn green">Vào lớp học</Link>
              ) : (
                <>
                  {isPaidCourse(course) ? (
                    <Link href={ROUTES.contact} className="tqs-btn">{CONTACT_TO_ENROLL_LABEL}</Link>
                  ) : !user || canSelfEnroll(user.role) ? (
                    <Link href={user ? enrollTarget : `/login?redirect=${encodeURIComponent(enrollTarget)}`} className="tqs-btn">
                      Đăng ký học
                    </Link>
                  ) : (
                    <p className="tqs-muted">Chỉ tài khoản học viên mới ghi danh được.</p>
                  )}
                  {cart.ids.includes(course.id) ? (
                    <Link href="/cart" className="tqs-btn secondary">Đã có trong giỏ · Xem giỏ</Link>
                  ) : (
                    <button type="button" className="tqs-btn secondary" onClick={() => cart.add(course.id)}>
                      Thêm vào giỏ hàng
                    </button>
                  )}
                </>
              )}
            </aside>
          </div>
        )}
      </main>
      <Footer />
    </div>
  )
}
