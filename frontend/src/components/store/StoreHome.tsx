'use client'

import Link from 'next/link'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import CourseCard from '@/components/store/CourseCard'
import InstructorGrid, { groupByInstructor } from '@/components/store/Instructors'
import { useCourses } from '@/hooks/useCourses'
import { usePublicUiCms } from '@/hooks/usePublicUiCms'
import { useRole } from '@/context/RoleContext'
import { publicCourseTitle } from '@/lib/publicCourseTitle'
import './store.css'

// Giữ tên nền tảng đi liền với "Ads" để tiêu đề không rớt chữ lẻ xuống dòng.
const keepAdsTogether = (text: string) => text.replace(/(Facebook|TikTok|Google) Ads/g, '$1\u00a0Ads')

const SHORTCUT_GLYPHS = ['▤', '◎', '✦', '↗']

export default function StoreHome() {
  const { role } = useRole()
  const { courses, purchasedCourseIds, coursesLoading, coursesError, isLoaded, refreshCourses } =
    useCourses({ status: 'active' })
  const { cms } = usePublicUiCms()
  const visible = courses.filter((c) => c.status === 'active' && publicCourseTitle(c.title))
  const loading = !visible.length && (coursesLoading || !isLoaded)
  const instructors = groupByInstructor(visible).slice(0, 4)
  const upcoming = visible
    .flatMap((course) => (course.schedules || []).map((schedule) => ({ course, schedule })))
    .filter(({ schedule }) => schedule.status !== 'CANCELLED' && schedule.status !== 'COMPLETED')
    .slice(0, 4)
  // Ảnh mặc định được thay bằng hình minh họa của bản mẫu; ảnh do quản trị đặt vẫn hiện.
  const heroImage = cms.hero.heroImage === '/images/hero-studio.jpg' ? '' : cms.hero.heroImage
  const shortcuts = [
    ...cms.categories.slice(0, 3),
    { label: 'Lộ trình của tôi', subtitle: 'Tiếp tục khóa đã ghi danh', href: '/dashboard', image: '' },
  ]

  return (
    <div className="furniro-public min-h-screen flex flex-col">
      <TopNavbar />
      <main className="tqs tqs-container flex-1">
        <section className="tqs-hero">
          <div>
            <span className="tqs-eyebrow">{cms.hero.eyebrow}</span>
            <h1>{keepAdsTogether(cms.hero.titleLine1)}<br /><em>{keepAdsTogether(cms.hero.titleLine2)}</em></h1>
            <p>{cms.hero.description}</p>
            <div className="tqs-actions">
              <Link href={cms.hero.primaryCtaHref} className="tqs-btn green">{cms.hero.primaryCtaLabel}</Link>
              <Link href={cms.hero.secondaryCtaHref} className="tqs-btn secondary">{cms.hero.secondaryCtaLabel}</Link>
              {role === 'ADMIN' && (
                <Link href="/dashboard/admin/settings" className="tqs-btn secondary">Sửa nội dung trang</Link>
              )}
            </div>
          </div>
          {heroImage ? (
            <img className="tqs-hero-image" src={heroImage} alt="" />
          ) : (
            <div className="tqs-art" aria-hidden="true">
              <div className="tqs-orbit" />
              <div className="tqs-art-card">
                <span className="tqs-pill">TQ ACADEMY</span>
                <strong>Tri thức vững vàng.<br />Tự tin tiến bước.</strong>
                <div className="tqs-art-bars"><span /><span /><span /><span /></div>
              </div>
              <div className="tqs-art-note">✦ Mỗi ngày, một bước tiến</div>
            </div>
          )}
        </section>

        <nav className="tqs-shortcuts" aria-label="Lối tắt">
          {shortcuts.map((item, index) => (
            <Link key={item.label} href={item.href} className="tqs-shortcut">
              <span className="tqs-shortcut-icon" aria-hidden="true">
                {item.image && !item.image.startsWith('/images/') ? <img src={item.image} alt="" /> : SHORTCUT_GLYPHS[index]}
              </span>
              <span><strong>{item.label}</strong><small>{item.subtitle}</small></span>
            </Link>
          ))}
        </nav>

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

        {upcoming.length > 0 && (
          <section className="tqs-section">
            <div className="tqs-section-head"><h2>Lớp đang có lịch</h2></div>
            <div className="tqs-duo">
              {upcoming.map(({ course, schedule }) => (
                <div key={schedule.id} className="tqs-upcoming">
                  <div>
                    <h3>{publicCourseTitle(course.title)}</h3>
                    <p>{[schedule.name, schedule.days, schedule.time].filter(Boolean).join(' · ')}</p>
                  </div>
                  <Link href={`/academy/${encodeURIComponent(course.id)}`} className="tqs-btn secondary small">Xem lớp</Link>
                </div>
              ))}
            </div>
          </section>
        )}

        {instructors.length > 0 && (
          <section className="tqs-section">
            <div className="tqs-section-head"><h2>Giảng viên</h2></div>
            <InstructorGrid instructors={instructors} />
          </section>
        )}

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

        <section className="tqs-section tqs-features">
          {cms.features.map((feature) => (
            <div key={feature.title} className="tqs-feature">
              <h3>{feature.title}</h3><p>{feature.text}</p>
            </div>
          ))}
        </section>
      </main>
      <Footer />
    </div>
  )
}
