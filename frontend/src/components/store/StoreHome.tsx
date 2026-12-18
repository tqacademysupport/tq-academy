'use client'

import Link from 'next/link'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import CourseCard from '@/components/store/CourseCard'
import { useCourses } from '@/hooks/useCourses'
import { usePublicUiCms } from '@/hooks/usePublicUiCms'
import { useRole } from '@/context/RoleContext'
import { publicCourseTitle } from '@/lib/publicCourseTitle'
import './store.css'

// Giữ tên nền tảng đi liền với "Ads" để tiêu đề không rớt chữ lẻ xuống dòng.
const keepAdsTogether = (text: string) => text.replace(/(Facebook|TikTok|Google) Ads/g, '$1\u00a0Ads')

export default function StoreHome() {
  const { role } = useRole()
  const { courses, purchasedCourseIds, coursesLoading, coursesError, isLoaded, refreshCourses } =
    useCourses({ status: 'active' })
  const { cms } = usePublicUiCms()
  const visible = courses.filter((c) => c.status === 'active' && publicCourseTitle(c.title))
  const loading = !visible.length && (coursesLoading || !isLoaded)

  return (
    <div className="furniro-public min-h-screen flex flex-col">
      <TopNavbar />
      <main className="tqs tqs-container flex-1">
        <section className="tqs-hero">
          <div>
            <span className="tqs-eyebrow">{cms.hero.eyebrow}</span>
            <h1>{keepAdsTogether(cms.hero.titleLine1)}<br />{keepAdsTogether(cms.hero.titleLine2)}</h1>
            <p>{cms.hero.description}</p>
            <div className="tqs-actions">
              <Link href={cms.hero.primaryCtaHref} className="tqs-btn green">{cms.hero.primaryCtaLabel}</Link>
              <Link href={cms.hero.secondaryCtaHref} className="tqs-btn secondary">{cms.hero.secondaryCtaLabel}</Link>
              {role === 'ADMIN' && (
                <Link href="/dashboard/admin/settings" className="tqs-btn secondary">Sửa nội dung trang</Link>
              )}
            </div>
          </div>
          {cms.hero.heroImage && <img src={cms.hero.heroImage} alt="" />}
        </section>

        <section className="tqs-section">
          <div className="tqs-section-head">
            <div><h2>{cms.rangeTitle}</h2><p>{cms.rangeSubtitle}</p></div>
          </div>
          <div className="tqs-tiles">
            {cms.categories.map((item) => (
              <Link key={item.label} href={item.href} className="tqs-tile">
                {item.image && <img src={item.image} alt="" loading="lazy" />}
                <strong>{item.label}</strong><span>{item.subtitle}</span>
              </Link>
            ))}
          </div>
        </section>

        <section className="tqs-section" aria-busy={loading}>
          <div className="tqs-section-head">
            <div><h2>{cms.coursesTitle}</h2></div>
            <Link href="/academy">Xem tất cả ↗</Link>
          </div>
          {loading ? (
            <div className="tqs-empty" role="status">Đang tải khóa học…</div>
          ) : visible.length ? (
            <div className="tqs-grid">
              {visible.slice(0, 8).map((course) => (
                <CourseCard key={course.id} course={course} enrolled={purchasedCourseIds.has(course.id)} />
              ))}
            </div>
          ) : (
            <div className="tqs-empty">
              {coursesError ? 'Không tải được danh sách khóa học.' : 'Chưa có khóa học được mở.'}
              {coursesError && (
                <div className="tqs-actions">
                  <button type="button" className="tqs-btn secondary" onClick={() => refreshCourses(true)}>Thử lại</button>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="tqs-section">
          <div className="tqs-section-head">
            <div><h2>{cms.roomsTitle}</h2><p>{cms.roomsDescription}</p></div>
            <Link href={cms.roomsCtaHref}>{cms.roomsCtaLabel} ↗</Link>
          </div>
          <div className="tqs-tiles">
            {cms.rooms.map((room) => (
              <Link key={room.title} href={room.href} className="tqs-tile">
                {room.image && <img src={room.image} alt="" loading="lazy" />}
                <strong>{room.title}</strong><span>{room.tag}</span>
              </Link>
            ))}
          </div>
        </section>

        <section className="tqs-section tqs-tiles">
          {cms.features.map((feature) => (
            <div key={feature.title} className="tqs-tile">
              <strong>{feature.title}</strong><span>{feature.text}</span>
            </div>
          ))}
        </section>
      </main>
      <Footer />
    </div>
  )
}
