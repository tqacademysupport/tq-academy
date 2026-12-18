import Link from 'next/link'
import type { Course } from '@/hooks/useCourses'
import { publicCourseTitle } from '@/lib/publicCourseTitle'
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
    <div className="tqs-people">
      {instructors.map((person) => (
        <article key={person.name} className="tqs-person">
          <span className="tqs-avatar" aria-hidden="true">{initials(person.name)}</span>
          <h3>{person.name}</h3>
          <p className="tqs-muted">{person.courses.length} khóa đang mở</p>
          <ul>
            {person.courses.slice(0, 3).map((course) => (
              <li key={course.id}>
                <Link href={`/academy/${encodeURIComponent(course.id)}`}>{publicCourseTitle(course.title)}</Link>
              </li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  )
}
