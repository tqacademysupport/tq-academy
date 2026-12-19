'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import CourseCard, { formatVnd } from '@/components/store/CourseCard'
import { useCourses, type Course } from '@/hooks/useCourses'
import { useRole } from '@/context/RoleContext'
import { useCart } from '@/lib/cart'
import { canSelfEnroll, CONTACT_TO_ENROLL_LABEL, isPaidCourse, ROUTES } from '@/lib/constants'
import { fetchAllItems } from '@/lib/pagination'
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
      <div className="ref provided-fe flex-1">
        <main className="container course-detail">
          <div className="breadcrumb">
            <Link href="/academy">Khóa học</Link> / <span>{course ? publicCourseTitle(course.title) : 'Chi tiết'}</span>
          </div>
          {!course ? (
            <div className="empty" role="status">
              <h3>
                {!current
                  ? 'Đang tải khóa học…'
                  : current.error === 'missing'
                    ? 'Khóa học không tồn tại hoặc đã đóng.'
                    : 'Không tải được khóa học.'}
              </h3>
              <div className="actions">
                {current?.error === 'failed' && (
                  <button type="button" onClick={() => setAttempt((n) => n + 1)}>Thử lại</button>
                )}
                <Link href="/academy" className="button secondary">Về danh sách khóa</Link>
              </div>
            </div>
          ) : (
            <div className="detail-layout">
              <div className="detail-main">
                <span className="eyebrow">{course.type === 'combo' ? 'Lộ trình combo' : 'Khóa lẻ'}</span>
                <h1>{publicCourseTitle(course.title)}</h1>
                <p className="course-description">{course.description?.trim() || 'Nội dung giới thiệu đang được cập nhật.'}</p>
                <p className="muted">
                  {[course.instructor || 'TQ Academy', students > 0 && `${students} học viên đã ghi danh`].filter(Boolean).join(' · ')}
                </p>
                {course.videoDemo && /^https?:\/\//.test(course.videoDemo) && (
                  <div className="actions">
                    <a className="button secondary small" href={course.videoDemo} target="_blank" rel="noopener noreferrer">▷ Xem video giới thiệu</a>
                  </div>
                )}

                <section className="section">
                  <div className="section-head">
                    <h2>Chương trình học</h2>
                    {!!course.curriculum?.length && <span className="muted compact">{course.curriculum.length} buổi học</span>}
                  </div>
                  {course.curriculum?.length ? (
                    <div className="list">
                      {course.curriculum.map((lesson, index) => (
                        <div key={index} className="list-item"><div><h3>Buổi {index + 1}: {String(lesson).replace(/^\s*buổi\s*\d+\s*[:.\-–]\s*/i, '')}</h3></div></div>
                      ))}
                    </div>
                  ) : (
                    <p className="muted">Chương trình đang được cập nhật.</p>
                  )}
                </section>

                <section className="section">
                  <div className="section-head"><h2>Lịch học</h2></div>
                  {course.schedules?.length ? (
                    <div className="list">
                      {course.schedules.map((s) => (
                        <div key={s.id} className="list-item">
                          <div>
                            <h3>{s.name}</h3>
                            <p>{[s.days, s.time].filter(Boolean).join(' · ')}</p>
                          </div>
                          <span className="muted compact">
                            {[
                              s.enrolledCount ? `${s.enrolledCount} đã đăng ký` : '',
                              s.status === 'FULL' || (s.availableSlots !== undefined && s.availableSlots <= 0)
                                ? 'Lớp đã đủ sĩ số'
                                : s.availableSlots !== undefined ? `Còn ${s.availableSlots} chỗ` : '',
                            ].filter(Boolean).join(' · ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="muted">Chưa có lịch khai giảng.</p>
                  )}
                </section>
              </div>

              <aside className="purchase-card">
                {course.thumbnail && !course.thumbnail.includes('/images/furniro/') && <img src={course.thumbnail} alt="" />}
                <div className="price-large">{formatVnd(Number(course.salePrice) || 0)}</div>
                {course.originalPrice > course.salePrice && <p className="muted"><s>{formatVnd(course.originalPrice)}</s></p>}
                {!isLoaded ? (
                  <p className="muted" role="status">Đang kiểm tra ghi danh…</p>
                ) : enrolled ? (
                  <Link href="/dashboard/my-courses" className="button">Vào lớp học</Link>
                ) : (
                  <>
                    {isPaidCourse(course) ? (
                      <Link href={ROUTES.contact} className="button">{CONTACT_TO_ENROLL_LABEL}</Link>
                    ) : !user || canSelfEnroll(user.role) ? (
                      <Link href={user ? enrollTarget : `/login?redirect=${encodeURIComponent(enrollTarget)}`} className="button">Đăng ký học</Link>
                    ) : (
                      <p className="muted">Chỉ tài khoản học viên mới ghi danh được.</p>
                    )}
                    {cart.ids.includes(course.id) ? (
                      <Link href="/cart" className="button secondary">Đã có trong giỏ · Xem giỏ</Link>
                    ) : (
                      <button type="button" className="button secondary" onClick={() => cart.add(course.id)}>Thêm vào giỏ hàng</button>
                    )}
                  </>
                )}
              </aside>
            </div>
          )}

          {course && related.length > 0 && (
            <section className="section">
              <div className="section-head">
                <h2>Khóa học khác</h2>
                <Link href="/academy">Xem tất cả ↗</Link>
              </div>
              <div className="tqs">
                <div className="tqs-grid">
                  {related.map((item) => (
                    <CourseCard key={item.id} course={item} enrolled={purchasedCourseIds.has(item.id)} />
                  ))}
                </div>
              </div>
            </section>
          )}
        </main>
      </div>
      <Footer />
    </div>
  )
}
