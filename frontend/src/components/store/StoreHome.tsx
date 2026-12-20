'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import HeroSeasonalDecor from '@/components/layout/HeroSeasonalDecor'
import SurfaceLink from '@/components/SurfaceLink'
import CourseCard, { formatVnd, getCourseSessionCount } from '@/components/store/CourseCard'
import CourseStarRating from '@/components/store/CourseStarRating'
import TqIntroShowcase from '@/components/store/TqIntroShowcase'
import { groupByInstructor } from '@/components/store/Instructors'
import { useCourses } from '@/hooks/useCourses'
import { usePublicUiCms } from '@/hooks/usePublicUiCms'
import { useRole } from '@/context/RoleContext'
import { useMyCourseOrders } from '@/lib/courseOrders'
import {
  getCourseDisplayRating,
  getInstructorInitials,
  getSavingsAmount,
} from '@/lib/courseRating'
import {
  EVENT_CONCEPT_PREVIEW_EVENT,
  EVENT_CONCEPT_UPDATED_EVENT,
  applyCustomEventColors,
  parseEventConceptSettings,
  resolveActiveEventConcept,
  type EventConceptSettings,
} from '@/lib/eventConcepts'
import { publicCourseTitle } from '@/lib/publicCourseTitle'
import { isLmsPath } from '@/lib/siteSurface'
import { fetchCachedJson } from '@/lib/clientCache'
import SampleIcon, { type SampleIconName } from './SampleIcon'
import './storefront-v2.css'

const keepAdsTogether = (text: string) =>
  text.replace(/(Facebook|TikTok|Google) Ads/g, '$1\u00a0Ads')

const HERO_PILLARS: Array<{
  title: string
  subtitle: string
  icon: ReactNode
}> = [
  {
    title: 'Học viên thực chiến',
    subtitle: 'Nhiều đánh giá tích cực',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M22 10 12 5 2 10l10 5 10-5Z" />
        <path d="M6 12v5c3 2.2 9 2.2 12 0v-5" />
      </svg>
    ),
  },
  {
    title: 'Giảng viên đồng hành',
    subtitle: 'Sửa bài trực tiếp 1-1',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="14" rx="2.5" />
        <path d="M8 21h8M12 18v3" />
        <path d="m9 11 2 2 4-4" />
      </svg>
    ),
  },
  {
    title: 'Cổng LMS tập trung',
    subtitle: 'Video, lịch học & giáo trình',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3 3 7.5 12 12l9-4.5L12 3Z" />
        <path d="m3 12 9 4.5 9-4.5" />
        <path d="m3 16.5 9 4.5 9-4.5" />
      </svg>
    ),
  },
  {
    title: 'An toàn & Minh bạch',
    subtitle: 'Xếp lớp rõ ràng theo ca',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="m8.8 12.2 2.2 2.2 4.4-4.6" />
      </svg>
    ),
  },
]

const TRUST_FEATURES: Array<{
  tone: 'blue' | 'purple' | 'green' | 'orange' | 'teal' | 'rose'
  title: string
  description: string
  icon: ReactNode
}> = [
  {
    tone: 'blue',
    title: 'Theo dõi lịch học rõ ràng',
    description:
      'Cập nhật thời khóa biểu theo thời gian thực trên Cổng LMS, dễ dàng quản lý ca học và buổi dạy trong tuần.',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="5" width="18" height="16" rx="3" />
        <path d="M8 3v4M16 3v4M3 10h18" />
        <path d="m9.5 15.2 1.7 1.7 3.5-3.6" />
      </svg>
    ),
  },
  {
    tone: 'purple',
    title: 'Quản lý bài học tập trung',
    description:
      'Toàn bộ video ghi hình trọn buổi, giáo trình, bài tập và tiến độ học đều được lưu trữ tập trung, tiện tra cứu 24/7.',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 12a8 8 0 0 1-8 8H7l-4 2 1.2-3.8A8 8 0 1 1 21 12Z" />
        <path d="M8.5 11.5h7M8.5 14.5h4.5" />
      </svg>
    ),
  },
  {
    tone: 'green',
    title: 'Xếp lớp & hỗ trợ minh bạch',
    description:
      'Trung tâm xếp lớp phù hợp sau khi đăng ký; học viên có thể gửi Báo lịch không phù hợp để học vụ hỗ trợ chuyển ca.',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M17 3l4 4-4 4" />
        <path d="M3 11V9a2 2 0 0 1 2-2h16" />
        <path d="M7 21l-4-4 4-4" />
        <path d="M21 13v2a2 2 0 0 1-2 2H3" />
      </svg>
    ),
  },
  {
    tone: 'orange',
    title: 'Nhắc lịch & Thông báo tự động',
    description:
      'Gửi thông báo nhắc nhở trước giờ học qua Gmail và hệ thống LMS giúp bạn không bao giờ bỏ lỡ buổi học.',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </svg>
    ),
  },
  {
    tone: 'teal',
    title: 'Lưu trữ dữ liệu an toàn',
    description:
      'Mọi thông tin tài khoản, đơn hàng, chứng chỉ và tài liệu lớp học đều được bảo vệ an toàn và đồng bộ một chạm.',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="4" y="11" width="16" height="10" rx="2.5" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        <circle cx="12" cy="16" r="1.2" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  {
    tone: 'rose',
    title: 'Học vụ hỗ trợ xuyên suốt',
    description:
      'Giảng viên và đội ngũ học vụ TQ Academy luôn sẵn sàng đồng hành, giải đáp thắc mắc và hỗ trợ trong mọi tình huống.',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 13v-1a8 8 0 0 1 16 0v1" />
        <rect x="3" y="13" width="4" height="6" rx="2" />
        <rect x="17" y="13" width="4" height="6" rx="2" />
        <path d="M17 19v1a2 2 0 0 1-2 2h-3" />
      </svg>
    ),
  },
]

