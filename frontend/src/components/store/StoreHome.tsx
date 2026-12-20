'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import HeroSeasonalDecor from '@/components/layout/HeroSeasonalDecor'
import SurfaceLink from '@/components/SurfaceLink'
import { formatVnd } from '@/components/store/CourseCard'
import { groupByInstructor } from '@/components/store/Instructors'
import { useCourses } from '@/hooks/useCourses'
import { usePublicUiCms } from '@/hooks/usePublicUiCms'
import { useRole } from '@/context/RoleContext'
import { useMyCourseOrders } from '@/lib/courseOrders'
import { deliveryModeLabel } from '@/lib/courseDelivery'
import {
  EVENT_CONCEPT_PREVIEW_EVENT,
  EVENT_CONCEPT_UPDATED_EVENT,
  parseEventConceptSettings,
  resolveActiveEventConcept,
  type EventConceptSettings,
} from '@/lib/eventConcepts'
import { publicCourseTitle } from '@/lib/publicCourseTitle'
import { isLmsPath } from '@/lib/siteSurface'
import { fetchCachedJson } from '@/lib/clientCache'
import './store.css'
import './sample.css'
import SampleIcon, { type SampleIconName } from './SampleIcon'

// Giữ tên nền tảng đi liền với "Ads" để tiêu đề không rớt chữ lẻ xuống dòng.
const keepAdsTogether = (text: string) => text.replace(/(Facebook|TikTok|Google) Ads/g, '$1\u00a0Ads')

const SHORTCUTS: [SampleIconName, string, string][] = [
  ['courses', 'Khóa học', '/academy'],
  ['calendar', 'Lịch khai giảng', '/academy?tab=schedule'],
  ['instructors', 'Giảng viên', '/about'],
  ['materials', 'Học liệu', '/documents'],
  ['study', 'Cổng LMS', '/dashboard'],
]

const BENEFITS: [SampleIconName, string, string][] = [
  ['study', 'Lộ trình rõ ràng', 'Học theo chương, từng bước tiến bộ'],
  ['community', 'Đồng hành giảng viên', 'Lịch học và hỏi đáp trong lớp'],
  ['exam', 'Học đi đôi với hành', 'Bài tập, thực hành và phản hồi'],
  ['calendar', 'Chủ động việc học', 'Theo dõi lịch và tiến độ của bạn'],
]

const FAQS = [
  ['Tôi có thể học theo hình thức nào?', 'TQ Academy hỗ trợ đủ 3 hình thức: Tự học qua video theo chương, Lớp trực tuyến theo ca cố định cùng giảng viên, hoặc Kết hợp cả hai. Hình thức cụ thể được ghi rõ trên trang chi tiết từng khóa.'],
  ['Đăng ký và thanh toán khóa học thế nào?', 'Bạn chọn khóa học, thêm vào giỏ hàng và thanh toán trực tuyến qua payOS hoặc gửi yêu cầu để học vụ hỗ trợ. Sau khi xác nhận, trung tâm xếp lớp và gửi lịch chính thức; khóa tự học được mở quyền trên Cổng LMS.'],
  ['Tôi vào học và xem lịch học ở đâu?', 'Bấm nút Vào học hoặc Cổng LMS (lms.tqacademy.click) để xem khóa học của tôi, lịch học, video buổi học, tài liệu lớp, bài tập và thi thử.'],
]

