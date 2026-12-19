'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import CourseCard, { CoursePrice, CourseThumb } from '@/components/store/CourseCard'
import { useCourses, type Course } from '@/hooks/useCourses'
import { useRole } from '@/context/RoleContext'
import { useCart } from '@/lib/cart'
import { canSelfEnroll, CONTACT_TO_ENROLL_LABEL, isPaidCourse, ROUTES } from '@/lib/constants'
import { fetchAllItems } from '@/lib/pagination'
import { classTeacherName, deliveryModeLabel } from '@/lib/courseDelivery'
import { publicCourseTitle } from '@/lib/publicCourseTitle'

type Detail = { key: string; course?: Course; error?: 'missing' | 'failed' }

export default function CourseDetailPage() {
  const { id: rawId } = useParams<{ id: string }>()
  const id = decodeURIComponent(rawId)
  const [attempt, setAttempt] = useState(0)
  const [detail, setDetail] = useState<Detail | null>(null)
  const key = `${id}:${attempt}`

  useEffect(() => {
    const controller = new AbortController()
    const load = async () => {
      const token = localStorage.getItem('tq_token')
      try {
        const res = await fetch(`/api/courses/${encodeURIComponent(id)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          cache: token ? 'no-store' : 'default',
          signal: controller.signal,
        })
        if (res.status === 404) {
          // Máy chủ bản cũ chưa có /api/courses/:id: tìm khóa trong danh sách.
          const list = await fetchAllItems<Course>('/api/courses', new URLSearchParams({ status: 'active' }), {
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            signal: controller.signal,
          })
          const found = list.find((item) => item.id === id)
          return setDetail(found ? { key, course: found } : { key, error: 'missing' })
        }
        if (!res.ok) throw new Error(`GET /api/courses/:id ${res.status}`)
        const course = (await res.json()) as Course
        setDetail({ key, course })
      } catch {
        if (!controller.signal.aborted) setDetail({ key, error: 'failed' })
      }
    }
    load()
    return () => controller.abort()
  }, [id, key])

  // Danh sách ngắn cho "Khóa học khác", kèm trạng thái ghi danh của người đang đăng nhập.
  const { courses, purchasedCourseIds, isLoaded } = useCourses({ status: 'active', page: 1, pageSize: 5 })
  const { user } = useRole()
  const cart = useCart()
  const current = detail?.key === key ? detail : null
  const course = current?.course
  const related = courses.filter((c) => c.id !== id && publicCourseTitle(c.title)).slice(0, 4)
  const enrollTarget = `/dashboard/courses?courseId=${encodeURIComponent(id)}`
  const enrolled = purchasedCourseIds.has(id)
  const students = course?.realStudentCount ?? 0

  return (
    <div className="min-h-screen flex flex-col">
      <TopNavbar />
      <main className="tqs tqs-container flex-1">
        <p className="tqs-crumbs">
          <Link href="/academy">Khóa học</Link> / {course ? publicCourseTitle(course.title) : 'Chi tiết'}
        </p>
        {!course ? (
          <div className="tqs-empty" role="status">
            {!current
              ? 'Đang tải khóa học…'
              : current.error === 'missing'
                ? 'Khóa học không tồn tại hoặc đã đóng.'
                : 'Không tải được khóa học.'}
            <div className="tqs-actions">
              {current?.error === 'failed' && (
                <button type="button" className="tqs-btn secondary" onClick={() => setAttempt((n) => n + 1)}>Thử lại</button>
              )}
              <Link href="/academy" className="tqs-btn secondary">Về danh sách khóa</Link>
            </div>
          </div>
        ) : (
          <div className="tqs-detail">
            <div className="tqs-intro">
              <span className="tqs-pill">{course.type === 'combo' ? 'Lộ trình combo' : 'Khóa lẻ'}</span>{' '}
              <span className="tqs-pill">{deliveryModeLabel(course.deliveryMode)}</span>
              <h1>{publicCourseTitle(course.title)}</h1>
              {(course.instructor || students > 0) && (
                <p className="tqs-muted" style={{ marginTop: 10 }}>
                  {[course.instructor && `Giảng viên: ${course.instructor}`, students > 0 && `${students} học viên đã ghi danh`]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
              <p className="tqs-desc">{course.description?.trim() || 'Nội dung giới thiệu đang được cập nhật.'}</p>
              {course.videoDemo && /^https?:\/\//.test(course.videoDemo) && (
                <div className="tqs-actions">
                  <a className="tqs-btn secondary" href={course.videoDemo} target="_blank" rel="noopener noreferrer">
                    ▷ Xem video giới thiệu
                  </a>
                </div>
              )}
            </div>

            <aside className="tqs-buy">
              <CourseThumb course={course} />
              <CoursePrice course={course} />
              {!isLoaded ? (
                <p className="tqs-muted" role="status">Đang kiểm tra ghi danh…</p>
              ) : enrolled ? (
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

            <div className="tqs-body">
              <section className="tqs-section">
                <h2>Chương trình học</h2>
                {course.curriculum?.length ? (
                  <ol className="tqs-lessons">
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
                  <ul className="tqs-lessons">
                    {course.schedules.map((s) => (
                      <li key={s.id}>
                        <span><strong>{s.name}</strong><br /><span className="tqs-muted">{[s.days, s.time].filter(Boolean).join(' · ')}</span>
                          {classTeacherName(s, course.instructor) && (
                            <><br /><span className="tqs-muted">Giảng viên lớp: {classTeacherName(s, course.instructor)}</span></>
                          )}</span>
                        <span className="tqs-muted">
                          {[
                            s.enrolledCount ? `${s.enrolledCount} đã đăng ký` : '',
                            s.status === 'FULL' || (s.availableSlots !== undefined && s.availableSlots <= 0)
                              ? 'Lớp đã đủ sĩ số'
                              : s.availableSlots !== undefined ? `Còn ${s.availableSlots} chỗ` : '',
                          ].filter(Boolean).join(' · ')}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="tqs-muted">Chưa có lịch khai giảng.</p>
                )}
              </section>
            </div>
          </div>
        )}

        {course && related.length > 0 && (
          <section className="tqs-section">
            <div className="tqs-section-head">
              <h2>Khóa học khác</h2>
              <Link href="/academy">Xem tất cả ↗</Link>
            </div>
            <div className="tqs-grid">
              {related.map((item) => (
                <CourseCard key={item.id} course={item} enrolled={purchasedCourseIds.has(item.id)} />
              ))}
            </div>
          </section>
        )}
      </main>
      <Footer />
    </div>
  )
}