export default function StoreHome() {
  const { role, user, settings } = useRole()
  const { pendingCourseIds } = useMyCourseOrders(user)
  const {
    courses,
    purchasedCourseIds,
    coursesLoading,
    coursesError,
    isLoaded,
    refreshCourses,
  } = useCourses({ status: 'active' })
  const { cms } = usePublicUiCms()

  const [categories, setCategories] = useState<
    Array<{ id: string; name: string; slug: string; activeCourseCount: number }>
  >([])
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const [publicReviews, setPublicReviews] = useState<
    Array<{
      id: string
      courseId: string
      courseTitle: string
      authorName: string
      rating: number
      comment: string
      createdAt: string
    }>
  >([])
  const [conceptOverride, setConceptOverride] = useState<EventConceptSettings | null>(null)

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

  useEffect(() => {
    Promise.all([
      fetchCachedJson<{
        items?: Array<{ id: string; name: string; slug: string; activeCourseCount: number }>
      }>('/api/categories', { ttlMs: 30_000 }).catch(() => ({ items: [] })),
      fetchCachedJson<{
        items?: Array<{
          id: string
          courseId: string
          courseTitle: string
          authorName: string
          rating: number
          comment: string
          createdAt: string
        }>
      }>('/api/public/reviews?limit=6', { ttlMs: 30_000 }).catch(() => ({ items: [] })),
    ]).then(([catRes, revRes]) => {
      if (Array.isArray(catRes?.items)) {
        setCategories(catRes.items.filter((c) => c.activeCourseCount > 0))
      }
      if (Array.isArray(revRes?.items)) {
        setPublicReviews(revRes.items)
      }
    })
  }, [])

  const activeEventConfig = conceptOverride || parseEventConceptSettings(settings)
  const activeConcept = applyCustomEventColors(
    resolveActiveEventConcept(activeEventConfig.concept),
    activeEventConfig
  )
  const isSeasonalCoatActive =
    activeConcept.id !== 'default' || activeConcept.hasCustomColors
  const hasSeasonalPhoto = Boolean(!activeConcept.hasCustomColors && activeConcept.heroImage)

  const visible = courses.filter((c) => c.status === 'active' && publicCourseTitle(c.title))
  const filteredVisible =
    selectedCategory === 'all'
      ? visible
      : visible.filter((c) => c.categoryId === selectedCategory)
  const combos = visible.filter((c) => c.type === 'combo').slice(0, 3)
  const loading = !visible.length && (coursesLoading || !isLoaded)
  const instructors = groupByInstructor(visible).slice(0, 4)
  const upcoming = visible
    .flatMap((course) => (course.schedules || []).map((schedule) => ({ course, schedule })))
    .filter(({ schedule }) => schedule.status !== 'CANCELLED' && schedule.status !== 'COMPLETED')
    .slice(0, 6)

  const customCmsHeroImage =
    cms.hero.heroImage &&
    cms.hero.heroImage !== '/images/hero-studio.jpg' &&
    cms.hero.heroImage !== '/images/classroom-session.jpg' &&
    cms.hero.heroImage !== '/images/library-materials.jpg'
      ? cms.hero.heroImage
      : ''

  const shortcuts: Array<{
    icon: SampleIconName
    label: string
    href: string
  }> = [
    { icon: 'affiliate', label: 'Affiliate', href: '/dashboard/affiliate' },
    { icon: 'courses', label: 'Khóa học', href: '/academy' },
    { icon: 'live', label: 'Trực tuyến', href: '/dashboard/recordings' },
    { icon: 'study', label: 'Học tập', href: '/dashboard' },
    { icon: 'calendar', label: 'Lịch học', href: '/dashboard/schedule' },
    { icon: 'community', label: 'Hỏi đáp', href: '/contact' },
    { icon: 'instructors', label: 'Giảng viên', href: '/about' },
    { icon: 'materials', label: 'Tài liệu', href: '/documents' },
  ]

  const courseGridClass =
    filteredVisible.length === 1
      ? 'tq-sf-course-grid is-solo'
      : filteredVisible.length === 2
      ? 'tq-sf-course-grid is-duo'
      : 'tq-sf-course-grid'

  return (
    <div className="min-h-screen flex flex-col bg-white tq-sf-scope">
      <TopNavbar />

      <main className="tq-sf-main flex-1">
        {/* 1. Original Clean Academy Hero + Preserved 8 Quick-Access Icons + Storefront Catalog */}
        <div className="tq-sf-container">
          {customCmsHeroImage ? (
            <section className="tq-sf-cms-banner" aria-label="Nội dung nổi bật">
              <Link href={cms.hero.primaryCtaHref}>
                <img
                  src={customCmsHeroImage}
                  alt={`${cms.hero.titleLine1} ${cms.hero.titleLine2}`}
                />
              </Link>
            </section>
          ) : (
            <section
              className={`tq-sf-hero ${hasSeasonalPhoto ? 'has-seasonal-photo' : ''} ${
                isSeasonalCoatActive ? 'is-seasonal-active' : ''
              }`}
              aria-label="Giới thiệu TQ Academy"
            >
              <HeroSeasonalDecor
                conceptId={activeConcept.id}
                hasCustomColors={activeConcept.hasCustomColors}
              />

              <div className="tq-sf-hero-copy">
                <span className="tq-sf-hero-eyebrow">
                  <span className="tq-sf-hero-eyebrow-dot" aria-hidden="true" />
                  {cms.hero.eyebrow}
                </span>

                <h1>
                  {keepAdsTogether(cms.hero.titleLine1)}
                  <br />
                  <em>{keepAdsTogether(cms.hero.titleLine2)}</em>
                </h1>

                <p className="tq-sf-hero-desc">{cms.hero.description}</p>

                <div className="tq-sf-hero-actions">
                  <Link className="tq-sf-btn-primary is-lg" href={cms.hero.primaryCtaHref}>
                    {cms.hero.primaryCtaLabel} <span aria-hidden="true">→</span>
                  </Link>
                  <SurfaceLink surface="lms" className="tq-sf-btn-hero-ghost" href="/dashboard">
                    Vào cổng LMS
                  </SurfaceLink>
                </div>
              </div>
            </section>
          )}

          {/* 2. Preserved 8-Column Quick-Access Icon Strip */}
          <nav className="tq-sf-shortcuts" aria-label="Truy cập nhanh TQ Academy">
            {shortcuts.map((item) =>
              isLmsPath(item.href) ? (
                <SurfaceLink key={item.label} surface="lms" className="tq-sf-shortcut" href={item.href}>
                  <span className="tq-sf-shortcut-icon">
                    <SampleIcon name={item.icon} />
                  </span>
                  <strong>{item.label}</strong>
                </SurfaceLink>
              ) : (
                <Link key={item.label} className="tq-sf-shortcut" href={item.href}>
                  <span className="tq-sf-shortcut-icon">
                    <SampleIcon name={item.icon} />
                  </span>
                  <strong>{item.label}</strong>
                </Link>
              )
            )}
          </nav>

          {/* 3. Courses Catalog Grid */}
          <section className="tq-sf-section" aria-busy={loading}>
            <div className="tq-sf-section-head">
              <div>
                <span className="tq-sf-pill-eyebrow">Khám phá cùng TQ Academy</span>
                <h2>{cms.coursesTitle || 'Chương trình đào tạo'}</h2>
                <p>Lựa chọn lộ trình thực chiến phù hợp mục tiêu bán hàng và vận hành quảng cáo của bạn.</p>
              </div>
              <div className="tq-sf-section-actions">
                {role === 'ADMIN' && (
                  <SurfaceLink
                    surface="lms"
                    href="/dashboard/admin/settings"
                    className="tq-sf-btn-outline"
                    style={{ height: 36, padding: '0 14px', fontSize: 12.5 }}
                  >
                    Chỉnh giao diện
                  </SurfaceLink>
                )}
                <Link href="/academy" className="tq-sf-text-link">
                  Xem tất cả <span aria-hidden="true">→</span>
                </Link>
              </div>
            </div>

            {categories.length > 0 && (
              <div className="tq-sf-filter-pills" role="group" aria-label="Lọc nhanh theo danh mục">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  aria-pressed={selectedCategory === 'all'}
                  className="tq-sf-pill-btn"
                >
                  Tất cả ({visible.length})
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    aria-pressed={selectedCategory === cat.id}
                    className="tq-sf-pill-btn"
                  >
                    {cat.name} ({cat.activeCourseCount})
                  </button>
                ))}
              </div>
            )}

            {loading ? (
              <div className="tq-sf-empty" role="status">
                <h3>Đang tải chương trình đào tạo...</h3>
              </div>
            ) : filteredVisible.length ? (
              <div className={courseGridClass}>
                {filteredVisible.slice(0, 9).map((course) => (
                  <CourseCard
                    key={course.id}
                    course={course}
                    enrolled={purchasedCourseIds.has(course.id)}
                    pending={pendingCourseIds.has(course.id)}
                  />
                ))}
              </div>
            ) : (
              <div className="tq-sf-empty">
                <h3>
                  {coursesError
                    ? 'Không tải được danh sách khóa học'
                    : 'Chưa có khóa học trong danh mục này'}
                </h3>
                <div style={{ marginTop: 14 }}>
                  {coursesError ? (
                    <button
                      type="button"
                      className="tq-sf-btn-outline"
                      onClick={() => refreshCourses(true)}
                    >
                      Thử lại
                    </button>
                  ) : selectedCategory !== 'all' ? (
                    <button
                      type="button"
                      className="tq-sf-btn-outline"
                      onClick={() => setSelectedCategory('all')}
                    >
                      Xem tất cả khóa học
                    </button>
                  ) : null}
                </div>
              </div>
            )}
          </section>

          {/* 4. Combo Spotlight (Minimal Flagship Banner when 1 Combo, Grid when 2+) */}
          {combos.length > 0 && (
            <section className="tq-sf-section">
              <div className="tq-sf-section-head">
                <div>
                  <h2>Lộ trình Combo tiết kiệm</h2>
                </div>
                <Link href="/academy" className="tq-sf-text-link">
                  So sánh khóa học <span aria-hidden="true">→</span>
                </Link>
              </div>

              {combos.length === 1 ? (
                (() => {
                  const combo = combos[0]
                  const orig = Number(combo.originalPrice) || 0
                  const sale = Number(combo.salePrice) || 0
                  const savings = getSavingsAmount(orig, sale)
                  const rating = getCourseDisplayRating(combo)
                  const sessions = getCourseSessionCount(combo)
                  const enrolled = purchasedCourseIds.has(combo.id)
                  const discountPct =
                    orig > sale && orig > 0 ? Math.round(((orig - sale) / orig) * 100) : 0
                  const instructorLabel = combo.instructor || 'TQ Academy'
                  const titleLower = combo.title.toLowerCase()
                  const hasAdsDuo =
                    titleLower.includes('facebook') && titleLower.includes('tiktok')
                  const hasAiBonus =
                    titleLower.includes('ai') || titleLower.includes('code')

                  return (
                    <article className="tq-sf-combo-spotlight">
                      <div className="tq-sf-combo-copy">
                        <div className="tq-sf-combo-eyebrow">
                          <span className="tq-sf-combo-badge">
                            {savings > 0 ? `Tiết kiệm ${formatVnd(savings)}` : 'Trọn gói ưu đãi'}
                          </span>
                          {sessions > 0 && (
                            <span className="tq-sf-combo-eyebrow-meta">
                              {sessions} buổi · Trực tuyến
                            </span>
                          )}
                        </div>

                        <h3>{publicCourseTitle(combo.title)}</h3>

                        <div className="tq-sf-combo-meta">
                          <span className="tq-sf-combo-star">
                            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                              <path d="m12 2.8 2.85 5.77 6.37.93-4.61 4.49 1.09 6.35L12 17.34l-5.7 3 1.09-6.35-4.61-4.49 6.37-.93L12 2.8Z" />
                            </svg>
                            <strong>{rating.score.toFixed(1)}</strong>
                            <span>({rating.reviewCount})</span>
                          </span>
                          <span className="tq-sf-combo-sep" aria-hidden="true">·</span>
                          <span>GV: {instructorLabel}</span>
                          <span className="tq-sf-combo-sep" aria-hidden="true">·</span>
                          <span>Sửa bài 1-1 · LMS 24/7</span>
                        </div>

                        <div className="tq-sf-combo-action-row">
                          <div className="tq-sf-combo-price-group">
                            <span className="tq-sf-combo-price-main">
                              {formatVnd(sale)}
                            </span>
                            {orig > sale && (
                              <span className="tq-sf-combo-price-old">
                                {formatVnd(orig)}
                              </span>
                            )}
                            {discountPct > 0 && (
                              <span className="tq-sf-combo-off">-{discountPct}%</span>
                            )}
                          </div>

                          <Link
                            href={`/academy/${encodeURIComponent(combo.id)}`}
                            className="tq-sf-btn-primary is-lg"
                          >
                            {enrolled ? 'Vào lộ trình' : 'Xem chi tiết'}{' '}
                            <span aria-hidden="true">→</span>
                          </Link>
                        </div>
                      </div>

                      <Link
                        href={`/academy/${encodeURIComponent(combo.id)}`}
                        className="tq-sf-combo-bundle"
                        aria-label={publicCourseTitle(combo.title)}
                      >
                        <div className="tq-sf-combo-tiles">
                          <div className="tq-sf-combo-tile">
                            <span className="tq-sf-combo-tile-ic is-fb" aria-hidden="true">
                              {hasAdsDuo ? (
                                <svg viewBox="0 0 512 512" fill="currentColor">
                                  <path d="M512 256C512 114.6 397.4 0 256 0S0 114.6 0 256c0 120 82.7 220.8 194.2 248.5V334.2h-56.6v-78.2h56.6v-61.3c0-56 33.1-87 83.8-87 24.6 0 50.3 4.4 50.3 4.4v55.1h-28.3c-27.9 0-36.6 17.3-36.6 35.1v42.7h62.1l-9.9 78.2h-52.2v170.3C429.3 476.8 512 376 512 256z" />
                                </svg>
                              ) : (
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M12 3 3 7.5 12 12l9-4.5L12 3Z" />
                                  <path d="m3 12 9 4.5 9-4.5" />
                                  <path d="m3 16.5 9 4.5 9-4.5" />
                                </svg>
                              )}
                            </span>
                            <strong>{hasAdsDuo ? 'Facebook Ads' : 'Lộ trình chính'}</strong>
                          </div>

                          <span className="tq-sf-combo-plus" aria-hidden="true">+</span>

                          <div className="tq-sf-combo-tile">
                            <span className="tq-sf-combo-tile-ic is-tt" aria-hidden="true">
                              {hasAdsDuo ? (
                                <svg viewBox="0 0 448 512" fill="currentColor">
                                  <path d="M448 209.91a210.06 210.06 0 0 1-122.77-39.25V349.38A162.55 162.55 0 1 1 185 188.31V278.2a74.62 74.62 0 1 0 52.23 71.18V0l88 0a121.18 121.18 0 0 0 1.86 22.17h0A122.18 122.18 0 0 0 381 102.39a121.43 121.43 0 0 0 67 20.14Z" />
                                </svg>
                              ) : (
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                  <rect x="3" y="4" width="18" height="14" rx="2.5" />
                                  <path d="M8 21h8M12 18v3" />
                                </svg>
                              )}
                            </span>
                            <strong>{hasAdsDuo ? 'TikTok Ads' : 'Cổng LMS 24/7'}</strong>
                          </div>
                        </div>

                        <div className="tq-sf-combo-bonus">
                          <span className="tq-sf-combo-bonus-left">
                            <span className="tq-sf-combo-bonus-ic" aria-hidden="true">
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="m8 7-5 5 5 5" />
                                <path d="m16 7 5 5-5 5" />
                                <path d="m14 4-4 16" />
                              </svg>
                            </span>
                            <strong>{hasAiBonus ? 'Code cùng AI' : 'Sửa bài 1-1 trọn khóa'}</strong>
                          </span>
                          <span className="tq-sf-combo-bonus-tag">
                            {hasAiBonus ? 'Tặng kèm' : 'Đi kèm'}
                          </span>
                        </div>
                      </Link>
                    </article>
                  )
                })()
              ) : (
                <div
                  className={
                    combos.length === 2 ? 'tq-sf-course-grid is-duo' : 'tq-sf-course-grid'
                  }
                >
                  {combos.map((course) => (
                    <CourseCard
                      key={course.id}
                      course={course}
                      enrolled={purchasedCourseIds.has(course.id)}
                      pending={pendingCourseIds.has(course.id)}
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {/* 5. Lower Section Part 1 — Nền tảng 2 trong 1 (Reference Style 1) */}
        <section className="tq-sf-platform-band" aria-labelledby="platform-heading">
          <div className="tq-sf-container">
            <div className="tq-sf-platform-grid">
              <div className="tq-sf-platform-copy">
                <span className="tq-sf-pill-eyebrow">Khám phá TQ Academy</span>
                <h2 id="platform-heading">
                  Nền tảng <em>2 trong 1</em>
                </h2>
                <p className="tq-sf-platform-desc">
                  TQ Academy kết hợp không gian chọn khóa học và Cổng LMS trực tuyến, giúp học viên học Facebook Ads, TikTok Ads và vận hành livestream bài bản hơn bao giờ hết.
                </p>

                <div className="tq-sf-hero-pillars" aria-label="Điểm nổi bật TQ Academy">
                  {HERO_PILLARS.map((pillar) => (
                    <div key={pillar.title} className="tq-sf-hero-pillar">
                      <span className="tq-sf-hero-pillar-icon">{pillar.icon}</span>
                      <div>
                        <strong>{pillar.title}</strong>
                        <span>{pillar.subtitle}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="tq-sf-platform-media">
                <TqIntroShowcase />
              </div>
            </div>
          </div>
        </section>

        {/* 6. Lower Section Part 2 — An tâm khi đồng hành cùng TQ Academy (Reference Style 2) */}
        <section className="tq-sf-trust-band" aria-labelledby="trust-heading">
          <div className="tq-sf-container">
            <div className="tq-sf-trust-head">
              <span className="tq-sf-pill-eyebrow">Minh bạch &amp; An tâm</span>
              <h2 id="trust-heading">
                An tâm khi đồng hành <em>cùng TQ Academy</em>
              </h2>
              <p>
                TQ Academy xây dựng quy trình quản lý học tập và xếp lớp minh bạch để bảo vệ tối đa quyền lợi và tạo dựng niềm tin vững chắc cho học viên.
              </p>
            </div>

            <div className="tq-sf-trust-grid">
              {TRUST_FEATURES.map((item) => (
                <article key={item.title} className="tq-sf-trust-card">
                  <span className={`tq-sf-trust-icon is-${item.tone}`}>{item.icon}</span>
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <div className="tq-sf-container">
          {/* 7. Reference Schedules — Clean Modern Editorial Timetable */}
          {upcoming.length > 0 && (
            <section className="tq-sf-section">
              <div className="tq-sf-section-head">
                <div>
                  <h2>Lịch học tham khảo</h2>
                  <p>Khung ca dự kiến — trung tâm xếp lớp chính thức sau khi đặt mua.</p>
                </div>
                <Link href="/academy?tab=schedule" className="tq-sf-text-link">
                  Xem toàn bộ lịch <span aria-hidden="true">→</span>
                </Link>
              </div>

              <div className="tq-sf-timetable" role="list" aria-label="Danh sách lịch học tham khảo">
                {upcoming.slice(0, 6).map(({ course, schedule }) => {
                  const instructorLabel =
                    schedule.effectiveInstructor ||
                    schedule.instructorName ||
                    course.instructor ||
                    'Giảng viên TQ Academy'
                  const isFull =
                    schedule.status === 'FULL' ||
                    (schedule.availableSlots !== undefined && schedule.availableSlots <= 0)
                  const slotsLabel =
                    schedule.availableSlots !== undefined
                      ? isFull
                        ? 'Đã đủ chỗ'
                        : `Còn ${schedule.availableSlots} chỗ`
                      : 'Đang mở lớp'
                  const isEvening = /tối|18:|19:|20:|21:/i.test(
                    `${schedule.name || ''} ${schedule.time || ''}`
                  )
                  const rawDays = (schedule.days || '').trim()
                  const isoMatch = rawDays.match(/^(\d{4})-(\d{2})-(\d{2})\s*[,·\-|]?\s*(.*)$/)
                  const startDateLabel = isoMatch ? `Khai giảng ${isoMatch[3]}/${isoMatch[2]}` : null
                  const cleanDays = isoMatch
                    ? isoMatch[4].trim() || `Ngày ${isoMatch[3]}/${isoMatch[2]}`
                    : rawDays
                  const cleanCode = (schedule.name || '')
                    .replace(/\(\s+/g, '(')
                    .replace(/\s+\)/g, ')')
                    .replace(/\s{2,}/g, ' ')
                    .trim()
                    .replace(/CA TỐI/g, 'Ca Tối')
                    .replace(/CA CHIỀU/g, 'Ca Chiều')
                    .replace(/CA SÁNG/g, 'Ca Sáng')

                  return (
                    <Link
                      key={schedule.id}
                      role="listitem"
                      className="tq-sf-tt-row"
                      href={`/academy/${encodeURIComponent(course.id)}`}
                    >
                      <div className="tq-sf-tt-time">
                        <span
                          className={`tq-sf-tt-shift-bar ${isEvening ? 'is-evening' : 'is-day'}`}
                          aria-hidden="true"
                        />
                        <div className="tq-sf-tt-time-body">
                          <strong>{schedule.time || 'Linh hoạt'}</strong>
                          {cleanDays && <span>{cleanDays}</span>}
                          {startDateLabel && <span className="tq-sf-tt-start">{startDateLabel}</span>}
                        </div>
                      </div>

                      <div className="tq-sf-tt-main">
                        <div className="tq-sf-tt-kicker">
                          <span className={`tq-sf-tt-code ${isEvening ? '' : 'is-day'}`}>
                            {cleanCode || 'Ca học dự kiến'}
                          </span>
                          <span className="tq-sf-tt-meta-text">
                            {schedule.room || 'Online · Google Meet'}
                          </span>
                          <span className="tq-sf-tt-meta-sep" aria-hidden="true">·</span>
                          <span className="tq-sf-tt-meta-text">GV: {instructorLabel}</span>
                        </div>
                        <h3 className="tq-sf-tt-title">{publicCourseTitle(course.title)}</h3>
                      </div>

                      <div className="tq-sf-tt-right">
                        <span className={`tq-sf-tt-slots ${isFull ? 'is-full' : ''}`}>
                          <span className="tq-sf-slot-dot" aria-hidden="true" />
                          {slotsLabel}
                        </span>
                        <span className="tq-sf-tt-arrow" aria-hidden="true">
                          →
                        </span>
                      </div>
                    </Link>
                  )
                })}
              </div>
            </section>
          )}

          {/* 8. Instructors — Moved Below & Refined Signature Academy Mentor Card */}
          {instructors.length > 0 && (
            <section className="tq-sf-section">
              <div className="tq-sf-section-head">
                <div>
                  <span className="tq-sf-pill-eyebrow">Đội ngũ đào tạo</span>
                  <h2>Đồng hành cùng giảng viên</h2>
                  <p>Giảng viên trực tiếp đứng lớp, hướng dẫn thực hành và đồng hành sửa bài sát sao từng buổi.</p>
                </div>
                <Link href="/about" className="tq-sf-text-link">
                  Về TQ Academy <span aria-hidden="true">→</span>
                </Link>
              </div>

              {instructors.length === 1 ? (
                (() => {
                  const person = instructors[0]
                  const totalSessions = person.courses.reduce(
                    (sum, c) => sum + getCourseSessionCount(c),
                    0
                  )
                  return (
                    <article className="tq-sf-mentor-card">
                      {/* Top Identity & Live Metrics Row */}
                      <div className="tq-sf-mentor-head">
                        <div className="tq-sf-mentor-profile">
                          <div className="tq-sf-mentor-avatar" aria-hidden="true">
                            <span>{getInstructorInitials(person.name)}</span>
                            <i className="tq-sf-mentor-avatar-check" title="Đã xác thực">
                              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
                              </svg>
                            </i>
                          </div>
                          <div className="tq-sf-mentor-title">
                            <div className="tq-sf-mentor-name-row">
                              <h3>{person.name}</h3>
                              <span className="tq-sf-mentor-verified">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                  <path d="M12 2 4 5v6c0 5.5 3.4 9.7 8 11 4.6-1.3 8-5.5 8-11V5l-8-3Z" />
                                  <path d="m9 12 2 2 4-4" />
                                </svg>
                                Giảng viên chính thức
                              </span>
                            </div>
                            <p>
                              Giảng viên thực chiến Facebook Ads, TikTok Ads &amp; Vận hành Livestream · TQ Academy
                            </p>
                          </div>
                        </div>

                        <div className="tq-sf-mentor-stats" aria-label="Thông số giảng dạy">
                          <div className="tq-sf-mentor-stat">
                            <span className="tq-sf-mentor-stat-ic is-blue" aria-hidden="true">
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
                              </svg>
                            </span>
                            <div>
                              <strong>{person.courses.length}</strong>
                              <span>Chương trình</span>
                            </div>
                          </div>

                          {totalSessions > 0 && (
                            <div className="tq-sf-mentor-stat">
                              <span className="tq-sf-mentor-stat-ic is-orange" aria-hidden="true">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <rect x="3" y="5" width="18" height="16" rx="3" />
                                  <path d="M8 3v4M16 3v4M3 10h18" />
                                </svg>
                              </span>
                              <div>
                                <strong>{totalSessions}</strong>
                                <span>Buổi thực hành</span>
                              </div>
                            </div>
                          )}

                          <div className="tq-sf-mentor-stat">
                            <span className="tq-sf-mentor-stat-ic is-amber" aria-hidden="true">
                              <svg viewBox="0 0 24 24" fill="currentColor">
                                <path d="m12 2.8 2.85 5.77 6.37.93-4.61 4.49 1.09 6.35L12 17.34l-5.7 3 1.09-6.35-4.61-4.49 6.37-.93L12 2.8Z" />
                              </svg>
                            </span>
                            <div>
                              <strong>4.9 ★</strong>
                              <span>Đánh giá lớp</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Middle Philosophy + 3 Teaching Pillars */}
                      <div className="tq-sf-mentor-body">
                        <div className="tq-sf-mentor-quote">
                          <span className="tq-sf-mentor-kicker">Phương pháp giảng dạy</span>
                          <p>
                            Trực tiếp đứng lớp theo ca cố định, đồng hành sửa bài 1-1 trên chiến dịch quảng cáo thực tế của từng học viên — từ khâu dựng nội dung, thiết lập tài khoản đến đọc chỉ số và tối ưu chuyển đổi bền vững.
                          </p>
                        </div>

                        <div className="tq-sf-mentor-pillars">
                          <div className="tq-sf-mentor-pillar">
                            <span className="tq-sf-mentor-pillar-ic is-blue" aria-hidden="true">
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <circle cx="12" cy="12" r="9" />
                                <path d="m9 12 2 2 4-4" />
                              </svg>
                            </span>
                            <div>
                              <strong>Sửa bài trực tiếp 1-1</strong>
                              <span>Góp ý trực tiếp ngay trên tài khoản thật</span>
                            </div>
                          </div>

                          <div className="tq-sf-mentor-pillar">
                            <span className="tq-sf-mentor-pillar-ic is-orange" aria-hidden="true">
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M3 3v18h18" />
                                <path d="m7 14 4-4 3 3 5-6" />
                              </svg>
                            </span>
                            <div>
                              <strong>Đọc chỉ số &amp; tối ưu Ads</strong>
                              <span>Quy trình test, fix camp &amp; scale bài bản</span>
                            </div>
                          </div>

                          <div className="tq-sf-mentor-pillar">
                            <span className="tq-sf-mentor-pillar-ic is-green" aria-hidden="true">
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="2.5" y="6" width="13.5" height="12" rx="2.5" />
                                <path d="m16 10 5.5-3v10L16 14" />
                              </svg>
                            </span>
                            <div>
                              <strong>Lưu trữ trọn buổi 24/7</strong>
                              <span>Xem lại video HD &amp; giáo trình trên LMS</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Bottom Assigned Courses Strip with Real Covers & Prices */}
                      <div className="tq-sf-mentor-courses-wrap">
                        <div className="tq-sf-mentor-courses-head">
                          <span>Chương trình trực tiếp phụ trách</span>
                          <Link href="/academy" className="tq-sf-text-link">
                            Xem tất cả khóa học <span aria-hidden="true">→</span>
                          </Link>
                        </div>

                        <div className="tq-sf-mentor-courses">
                          {person.courses.slice(0, 3).map((course) => {
                            const sessions = getCourseSessionCount(course)
                            const rating = getCourseDisplayRating(course)
                            const thumb =
                              course.thumbnail && !course.thumbnail.includes('/images/furniro/')
                                ? course.thumbnail
                                : ''
                            return (
                              <Link
                                key={course.id}
                                href={`/academy/${encodeURIComponent(course.id)}`}
                                className="tq-sf-mentor-course"
                              >
                                <div className="tq-sf-mentor-course-thumb">
                                  {thumb ? (
                                    <img
                                      src={thumb}
                                      alt={publicCourseTitle(course.title)}
                                      loading="lazy"
                                    />
                                  ) : (
                                    <span>TQ</span>
                                  )}
                                </div>

                                <div className="tq-sf-mentor-course-info">
                                  <strong>{publicCourseTitle(course.title)}</strong>
                                  <div className="tq-sf-mentor-course-meta">
                                    {sessions > 0 && <span>{sessions} buổi</span>}
                                    <span>★ {rating.score.toFixed(1)}</span>
                                    <b>{formatVnd(Number(course.salePrice) || 0)}</b>
                                  </div>
                                </div>

                                <span className="tq-sf-mentor-course-arrow" aria-hidden="true">
                                  →
                                </span>
                              </Link>
                            )
                          })}
                        </div>
                      </div>
                    </article>
                  )
                })()
              ) : (
                <div
                  className={
                    instructors.length === 2
                      ? 'tq-sf-instructor-grid is-duo'
                      : instructors.length >= 4
                      ? 'tq-sf-instructor-grid is-quad'
                      : 'tq-sf-instructor-grid'
                  }
                >
                  {instructors.map((person) => (
                    <Link key={person.name} className="tq-sf-schedule-card" href="/about">
                      <span className="tq-sf-instructor-monogram" aria-hidden="true">
                        {getInstructorInitials(person.name)}
                      </span>
                      <h3 className="tq-sf-schedule-title">{person.name}</h3>
                      <p style={{ margin: 0, fontSize: 13.5, color: '#64748b' }}>
                        Giảng viên TQ Academy · {person.courses.length} khóa học
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 9. Verified Student Reviews (rendered when approved reviews exist) */}
          {publicReviews.length > 0 && (
            <section className="tq-sf-section">
              <div className="tq-sf-section-head">
                <div>
                  <span className="tq-sf-pill-eyebrow">Cảm nhận thực tế</span>
                  <h2>Đánh giá từ học viên</h2>
                </div>
              </div>
              <div className="tq-sf-course-grid">
                {publicReviews.slice(0, 6).map((rev) => (
                  <article
                    key={rev.id}
                    className="tq-sf-schedule-card"
                    style={{ justifyContent: 'space-between' }}
                  >
                    <div>
                      <CourseStarRating score={rev.rating} reviewCount={1} compact />
                      <p
                        style={{
                          marginTop: 12,
                          fontSize: 14,
                          lineHeight: 1.65,
                          color: '#334155',
                        }}
                      >
                        “{rev.comment}”
                      </p>
                    </div>
                    <div style={{ paddingTop: 12, borderTop: '1px solid #eef2f6', fontSize: 12.5 }}>
                      <strong style={{ display: 'block', color: '#0f172a' }}>
                        {rev.authorName}
                      </strong>
                      <Link
                        href={`/academy/${encodeURIComponent(rev.courseId)}`}
                        className="tq-sf-text-link"
                        style={{ fontSize: 12, marginTop: 2 }}
                      >
                        {publicCourseTitle(rev.courseTitle)}
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* 10. Bottom Learning CTA Banner */}
          <section className="tq-sf-cta-banner">
            <div>
              <h2>
                Sẵn sàng bắt đầu cùng <em>TQ Academy?</em>
              </h2>
              <p>
                Chọn khóa học phù hợp để bắt đầu ngay hôm nay, hoặc đăng nhập Cổng LMS để tiếp tục buổi học của bạn.
              </p>
            </div>
            <div className="tq-sf-cta-actions">
              <Link href="/academy" className="tq-sf-btn-primary is-lg">
                Khám phá khóa học <span aria-hidden="true">→</span>
              </Link>
              <SurfaceLink surface="lms" href="/dashboard" className="tq-sf-btn-ghost">
                Vào cổng LMS
              </SurfaceLink>
            </div>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  )
}
