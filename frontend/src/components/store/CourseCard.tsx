import Link from 'next/link'
import OptimizedImage from '@/components/OptimizedImage'
import type { Course } from '@/hooks/useCourses'
import { publicCourseTitle } from '@/lib/publicCourseTitle'
import { deliveryModeLabel } from '@/lib/courseDelivery'
import './store.css'

export function formatVnd(price: number) {
  return price > 0 ? new Intl.NumberFormat('vi-VN').format(price) + 'đ' : 'Miễn phí'
}

export function CourseThumb({ course }: { course: Course }) {
  const src = course.thumbnail && !course.thumbnail.includes('/images/furniro/') ? course.thumbnail : ''
  return (
    <div className="tqs-thumb">
      {src ? (
        <OptimizedImage src={src} alt={publicCourseTitle(course.title)} fill sizes="(max-width: 700px) 100vw, 320px" />
      ) : (
        <span aria-hidden="true">TQ Academy</span>
      )}
    </div>
  )
}

export function CoursePrice({ course }: { course: Course }) {
  return (
    <span>
      <span className="tqs-price">{formatVnd(Number(course.salePrice) || 0)}</span>
      {course.originalPrice > course.salePrice && (
        <span className="tqs-old">{formatVnd(course.originalPrice)}</span>
      )}
    </span>
  )
}

export default function CourseCard({ course, enrolled, pending }: { course: Course; enrolled?: boolean; pending?: boolean }) {
  return (
    <Link href={`/academy/${encodeURIComponent(course.id)}`} className="tqs-card">
      <CourseThumb course={course} />
      <div className="tqs-card-body">
        <span className="tqs-pill">{enrolled ? 'Đã ghi danh' : pending ? 'Đang chờ duyệt' : course.type === 'combo' ? 'Lộ trình combo' : 'Khóa lẻ'}</span>
        <span className="tqs-muted">Hình thức: {deliveryModeLabel(course.deliveryMode)}</span>
        <h3>{publicCourseTitle(course.title)}</h3>
        {course.instructor && <span className="tqs-muted">{course.instructor}</span>}
        {(course.realStudentCount ?? 0) > 0 && <span className="tqs-muted">{course.realStudentCount} học viên</span>}
        <div className="tqs-card-price">
          <CoursePrice course={course} />
          <span>Chi tiết ↗</span>
        </div>
      </div>
    </Link>
  )
}
