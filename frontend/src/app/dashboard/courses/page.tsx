'use client'

import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useRole } from '@/context/RoleContext'
import { useCourses, type Course } from '@/hooks/useCourses'
import { classTeacherName, deliveryModeLabel } from '@/lib/courseDelivery'
import { canSelfEnroll, ROUTES } from '@/lib/constants'
import { useMyCourseOrders } from '@/lib/courseOrders'
import { formatVnd } from '@/components/store/CourseCard'

function CourseQuerySync({
  onCourseId,
  onSearchQuery,
}: {
  onCourseId: (courseId: string | null) => void
  onSearchQuery: (q: string) => void
}) {
  const searchParams = useSearchParams()
  const courseId = searchParams.get('courseId')
  const q = searchParams.get('q') || ''

  useEffect(() => {
    onCourseId(courseId)
  }, [courseId, onCourseId])

  useEffect(() => {
    onSearchQuery(q)
  }, [q, onSearchQuery])

  return null
}

function getYoutubeEmbedUrl(url: string) {
  if (!url) return null
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/
  const match = url.match(regExp)
  return match && match[2].length === 11
    ? `https://www.youtube.com/embed/${match[2]}?start=0&end=15&controls=0&rel=0&disablekb=1`
    : null
}

export default function CoursesStorePage() {
  const {
    courses,
    isLoaded,
    coursesLoading,
    coursesError,
    refreshCourses,
    purchasedCourseIds,
  } = useCourses({ status: 'active' })
  const router = useRouter()
  const { user } = useRole()
  const canEnroll = canSelfEnroll(user?.role)
  const { pendingCourseIds } = useMyCourseOrders(user)

  const [queryCourseId, setQueryCourseId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | 'combo' | 'single'>('all')
  const [highlightedCourseId, setHighlightedCourseId] = useState<string | null>(null)
  const handledQueryCourseRef = useRef<string | null>(null)

  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null)
  const [confirmCourse, setConfirmCourse] = useState<Course | null>(null)
  const [orderNote, setOrderNote] = useState('')
  const [orderError, setOrderError] = useState('')
  const [demoState, setDemoState] = useState<'idle' | 'playing' | 'finished'>('idle')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const activeCourses = useMemo(
    () => courses.filter((c) => c.status === 'active'),
    [courses]
  )

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const visibleCourses = useMemo(() => {
    return activeCourses.filter((c) => {
      if (typeFilter !== 'all' && c.type !== typeFilter) return false
      if (!normalizedQuery) return true
      return [c.title, c.instructor, c.description, c.tag]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(normalizedQuery))
    })
  }, [activeCourses, normalizedQuery, typeFilter])

  useEffect(() => {
    if (coursesLoading || !isLoaded || !queryCourseId || activeCourses.length === 0) return
    if (handledQueryCourseRef.current === queryCourseId) return
    const target = activeCourses.find((c) => c.id === queryCourseId)
    if (!target) return
    handledQueryCourseRef.current = queryCourseId
    setHighlightedCourseId(target.id)
    setSelectedCourse(target)
    setDemoState('idle')
    requestAnimationFrame(() => {
      document.getElementById(`course-card-${target.id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      })
    })
  }, [coursesLoading, isLoaded, queryCourseId, activeCourses])

  const isCatalogLoading = coursesLoading || !isLoaded

  const handlePlayDemo = () => {
    if (demoState === 'finished') return
    setDemoState('playing')
    setTimeout(() => setDemoState('finished'), 15000)
  }

  const handleOpenDetail = (course: Course) => {
    setSelectedCourse(course)
    setDemoState('idle')
  }

  const handleOpenOrder = (e: React.MouseEvent, course: Course) => {
    e.stopPropagation()
    if (purchasedCourseIds.has(course.id)) {
      router.push(ROUTES.my_courses)
      return
    }
    if (pendingCourseIds.has(course.id)) {
      router.push(ROUTES.orders)
      return
    }
    if (!canEnroll) return
    setOrderError('')
    setOrderNote('')
    setConfirmCourse(course)
  }

  const executeCheckout = async () => {
    if (!canEnroll || isSubmitting || !confirmCourse) return
    const token = localStorage.getItem('tq_token')
    if (!token) {
      router.push('/login?redirect=/dashboard/courses')
      return
    }
    setIsSubmitting(true)
    setOrderError('')
    try {
      const idempotencyKey = `dash-course-${confirmCourse.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          // Ca học do trung tâm sắp xếp — không gửi lựa chọn ca từ học viên
          items: [{ courseId: confirmCourse.id, scheduleId: null }],
          note: orderNote.trim() || undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok && !data?.order) {
        setOrderError(data?.error || 'Không thể tạo đơn đặt mua. Vui lòng thử lại.')
        return
      }
      const order = data.order
      setConfirmCourse(null)
      setSelectedCourse(null)
      if (order?.checkoutUrl) {
        window.location.href = order.checkoutUrl
        return
      }
      router.push(`/checkout/result?orderId=${encodeURIComponent(order.id)}`)
    } catch {
      setOrderError('Lỗi kết nối máy chủ. Vui lòng thử lại.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <Suspense fallback={null}>
        <CourseQuerySync onCourseId={setQueryCourseId} onSearchQuery={setSearchQuery} />
      </Suspense>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="academy-page-title text-on-surface">
            {canEnroll ? 'Khám phá & Đặt mua khóa học' : 'Danh mục khóa học'}
          </h1>
          <p className="text-[13px] text-on-surface-variant mt-1">
            {canEnroll
              ? 'Chọn khóa học phù hợp để bắt đầu học tập. Ca học chính thức do trung tâm sắp xếp.'
              : 'Chỉ tài khoản học viên mới đặt mua được khóa học.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => router.push(ROUTES.my_courses)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-outline-variant bg-surface px-3.5 text-xs font-semibold text-on-surface hover:border-primary hover:text-primary transition-colors"
          >
            <span className="material-symbols-outlined text-[17px] text-primary">local_library</span>
            Khóa học của tôi
          </button>
          <button
            type="button"
            onClick={() => router.push(ROUTES.schedule)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-outline-variant bg-surface px-3.5 text-xs font-semibold text-on-surface hover:border-primary hover:text-primary transition-colors"
          >
            <span className="material-symbols-outlined text-[17px] text-primary">calendar_month</span>
            Lịch học
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="tq-card p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', `Tất cả (${activeCourses.length})`],
              ['combo', 'Lộ trình Combo'],
              ['single', 'Khóa lẻ'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTypeFilter(key)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                typeFilter === key
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[17px] text-on-surface-variant">
            search
          </span>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm khóa học, giảng viên..."
            className="h-9 w-full rounded-xl border border-outline-variant bg-background pl-9 pr-3 text-xs text-on-surface placeholder:text-on-surface-variant/75 focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      {/* Catalog Grid */}
      {isCatalogLoading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5" aria-busy="true">
          {[1, 2, 3].map((i) => (
            <div key={i} className="tq-card overflow-hidden animate-pulse">
              <div className="aspect-video bg-surface-container" />
              <div className="p-4 space-y-3">
                <div className="h-4 w-3/4 rounded bg-surface-container" />
                <div className="h-3 w-1/2 rounded bg-surface-container" />
                <div className="h-9 w-full rounded-xl bg-surface-container" />
              </div>
            </div>
          ))}
        </div>
      ) : coursesError && activeCourses.length === 0 ? (
        <div className="tq-card p-10 text-center space-y-3">
          <span className="material-symbols-outlined text-4xl text-rose-500">cloud_off</span>
          <h2 className="text-base font-bold text-on-surface">Không thể tải danh sách khóa học</h2>
          <p className="text-xs text-on-surface-variant">
            Kết nối tới máy chủ tạm thời bị gián đoạn. Vui lòng thử tải lại.
          </p>
          <button
            type="button"
            onClick={() => refreshCourses(true)}
            className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
          >
            <span className="material-symbols-outlined text-[17px]">refresh</span>
            Thử lại
          </button>
        </div>
      ) : visibleCourses.length === 0 ? (
        <div className="tq-card p-10 text-center space-y-2">
          <span className="material-symbols-outlined text-4xl text-on-surface-variant">
            school
          </span>
          <h2 className="text-base font-bold text-on-surface">Không tìm thấy khóa học phù hợp</h2>
          <p className="text-xs text-on-surface-variant">
            Thử đổi bộ lọc hoặc xóa từ khóa để xem toàn bộ danh sách khóa học đang mở.
          </p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {visibleCourses.map((course) => {
            const isEnrolled = purchasedCourseIds.has(course.id)
            const isPending = pendingCourseIds.has(course.id)
            const isHighlighted = highlightedCourseId === course.id
            const price = Number(course.salePrice ?? course.originalPrice ?? 0)
            const hasDiscount =
              Number(course.originalPrice) > price && Number(course.originalPrice) > 0

            return (
              <article
                key={course.id}
                id={`course-card-${course.id}`}
                onClick={() => handleOpenDetail(course)}
                className={`tq-card overflow-hidden flex flex-col cursor-pointer transition-all hover:border-primary/45 ${
                  isHighlighted ? 'ring-2 ring-primary' : ''
                }`}
              >
                <div className="relative aspect-video bg-surface-container overflow-hidden">
                  {course.thumbnail ? (
                    <img
                      src={course.thumbnail}
                      alt={course.title}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-primary-container text-primary font-bold">
                      TQ Academy
                    </div>
                  )}
                  <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                    <span className="rounded-md bg-surface/95 px-2 py-0.5 text-[11px] font-semibold text-on-surface shadow-xs">
                      {course.type === 'combo' ? 'Lộ trình Combo' : 'Khóa lẻ'}
                    </span>
                    <span className="rounded-md bg-[#086fb5]/95 px-2 py-0.5 text-[11px] font-semibold !text-white shadow-xs">
                      {deliveryModeLabel(course.deliveryMode)}
                    </span>
                  </div>
                  {isEnrolled && (
                    <span className="absolute top-3 right-3 rounded-md bg-emerald-600 px-2 py-0.5 text-[11px] font-bold !text-white shadow-xs">
                      Đã sở hữu
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-4 gap-3">
                  <div>
                    <h2 className="text-[15px] font-bold text-on-surface line-clamp-2 leading-snug">
                      {course.title}
                    </h2>
                    <p className="mt-1 text-xs text-on-surface-variant">
                      Giảng viên: {course.instructor || 'TQ Academy'} ·{' '}
                      {course.curriculum?.length || course.lessons || 0} buổi học
                    </p>
                  </div>

                  {course.description && (
                    <p className="text-xs text-on-surface-variant line-clamp-2 leading-relaxed">
                      {course.description}
                    </p>
                  )}

                  <div className="mt-auto pt-3 border-t border-outline-variant/75 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-base font-bold tabular-nums text-[#086fb5] dark:text-[#7dc1ff]">
                        {formatVnd(price)}
                      </p>
                      {hasDiscount && (
                        <p className="text-[11px] tabular-nums text-on-surface-variant line-through">
                          {formatVnd(Number(course.originalPrice))}
                        </p>
                      )}
                    </div>

                    {isEnrolled ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          router.push(ROUTES.my_courses)
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600/15 px-3.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600/25 transition-colors"
                      >
                        Vào học
                      </button>
                    ) : canEnroll ? (
                      <button
                        type="button"
                        onClick={(e) => handleOpenOrder(e, course)}
                        className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
                      >
                        {isPending ? 'Xem đơn' : 'Đặt mua'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleOpenDetail(course)
                        }}
                        className="inline-flex h-9 items-center rounded-xl border border-outline-variant px-3 text-xs font-semibold text-on-surface hover:border-primary hover:text-primary"
                      >
                        Chi tiết
                      </button>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Course Detail Modal */}
      {selectedCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-xs">
          <div className="w-full max-w-4xl max-h-[90vh] bg-surface border border-outline-variant rounded-2xl shadow-2xl overflow-hidden flex flex-col">
            <div className="flex items-center justify-between gap-3 border-b border-outline-variant/80 px-5 py-3.5">
              <div className="min-w-0">
                <span className="inline-flex rounded-md bg-primary-container px-2 py-0.5 text-[11px] font-semibold text-on-primary-container">
                  {deliveryModeLabel(selectedCourse.deliveryMode)}
                </span>
                <h2 className="mt-1 truncate text-base font-bold text-on-surface">
                  {selectedCourse.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedCourse(null)
                  setDemoState('idle')
                }}
                aria-label="Đóng chi tiết khóa học"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-outline-variant/80">
              {/* Left */}
              <div className="p-5 space-y-4">
                {selectedCourse.videoDemo ? (
                  <div className="relative aspect-video rounded-xl overflow-hidden bg-black border border-outline-variant/60">
                    {demoState === 'idle' && (
                      <button
                        type="button"
                        onClick={handlePlayDemo}
                        className="absolute inset-0 flex flex-col items-center justify-center bg-black/45 hover:bg-black/30 transition-colors"
                      >
                        <img
                          src={selectedCourse.thumbnail}
                          alt=""
                          className="absolute inset-0 h-full w-full object-cover opacity-50"
                        />
                        <span className="relative z-10 flex h-12 w-12 items-center justify-center rounded-full bg-[#086fb5] !text-white shadow-lg">
                          <span className="material-symbols-outlined text-3xl">play_arrow</span>
                        </span>
                        <span className="relative z-10 mt-2 text-xs font-bold !text-white">
                          XEM DEMO (15 GIÂY)
                        </span>
                      </button>
                    )}
                    {demoState === 'playing' &&
                      (() => {
                        const ytUrl = getYoutubeEmbedUrl(selectedCourse.videoDemo)
                        if (ytUrl) {
                          return (
                            <iframe
                              src={`${ytUrl}&autoplay=1`}
                              className="h-full w-full border-0"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            />
                          )
                        }
                        return (
                          <video autoPlay controls={false} className="h-full w-full object-cover">
                            <source src={selectedCourse.videoDemo} type="video/mp4" />
                          </video>
                        )
                      })()}
                    {demoState === 'finished' && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 p-5 text-center">
                        <p className="text-sm font-bold !text-white">Đã hết thời gian xem thử</p>
                        <p className="mt-1 text-xs text-slate-300">
                          Đăng ký khóa học để xem toàn bộ bài giảng và tham gia lớp học.
                        </p>
                      </div>
                    )}
                  </div>
                ) : selectedCourse.thumbnail ? (
                  <img
                    src={selectedCourse.thumbnail}
                    alt={selectedCourse.title}
                    className="aspect-video w-full rounded-xl object-cover border border-outline-variant/60"
                  />
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-outline-variant/80 bg-background/70 p-3.5">
                  <div>
                    <p className="text-[11px] font-semibold text-on-surface-variant">Học phí</p>
                    <p className="text-lg font-bold tabular-nums text-[#086fb5] dark:text-[#7dc1ff]">
                      {formatVnd(Number(selectedCourse.salePrice ?? selectedCourse.originalPrice ?? 0))}
                    </p>
                  </div>
                  <div className="text-right text-xs text-on-surface-variant">
                    <p className="font-semibold text-on-surface">
                      {selectedCourse.instructor || 'Giảng viên TQ Academy'}
                    </p>
                    <p>{selectedCourse.curriculum?.length || selectedCourse.lessons || 0} buổi học</p>
                  </div>
                </div>

                {selectedCourse.description && (
                  <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed whitespace-pre-line">
                    {selectedCourse.description}
                  </p>
                )}

                {(canEnroll || purchasedCourseIds.has(selectedCourse.id)) && (
                  <div className="pt-1">
                    {purchasedCourseIds.has(selectedCourse.id) ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCourse(null)
                          router.push(ROUTES.my_courses)
                        }}
                        className="btn-primary w-full h-10 rounded-xl text-xs font-semibold"
                      >
                        Đã sở hữu · Vào lớp học
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => handleOpenOrder(e, selectedCourse)}
                        className="btn-primary w-full h-10 rounded-xl text-xs font-semibold"
                      >
                        {pendingCourseIds.has(selectedCourse.id)
                          ? 'Xem đơn hàng'
                          : 'Đặt mua khóa học'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Right */}
              <div className="p-5 space-y-5 bg-background/40">
                {selectedCourse.deliveryMode !== 'SELF_PACED' && (
                  <div>
                    <h3 className="text-sm font-bold text-on-surface">
                      Khung giờ tham khảo (trung tâm xếp lớp)
                    </h3>
                    <p className="mt-0.5 text-xs text-on-surface-variant">
                      Ca học chính thức của học viên sẽ do trung tâm sắp xếp và thông báo sau khi đăng ký.
                    </p>
                    {selectedCourse.schedules && selectedCourse.schedules.length > 0 ? (
                      <div className="mt-2.5 space-y-2">
                        {selectedCourse.schedules.map((sched) => (
                          <div
                            key={sched.id}
                            className="rounded-xl border border-outline-variant/80 bg-surface p-3 text-xs"
                          >
                            <p className="font-semibold text-on-surface">{sched.name}</p>
                            <p className="mt-0.5 text-on-surface-variant">
                              {[sched.days, sched.time].filter(Boolean).join(' · ')}
                            </p>
                            <p className="mt-0.5 text-on-surface-variant">
                              Giảng viên:{' '}
                              {classTeacherName(sched, selectedCourse.instructor) || 'TQ Academy'}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-on-surface-variant">
                        Lịch học sẽ được trung tâm thông báo khi xếp lớp.
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <h3 className="text-sm font-bold text-on-surface">Giáo trình / Lộ trình</h3>
                  {selectedCourse.curriculum?.length ? (
                    <ol className="mt-2.5 space-y-2">
                      {selectedCourse.curriculum.map((lesson, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 rounded-xl border border-outline-variant/70 bg-surface px-3 py-2.5 text-xs"
                        >
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-primary-container font-bold text-[11px] text-on-primary-container">
                            {idx + 1}
                          </span>
                          <span className="text-on-surface leading-snug">{lesson}</span>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="mt-2 text-xs text-on-surface-variant">
                      Giáo trình đang được cập nhật.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Clean Order Confirmation Modal (NO shift self-selection) */}
      {canEnroll && confirmCourse && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-xs"
          onClick={() => !isSubmitting && setConfirmCourse(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-outline-variant bg-surface p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-on-surface">Xác nhận đặt mua khóa học</h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Tạo đơn thanh toán và kích hoạt quyền học.
                </p>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setConfirmCourse(null)}
                className="text-on-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="rounded-xl border border-outline-variant/80 bg-background/70 p-3.5 space-y-1.5">
              <p className="text-sm font-bold text-on-surface">{confirmCourse.title}</p>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant">
                <span>{deliveryModeLabel(confirmCourse.deliveryMode)}</span>
                <strong className="text-sm font-bold tabular-nums text-[#086fb5] dark:text-[#7dc1ff]">
                  {formatVnd(Number(confirmCourse.salePrice ?? confirmCourse.originalPrice ?? 0))}
                </strong>
              </div>
            </div>

            {confirmCourse.deliveryMode !== 'SELF_PACED' && (
              <div className="flex items-start gap-2.5 rounded-xl border border-primary/20 bg-primary-container/50 p-3 text-xs text-on-surface-variant leading-relaxed">
                <span className="material-symbols-outlined text-[18px] text-primary shrink-0 mt-0.5">
                  info
                </span>
                <span>
                  Các ca học và lớp học phần sẽ do <strong>trung tâm sắp xếp</strong> và thông báo tới bạn sau khi hoàn tất đăng ký.
                </span>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="course-order-note" className="text-xs font-semibold text-on-surface-variant">
                Ghi chú cho trung tâm (không bắt buộc)
              </label>
              <textarea
                id="course-order-note"
                rows={2}
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                disabled={isSubmitting}
                placeholder="Ví dụ: Mục tiêu học tập hoặc thông tin cần hỗ trợ..."
                className="w-full rounded-xl border border-outline-variant bg-background px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary resize-none"
              />
            </div>

            {orderError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                {orderError}
              </div>
            )}

            <div className="flex justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setConfirmCourse(null)}
                className="rounded-xl border border-outline-variant px-4 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void executeCheckout()}
                className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
              >
                {isSubmitting ? 'Đang tạo đơn…' : 'Tiếp tục thanh toán'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
