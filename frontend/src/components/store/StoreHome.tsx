'use client'

import Link from 'next/link'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import SurfaceLink from '@/components/SurfaceLink'
import { isLmsPath } from '@/lib/siteSurface'
import { formatVnd } from '@/components/store/CourseCard'
import { groupByInstructor } from '@/components/store/Instructors'
import { useCourses } from '@/hooks/useCourses'
import { usePublicUiCms } from '@/hooks/usePublicUiCms'
import { useRole } from '@/context/RoleContext'
import { useMyCourseOrders } from '@/lib/courseOrders'
import { deliveryModeLabel } from '@/lib/courseDelivery'
import { publicCourseTitle } from '@/lib/publicCourseTitle'
import './store.css'
import './sample.css'
import SampleIcon, { type SampleIconName } from './SampleIcon'

// Giữ tên nền tảng đi liền với "Ads" để tiêu đề không rớt chữ lẻ xuống dòng.
const keepAdsTogether = (text: string) => text.replace(/(Facebook|TikTok|Google) Ads/g, '$1\u00a0Ads')

const SHORTCUTS: [SampleIconName, string, string][] = [
  ['affiliate', 'Affiliate', '/dashboard/affiliate'],
  ['courses', 'Khóa học', '/academy'],
  ['live', 'Trực tuyến', '/dashboard/recordings'],
  ['study', 'Học tập', '/dashboard'],
  ['calendar', 'Lịch học', '/dashboard/schedule'],
  ['community', 'Hỏi đáp', '/contact'],
  ['instructors', 'Giảng viên', '/about'],
  ['materials', 'Tài liệu', '/documents'],
]

const BENEFITS: [SampleIconName, string, string][] = [
  ['study', 'Lộ trình rõ ràng', 'Học theo chương, từng bước tiến bộ'],
  ['community', 'Đồng hành giảng viên', 'Lịch học và hỏi đáp trong lớp'],
  ['exam', 'Học đi đôi với hành', 'Bài tập, thực hành và phản hồi'],
  ['calendar', 'Chủ động việc học', 'Theo dõi lịch và tiến độ của bạn'],
]

const FAQS = [
  ['Tôi có thể học theo hình thức nào?', 'TQ Academy hỗ trợ đủ 3 hình thức: Tự học qua video theo chương, Lớp trực tuyến theo ca cố định cùng giảng viên, hoặc Kết hợp cả hai. Hình thức cụ thể được ghi rõ trên trang chi tiết từng khóa.'],
  ['Đăng ký và thanh toán khóa học thế nào?', 'Bạn chọn khóa học, thêm vào giỏ hàng, chọn ca học (nếu là lớp trực tuyến) và thanh toán trực tuyến qua payOS hoặc gửi yêu cầu để học vụ hỗ trợ. Sau khi xác nhận, hệ thống tự động mở quyền học trên Cổng LMS.'],
  ['Tôi vào học và xem lịch học ở đâu?', 'Bấm nút Vào học hoặc Cổng LMS (lms.tqacademy.click) để xem khóa học của tôi, lịch học, video buổi học, tài liệu lớp, bài tập và thi thử.'],
]

