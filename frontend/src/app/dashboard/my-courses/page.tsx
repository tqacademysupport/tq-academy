'use client'

import React, { useMemo, useState } from 'react'
import Link from 'next/link'
import Swal from 'sweetalert2'
import withReactContent from 'sweetalert2-react-content'
import { useCourses } from '@/hooks/useCourses'
import { useRole } from '@/context/RoleContext'
import { ROUTES } from '@/lib/constants'

const MySwal = withReactContent(Swal)

function getFullEmbedUrl(url?: string | null): string | null {
  if (!url) return null
  const ytMatch = url.match(/^.*(youtu\.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/)
  if (ytMatch && ytMatch[2]?.length === 11) {
    return `https://www.youtube.com/embed/${ytMatch[2]}?rel=0`
  }
  const driveMatch = url.match(/drive\.google\.com\/file\/d\/([^/]+)/)
  if (driveMatch && driveMatch[1]) {
    return `https://drive.google.com/file/d/${driveMatch[1]}/preview`
  }
  return null
}

type StatusTab = 'ALL' | 'LEARNING' | 'COMPLETED'

export default function MyCoursesPage() {
  const { courses, purchasedCourseIds, enrollments, isLoaded, updateEnrollmentProgress } =
    useCourses()
  const { settings } = useRole()

  const [statusTab, setStatusTab] = useState<StatusTab>('ALL')
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null)

  const myCourses = useMemo(() => {
    return courses
      .filter((c) => purchasedCourseIds.has(c.id))
      .map((course) => {
        const enrollment = enrollments.find((e) => e.courseId === course.id)
        const completedIndexes = enrollment?.completedCurriculumIndexes || []
        const totalLessons = course.curriculum?.length || 0
        const completedCount = completedIndexes.length
        const percent =
          totalLessons > 0 ? Math.min(100, Math.round((completedCount / totalLessons) * 100)) : 0
        const isCompleted = totalLessons > 0 && completedCount >= totalLessons

        const assignedIds = new Set<string>([
          ...(enrollment?.registeredSchedules || [])
            .map((s: any) => (typeof s === 'string' ? s : s?.id))
            .filter(Boolean),
          ...(enrollment?.registeredScheduleId ? [enrollment.registeredScheduleId] : []),
        ])
        const assignedSchedules = (course.schedules || []).filter((s) => assignedIds.has(s.id))

        return {
          course,
          enrollment,
          completedIndexes,
          totalLessons,
          completedCount,
          percent,
          isCompleted,
          assignedSchedules,
        }
      })
  }, [courses, purchasedCourseIds, enrollments])

  const counts = useMemo(() => {
    const completed = myCourses.filter((c) => c.isCompleted).length
    return {
      all: myCourses.length,
      learning: myCourses.length - completed,
      completed,
    }
  }, [myCourses])

  const visibleCourses = useMemo(() => {
    if (statusTab === 'COMPLETED') return myCourses.filter((c) => c.isCompleted)
    if (statusTab === 'LEARNING') return myCourses.filter((c) => !c.isCompleted)
    return myCourses
  }, [myCourses, statusTab])

  const activeItem = useMemo(
    () => myCourses.find((item) => item.course.id === activeCourseId) || null,
    [myCourses, activeCourseId]
  )

  const handleToggleLesson = async (courseId: string, idx: number) => {
    const enrollment = enrollments.find((e) => e.courseId === courseId)
    if (!enrollment) return
    const current = enrollment.completedCurriculumIndexes || []
    const next = current.includes(idx) ? current.filter((i) => i !== idx) : [...current, idx]
    await updateEnrollmentProgress(courseId, enrollment.userId, next)
  }

  const handleOpenZalo = () => {
    if (settings?.contact_zalo) {
      window.open(settings.contact_zalo, '_blank', 'noopener,noreferrer')
    } else {
      MySwal.fire({
        icon: 'info',
        title: 'Chưa có kênh Zalo',
        text: 'Trung tâm chưa cấu hình liên kết Zalo hỗ trợ. Bạn có thể gửi câu hỏi tại mục Liên hệ.',
      })
    }
  }

  if (!isLoaded) {
    return (
      <div
        role="status"
        className="flex flex-col items-center justify-center rounded-2xl border border-outline-variant bg-surface py-16 text-on-surface-variant"
      >
        <span className="material-symbols-outlined animate-spin text-3xl text-primary mb-2">
          progress_activity
        </span>
        <p className="text-sm">Đang tải khóa học của bạn…</p>
      </div>
    )
  }

  // Focused Classroom View when a course is selected
  if (activeItem) {
    const {
      course,
      completedIndexes,
      totalLessons,
      completedCount,
      percent,
      assignedSchedules,
    } = activeItem
    const embedUrl = getFullEmbedUrl(course.videoDemo)

    return (
      <div className="space-y-6">
        {/* Top Classroom Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => setActiveCourseId(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline mb-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">arrow_back</span>
              Quay lại danh sách khóa học
            </button>
            <h1 className="academy-page-title text-on-surface truncate">{course.title}</h1>
            <p className="mt-1 text-sm text-on-surface-variant">
              Giảng viên: <strong className="text-on-surface">{course.instructor || 'TQ Academy'}</strong>
              {totalLessons > 0 && ` · Hoàn thành ${completedCount}/${totalLessons} buổi (${percent}%)`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href={`${ROUTES.recordings}?courseId=${encodeURIComponent(course.id)}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-outline-variant bg-surface px-3.5 text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors"
            >
              <span className="material-symbols-outlined text-[16px] text-[#086fb5]">
                video_library
              </span>
              Video buổi học
            </Link>
            <Link
              href={ROUTES.dashboard_documents}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-outline-variant bg-surface px-3.5 text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors"
            >
              <span className="material-symbols-outlined text-[16px] text-[#ec6a31]">
                folder_copy
              </span>
              Tài liệu lớp
            </Link>
          </div>
        </div>

        {/* Classroom 2-Column Workspace */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
          {/* Left: Video + Curriculum */}
          <div className="space-y-6 min-w-0">
            <div className="overflow-hidden rounded-2xl border border-outline-variant bg-surface">
              <div className="relative aspect-video w-full bg-slate-950">
                {embedUrl ? (
                  <iframe
                    src={embedUrl}
                    title={course.title}
                    className="h-full w-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : course.videoDemo && /^https?:\/\//.test(course.videoDemo) ? (
                  <video controls className="h-full w-full object-contain bg-black">
                    <source src={course.videoDemo} />
                  </video>
                ) : (
                  <img
                    src={course.thumbnail}
                    alt={course.title}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>

              <div className="p-5">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold mb-2">
                  <span className="text-on-surface">Tiến độ hoàn thành</span>
                  <span className="text-primary tabular-nums">{percent}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-surface-container-high">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${percent}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Curriculum Checklist */}
            <section className="rounded-2xl border border-outline-variant bg-surface p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="text-[15px] font-semibold text-on-surface">
                  Nội dung chương trình học
                </h2>
                <span className="text-xs font-medium text-on-surface-variant tabular-nums">
                  {completedCount}/{totalLessons} buổi
                </span>
              </div>

              {totalLessons === 0 ? (
                <p className="text-sm text-on-surface-variant">
                  Danh sách buổi học đang được giảng viên cập nhật.
                </p>
              ) : (
                <div className="divide-y divide-outline-variant/70">
                  {course.curriculum.map((lesson, idx) => {
                    const done = completedIndexes.includes(idx)
                    const cleanTitle = String(lesson).replace(/^\s*buổi\s*\d+\s*[:.\-–]\s*/i, '')
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleToggleLesson(course.id, idx)}
                        className="flex w-full items-start gap-3 py-3 text-left transition-colors hover:bg-surface-container/40 px-2 -mx-2 rounded-lg"
                      >
                        <span
                          className={`material-symbols-outlined text-[20px] shrink-0 mt-0.5 ${
                            done ? 'text-emerald-600' : 'text-outline'
                          }`}
                          style={done ? { fontVariationSettings: "'FILL' 1" } : undefined}
                        >
                          {done ? 'check_circle' : 'radio_button_unchecked'}
                        </span>
                        <div className="min-w-0 flex-1">
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
                            Buổi {idx + 1}
                          </span>
                          <p
                            className={`text-sm leading-snug ${
                              done
                                ? 'text-on-surface-variant line-through'
                                : 'font-medium text-on-surface'
                            }`}
                          >
                            {cleanTitle}
                          </p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Right: Live Class Schedules & Support */}
          <aside className="space-y-5 min-w-0">
            <section className="rounded-2xl border border-outline-variant bg-surface p-5">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="text-[15px] font-semibold text-on-surface">
                  Lớp &amp; Lịch học của bạn
                </h2>
                <Link
                  href={ROUTES.schedule}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Thời khóa biểu
                </Link>
              </div>

              {assignedSchedules.length === 0 ? (
                <div className="rounded-xl border border-dashed border-outline-variant bg-background/60 p-4 text-center space-y-1.5">
                  <span className="material-symbols-outlined text-3xl text-on-surface-variant/60">
                    event_upcoming
                  </span>
                  <p className="text-xs font-semibold text-on-surface">
                    Trung tâm đang xếp ca học cho bạn
                  </p>
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    Ngay khi có lớp chính thức, lịch học và phòng Meet sẽ hiển thị tại đây và gửi về email.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {assignedSchedules.map((schedule) => (
                    <div
                      key={schedule.id}
                      className="rounded-xl border border-[#dce6f5] bg-[#eaf2ff]/45 dark:border-primary/30 dark:bg-primary-container/30 p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          {schedule.code && (
                            <span className="inline-block rounded bg-surface px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-primary border border-outline-variant mb-1">
                              {schedule.code}
                            </span>
                          )}
                          <h3 className="text-sm font-semibold text-on-surface leading-snug">
                            {schedule.name}
                          </h3>
                        </div>
                        <span className="shrink-0 rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                          Đã xếp lớp
                        </span>
                      </div>

                      <div className="space-y-1 text-xs text-on-surface-variant">
                        <div className="flex items-center gap-2">
                          <span className="material-symbols-outlined text-[15px] text-primary">
                            calendar_month
                          </span>
                          <span>{schedule.days || 'Lịch cố định'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="material-symbols-outlined text-[15px] text-primary">
                            schedule
                          </span>
                          <span>{schedule.time}</span>
                        </div>
                        {schedule.room && (
                          <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-[15px] text-primary">
                              meeting_room
                            </span>
                            <span>{schedule.room}</span>
                          </div>
                        )}
                      </div>

                      {schedule.meetLink && (
                        <button
                          type="button"
                          onClick={() =>
                            window.open(schedule.meetLink, '_blank', 'noopener,noreferrer')
                          }
                          className="btn-primary flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-xs font-semibold"
                        >
                          <span className="material-symbols-outlined text-[17px]">videocam</span>
                          Tham gia phòng học Live
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Support Box */}
            <section className="rounded-2xl border border-outline-variant bg-surface p-5 space-y-3">
              <h2 className="text-[15px] font-semibold text-on-surface">Hỗ trợ học tập</h2>
              <p className="text-xs leading-relaxed text-on-surface-variant">
                Cần đổi ca học, xin vắng mặt hoặc trao đổi trực tiếp với giảng viên?
              </p>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleOpenZalo}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#086fb5] px-4 text-xs font-semibold text-white hover:brightness-95 transition-all"
                >
                  <span className="material-symbols-outlined text-[16px]">chat</span>
                  Nhắn Zalo giảng viên
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href={`${ROUTES.attendance}?courseId=${encodeURIComponent(course.id)}`}
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-outline-variant bg-background px-3 text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors"
                  >
                    Xin vắng mặt
                  </Link>
                  <Link
                    href={ROUTES.contact}
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-outline-variant bg-background px-3 text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors"
                  >
                    Đổi lịch học
                  </Link>
                </div>
              </div>
            </section>
          </aside>
        </div>
      </div>
    )
  }

  // Course List View
  return (
    <div className="space-y-6">
      {/* Header + Filter Tabs */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="academy-page-title text-on-surface">Khóa học của tôi</h1>
          <p className="mt-1 text-sm text-on-surface-variant">
            Vào phòng học trực tuyến, theo dõi tiến độ từng buổi và xem lịch ca học của bạn.
          </p>
        </div>

        <Link
          href={ROUTES.academy}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-outline-variant bg-surface px-4 text-sm font-semibold text-on-surface hover:bg-surface-container transition-colors self-start sm:self-auto"
        >
          <span className="material-symbols-outlined text-[18px] text-primary">storefront</span>
          Khám phá thêm khóa học
        </Link>
      </div>

      {myCourses.length > 0 && (
        <div className="flex items-center gap-2 border-b border-outline-variant">
          {(
            [
              { id: 'ALL', label: 'Tất cả', count: counts.all },
              { id: 'LEARNING', label: 'Đang học', count: counts.learning },
              { id: 'COMPLETED', label: 'Hoàn thành', count: counts.completed },
            ] as const
          ).map((tab) => {
            const active = statusTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusTab(tab.id)}
                className={`inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                  active
                    ? 'border-primary text-primary'
                    : 'border-transparent text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                    active
                      ? 'bg-primary-container text-on-primary-container'
                      : 'bg-surface-container text-on-surface-variant'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {visibleCourses.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-outline-variant bg-surface px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eaf2ff] text-[#086fb5] mb-3">
            <span className="material-symbols-outlined text-[26px]">local_library</span>
          </div>
          <h2 className="text-base font-semibold text-on-surface">
            {myCourses.length === 0
              ? 'Bạn chưa ghi danh khóa học nào'
              : 'Không có khóa học nào trong mục này'}
          </h2>
          <p className="mt-1 max-w-md text-xs text-on-surface-variant">
            {myCourses.length === 0
              ? 'Khám phá chương trình đào tạo và chọn lớp học phù hợp với lịch của bạn.'
              : 'Chọn tab khác để xem các khóa học còn lại của bạn.'}
          </p>
          {myCourses.length === 0 && (
            <Link
              href={ROUTES.academy}
              className="btn-primary mt-5 inline-flex h-10 items-center gap-1.5 rounded-xl px-5 text-sm font-semibold"
            >
              Khám phá khóa học
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleCourses.map(
            ({ course, totalLessons, completedCount, percent, isCompleted, assignedSchedules }) => (
              <article
                key={course.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface transition-all hover:border-primary/40 hover:shadow-xs"
              >
                <div className="flex gap-4 p-4 sm:p-5">
                  <div className="relative h-24 w-36 shrink-0 overflow-hidden rounded-xl bg-surface-container">
                    <img
                      src={course.thumbnail}
                      alt={course.title}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  </div>

                  <div className="min-w-0 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-1.5 mb-1">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-[10.5px] font-semibold ${
                            isCompleted
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : 'bg-[#eaf2ff] text-[#086fb5] dark:bg-primary-container dark:text-on-primary-container'
                          }`}
                        >
                          {isCompleted ? 'Hoàn thành' : 'Đang học'}
                        </span>
                        {assignedSchedules.length > 0 && (
                          <span className="inline-flex rounded-md bg-[#fff0e7] text-[#ec6a31] px-2 py-0.5 text-[10.5px] font-semibold">
                            {assignedSchedules.length} ca Live
                          </span>
                        )}
                      </div>
                      <h3 className="text-[15px] font-semibold text-on-surface line-clamp-2 leading-snug">
                        {course.title}
                      </h3>
                      <p className="mt-1 text-xs text-on-surface-variant truncate">
                        Giảng viên: {course.instructor || 'TQ Academy'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-auto border-t border-outline-variant/70 bg-background/50 px-4 py-3.5 sm:px-5 space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-on-surface-variant">
                        Tiến độ ({completedCount}/{totalLessons} buổi)
                      </span>
                      <span className="font-semibold text-primary tabular-nums">{percent}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`${ROUTES.recordings}?courseId=${encodeURIComponent(course.id)}`}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-outline-variant bg-surface px-2.5 text-xs font-medium text-on-surface-variant hover:text-primary transition-colors"
                      >
                        <span className="material-symbols-outlined text-[15px]">video_library</span>
                        Video
                      </Link>
                      <Link
                        href={ROUTES.dashboard_documents}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-outline-variant bg-surface px-2.5 text-xs font-medium text-on-surface-variant hover:text-primary transition-colors"
                      >
                        <span className="material-symbols-outlined text-[15px]">folder_copy</span>
                        Tài liệu
                      </Link>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveCourseId(course.id)}
                      className="btn-primary inline-flex h-8 items-center gap-1 rounded-lg px-3.5 text-xs font-semibold"
                    >
                      Vào phòng học
                      <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                    </button>
                  </div>
                </div>
              </article>
            )
          )}
        </div>
      )}
    </div>
  )
}
