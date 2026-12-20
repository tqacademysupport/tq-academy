'use client'

import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import CourseCard, { CoursePrice, CourseThumb } from '@/components/store/CourseCard'
import { useCourses, type Course } from '@/hooks/useCourses'
import { useRole } from '@/context/RoleContext'
import { useCart } from '@/lib/cart'
import { canSelfEnroll, ROUTES } from '@/lib/constants'
import { useMyCourseOrders } from '@/lib/courseOrders'
import { fetchAllItems } from '@/lib/pagination'
import { classTeacherName, deliveryModeLabel } from '@/lib/courseDelivery'
import { publicCourseTitle } from '@/lib/publicCourseTitle'

type Detail = { key: string; course?: Course; error?: 'missing' | 'failed' }

type PreviewLesson = {
  id: string
  title: string
  summary?: string | null
  orderNo: number
  durationMinutes?: number | null
  isPreview: boolean
  locked: boolean
  videoUrl?: string | null
  content?: string | null
}

type StructuredChapter = {
  id: string
  title: string
  description?: string | null
  orderNo: number
  lessons: PreviewLesson[]
}

type CourseReviewItem = {
  id: string
  authorName: string
  rating: number
  comment: string
  createdAt: string
}

function previewEmbedUrl(url?: string | null): string | null {
  if (!url) return null
  const yt = url.match(/(?:youtu\.be\/|v\/|embed\/|watch\?v=|&v=)([^#&?]{11})/)
  if (yt?.[1]) return `https://www.youtube.com/embed/${yt[1]}`
  const drive = url.match(/drive\.google\.com\/file\/d\/([^/]+)/)
  if (drive?.[1]) return `https://drive.google.com/file/d/${drive[1]}/preview`
  return null
}

export default function CourseDetailPage() {
  const router = useRouter()
  const { id: rawId } = useParams<{ id: string }>()
  const id = decodeURIComponent(rawId)
  const [attempt, setAttempt] = useState(0)
  const [detail, setDetail] = useState<Detail | null>(null)
  const [chapters, setChapters] = useState<StructuredChapter[]>([])
  const [ungroupedLessons, setUngroupedLessons] = useState<PreviewLesson[]>([])
  const [previewLesson, setPreviewLesson] = useState<PreviewLesson | null>(null)
  const [reviews, setReviews] = useState<CourseReviewItem[]>([])
  const [reviewSummary, setReviewSummary] = useState<{
    averageRating: number | null
    reviewCount: number
  }>({
    averageRating: null,
    reviewCount: 0,
  })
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
          const list = await fetchAllItems<Course>(
            '/api/courses',
            new URLSearchParams({ status: 'active' }),
            {
              headers: token ? { Authorization: `Bearer ${token}` } : undefined,
              signal: controller.signal,
            }
          )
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

  const { courses, purchasedCourseIds, isLoaded } = useCourses({
    status: 'active',
    page: 1,
    pageSize: 5,
  })
  const { user, isLoading: isRoleLoading } = useRole()
  const myOrders = useMyCourseOrders(user)
  const cart = useCart()
  const current = detail?.key === key ? detail : null
  const course = current?.course

  useEffect(() => {
    if (!course?.id) return
    const controller = new AbortController()
    const token = localStorage.getItem('tq_token')
    const headers = token ? { Authorization: `Bearer ${token}` } : undefined
    Promise.all([
      fetch(`/api/courses/${encodeURIComponent(course.id)}/curriculum`, {
        headers,
        signal: controller.signal,
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch(`/api/courses/${encodeURIComponent(course.id)}/reviews`, {
        signal: controller.signal,
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]).then(([currData, revData]) => {
      if (controller.signal.aborted) return
      if (currData) {
        setChapters(Array.isArray(currData.chapters) ? currData.chapters : [])
        setUngroupedLessons(
          Array.isArray(currData.ungroupedLessons) ? currData.ungroupedLessons : []
        )
      }
      if (revData) {
        setReviews(Array.isArray(revData.items) ? revData.items : [])
        setReviewSummary({
          averageRating: typeof revData.averageRating === 'number' ? revData.averageRating : null,
          reviewCount: Number(revData.reviewCount || 0),
        })
      }
    })
    return () => controller.abort()
  }, [course?.id])

  const related = courses.filter((c) => c.id !== id && publicCourseTitle(c.title)).slice(0, 4)
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState<{
    courseId: string
    error: boolean
    text: string
    code?: string
  } | null>(null)
  const message = notice?.courseId === id ? notice : null
  const enrolled = purchasedCourseIds.has(id) || message?.code === 'ALREADY_ENROLLED'
  const pending = myOrders.pendingCourseIds.has(id)
  const canOrder = !user || canSelfEnroll(user.role)

  const placeOrder = async () => {
    if (submitting) return
    const token = localStorage.getItem('tq_token')
    if (!token) {
      router.push(`/login?redirect=${encodeURIComponent(`/academy/${encodeURIComponent(id)}`)}`)
      return
    }
    setSubmitting(true)
    setNotice(null)
    try {
      const idempotencyKey = `course-${id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          // Ca học do trung tâm sắp xếp — không gửi lựa chọn ca từ học viên
          items: [{ courseId: id, scheduleId: null }],
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok && !data?.order) {
        setNotice({
          courseId: id,
          error: true,
          text: data?.error || 'Không thể tạo đơn thanh toán. Vui lòng thử lại.',
          code: data?.code,
        })
        return
      }
      cart.remove(id)
      const order = data.order
      if (order?.checkoutUrl) {
        window.location.href = order.checkoutUrl
        return
      }
      router.push(`/checkout/result?orderId=${encodeURIComponent(order.id)}`)
    } catch {
      setNotice({
        courseId: id,
        error: true,
        text: 'Lỗi kết nối máy chủ. Vui lòng thử lại.',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const students = course?.realStudentCount ?? 0

  return (
    <div className="min-h-screen flex flex-col">
      <TopNavbar />
      <main className="tqs tqs-container flex-1">
        <p className="tqs-crumbs">
          <Link href="/academy">Khóa học</Link> /{' '}
          {course ? publicCourseTitle(course.title) : 'Chi tiết'}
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
                <button
                  type="button"
                  className="tqs-btn secondary"
                  onClick={() => setAttempt((n) => n + 1)}
                >
                  Thử lại
                </button>
              )}
              <Link href="/academy" className="tqs-btn secondary">
                Về danh sách khóa
              </Link>
            </div>
          </div>
        ) : (
          <div className="tqs-detail">
            <div className="tqs-intro">
              <span className="tqs-pill">
                {course.type === 'combo' ? 'Lộ trình combo' : 'Khóa lẻ'}
              </span>{' '}
              <span className="tqs-pill">{deliveryModeLabel(course.deliveryMode)}</span>
              {course.category?.name && (
                <>
                  {' '}
                  <span className="tqs-pill">{course.category.name}</span>
                </>
              )}
              <h1>{publicCourseTitle(course.title)}</h1>
              {(course.instructor || students > 0 || reviewSummary.reviewCount > 0) && (
                <p className="tqs-muted" style={{ marginTop: 10 }}>
                  {[
                    course.instructor && `Giảng viên: ${course.instructor}`,
                    students > 0 && `${students} học viên đã tham gia`,
                    reviewSummary.reviewCount > 0 &&
                      reviewSummary.averageRating !== null &&
                      `★ ${reviewSummary.averageRating}/5 (${reviewSummary.reviewCount} đánh giá)`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
              <p className="tqs-desc">
                {course.description?.trim() || 'Nội dung giới thiệu đang được cập nhật.'}
              </p>
              {course.videoDemo && /^https?:\/\//.test(course.videoDemo) && (
                <div className="tqs-actions">
                  <a
                    className="tqs-btn secondary"
                    href={course.videoDemo}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    ▷ Xem video giới thiệu
                  </a>
                </div>
              )}
            </div>

            <aside className="tqs-buy">
              <CourseThumb course={course} />
              <CoursePrice course={course} />
              {message && (
                <p
                  role={message.error ? 'alert' : 'status'}
                  className={message.error ? 'tqs-error' : 'tqs-success'}
                >
                  {message.text}
                </p>
              )}
              {!isLoaded || isRoleLoading || myOrders.loading ? (
                <p className="tqs-muted" role="status">
                  Đang kiểm tra trạng thái…
                </p>
              ) : enrolled ? (
                <Link href="/dashboard/my-courses" className="tqs-btn green">
                  Vào lớp học
                </Link>
              ) : pending ? (
                <>
                  <button type="button" className="tqs-btn" disabled>
                    Đơn đang xử lý
                  </button>
                  <Link href={ROUTES.orders} className="tqs-btn secondary">
                    Xem đơn hàng
                  </Link>
                </>
              ) : !canOrder ? (
                <p className="tqs-muted">Chỉ tài khoản học viên mới đặt mua được khóa học.</p>
              ) : (
                <>
                  {user ? (
                    <button
                      type="button"
                      className="tqs-btn"
                      disabled={submitting}
                      onClick={() => void placeOrder()}
                    >
                      {submitting ? 'Đang tạo đơn…' : 'Đặt mua khóa học'}
                    </button>
                  ) : (
                    <Link
                      href={`/login?redirect=${encodeURIComponent(`/academy/${encodeURIComponent(id)}`)}`}
                      className="tqs-btn"
                    >
                      Đặt mua khóa học
                    </Link>
                  )}
                  <p className="tqs-muted">
                    {course.deliveryMode === 'SELF_PACED'
                      ? 'Hoàn tất thanh toán để kích hoạt khóa học ngay trong tài khoản của bạn.'
                      : 'Ca học chính thức sẽ do trung tâm sắp xếp và thông báo sau khi bạn hoàn tất đăng ký.'}
                  </p>
                  {cart.ids.includes(course.id) ? (
                    <Link href="/cart" className="tqs-btn secondary">
                      Đã có trong giỏ · Xem giỏ
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className="tqs-btn secondary"
                      onClick={() => cart.add(course.id)}
                    >
                      Thêm vào giỏ hàng
                    </button>
                  )}
                </>
              )}
            </aside>

            <div className="tqs-body">
              <section className="tqs-section">
                <h2>Chương trình học &amp; Học thử</h2>
                {chapters.length > 0 || ungroupedLessons.length > 0 ? (
                  <div className="space-y-4">
                    {chapters.map((ch) => (
                      <div
                        key={ch.id}
                        className="rounded-xl border border-outline-variant/60 p-4 space-y-2"
                      >
                        <h3 className="text-sm font-bold text-on-surface">
                          Chương {ch.orderNo}: {ch.title}
                        </h3>
                        {ch.description && <p className="tqs-muted text-xs">{ch.description}</p>}
                        {ch.lessons.length > 0 ? (
                          <ol className="tqs-lessons">
                            {ch.lessons.map((lesson) => (
                              <li
                                key={lesson.id}
                                className="flex flex-wrap items-center justify-between gap-2"
                              >
                                <span>
                                  Bài {lesson.orderNo}: {lesson.title}
                                  {lesson.durationMinutes ? ` (${lesson.durationMinutes} phút)` : ''}
                                </span>
                                {lesson.isPreview && !lesson.locked ? (
                                  <button
                                    type="button"
                                    className="tqs-btn secondary text-xs px-3 py-1"
                                    onClick={() => setPreviewLesson(lesson)}
                                  >
                                    ▷ Học thử miễn phí
                                  </button>
                                ) : (
                                  <span className="tqs-muted text-xs">
                                    {enrolled ? 'Đã mở khóa' : 'Dành cho học viên'}
                                  </span>
                                )}
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <p className="tqs-muted text-xs">Chưa có bài học trong chương này.</p>
                        )}
                      </div>
                    ))}
                    {ungroupedLessons.length > 0 && (
                      <ol className="tqs-lessons">
                        {ungroupedLessons.map((lesson) => (
                          <li
                            key={lesson.id}
                            className="flex flex-wrap items-center justify-between gap-2"
                          >
                            <span>
                              Bài {lesson.orderNo}: {lesson.title}
                            </span>
                            {lesson.isPreview && !lesson.locked ? (
                              <button
                                type="button"
                                className="tqs-btn secondary text-xs px-3 py-1"
                                onClick={() => setPreviewLesson(lesson)}
                              >
                                ▷ Học thử miễn phí
                              </button>
                            ) : (
                              <span className="tqs-muted text-xs">
                                {enrolled ? 'Đã mở khóa' : 'Dành cho học viên'}
                              </span>
                            )}
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                ) : course.curriculum?.length ? (
                  <ol className="tqs-lessons">
                    {course.curriculum.map((lesson, index) => (
                      <li key={index}>
                        <span>
                          Buổi {index + 1}: {lesson}
                        </span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="tqs-muted">Chương trình đang được cập nhật.</p>
                )}
              </section>

              <section className="tqs-section">
                <h2>Đánh giá của học viên</h2>
                {reviewSummary.reviewCount > 0 ? (
                  <div className="space-y-3">
                    <p className="text-sm font-bold text-on-surface">
                      ★ {reviewSummary.averageRating}/5 từ {reviewSummary.reviewCount} học viên
                    </p>
                    <ul className="space-y-3">
                      {reviews.map((rev) => (
                        <li
                          key={rev.id}
                          className="rounded-xl border border-outline-variant/60 p-3.5 space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <strong className="text-on-surface">{rev.authorName}</strong>
                            <span className="text-amber-600 dark:text-amber-400 font-bold">
                              {'★'.repeat(rev.rating)}
                              {'☆'.repeat(Math.max(0, 5 - rev.rating))}
                            </span>
                          </div>
                          {rev.comment && (
                            <p className="text-sm text-on-surface-variant whitespace-pre-wrap">
                              {rev.comment}
                            </p>
                          )}
                          <p className="text-[11px] tqs-muted">
                            {new Date(rev.createdAt).toLocaleDateString('vi-VN')}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="tqs-muted">Chưa có đánh giá nào cho khóa học này.</p>
                )}
              </section>

              {course.deliveryMode !== 'SELF_PACED' && (
                <section className="tqs-section">
                  <h2>Lịch học tham khảo</h2>
                  <p className="tqs-muted" style={{ marginBottom: 12 }}>
                    Ca học chính thức của từng học viên do trung tâm sắp xếp và thông báo sau khi đăng ký.
                  </p>
                  {course.schedules?.length ? (
                    <ul className="tqs-lessons">
                      {course.schedules.map((s) => (
                        <li key={s.id}>
                          <span>
                            <strong>{s.name}</strong>
                            <br />
                            <span className="tqs-muted">
                              {[s.days, s.time].filter(Boolean).join(' · ')}
                            </span>
                            {classTeacherName(s, course.instructor) && (
                              <>
                                <br />
                                <span className="tqs-muted">
                                  Giảng viên: {classTeacherName(s, course.instructor)}
                                </span>
                              </>
                            )}
                          </span>
                          <span className="tqs-muted">Trung tâm xếp lớp</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="tqs-muted">
                      Lịch khai giảng sẽ được trung tâm thông báo khi xếp lớp.
                    </p>
                  )}
                </section>
              )}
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
                <CourseCard
                  key={item.id}
                  course={item}
                  enrolled={purchasedCourseIds.has(item.id)}
                />
              ))}
            </div>
          </section>
        )}
      </main>
      {previewLesson && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Học thử: ${previewLesson.title}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setPreviewLesson(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-surface border border-outline-variant p-5 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  Bài học thử miễn phí
                </p>
                <h3 className="text-lg font-bold text-on-surface mt-0.5">{previewLesson.title}</h3>
              </div>
              <button
                type="button"
                className="rounded-lg border border-outline-variant px-2.5 py-1 text-xs font-bold text-on-surface"
                onClick={() => setPreviewLesson(null)}
              >
                Đóng
              </button>
            </div>
            {previewLesson.videoUrl &&
              (() => {
                const embed = previewEmbedUrl(previewLesson.videoUrl)
                if (embed) {
                  return (
                    <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
                      <iframe
                        src={embed}
                        title={previewLesson.title}
                        className="h-full w-full border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                  )
                }
                return (
                  <a
                    href={previewLesson.videoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tqs-btn secondary inline-block"
                  >
                    Mở video bài học thử ↗
                  </a>
                )
              })()}
            {previewLesson.summary && (
              <p className="text-sm text-on-surface-variant">{previewLesson.summary}</p>
            )}
            {previewLesson.content && (
              <div className="rounded-xl bg-surface-container/40 p-4 text-sm text-on-surface whitespace-pre-wrap">
                {previewLesson.content}
              </div>
            )}
          </div>
        </div>
      )}
      <Footer />
    </div>
  )
}