export default function StoreHome() {
  const { role, user } = useRole()
  const { pendingCourseIds } = useMyCourseOrders(user)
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

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <TopNavbar />
      <main className="ref provided-fe flex-1">
        <div className="container reference-home">
          {heroImage ? (
            <section className="reference-cms-banner" aria-label="Nội dung nổi bật">
              <Link href={cms.hero.primaryCtaHref}><img src={heroImage} alt={`${cms.hero.titleLine1} ${cms.hero.titleLine2}`} /></Link>
            </section>
          ) : (
            <section className="hero reference-hero">
              <div className="reference-hero-copy">
                <span className="eyebrow">{cms.hero.eyebrow}</span>
                <h1>{keepAdsTogether(cms.hero.titleLine1)}<br /><em>{keepAdsTogether(cms.hero.titleLine2)}</em></h1>
                <p>{cms.hero.description}</p>
                <Link className="button" href={cms.hero.primaryCtaHref}>{cms.hero.primaryCtaLabel} <span aria-hidden="true">→</span></Link>
              </div>
              <div className="reference-hero-art" aria-hidden="true">
                <div className="reference-orbit" />
                <div className="reference-screen"><span className="reference-screen-dot" /><span className="reference-play">▶</span><i /><i /><i /></div>
                <div className="reference-book" />
                <span className="reference-spark spark-one">✦</span>
                <span className="reference-spark spark-two">✦</span>
              </div>
            </section>
          )}

          <nav className="shortcuts" aria-label="Khám phá TQ Academy">
            {SHORTCUTS.map(([icon, label, href]) =>
              isLmsPath(href) ? (
                <SurfaceLink key={label} surface="lms" className="shortcut" href={href}>
                  <span className="shortcut-icon"><SampleIcon name={icon} /></span>
                  <strong>{label}</strong>
                </SurfaceLink>
              ) : (
                <Link key={label} className="shortcut" href={href}>
                  <span className="shortcut-icon"><SampleIcon name={icon} /></span>
                  <strong>{label}</strong>
                </Link>
              )
            )}
          </nav>

          {role === 'ADMIN' && (
            <p><SurfaceLink surface="lms" href="/dashboard/admin/settings" className="button secondary small">Sửa nội dung trang</SurfaceLink></p>
          )}

          <section className="section" aria-busy={loading}>
            <div className="section-head">
              <div><span className="eyebrow">Khám phá cùng TQ Academy</span><h2>{cms.coursesTitle}</h2></div>
              <Link href="/academy">Xem tất cả ↗</Link>
            </div>
            {loading ? (
              <div className="empty" role="status"><h3>Đang tải khóa học…</h3></div>
            ) : visible.length ? (
              <div className="course-grid">
                {visible.slice(0, 8).map((course) => {
                  const image = course.thumbnail && !course.thumbnail.includes('/images/furniro/') ? course.thumbnail : ''
                  return (
                    <Link key={course.id} className="course-card" href={`/academy/${encodeURIComponent(course.id)}`}>
                      {image ? (
                        <img className="course-image" src={image} alt="" loading="lazy" />
                      ) : (
                        <div className="course-placeholder" aria-hidden="true">TQ Academy</div>
                      )}
                      <div className="card-body">
                        <span className="pill">{purchasedCourseIds.has(course.id) ? 'Đã ghi danh' : pendingCourseIds.has(course.id) ? 'Đang chờ duyệt' : course.type === 'combo' ? 'Lộ trình combo' : 'Khóa lẻ'}</span>
                        <span className="instructor">Hình thức: {deliveryModeLabel(course.deliveryMode)}</span>
                        <h3>{publicCourseTitle(course.title)}</h3>
                        <span className="instructor">{course.instructor || 'TQ Academy'}</span>
                        <div className="card-price">
                          <div className="course-price-values">
                            <strong>{formatVnd(Number(course.salePrice) || 0)}</strong>
                            {course.originalPrice > course.salePrice && <del>{formatVnd(course.originalPrice)}</del>}
                          </div>
                          <span>Chi tiết ↗</span>
                        </div>
                      </div>
                    </Link>
                  )
                })}
              </div>
            ) : (
              <div className="empty">
                <h3>{coursesError ? 'Không tải được danh sách khóa học' : 'Chưa có khóa học được mở'}</h3>
                {coursesError && <div className="actions"><button type="button" onClick={() => refreshCourses(true)}>Thử lại</button></div>}
              </div>
            )}
          </section>

          {upcoming.length > 0 && (
            <section className="section">
              <div className="section-head"><div><h2>Lớp đang có lịch</h2><p>Lựa chọn lịch học phù hợp với thời gian của bạn.</p></div></div>
              <div className="tq-classes">
                {upcoming.map(({ course, schedule }) => {
                  const image = course.thumbnail && !course.thumbnail.includes('/images/furniro/') ? course.thumbnail : ''
                  return (
                    <Link key={schedule.id} className="tq-class" href={`/academy/${encodeURIComponent(course.id)}`}>
                      <div className="tq-class-head">
                        {image ? <img src={image} alt="" loading="lazy" /> : <span className="tq-class-mark" aria-hidden="true">TQ</span>}
                        <div>
                          <span className="pill">{schedule.name}</span>
                          <h3>{publicCourseTitle(course.title)}</h3>
                        </div>
                      </div>
                      <div className="tq-class-when">
                        {schedule.time && <strong>{schedule.time}</strong>}
                        {schedule.days && <span>{schedule.days}</span>}
                      </div>
                      <span className="tq-class-more">Xem chi tiết ↗</span>
                    </Link>
                  )
                })}
              </div>
            </section>
          )}

          {instructors.length > 0 && (
            <section className="section">
              <div className="section-head"><div><h2>Đồng hành cùng giảng viên</h2></div></div>
              <div className="instructor-grid">
                {instructors.map((person) => (
                  <Link key={person.name} className="instructor-card" href="/about">
                    <div className="avatar-placeholder" aria-hidden="true">{person.name.split(/\s+/).slice(-2).map((w) => w[0]).join('')}</div>
                    <h3>{person.name}</h3>
                    <p>Giảng viên TQ Academy</p>
                    <small>{person.courses.length} khóa học</small>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className="section learning-benefits" aria-labelledby="learning-benefits-title">
            <div className="benefits-copy">
              <span className="benefits-kicker">Khám phá TQ Academy</span>
              <h2 id="learning-benefits-title">Nền tảng <em>2 trong 1</em></h2>
              <p className="benefits-description">Khám phá khóa học và quản lý hành trình học tập trên cùng một nền tảng. Từ bài học đầu tiên đến thực hành, luôn có không gian để bạn tiến bộ.</p>
              <div className="benefits-grid">
                {BENEFITS.map(([icon, title, description]) => (
                  <article key={title} className="benefit-item">
                    <span className="benefit-icon"><SampleIcon name={icon} /></span>
                    <div><h3>{title}</h3><p>{description}</p></div>
                  </article>
                ))}
              </div>
            </div>
            <div className="benefits-media">
              <div className="benefits-video-frame">
                <video controls playsInline preload="none" poster="/sample/media/tq-academy-intro-poster.webp" aria-label="Video giới thiệu TQ Academy">
                  <source src="/sample/media/tq-academy-intro.mp4" />
                  <track kind="captions" src="/sample/media/tq-academy-intro.vi.vtt" srcLang="vi" label="Tiếng Việt" />
                </video>
              </div>
              <div className="benefits-media-caption"><span>Khóa học &amp; không gian học tập</span><Link href="/academy">Khám phá ngay ↗</Link></div>
            </div>
          </section>

          <section className="section faq">
            <div className="section-head"><div><span className="eyebrow">Giải đáp</span><h2>Câu hỏi thường gặp</h2></div></div>
            {FAQS.map(([question, answer]) => (
              <details key={question}><summary>{question}</summary><p>{answer}</p></details>
            ))}
          </section>

          <section className="reference-learning-cta">
            <h2>Bắt đầu hành trình học tập</h2>
            <p>Kiến thức mới, kỹ năng mới — tiến bộ mỗi ngày cùng Cổng học tập LMS của TQ Academy.</p>
            <SurfaceLink surface="lms" className="button secondary" href="/dashboard">Vào cổng học tập LMS</SurfaceLink>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  )
}
