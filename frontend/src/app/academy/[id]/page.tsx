'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import SurfaceLink from '@/components/SurfaceLink'
import CourseCard, { CoursePrice, CourseThumb } from '@/components/store/CourseCard'
import CourseStarRating from '@/components/store/CourseStarRating'
import { getCourseDisplayRating } from '@/lib/courseRating'
import { useCourses, type Course } from '@/hooks/useCourses'
import { useRole } from '@/context/RoleContext'
import { useCart } from '@/lib/cart'
import { canSelfEnroll } from '@/lib/constants'
import { createCourseOrder, MY_ORDERS_HREF, openSchedules, ORDER_SENT_MESSAGE, PLACEMENT_MESSAGE, SELF_PACED_MESSAGE, useMyCourseOrders } from '@/lib/courseOrders'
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
  const { id: rawId } = useParams<{ id: string }>()
  const id = decodeURIComponent(rawId)
  const [attempt, setAttempt] = useState(0)
  const [detail, setDetail] = useState<Detail | null>(null)
  const [chapters, setChapters] = useState<StructuredChapter[]>([])
  const [ungroupedLessons, setUngroupedLessons] = useState<PreviewLesson[]>([])
  const [previewLesson, setPreviewLesson] = useState<PreviewLesson | null>(null)
  const [reviews, setReviews] = useState<CourseReviewItem[]>([])
  const [reviewSummary, setReviewSummary] = useState<{ averageRating: number | null; reviewCount: number }>({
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
    setChapters([])
    setUngroupedLessons([])
    setPreviewLesson(null)
    Promise.all([
      fetch(`/api/courses/${encodeURIComponent(course.id)}/curriculum`, { headers, signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch(`/api/courses/${encodeURIComponent(course.id)}/reviews`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]).then(([currData, revData]) => {
      if (controller.signal.aborted) return
      if (currData) {
        setChapters(Array.isArray(currData.chapters) ? currData.chapters : [])
        setUngroupedLessons(Array.isArray(currData.ungroupedLessons) ? currData.ungroupedLessons : [])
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
  const [notice, setNotice] = useState<{ courseId: string; error: boolean; text: string; code?: string } | null>(null)
  const message = notice?.courseId === id ? notice : null
  const enrolled = purchasedCourseIds.has(id) || message?.code === 'ALREADY_ENROLLED'
  const pending = myOrders.pendingCourseIds.has(id) || message?.code === 'ORDER_PENDING'
  const selfPaced = course?.deliveryMode === 'SELF_PACED'
  const hasOpenClass = course ? openSchedules(course).length > 0 : false
  // Chỉ quảng bá học thử khi có ít nhất một bài mẫu mở được.
  const hasPreview = [...chapters.flatMap((ch) => ch.lessons), ...ungroupedLessons].some((l) => l.isPreview && !l.locked)
  const canOrder = !user || canSelfEnroll(user.role)

  const placeOrder = async () => {
    setSubmitting(true)
    setNotice(null)
    const result = await createCourseOrder({ courseId: id })
    if (result.ok) {
      setNotice({ courseId: id, error: false, text: ORDER_SENT_MESSAGE, code: 'ORDER_PENDING' })
      cart.remove(id)
    } else {
      setNotice({ courseId: id, error: true, text: result.error, code: result.code })
      if (result.code === 'CLASS_FULL') {
        setAttempt((n) => n + 1)
      }
    }
    await myOrders.reload()
    setSubmitting(false)
  }
  const students = course?.realStudentCount ?? 0
  const displayRating = course
    ? getCourseDisplayRating({
        id: course.id,
        title: course.title,
        rating: reviewSummary.averageRating ?? course.rating,
        reviewCount: reviewSummary.reviewCount,
        type: course.type,
      })
    : null

  return (
    <div className="min-h-screen flex flex-col bg-white tq-sf-scope">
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
              {course.category?.name && (
                <>
                  {' '}
                  <span className="tqs-pill">{course.category.name}</span>
                </>
              )}
              <h1>{publicCourseTitle(course.title)}</h1>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 18px', marginTop: 12 }}>
                {displayRating && (
                  <CourseStarRating
                    score={displayRating.score}
                    reviewCount={displayRating.reviewCount}
                    size="lg"
                  />
                )}
                {(course.instructor || students > 0) && (
                  <span className="tqs-muted">
                    {[
                      course.instructor && `Giảng viên: ${course.instructor}`,
                      students > 0 && `${students} học viên đã ghi danh`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                )}
              </div>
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
              {!selfPaced && !hasOpenClass && (
                <p className="tqs-muted">
                  Chưa có lịch khai giảng · <Link href="/contact" className="tqs-link">Liên hệ</Link>
                </p>
              )}
              {message && (
                <p role={message.error ? 'alert' : 'status'} className={message.error ? 'tqs-error' : 'tqs-success'}>{message.text}</p>
              )}
              {!isLoaded || isRoleLoading || myOrders.loading ? (
                <p className="tqs-muted" role="status">Đang kiểm tra ghi danh…</p>
              ) : enrolled ? (
                <SurfaceLink surface="lms" href="/dashboard/my-courses" className="tqs-btn green">Vào lớp học</SurfaceLink>
              ) : pending ? (
                <>
                  <button type="button" className="tqs-btn" disabled>Đang chờ duyệt</button>
                  <SurfaceLink surface="lms" href={MY_ORDERS_HREF} className="tqs-btn secondary">Xem đơn đặt mua</SurfaceLink>
                </>
              ) : !canOrder ? (
                <p className="tqs-muted">Chỉ tài khoản học viên mới đặt mua được khóa học.</p>
              ) : (
                <>
                  {user ? (
                    <button type="button" className="tqs-btn" disabled={submitting} onClick={placeOrder}>
                      {submitting ? 'Đang gửi đơn…' : 'Đặt mua khóa học'}
                    </button>
                  ) : (
                    <Link href={`/login?redirect=${encodeURIComponent(`/academy/${encodeURIComponent(id)}`)}`} className="tqs-btn">
                      Đặt mua khóa học
                    </Link>
                  )}
                  <p className="tqs-muted">{selfPaced ? SELF_PACED_MESSAGE : PLACEMENT_MESSAGE}</p>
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
                <h2>{hasPreview ? <>Chương trình học &amp; Học thử</> : 'Chương trình học'}</h2>
                {chapters.length > 0 || ungroupedLessons.length > 0 ? (
                  <div className="space-y-4">
                    {chapters.map((ch) => (
                      <div key={ch.id} className="rounded-xl border border-outline-variant/60 p-4 space-y-2">
                        <h3 className="text-sm font-bold text-on-surface">
                          Chương {ch.orderNo}: {ch.title}
                        </h3>
                        {ch.description && <p className="tqs-muted text-xs">{ch.description}</p>}
                        {ch.lessons.length > 0 ? (
                          <ol className="tqs-lessons">
                            {ch.lessons.map((lesson) => (
                              <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-2">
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
                          <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-2">
                            <span>Bài {lesson.orderNo}: {lesson.title}</span>
                            {lesson.isPreview && !lesson.locked ? (
                              <button
                                type="button"
                                className="tqs-btn secondary text-xs px-3 py-1"
                                onClick={() => setPreviewLesson(lesson)}
                              >
                                ▷ Học thử miễn phí
                              </button>
                            ) : (
                              <span className="tqs-muted text-xs">{enrolled ? 'Đã mở khóa' : 'Dành cho học viên'}</span>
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
                          {/^\s*(buổi|bài|module|chương)\s+\d+/i.test(lesson)
                            ? lesson
                            : `Buổi ${index + 1}: ${lesson}`}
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
                      ★ {reviewSummary.averageRating}/5 từ {reviewSummary.reviewCount} học viên đã ghi danh
                    </p>
                    <ul className="space-y-3">
                      {reviews.map((rev) => (
                        <li key={rev.id} className="rounded-xl border border-outline-variant/60 p-3.5 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <strong className="text-on-surface">{rev.authorName}</strong>
                            <span className="text-amber-600 dark:text-amber-400 font-bold">
                              {'★'.repeat(rev.rating)}{'☆'.repeat(Math.max(0, 5 - rev.rating))}
                            </span>
                          </div>
                          {rev.comment && <p className="text-sm text-on-surface-variant whitespace-pre-wrap">{rev.comment}</p>}
                          <p className="text-[11px] tqs-muted">{new Date(rev.createdAt).toLocaleDateString('vi-VN')}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="tqs-muted">Chưa có đánh giá nào cho khóa học này.</p>
                )}
              </section>

              {!selfPaced && (
              <section className="tqs-section">
                <h2>Lịch tham khảo</h2>
                <p className="tqs-muted">Lịch chỉ để tham khảo, không phải lựa chọn lớp. Lịch chính thức được gửi sau khi trung tâm xếp lớp.</p>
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
                  <p className="tqs-muted">Chưa có lịch khai giảng. <Link href="/contact" className="tqs-link">Liên hệ học vụ</Link></p>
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
            <div
              className={
                related.length === 1
                  ? 'tq-sf-course-grid is-solo'
                  : related.length === 2
                  ? 'tq-sf-course-grid is-duo'
                  : 'tq-sf-course-grid'
              }
            >
              {related.map((item) => (
                <CourseCard key={item.id} course={item} enrolled={purchasedCourseIds.has(item.id)} />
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
                <p className="text-xs font-bold uppercase tracking-wider text-primary">Bài học thử miễn phí</p>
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
            {previewLesson.videoUrl && (() => {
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
            {previewLesson.summary && <p className="text-sm text-on-surface-variant">{previewLesson.summary}</p>}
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