export default function StoreHome() {
  const { role, user, settings } = useRole()
  const { pendingCourseIds } = useMyCourseOrders(user)
  const { courses, purchasedCourseIds, coursesLoading, coursesError, isLoaded, refreshCourses } =
    useCourses({ status: 'active' })
  const { cms } = usePublicUiCms()
  const [categories, setCategories] = useState<Array<{ id: string; name: string; slug: string; activeCourseCount: number }>>([])
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const [publicReviews, setPublicReviews] = useState<Array<{ id: string; courseId: string; courseTitle: string; authorName: string; rating: number; comment: string; createdAt: string }>>([])
  const [conceptOverride, setConceptOverride] = useState<EventConceptSettings | null>(null)
  const homeContainerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onPreview = (ev: Event) => {
      setConceptOverride((ev as CustomEvent<EventConceptSettings | null>).detail || null)
    }
    const onUpdated = (ev: Event) => {
      setConceptOverride((ev as CustomEvent<EventConceptSettings | null>).detail || null)
    }
    window.addEventListener(EVENT_CONCEPT_PREVIEW_EVENT, onPreview)
    window.addEventListener(EVENT_CONCEPT_UPDATED_EVENT, onUpdated)
    return () => {
      window.removeEventListener(EVENT_CONCEPT_PREVIEW_EVENT, onPreview)
      window.removeEventListener(EVENT_CONCEPT_UPDATED_EVENT, onUpdated)
    }
  }, [])

  const activeConcept = resolveActiveEventConcept(
    (conceptOverride || parseEventConceptSettings(settings)).concept
  )

  // Progressive once-only scroll reveal for below-the-fold sections (respects prefers-reduced-motion)
  useEffect(() => {
    const root = homeContainerRef.current
    if (!root || typeof window === 'undefined') return
    if (
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      typeof IntersectionObserver === 'undefined'
    ) {
      return
    }
    const sections = Array.from(root.querySelectorAll<HTMLElement>('section.section'))
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.setAttribute('data-tq-reveal', 'shown')
            observer.unobserve(entry.target)
          }
        }
      },
      { threshold: 0.06, rootMargin: '0px 0px -24px 0px' }
    )
    const vh = window.innerHeight || 800
    for (const el of sections) {
      const rect = el.getBoundingClientRect()
      if (rect.top > vh * 0.92) {
        el.setAttribute('data-tq-reveal', 'pending')
        observer.observe(el)
      }
    }
    return () => observer.disconnect()
  }, [courses.length, publicReviews.length])

  useEffect(() => {
    Promise.all([
      fetchCachedJson<{ items?: Array<{ id: string; name: string; slug: string; activeCourseCount: number }> }>('/api/categories', { ttlMs: 30_000 }).catch(() => ({ items: [] })),
      fetchCachedJson<{ items?: Array<{ id: string; courseId: string; courseTitle: string; authorName: string; rating: number; comment: string; createdAt: string }> }>('/api/public/reviews?limit=6', { ttlMs: 30_000 }).catch(() => ({ items: [] })),
    ]).then(([catRes, revRes]) => {
      if (Array.isArray(catRes?.items)) setCategories(catRes.items.filter((c) => c.activeCourseCount > 0))
      if (Array.isArray(revRes?.items)) setPublicReviews(revRes.items)
    })
  }, [])

  const visible = courses.filter((c) => c.status === 'active' && publicCourseTitle(c.title))
  const filteredVisible = selectedCategory === 'all' ? visible : visible.filter((c) => c.categoryId === selectedCategory)
  const combos = visible.filter((c) => c.type === 'combo').slice(0, 4)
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
        <div ref={homeContainerRef} className="container reference-home">
          {heroImage ? (
            <section className="reference-cms-banner" aria-label="Nội dung nổi bật">
              <Link href={cms.hero.primaryCtaHref}><img src={heroImage} alt={`${cms.hero.titleLine1} ${cms.hero.titleLine2}`} /></Link>
            </section>
          ) : (
            <section className="hero reference-hero">
              <HeroSeasonalDecor conceptId={activeConcept.id} />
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
            {categories.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-5" role="group" aria-label="Lọc nhanh theo danh mục">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  aria-pressed={selectedCategory === 'all'}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
                    selectedCategory === 'all'
                      ? 'bg-[#102A4C] text-white border-[#102A4C]'
                      : 'bg-white text-[#334155] border-[#DCE4EC] hover:border-[#102A4C]'
                  }`}
                >
                  Tất cả ({visible.length})
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    aria-pressed={selectedCategory === cat.id}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
                      selectedCategory === cat.id
                        ? 'bg-[#102A4C] text-white border-[#102A4C]'
                        : 'bg-white text-[#334155] border-[#DCE4EC] hover:border-[#102A4C]'
                    }`}
                  >
                    {cat.name} ({cat.activeCourseCount})
                  </button>
                ))}
              </div>
            )}
            {loading ? (
              <div className="empty" role="status"><h3>Đang tải khóa học…</h3></div>
            ) : filteredVisible.length ? (
              <div className="course-grid">
                {filteredVisible.slice(0, 8).map((course) => {
                  const image = course.thumbnail && !course.thumbnail.includes('/images/furniro/') ? course.thumbnail : ''
                  return (
                    <Link key={course.id} className="course-card" href={`/academy/${encodeURIComponent(course.id)}`}>
                      <div className="course-media-wrap">
                        {image ? (
                          <img className="course-image" src={image} alt="" loading="lazy" />
                        ) : (
                          <div className="course-placeholder" aria-hidden="true">TQ Academy</div>
                        )}
                      </div>
                      <div className="card-body">
                        <span className="pill">{purchasedCourseIds.has(course.id) ? 'Đã ghi danh' : pendingCourseIds.has(course.id) ? 'Đang chờ duyệt' : course.type === 'combo' ? 'Lộ trình combo' : 'Khóa lẻ'}</span>
                        <span className="instructor">Hình thức: {deliveryModeLabel(course.deliveryMode)}</span>
                        <h3>{publicCourseTitle(course.title)}</h3>
                        <span className="instructor">
                          {course.instructor || 'TQ Academy'}
                          {(course.rating ?? 0) > 0 ? ` · ★ ${Number(course.rating).toFixed(1)}` : ''}
                          {(course.realStudentCount ?? 0) > 0 ? ` · ${course.realStudentCount} HV` : ''}
                        </span>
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
                <h3>{coursesError ? 'Không tải được danh sách khóa học' : 'Chưa có khóa học trong danh mục này'}</h3>
                {coursesError ? (
                  <div className="actions"><button type="button" onClick={() => refreshCourses(true)}>Thử lại</button></div>
                ) : selectedCategory !== 'all' ? (
                  <div className="actions"><button type="button" onClick={() => setSelectedCategory('all')}>Xem tất cả khóa học</button></div>
                ) : null}
              </div>
            )}
          </section>

          {combos.length > 0 && (
            <section className="section">
              <div className="section-head">
                <div><span className="eyebrow">Học trọn gói</span><h2>Lộ trình Combo tiết kiệm</h2></div>
                <Link href="/academy">Xem tất cả ↗</Link>
              </div>
              <div className="tq-classes">
                {combos.map((course) => {
                  const orig = Number(course.originalPrice) || 0
                  const sale = Number(course.salePrice) || 0
                  const savePct = orig > sale && orig > 0 ? Math.round(((orig - sale) / orig) * 100) : 0
                  return (
                    <Link key={course.id} className="tq-class" href={`/academy/${encodeURIComponent(course.id)}`}>
                      <div className="tq-class-head">
                        <span className="tq-class-mark" aria-hidden="true">CB</span>
                        <div>
                          <span className="pill">{savePct > 0 ? `Tiết kiệm ${savePct}%` : 'Lộ trình Combo'}</span>
                          <h3>{publicCourseTitle(course.title)}</h3>
                        </div>
                      </div>
                      <div className="tq-class-when">
                        <strong>{formatVnd(sale)}</strong>
                        {orig > sale && <span>Giá gốc {formatVnd(orig)}</span>}
                      </div>
                      <span className="tq-class-more">Xem lộ trình ↗</span>
                    </Link>
                  )
                })}
              </div>
            </section>
          )}

          {upcoming.length > 0 && (
            <section className="section">
              <div className="section-head"><div><h2>Lịch tham khảo</h2><p>Trung tâm sắp xếp lớp sau khi bạn đặt mua khóa học.</p></div></div>
              <div className="tq-classes">
                {upcoming.map(({ course, schedule }) => {
                  const image = course.thumbnail && !course.thumbnail.includes('/images/furniro/') ? course.thumbnail : ''
                  return (
                    <Link key={schedule.id} className="tq-class" href={`/academy/${encodeURIComponent(course.id)}`}>
                      <div className="tq-class-head">
                        {image ? <img src={image} alt="" loading="lazy" /> : <span className="tq-class-mark" aria-hidden="true">TQ</span>}
                        <div>
                          <span className="pill">Lịch tham khảo · {schedule.name}</span>
                          <h3>{publicCourseTitle(course.title)}</h3>
                        </div>
                      </div>
                      <div className="tq-class-when">
                        {schedule.time && <strong>{schedule.time}</strong>}
                        {schedule.days && <span>{schedule.days}</span>}
                      </div>
                      <span className="tq-class-more">Xem khóa học ↗</span>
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
              <h2 id="learning-benefits-title">Tách gọn <em>bán khóa &amp; LMS</em></h2>
              <p className="benefits-description">Xem chương trình và đặt mua tại www.tqacademy.click; học video, lịch trực tuyến, bài tập và thi thử chuyên sâu tại lms.tqacademy.click.</p>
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

          {publicReviews.length > 0 && (
            <section className="section">
              <div className="section-head">
                <div><span className="eyebrow">Cảm nhận thực tế</span><h2>Đánh giá từ học viên</h2></div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {publicReviews.slice(0, 6).map((rev) => (
                  <article key={rev.id} className="rounded-2xl border border-[#E5ECF2] bg-white p-5 flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="text-amber-500 text-sm tracking-tight" aria-label={`${rev.rating} trên 5 sao`}>
                        {'★'.repeat(Math.max(1, Math.min(5, rev.rating)))}
                        {'☆'.repeat(Math.max(0, 5 - Math.max(1, Math.min(5, rev.rating))))}
                      </div>
                      <p className="text-sm text-[#334155] leading-relaxed line-clamp-4">“{rev.comment}”</p>
                    </div>
                    <div className="pt-2 border-t border-[#F1F5F9] text-xs">
                      <div className="font-bold text-[#102A4C]">{rev.authorName}</div>
                      <Link href={`/academy/${encodeURIComponent(rev.courseId)}`} className="text-[#0872b6] hover:underline">
                        {publicCourseTitle(rev.courseTitle)}
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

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
