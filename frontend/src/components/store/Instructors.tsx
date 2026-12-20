import Link from 'next/link'
import type { Course } from '@/hooks/useCourses'
import { publicCourseTitle } from '@/lib/publicCourseTitle'
import { formatVnd } from '@/components/store/CourseCard'
import './store.css'

// Chỉ gom giảng viên có tên thật trong dữ liệu khóa học.
export function groupByInstructor(courses: Course[]) {
  const map = new Map<string, Course[]>()
  for (const course of courses) {
    const name = (course.instructor || '').trim()
    if (!name) continue
    map.set(name, [...(map.get(name) || []), course])
  }
  return Array.from(map, ([name, list]) => ({ name, courses: list }))
}

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(-2).map((word) => word[0]).join('').toUpperCase()

export default function InstructorGrid({ instructors }: { instructors: ReturnType<typeof groupByInstructor> }) {
  return (
    <div className={`tq-sf-inst-grid ${instructors.length === 1 ? 'is-solo' : ''}`}>
      {instructors.map((person) => (
        <article key={person.name} className="tq-sf-inst-card">
          <div className="tq-sf-inst-head">
            <span className="tq-sf-inst-avatar" aria-hidden="true">{initials(person.name)}</span>
            <div className="tq-sf-inst-info">
              <div className="tq-sf-inst-name-row">
                <h3>{person.name}</h3>
                <span className="tq-sf-inst-badge">Giảng viên chính thức</span>
              </div>
              <p>{person.courses.length} chương trình đang mở · Trực tiếp đứng lớp &amp; sửa bài 1-1</p>
            </div>
          </div>

          <ul className="tq-sf-inst-courses">
            {person.courses.map((course) => (
              <li key={course.id}>
                <Link href={`/academy/${encodeURIComponent(course.id)}`} className="tq-sf-inst-course-link">
                  <span className="tq-sf-inst-course-title">{publicCourseTitle(course.title)}</span>
                  <span className="tq-sf-inst-course-meta">
                    <strong>{formatVnd(Number(course.salePrice) || 0)}</strong>
                    <span aria-hidden="true">→</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  )
}
