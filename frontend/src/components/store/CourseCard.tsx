import Link from 'next/link'
import OptimizedImage from '@/components/OptimizedImage'
import CourseStarRating from '@/components/store/CourseStarRating'
import type { Course } from '@/hooks/useCourses'
import { publicCourseTitle } from '@/lib/publicCourseTitle'
import { deliveryModeLabel } from '@/lib/courseDelivery'
import {
  getCourseDisplayRating,
  getDiscountPercent,
  getInstructorInitials,
} from '@/lib/courseRating'
import './store.css'
import './storefront-v2.css'

export function formatVnd(price: number) {
  return price > 0 ? new Intl.NumberFormat('vi-VN').format(price) + 'đ' : 'Miễn phí'
}

export function getCourseSessionCount(course: Pick<Course, 'curriculum' | 'lessons'>): number {
  const fromCurriculum = Array.isArray(course.curriculum) ? course.curriculum.length : 0
  const fromLessons = Number(course.lessons) || 0
  return Math.max(fromCurriculum, fromLessons)
}

export function CourseThumb({ course }: { course: Course }) {
  const src =
    course.thumbnail && !course.thumbnail.includes('/images/furniro/')
      ? course.thumbnail
      : ''
  const discountPct = getDiscountPercent(course.originalPrice, course.salePrice)
  return (
    <div className="tq-sf-card-media tqs-thumb">
      {src ? (
        <OptimizedImage
          src={src}
          alt={publicCourseTitle(course.title)}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px"
        />
      ) : (
        <span aria-hidden="true">TQ Academy</span>
      )}
      <span className="tq-sf-mode-badge">{deliveryModeLabel(course.deliveryMode)}</span>
      {discountPct > 0 && <span className="tq-sf-discount-badge">-{discountPct}%</span>}
    </div>
  )
}

export function CoursePrice({ course }: { course: Course }) {
  return (
    <span className="tq-sf-price-stack">
      <span className="tq-sf-price-now tqs-price">{formatVnd(Number(course.salePrice) || 0)}</span>
      {course.originalPrice > course.salePrice && (
        <span className="tq-sf-price-old tqs-old">{formatVnd(course.originalPrice)}</span>
      )}
    </span>
  )
}

export default function CourseCard({
  course,
  enrolled,
  pending,
}: {
  course: Course
  enrolled?: boolean
  pending?: boolean
}) {
  const ratingInfo = getCourseDisplayRating(course)
  const instructorName = course.instructor || 'TQ Academy'
  const sessionsCount = getCourseSessionCount(course)
  const studentsCount = Number(course.realStudentCount || 0)
  const metaRight =
    sessionsCount > 0
      ? `${sessionsCount} buổi học`
      : studentsCount > 0
      ? `${studentsCount} học viên`
      : ''

  return (
    <Link href={`/academy/${encodeURIComponent(course.id)}`} className="tq-sf-card">
      <CourseThumb course={course} />
      <div className="tq-sf-card-body">
        <div className="tq-sf-card-meta">
          <span
            className={`tq-sf-chip ${
              enrolled
                ? 'is-enrolled'
                : pending
                ? 'is-pending'
                : course.type === 'combo'
                ? 'is-combo'
                : ''
            }`}
          >
            {enrolled
              ? 'Đã sở hữu'
              : pending
              ? 'Chờ duyệt'
              : course.type === 'combo'
              ? 'Lộ trình Combo'
              : 'Khóa thực chiến'}
          </span>
          {metaRight && <span className="tq-sf-meta-right">{metaRight}</span>}
        </div>

        <h3 className="tq-sf-card-title">{publicCourseTitle(course.title)}</h3>

        <div className="tq-sf-card-instructor">
          <span className="tq-sf-instructor-dot" aria-hidden="true">
            {getInstructorInitials(instructorName)}
          </span>
          <span className="truncate">{instructorName}</span>
        </div>

        <CourseStarRating score={ratingInfo.score} reviewCount={ratingInfo.reviewCount} />

        <div className="tq-sf-card-footer">
          <CoursePrice course={course} />
          <span className="tq-sf-card-cta">
            {enrolled ? 'Vào học' : 'Xem chi tiết'} <span aria-hidden="true">→</span>
          </span>
        </div>
      </div>
    </Link>
  )
}
