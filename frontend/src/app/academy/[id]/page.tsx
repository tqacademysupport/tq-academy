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
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>('')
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
  const openSchedules = (course?.schedules || []).filter(
    (s) => s.status !== 'FULL' && (s.availableSlots === undefined || s.availableSlots > 0)
  )
  const activeSchedule =
    (course?.schedules || []).find((s) => s.id === selectedScheduleId) || openSchedules[0] || null
  const enrollTarget = `/dashboard/courses?courseId=${encodeURIComponent(id)}${
    activeSchedule ? `&scheduleId=${encodeURIComponent(activeSchedule.id)}` : ''
  }`
  const enrolled = purchasedCourseIds.has(id)
  const students = course?.realStudentCount ?? 0
  const deliveryLabel =
    course?.type === 'combo'
      ? 'Lộ trình kết hợp'
      : (course?.schedules?.length || 0) > 0
        ? 'Lớp học trực tuyến'
        : 'Video tự học'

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
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="eyebrow">{deliveryLabel}</span>
                  {!!course.curriculum?.length && (
                    <span className="inline-flex items-center rounded-full bg-surface-container px-2.5 py-0.5 text-xs font-medium text-on-surface-variant">
                      {course.curriculum.length} buổi học
                    </span>
                  )}
                </div>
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
                  <div className="section-head">
                    <h2>Lịch khai giảng &amp; Chọn lớp</h2>
                    {openSchedules.length > 0 && (
                      <span className="muted compact">{openSchedules.length} lớp đang mở</span>
                    )}
                  </div>
                  {course.schedules?.length ? (
                    <div className="list">
                      {course.schedules.map((s) => {
                        const isFull =
                          s.status === 'FULL' || (s.availableSlots !== undefined && s.availableSlots <= 0)
                        const isSelected = activeSchedule?.id === s.id
                        return (
                          <button
                            key={s.id}
                            type="button"
                            disabled={isFull}
                            onClick={() => setSelectedScheduleId(s.id)}
                            className={`list-item w-full text-left transition-all ${
                              isSelected
                                ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                                : ''
                            } ${isFull ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:border-primary/40'}`}
                          >
                            <div>
                              <h3 className="flex items-center gap-2">
                                <span>{s.name}</span>
                                {isSelected && (
                                  <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-white">
                                    Đã chọn
                                  </span>
                                )}
                              </h3>
                              <p>{[s.days, s.time].filter(Boolean).join(' · ')}</p>
                            </div>
                            <span className="muted compact">
                              {[
                                s.enrolledCount ? `${s.enrolledCount} đã đăng ký` : '',
                                isFull
                                  ? 'Lớp đã đủ sĩ số'
                                  : s.availableSlots !== undefined
                                    ? `Còn ${s.availableSlots} chỗ`
                                    : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  ) : (
                    <p className="muted">Khóa học linh hoạt — có thể bắt đầu học ngay sau khi ghi danh.</p>
                  )}
                </section>
              </div>

              <aside className="purchase-card">
                {course.thumbnail && !course.thumbnail.includes('/images/furniro/') && <img src={course.thumbnail} alt="" />}
                <div className="price-large">{formatVnd(Number(course.salePrice) || 0)}</div>
                {course.originalPrice > course.salePrice && <p className="muted"><s>{formatVnd(course.originalPrice)}</s></p>}
                {activeSchedule && !enrolled && (
                  <div className="rounded-xl border border-primary/25 bg-primary/5 px-3 py-2 text-xs text-on-surface mb-3">
                    <div className="font-semibold text-primary">Lớp đang chọn: {activeSchedule.name}</div>
                    <div className="text-on-surface-variant mt-0.5">
                      {[activeSchedule.days, activeSchedule.time].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                )}
                <ul className="space-y-1.5 text-xs text-on-surface-variant mb-4 border-y border-outline-variant/50 py-3">
                  <li>✓ Hình thức: <strong className="text-on-surface">{deliveryLabel}</strong></li>
                  {!!course.curriculum?.length && (
                    <li>✓ Thời lượng: <strong className="text-on-surface">{course.curriculum.length} buổi học</strong></li>
                  )}
                  <li>✓ Video ghi hình &amp; tài liệu học tập đi kèm</li>
                  <li>✓ Giảng viên hỗ trợ trực tiếp trong suốt khóa</li>
                </ul>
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
