'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Swal from 'sweetalert2'
import withReactContent from 'sweetalert2-react-content'
import { useRole } from '@/context/RoleContext'
import { CONTACT_TO_ENROLL_LABEL, isPaidCourse, ROUTES } from '@/lib/constants'
import { useCourses, type Course, type Schedule } from '@/hooks/useCourses'
import { usePublicUiCms } from '@/hooks/usePublicUiCms'
import type { PublicUiCmsConfig } from '@/lib/publicUiCms'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import { FurniroFeaturesStrip } from '@/components/FurniroSections'
import OptimizedImage from '@/components/OptimizedImage'
import InlineImageEditorModal, {
  AdminImageEditButton,
  type ImageEditTarget,
} from '@/components/InlineImageEditorModal'
import { publicCourseTitle } from '@/lib/publicCourseTitle'

const MySwal = withReactContent(Swal)
const SAVED_COURSES_STORAGE_KEY = 'tq_saved_courses'

interface CatalogCourseCard {
  id: string
  title: string
  subtitle: string
  instructor: string
  description?: string
  lessons: number
  courseType: 'combo' | 'single'
  price: number
  oldPrice?: number
  discountPct?: number
  image: string
  href: string
  curriculum: string[]
  schedules: Schedule[]
}

const FALLBACK_IMAGES = [
  '/images/hero-studio.jpg',
  '/images/classroom-session.jpg',
  '/images/library-materials.jpg',
]

const ECOSYSTEM_META = [
  {
    icon: 'cast_for_education',
    desc: 'Học trực tuyến theo ca tối cố định hàng tuần, giảng viên mở tài khoản thật hướng dẫn và sửa bài 1–1 ngay trên lớp.',
    cta: 'Xem lịch & lớp học',
  },
  {
    icon: 'video_library',
    desc: 'Toàn bộ buổi dạy đều được ghi hình chuẩn HD và đồng bộ tự động vào Cổng học viên để ôn tập bất kỳ lúc nào.',
    cta: 'Mở kho video mẫu',
  },
  {
    icon: 'menu_book',
    desc: 'Hệ thống giáo trình đóng bộ, slide thuyết giảng, checklist thực hành và biểu mẫu phân tích cập nhật theo khóa.',
    cta: 'Khám phá học liệu',
  },
]

const CLASSROOM_CAPTIONS = [
  {
    tag: 'Buổi học thực hành',
    title: 'Sửa bài & tối ưu trực tiếp cùng giảng viên',
  },
  {
    tag: 'Thảo luận nhóm nhỏ',
    title: 'Giới hạn sĩ số để theo sát tiến độ từng học viên',
  },
  {
    tag: 'Tài nguyên học thuật',
    title: 'Giáo trình, biểu mẫu & kho video lưu trữ trọn khóa',
  },
]

function sanitizeImage(src: string | undefined, idx = 0): string {
  if (!src || src.includes('/images/furniro/')) {
    return FALLBACK_IMAGES[idx % FALLBACK_IMAGES.length]
  }
  return src
}

function formatVnd(price: number) {
  return new Intl.NumberFormat('vi-VN').format(price || 0) + 'đ'
}

function mapLiveCourseToCard(course: Course, idx: number): CatalogCourseCard {
  const cleanTitle = publicCourseTitle(course.title) || course.title
  const lessons = course.curriculum?.length || course.lessons || 12
  const sale = Number(course.salePrice) || 0
  const orig = course.originalPrice && course.originalPrice > sale ? course.originalPrice : undefined
  const pct = orig ? Math.round(((orig - sale) / orig) * 100) : 0
  const schedules = Array.isArray(course.schedules) ? course.schedules : []

  return {
    id: course.id,
    title: cleanTitle,
    subtitle: `GV. ${course.instructor || 'Lâm Trần Quân'} · ${lessons} buổi học`,
    instructor: course.instructor || 'Lâm Trần Quân',
    description: course.description?.trim() || undefined,
    lessons,
    courseType: course.type === 'combo' ? 'combo' : 'single',
    price: sale,
    oldPrice: orig,
    discountPct: pct > 0 ? pct : undefined,
    image: sanitizeImage(course.thumbnail, idx),
    href: `/academy?course=${encodeURIComponent(course.id)}`,
    curriculum: Array.isArray(course.curriculum) ? course.curriculum : [],
    schedules,
  }
}

export default function AcademyHome() {
  const router = useRouter()
  const { user, role } = useRole()
  const isAdmin = role === 'ADMIN'
  const rootRef = useRef<HTMLDivElement>(null)
  const {
    courses,
    purchasedCourseIds,
    coursesLoading,
    coursesError,
    isLoaded,
    refreshCourses,
    updateCourse,
  } = useCourses({ status: 'active' })
  const { cms, saveCms } = usePublicUiCms()

  const [savedIds, setSavedIds] = useState<string[]>([])
  const [previewCourse, setPreviewCourse] = useState<CatalogCourseCard | null>(null)
  const [activeRoomIdx, setActiveRoomIdx] = useState(0)

  useEffect(() => {
    if (!previewCourse) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPreviewCourse(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [previewCourse])

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SAVED_COURSES_STORAGE_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        setSavedIds(parsed.filter((item): item is string => typeof item === 'string'))
      }
    } catch {
      // Ignore malformed localStorage data
    }
  }, [])

  // Admin On-Page Live Editor State
  const [isEditingUi, setIsEditingUi] = useState(false)
  const [showAdminImageBtns, setShowAdminImageBtns] = useState(true)
  const [editingImageTarget, setEditingImageTarget] = useState<ImageEditTarget | null>(null)
  const [draftCms, setDraftCms] = useState<PublicUiCmsConfig>(cms)
  const [isSavingUi, setIsSavingUi] = useState(false)

  const saveCmsPatchImmediate = async (
    patcher: (base: PublicUiCmsConfig) => PublicUiCmsConfig,
    toastLabel = 'Đã cập nhật hình ảnh!'
  ) => {
    const baseConfig = isEditingUi ? draftCms : cms
    const updatedConfig = patcher(baseConfig)
    setDraftCms(updatedConfig)
    await saveCms(updatedConfig)
    MySwal.fire({
      icon: 'success',
      title: toastLabel,
      toast: true,
      position: 'top-end',
      timer: 2000,
      showConfirmButton: false,
    })
  }

  useEffect(() => {
    if (!isEditingUi) setDraftCms(cms)
  }, [cms, isEditingUi])

  const activeCms = isEditingUi ? draftCms : cms

  const handleSaveLiveUi = async () => {
    setIsSavingUi(true)
    try {
      await saveCms(draftCms)
      setIsEditingUi(false)
      MySwal.fire({
        icon: 'success',
        title: 'Đã lưu giao diện!',
        text: 'Các thay đổi trên Trang chủ đã được cập nhật.',
        toast: true,
        position: 'top-end',
        timer: 2200,
        showConfirmButton: false,
      })
    } catch (err: any) {
      MySwal.fire({
        icon: 'error',
        title: 'Lỗi lưu giao diện',
        text: err?.message || 'Vui lòng thử lại.',
      })
    } finally {
      setIsSavingUi(false)
    }
  }

  const isCatalogLoading = coursesLoading || !isLoaded
  const liveActive = courses.filter(
    (c) => c.status === 'active' && publicCourseTitle(c.title)
  )
  const catalogCards: CatalogCourseCard[] = liveActive
    .slice(0, 8)
    .map(mapLiveCourseToCard)

  const courseGridCols =
    catalogCards.length >= 4 && catalogCards.length % 4 === 0
      ? 'lg:grid-cols-4'
      : 'lg:grid-cols-3'

  const getEnrollHref = (courseId: string, enrolled: boolean, paid: boolean) => {
    if (enrolled) return '/dashboard/my-courses'
    if (paid) return ROUTES.contact
    const target = `/dashboard/courses?courseId=${encodeURIComponent(courseId)}`
    return user ? target : `/login?redirect=${encodeURIComponent(target)}`
  }

  const toggleSave = (id: string) => {
    const isCurrentlySaved = savedIds.includes(id)
    const nextIds = isCurrentlySaved
      ? savedIds.filter((x) => x !== id)
      : [...savedIds, id]

    setSavedIds(nextIds)
    try {
      localStorage.setItem(SAVED_COURSES_STORAGE_KEY, JSON.stringify(nextIds))
    } catch {
      // Ignore storage quota errors
    }

    MySwal.fire({
      toast: true,
      position: 'top-end',
      icon: isCurrentlySaved ? 'info' : 'success',
      title: isCurrentlySaved ? 'Đã bỏ lưu' : 'Đã lưu khóa học',
      showConfirmButton: false,
      timer: 1800,
      timerProgressBar: true,
    })
  }

  const handleShareCourse = async (courseId: string) => {
    const shareUrl = `${window.location.origin}/academy?course=${encodeURIComponent(courseId)}`
    let copied = false

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(shareUrl)
        copied = true
      }
    } catch {
      copied = false
    }

    if (!copied) {
      try {
        const textarea = document.createElement('textarea')
        textarea.value = shareUrl
        textarea.setAttribute('readonly', '')
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        copied = document.execCommand('copy')
        document.body.removeChild(textarea)
      } catch {
        copied = false
      }
    }

    MySwal.fire({
      toast: true,
      position: 'top-end',
      icon: copied ? 'success' : 'error',
      title: copied
        ? 'Đã sao chép đường dẫn khóa học!'
        : 'Không thể sao chép đường dẫn khóa học.',
      showConfirmButton: false,
      timer: 2000,
      timerProgressBar: true,
    })
  }

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    gsap.registerPlugin(ScrollTrigger)
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '[data-tq-hero]',
        { y: 14, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.55,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        }
      )

      gsap.utils.toArray<HTMLElement>('[data-tq-reveal]').forEach((el) => {
        gsap.fromTo(
          el,
          { y: 18, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.55,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: el,
              start: 'top 88%',
              once: true,
            },
          }
        )
      })
    }, rootRef)

    return () => ctx.revert()
  }, [])

  const editHighlight = isEditingUi
    ? 'ring-2 ring-dashed ring-[#19864C] rounded px-1 -mx-1 cursor-text bg-emerald-50/70 dark:bg-emerald-950/30'
    : ''

  const rooms = activeCms.rooms && activeCms.rooms.length > 0 ? activeCms.rooms : []
  const currentRoom = rooms[activeRoomIdx % Math.max(1, rooms.length)] || {
    tag: 'Studio Thực hành',
    title: 'Sửa bài trực tiếp tại lớp',
    href: '/academy',
    image: '/images/hero-studio.jpg',
  }

  const cleanGalleryPhotos = [
    sanitizeImage(activeCms.galleryImages?.[0], 0),
    sanitizeImage(activeCms.galleryImages?.[1], 1),
    sanitizeImage(activeCms.galleryImages?.[2], 2),
  ]

  return (
    <div ref={rootRef} className="furniro-public min-h-screen flex flex-col">
      <TopNavbar />

      {/* Admin Floating Live Edit Toolbar (Visible ONLY to Admin role) */}
      {isAdmin && (
        <div className="fixed bottom-5 left-5 z-50 flex flex-wrap items-center gap-2">
          {isEditingUi ? (
            <div className="flex items-center gap-2 rounded-full bg-[#0F2942] px-3.5 py-2 shadow-xl border border-white/15">
              <span
                className="text-xs font-semibold px-1"
                style={{ color: '#6EE7B7' }}
              >
                Chế độ sửa trực tiếp
              </span>
              <button
                type="button"
                disabled={isSavingUi}
                onClick={handleSaveLiveUi}
                className="rounded-full bg-[#19864C] hover:bg-[#146E3E] px-3.5 py-1.5 text-xs font-bold text-white transition-colors"
                style={{ color: '#FFFFFF' }}
              >
                {isSavingUi ? 'Đang lưu...' : 'Lưu trang chủ'}
              </button>
              <Link
                href="/dashboard/admin/settings"
                className="rounded-full bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold text-white no-underline"
                style={{ color: '#FFFFFF' }}
              >
                Sửa ảnh &amp; link
              </Link>
              <button
                type="button"
                onClick={() => {
                  setDraftCms(cms)
                  setIsEditingUi(false)
                }}
                className="rounded-full bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-medium text-white"
                style={{ color: '#FFFFFF' }}
              >
                Hủy
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsEditingUi(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#102A4C] hover:bg-[#163863] px-4 py-2.5 text-xs font-bold text-white shadow-lg border border-white/15 transition-colors"
                style={{ color: '#FFFFFF' }}
              >
                <span className="material-symbols-outlined text-[16px]">edit_note</span>
                Sửa chữ trên trang
              </button>
              <button
                type="button"
                onClick={() => setShowAdminImageBtns((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white hover:bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-[#102A4C] shadow-lg border border-slate-200 transition-colors"
              >
                <span className="material-symbols-outlined text-[16px] text-[#19864C]">
                  {showAdminImageBtns ? 'visibility_off' : 'photo_camera'}
                </span>
                {showAdminImageBtns ? 'Ẩn nút đổi ảnh' : 'Hiện nút đổi ảnh'}
              </button>
              <Link
                href="/dashboard/admin/settings"
                className="inline-flex items-center gap-1 rounded-full bg-white hover:bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-[#102A4C] shadow-lg border border-slate-200 no-underline transition-colors"
              >
                <span className="material-symbols-outlined text-[16px] text-[#19864C]">tune</span>
                Quản trị CMS
              </Link>
            </div>
          )}
        </div>
      )}

      <main className="flex-1">
        {/* =================================================================
            1. ARCHITECTURAL SPLIT HERO — Crisp Academic Hierarchy, Unobstructed Photo
            ================================================================= */}
        <section className="tq-hero-surface border-b border-slate-200 dark:border-white/10">
          <div
            data-tq-hero
            className="furniro-container py-9 sm:py-12 lg:py-16 grid gap-8 lg:grid-cols-12 lg:gap-10 items-center"
          >
            {/* Left Column: Academic Copy, CTAs & Proof Metrics */}
            <div className="lg:col-span-6 space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#19864C]/25 bg-white dark:bg-white/[0.06] px-3.5 py-1.5 shadow-[0_1px_4px_rgba(15,41,66,0.05)]">
                <span className="size-2 rounded-full bg-[#19864C]" aria-hidden="true" />
                <span
                  contentEditable={isEditingUi}
                  suppressContentEditableWarning
                  onBlur={(e) =>
                    setDraftCms({
                      ...draftCms,
                      hero: { ...draftCms.hero, eyebrow: e.currentTarget.textContent || '' },
                    })
                  }
                  className={`text-[11.5px] font-bold uppercase tracking-[0.12em] text-[#102A4C] dark:text-emerald-300 ${editHighlight}`}
                >
                  {activeCms.hero.eyebrow}
                </span>
              </div>

              <h1 className="furniro-h1 mb-0 font-extrabold text-[#0F2942] dark:text-white text-balance">
                <span
                  contentEditable={isEditingUi}
                  suppressContentEditableWarning
                  onBlur={(e) =>
                    setDraftCms({
                      ...draftCms,
                      hero: { ...draftCms.hero, titleLine1: e.currentTarget.textContent || '' },
                    })
                  }
                  className={`block ${editHighlight}`}
                >
                  {activeCms.hero.titleLine1}
                </span>
                <span
                  contentEditable={isEditingUi}
                  suppressContentEditableWarning
                  onBlur={(e) =>
                    setDraftCms({
                      ...draftCms,
                      hero: { ...draftCms.hero, titleLine2: e.currentTarget.textContent || '' },
                    })
                  }
                  className={`block text-[#19864C] dark:text-emerald-400 mt-1 ${editHighlight}`}
                >
                  {activeCms.hero.titleLine2}
                </span>
              </h1>

              <p
                contentEditable={isEditingUi}
                suppressContentEditableWarning
                onBlur={(e) =>
                  setDraftCms({
                    ...draftCms,
                    hero: { ...draftCms.hero, description: e.currentTarget.textContent || '' },
                  })
                }
                className={`mb-0 max-w-xl text-[0.95rem] sm:text-[1.02rem] leading-[1.68] text-slate-600 dark:text-slate-300 ${editHighlight}`}
              >
                {activeCms.hero.description}
              </p>

              <div className="pt-1 flex flex-wrap items-center gap-3">
                <Link
                  href={activeCms.hero.primaryCtaHref || '/academy'}
                  className="furniro-btn-gold h-12 w-full sm:w-auto px-7 text-sm no-underline"
                  style={{ color: '#FFFFFF' }}
                >
                  <span>{activeCms.hero.primaryCtaLabel}</span>
                  <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                </Link>
                <Link
                  href={user ? '/dashboard' : activeCms.hero.secondaryCtaHref || '/login'}
                  className="furniro-btn-outline h-12 w-full sm:w-auto px-6 text-sm no-underline"
                >
                  <span className="material-symbols-outlined text-[18px] text-[#19864C]">
                    school
                  </span>
                  <span>{user ? 'Vào Cổng Học Viên' : activeCms.hero.secondaryCtaLabel}</span>
                </Link>
              </div>

              {/* Verified Academic Metrics Strip */}
              <div className="pt-5 border-t border-slate-200/80 dark:border-white/10 grid grid-cols-3 gap-3 sm:gap-5">
                <div>
                  <div className="flex items-center gap-1.5 text-sm sm:text-base font-extrabold text-[#0F2942] dark:text-white">
                    <span className="material-symbols-outlined text-[18px] text-[#19864C]">
                      cast_for_education
                    </span>
                    <span>100% Live</span>
                  </div>
                  <p className="mt-0.5 mb-0 text-[11.5px] sm:text-xs text-slate-500 dark:text-slate-400">
                    Sửa bài 1–1 ngay tại lớp
                  </p>
                </div>

                <div className="border-l border-slate-200/80 dark:border-white/10 pl-3 sm:pl-5">
                  <div className="flex items-center gap-1.5 text-sm sm:text-base font-extrabold text-[#0F2942] dark:text-white">
                    <span className="material-symbols-outlined text-[18px] text-[#102A4C] dark:text-sky-400">
                      smart_display
                    </span>
                    <span>Video 24/7</span>
                  </div>
                  <p className="mt-0.5 mb-0 text-[11.5px] sm:text-xs text-slate-500 dark:text-slate-400">
                    Lưu trữ HD trọn buổi học
                  </p>
                </div>

                <div className="border-l border-slate-200/80 dark:border-white/10 pl-3 sm:pl-5">
                  <div className="flex items-center gap-1.5 text-sm sm:text-base font-extrabold text-[#0F2942] dark:text-white">
                    <span className="material-symbols-outlined text-[18px] text-[#19864C]">
                      mark_email_read
                    </span>
                    <span>Học vụ số</span>
                  </div>
                  <p className="mt-0.5 mb-0 text-[11.5px] sm:text-xs text-slate-500 dark:text-slate-400">
                    Giáo trình &amp; lịch qua Gmail
                  </p>
                </div>
              </div>
            </div>

            {/* Right Column: Unobstructed Framed Studio Classroom Showcase */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#131C2B] p-2.5 sm:p-3 shadow-[0_20px_48px_-16px_rgba(15,41,66,0.14)]">
                <div className="relative aspect-[16/10.5] w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
                  <OptimizedImage
                    src={sanitizeImage(activeCms.hero.heroImage, 0)}
                    alt="Giảng viên trực tiếp hướng dẫn nhóm học viên thực hành tại TQ Academy"
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 580px"
                    className="object-cover object-center"
                  />
                  {/* Subtle top-left non-intrusive live pill */}
                  <div
                    className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942]/90 backdrop-blur-xs px-3 py-1.5 text-[11px] font-semibold shadow-sm"
                    style={{ color: '#FFFFFF' }}
                  >
                    <span className="size-2 rounded-full bg-[#34D399]" aria-hidden="true" />
                    <span>Lớp thực chiến giới hạn sĩ số</span>
                  </div>

                  {isAdmin && (showAdminImageBtns || isEditingUi) && (
                    <AdminImageEditButton
                      label="Đổi ảnh"
                      className="absolute top-3 right-3"
                      onClick={() =>
                        setEditingImageTarget({
                          slotKey: 'hero',
                          label: 'Ảnh chính Khung mở đầu (Hero)',
                          currentUrl: sanitizeImage(activeCms.hero.heroImage, 0),
                          defaultUrl: '/images/hero-studio.jpg',
                          onSave: (newUrl) =>
                            saveCmsPatchImmediate((base) => ({
                              ...base,
                              hero: { ...base.hero, heroImage: newUrl },
                            })),
                        })
                      }
                    />
                  )}
                </div>

                {/* Nested Live Academic Bar — zero overlap on people in the photo */}
                <div className="mt-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-slate-200/75 dark:border-white/10 bg-[#F8FAFC] dark:bg-[#0D1522] px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#19864C]/10 text-[#19864C] dark:bg-[#19864C]/20 dark:text-emerald-300">
                      <span className="material-symbols-outlined text-[19px]">verified</span>
                    </span>
                    <div className="min-w-0">
                      <p className="mb-0 text-xs font-bold text-[#0F2942] dark:text-white truncate">
                        Lịch học theo ca cố định · Kèm trực tiếp trên tài khoản thật
                      </p>
                      <p className="mb-0 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        Tự động mở kho Video ghi hình &amp; Giáo trình riêng sau từng buổi
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/academy"
                    className="shrink-0 inline-flex items-center gap-1 text-xs font-bold text-[#102A4C] dark:text-sky-300 no-underline hover:text-[#19864C] whitespace-nowrap"
                  >
                    <span>Xem lịch mở lớp</span>
                    <span className="material-symbols-outlined text-[15px]">chevron_right</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =================================================================
            2. HỆ SINH THÁI HỌC TẬP — 3 Structured Landscape Academic Pillars
            ================================================================= */}
        <section
          className="furniro-container py-12 lg:py-16"
          aria-labelledby="range-title"
          data-tq-reveal
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#19864C]">
                MÔ HÌNH ĐÀO TẠO ĐỒNG BỘ
              </p>
              <h2
                id="range-title"
                contentEditable={isEditingUi}
                suppressContentEditableWarning
                onBlur={(e) =>
                  setDraftCms({ ...draftCms, rangeTitle: e.currentTarget.textContent || '' })
                }
                className={`furniro-h2 mb-0 font-extrabold text-[#0F2942] dark:text-white ${editHighlight}`}
              >
                {activeCms.rangeTitle}
              </h2>
              <p
                contentEditable={isEditingUi}
                suppressContentEditableWarning
                onBlur={(e) =>
                  setDraftCms({ ...draftCms, rangeSubtitle: e.currentTarget.textContent || '' })
                }
                className={`mt-1.5 mb-0 text-sm sm:text-[0.95rem] leading-relaxed text-slate-600 dark:text-slate-400 ${editHighlight}`}
              >
                {activeCms.rangeSubtitle}
              </p>
            </div>
            <Link
              href="/documents"
              className="shrink-0 inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#102A4C] dark:text-sky-300 no-underline hover:text-[#19864C]"
            >
              <span>Xem thư viện học liệu</span>
              <span className="material-symbols-outlined text-[17px]">arrow_forward</span>
            </Link>
          </div>

          <ul className="mt-7 lg:mt-9 mb-0 grid list-none grid-cols-1 md:grid-cols-3 gap-6 ps-0">
            {activeCms.categories.map((cat, idx) => {
              const meta = ECOSYSTEM_META[idx % ECOSYSTEM_META.length]
              return (
                <li key={`${cat.label}-${idx}`} className="flex">
                  <Link
                    href={cat.href}
                    className="group flex flex-col w-full rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#131C2B] overflow-hidden no-underline shadow-[0_2px_12px_rgba(15,41,66,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#19864C]/45 hover:shadow-[0_14px_30px_-10px_rgba(15,41,66,0.12)]"
                  >
                    <div className="relative aspect-[16/9.5] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                      <OptimizedImage
                        src={sanitizeImage(cat.image, idx)}
                        alt={cat.label}
                        fill
                        sizes="(max-width: 768px) 100vw, 33vw"
                        className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                      />
                      <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-md bg-white/95 dark:bg-[#0F1724]/95 px-2.5 py-1 text-[11px] font-extrabold text-[#102A4C] dark:text-white shadow-xs">
                        <span>0{idx + 1}</span>
                        <span className="text-[#19864C]">·</span>
                        <span>{cat.subtitle}</span>
                      </span>

                      {isAdmin && (showAdminImageBtns || isEditingUi) && (
                        <AdminImageEditButton
                          label="Đổi ảnh"
                          className="absolute bottom-2.5 right-2.5"
                          onClick={() =>
                            setEditingImageTarget({
                              slotKey: `ecosystem-${idx}`,
                              label: `Ảnh Hệ sinh thái #0${idx + 1} — ${cat.label}`,
                              currentUrl: sanitizeImage(cat.image, idx),
                              defaultUrl: FALLBACK_IMAGES[idx % FALLBACK_IMAGES.length],
                              onSave: (newUrl) =>
                                saveCmsPatchImmediate((base) => {
                                  const nextCats = [...base.categories]
                                  if (nextCats[idx]) {
                                    nextCats[idx] = { ...nextCats[idx], image: newUrl }
                                  }
                                  return { ...base, categories: nextCats }
                                }),
                            })
                          }
                        />
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#F1F5F9] dark:bg-white/[0.06] text-[#102A4C] dark:text-emerald-300 transition-colors group-hover:bg-[#19864C] group-hover:text-white">
                            <span className="material-symbols-outlined text-[19px]">
                              {meta.icon}
                            </span>
                          </span>
                          <h3 className="mb-0 text-base sm:text-[1.08rem] font-bold text-[#0F2942] dark:text-white group-hover:text-[#19864C] transition-colors">
                            {cat.label}
                          </h3>
                        </div>
                        <p className="mt-2.5 mb-0 text-xs sm:text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-400">
                          {meta.desc}
                        </p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/10 flex items-center justify-between text-xs font-bold text-[#102A4C] dark:text-sky-300 group-hover:text-[#19864C]">
                        <span>{meta.cta}</span>
                        <span className="material-symbols-outlined text-[16px] transition-transform group-hover:translate-x-0.5">
                          arrow_forward
                        </span>
                      </div>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>

        {/* =================================================================
            3. CHƯƠNG TRÌNH ĐÀO TẠO — Transparent EdTech Course Cards (Always-Visible Info & CTA)
            ================================================================= */}
        <section
          id="chuong-trinh"
          className="scroll-mt-20 border-y border-slate-200 dark:border-white/10 bg-[#F8FAFC] dark:bg-[#0E1623] py-12 lg:py-16"
          aria-labelledby="courses-title"
          data-tq-reveal
        >
          <div className="furniro-container">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#19864C]">
                  CHƯƠNG TRÌNH TUYỂN SINH
                </p>
                <h2
                  id="courses-title"
                  contentEditable={isEditingUi}
                  suppressContentEditableWarning
                  onBlur={(e) =>
                    setDraftCms({ ...draftCms, coursesTitle: e.currentTarget.textContent || '' })
                  }
                  className={`furniro-h2 mb-0 font-extrabold text-[#0F2942] dark:text-white ${editHighlight}`}
                >
                  {activeCms.coursesTitle}
                </h2>
                <p
                  contentEditable={isEditingUi}
                  suppressContentEditableWarning
                  onBlur={(e) =>
                    setDraftCms({ ...draftCms, coursesSubtitle: e.currentTarget.textContent || '' })
                  }
                  className={`mt-1.5 mb-0 text-sm text-slate-600 dark:text-slate-400 ${editHighlight}`}
                >
                  Lộ trình học trực tiếp cùng giảng viên theo lịch cố định, minh bạch học phí và quyền lợi học tập trọn khóa.
                </p>
              </div>

              <Link
                href="/academy"
                className="furniro-btn-outline h-10 px-4 text-xs sm:text-[13px] shrink-0 no-underline"
              >
                <span>Xem tất cả khóa học</span>
                <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
              </Link>
            </div>

            {isCatalogLoading ? (
              <ul
                className="mt-7 lg:mt-9 mb-0 grid list-none grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 ps-0"
                aria-busy="true"
                aria-label="Đang tải danh mục khóa học"
              >
                {[1, 2, 3].map((i) => (
                  <li key={i} className="flex">
                    <div className="flex flex-col w-full overflow-hidden rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#131C2B] animate-pulse">
                      <div className="aspect-[16/10] w-full bg-slate-200/80 dark:bg-white/10" />
                      <div className="flex flex-1 flex-col p-5 space-y-3">
                        <div className="h-3.5 w-40 rounded bg-slate-200/80 dark:bg-white/10" />
                        <div className="h-5 w-4/5 rounded bg-slate-200/80 dark:bg-white/10" />
                        <div className="space-y-2 pt-1">
                          <div className="h-3.5 w-full rounded bg-slate-200/80 dark:bg-white/10" />
                          <div className="h-3.5 w-5/6 rounded bg-slate-200/80 dark:bg-white/10" />
                        </div>
                      </div>
                      <div className="border-t border-slate-100 dark:border-white/10 px-5 py-3.5 flex items-center justify-between gap-3">
                        <div className="space-y-1.5">
                          <div className="h-2.5 w-20 rounded bg-slate-200/80 dark:bg-white/10" />
                          <div className="h-5 w-24 rounded bg-slate-200/80 dark:bg-white/10" />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <div className="h-9 w-20 rounded-lg bg-slate-200/80 dark:bg-white/10" />
                          <div className="h-9 w-24 rounded-lg bg-slate-200/80 dark:bg-white/10" />
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : coursesError && catalogCards.length === 0 ? (
              <div className="mt-7 lg:mt-9 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#131C2B] p-10 text-center space-y-3">
                <span className="material-symbols-outlined text-4xl text-rose-500">cloud_off</span>
                <h3 className="text-base font-bold text-[#0F2942] dark:text-white mb-0">
                  Không thể tải danh mục khóa học
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mb-0">
                  Kết nối tới máy chủ tạm thời bị gián đoạn. Vui lòng thử tải lại để xem các lớp đang tuyển sinh.
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => refreshCourses()}
                    className="furniro-btn-gold h-10 px-5 text-xs sm:text-sm cursor-pointer"
                    style={{ color: '#FFFFFF' }}
                  >
                    <span className="material-symbols-outlined text-[17px]">refresh</span>
                    <span>Thử lại</span>
                  </button>
                </div>
              </div>
            ) : catalogCards.length === 0 ? (
              <div className="mt-7 lg:mt-9 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#131C2B] p-10 text-center space-y-3">
                <span className="material-symbols-outlined text-4xl text-slate-400">school</span>
                <h3 className="text-base font-bold text-[#0F2942] dark:text-white mb-0">
                  Hiện chưa có khóa học đang mở tuyển sinh
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mb-0">
                  Ban Đào tạo đang cập nhật lịch khai giảng mới. Bạn có thể để lại thông tin để nhận lịch mở lớp sớm nhất.
                </p>
                <div className="pt-1">
                  <Link
                    href="/contact"
                    className="furniro-btn-outline h-10 px-5 text-xs sm:text-sm no-underline"
                  >
                    <span>Liên hệ học vụ</span>
                  </Link>
                </div>
              </div>
            ) : (
            <ul
              className={`mt-7 lg:mt-9 mb-0 grid list-none grid-cols-1 md:grid-cols-2 ${courseGridCols} gap-6 ps-0`}
            >
              {catalogCards.map((course) => {
                const isSaved = savedIds.includes(course.id)
                const isEnrolled = purchasedCourseIds.has(course.id)
                const cardHighlights =
                  course.curriculum.length > 0
                    ? course.curriculum.slice(0, 2)
                    : course.description
                      ? [course.description]
                      : [
                          'Học trực tiếp theo ca cố định cùng giảng viên và xem lại video 24/7',
                        ]

                return (
                  <li key={course.id} className="flex">
                    <article
                      onClick={() => router.push(course.href)}
                      className="group cursor-pointer flex flex-col w-full overflow-hidden rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#131C2B] shadow-[0_2px_14px_rgba(15,41,66,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#102A4C]/30 hover:shadow-[0_16px_34px_-10px_rgba(15,41,66,0.13)]"
                    >
                      {/* Course Thumbnail Header */}
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                        <Link
                          href={course.href}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Xem chi tiết khóa học ${course.title}`}
                          className="block relative w-full h-full"
                        >
                          <OptimizedImage
                            src={course.image}
                            alt={course.title}
                            fill
                            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                            className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                          />
                        </Link>

                        {/* Left Academic Type / Discount Pill */}
                        <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5 pointer-events-none">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold shadow-xs ${
                              course.courseType === 'combo'
                                ? 'bg-[#102A4C] text-white'
                                : 'bg-white/95 text-[#102A4C]'
                            }`}
                            style={course.courseType === 'combo' ? { color: '#FFFFFF' } : undefined}
                          >
                            <span className="material-symbols-outlined text-[13px] text-[#19864C]">
                              {course.courseType === 'combo' ? 'workspace_premium' : 'sensors'}
                            </span>
                            <span>
                              {course.courseType === 'combo' ? 'Lộ trình Combo' : 'Lớp Live thực chiến'}
                            </span>
                          </span>
                          {course.discountPct && (
                            <span
                              className="rounded-md bg-[#19864C] px-2 py-1 text-[11px] font-bold text-white shadow-xs"
                              style={{ color: '#FFFFFF' }}
                            >
                              -{course.discountPct}%
                            </span>
                          )}
                        </div>

                        {/* Top-right Save & Share Quick Buttons */}
                        <div
                          className="absolute top-3 right-3 flex items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            aria-pressed={isSaved}
                            onClick={(e) => {
                              e.stopPropagation()
                              toggleSave(course.id)
                            }}
                            title={isSaved ? 'Bỏ lưu khóa học' : 'Lưu khóa học'}
                            aria-label={isSaved ? 'Bỏ lưu khóa học' : 'Lưu khóa học'}
                            className="grid size-8 cursor-pointer place-items-center rounded-lg bg-white/95 text-slate-700 shadow-xs backdrop-blur-xs transition-colors hover:bg-white hover:text-rose-600"
                          >
                            <span
                              className={`material-symbols-outlined text-[17px] ${
                                isSaved ? 'text-rose-600' : ''
                              }`}
                              style={isSaved ? { fontVariationSettings: "'FILL' 1" } : undefined}
                            >
                              favorite
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleShareCourse(course.id)
                            }}
                            title="Sao chép liên kết khóa học"
                            aria-label="Sao chép liên kết khóa học"
                            className="grid size-8 cursor-pointer place-items-center rounded-lg bg-white/95 text-slate-700 shadow-xs backdrop-blur-xs transition-colors hover:bg-white hover:text-[#102A4C]"
                          >
                            <span className="material-symbols-outlined text-[17px]">share</span>
                          </button>
                        </div>

                        {isAdmin && (showAdminImageBtns || isEditingUi) && (
                          <AdminImageEditButton
                            label="Đổi ảnh"
                            className="absolute bottom-2.5 right-2.5"
                            onClick={() => {
                              const rawCourse = courses.find((c) => c.id === course.id)
                              if (!rawCourse) return
                              setEditingImageTarget({
                                slotKey: `course-${course.id}`,
                                label: `Ảnh Khóa học — ${course.title}`,
                                currentUrl: course.image,
                                onSave: async (newUrl) => {
                                  const { schedules: _omitSchedules, ...coursePayload } = rawCourse
                                  await updateCourse({ ...coursePayload, thumbnail: newUrl })
                                  await refreshCourses()
                                  MySwal.fire({
                                    icon: 'success',
                                    title: 'Đã cập nhật ảnh khóa học!',
                                    toast: true,
                                    position: 'top-end',
                                    timer: 2000,
                                    showConfirmButton: false,
                                  })
                                },
                              })
                            }}
                          />
                        )}
                      </div>

                      {/* Course Structured Body */}
                      <div className="flex flex-1 flex-col p-5">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <span className="material-symbols-outlined text-[15px] text-[#19864C]">
                              person
                            </span>
                            <span>GV. {course.instructor}</span>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <span className="material-symbols-outlined text-[15px] text-[#102A4C] dark:text-sky-400">
                              event_note
                            </span>
                            <span>{course.lessons} buổi học</span>
                          </span>
                          {course.schedules.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <span className="material-symbols-outlined text-[15px] text-[#19864C]">
                                  calendar_month
                                </span>
                                <span>{course.schedules.length} ca Live</span>
                              </span>
                            </>
                          )}
                        </div>

                        <h3 className="mt-2 mb-0 text-[1.08rem] leading-[1.35] font-bold text-[#0F2942] dark:text-white line-clamp-2">
                          <Link
                            href={course.href}
                            onClick={(e) => e.stopPropagation()}
                            className="text-inherit no-underline group-hover:text-[#19864C] transition-colors"
                          >
                            {course.title}
                          </Link>
                        </h3>

                        {/* Direct Curriculum Highlights */}
                        <ul className="mt-3 mb-0 space-y-1.5 ps-0 list-none flex-1">
                          {cardHighlights.map((point, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300"
                            >
                              <span className="material-symbols-outlined text-[15px] text-[#19864C] mt-0.5 shrink-0">
                                check_circle
                              </span>
                              <span className="line-clamp-2">{point}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Course Tuition & Action Footer */}
                      <div className="border-t border-slate-100 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] px-5 py-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                            Học phí trọn khóa
                          </span>
                          <div className="flex flex-wrap items-baseline gap-1.5">
                            <span className="text-base sm:text-[1.08rem] font-extrabold text-[#0F2942] dark:text-white tabular-nums">
                              {formatVnd(course.price)}
                            </span>
                            {course.oldPrice && (
                              <del className="text-xs text-slate-400 tabular-nums">
                                {formatVnd(course.oldPrice)}
                              </del>
                            )}
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-1.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setPreviewCourse(course)
                            }}
                            className="h-9 cursor-pointer rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.05] px-2.5 text-xs font-semibold text-[#102A4C] dark:text-slate-200 transition-colors hover:border-[#102A4C] hover:bg-slate-100"
                          >
                            Đề cương
                          </button>
                          <Link
                            href={getEnrollHref(course.id, isEnrolled, isPaidCourse({ price: course.price }))}
                            onClick={(e) => e.stopPropagation()}
                            className={`inline-flex h-9 items-center gap-1 rounded-lg px-3.5 text-xs font-semibold text-white no-underline shadow-2xs transition-colors ${
                              isEnrolled
                                ? 'bg-[#19864C] hover:bg-[#146E3E]'
                                : 'bg-[#102A4C] hover:bg-[#163863]'
                            }`}
                            style={{ color: '#FFFFFF' }}
                          >
                            <span>{isEnrolled ? 'Vào lớp' : isPaidCourse({ price: course.price }) ? CONTACT_TO_ENROLL_LABEL : 'Ghi danh'}</span>
                            <span className="material-symbols-outlined text-[14px]">
                              arrow_forward
                            </span>
                          </Link>
                        </div>
                      </div>
                    </article>
                  </li>
                )
              })}
            </ul>
            )}
          </div>
        </section>

        {/* =================================================================
            4. QUY TRÌNH & TRẢI NGHIỆM LỚP HỌC — Deep Academic Navy Interactive Showcase
            ================================================================= */}
        <section
          id="khong-gian"
          className="tq-navy-band scroll-mt-20 py-14 lg:py-16"
          aria-labelledby="rooms-title"
          data-tq-reveal
        >
          <div className="furniro-container grid gap-8 lg:grid-cols-12 lg:gap-10 items-center">
            {/* Left Interactive Selector */}
            <div className="lg:col-span-5 space-y-5">
              <div>
                <p
                  className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em]"
                  style={{ color: '#6EE7B7' }}
                >
                  TRẢI NGHIỆM HỌC TẬP CHUẨN HÓA
                </p>
                <h2
                  id="rooms-title"
                  contentEditable={isEditingUi}
                  suppressContentEditableWarning
                  onBlur={(e) =>
                    setDraftCms({ ...draftCms, roomsTitle: e.currentTarget.textContent || '' })
                  }
                  className={`furniro-h2 mb-0 font-extrabold ${editHighlight}`}
                  style={{ color: '#FFFFFF' }}
                >
                  {activeCms.roomsTitle}
                </h2>
                <p
                  contentEditable={isEditingUi}
                  suppressContentEditableWarning
                  onBlur={(e) =>
                    setDraftCms({ ...draftCms, roomsDescription: e.currentTarget.textContent || '' })
                  }
                  className={`mt-2.5 mb-0 text-sm leading-relaxed ${editHighlight}`}
                  style={{ color: 'rgba(226, 232, 240, 0.86)' }}
                >
                  {activeCms.roomsDescription}
                </p>
              </div>

              {rooms.length > 0 && (
                <div className="space-y-2" role="tablist" aria-label="Các khâu tổ chức lớp học">
                  {rooms.map((room, idx) => {
                    const selected = idx === activeRoomIdx % rooms.length
                    return (
                      <button
                        key={`${room.title}-${idx}`}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setActiveRoomIdx(idx)}
                        className={`w-full cursor-pointer rounded-xl border px-4 py-3 text-left transition-all flex items-center justify-between gap-3 ${
                          selected
                            ? 'border-emerald-400/50 bg-white/[0.12] shadow-sm'
                            : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`inline-flex size-7 shrink-0 items-center justify-center rounded-md text-xs font-extrabold ${
                              selected ? 'bg-[#19864C]' : 'bg-white/10'
                            }`}
                            style={{ color: '#FFFFFF' }}
                          >
                            0{idx + 1}
                          </span>
                          <div className="min-w-0">
                            <span
                              className="block text-[11px] font-semibold uppercase tracking-wider"
                              style={{ color: selected ? '#6EE7B7' : 'rgba(203, 213, 225, 0.75)' }}
                            >
                              {room.tag}
                            </span>
                            <span
                              className="block text-sm font-bold truncate"
                              style={{ color: '#FFFFFF' }}
                            >
                              {room.title}
                            </span>
                          </div>
                        </div>
                        <span
                          className="material-symbols-outlined text-[18px] shrink-0"
                          style={{ color: selected ? '#6EE7B7' : 'rgba(203, 213, 225, 0.5)' }}
                        >
                          chevron_right
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}

              <div className="pt-1">
                <Link
                  href={activeCms.roomsCtaHref || '/documents'}
                  className="furniro-btn-emerald h-11 px-6 text-sm no-underline"
                  style={{ color: '#FFFFFF' }}
                >
                  <span>{activeCms.roomsCtaLabel}</span>
                  <span className="material-symbols-outlined text-[17px]">arrow_forward</span>
                </Link>
              </div>
            </div>

            {/* Right Active Visual Frame */}
            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-white/15 bg-white/[0.06] p-2.5 sm:p-3.5 backdrop-blur-xs shadow-2xl">
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-[#0A1C2E]">
                  <OptimizedImage
                    src={sanitizeImage(currentRoom.image, activeRoomIdx)}
                    alt={currentRoom.title}
                    fill
                    sizes="(max-width: 1024px) 100vw, 660px"
                    className="object-cover transition-all duration-500"
                  />

                  {isAdmin && (showAdminImageBtns || isEditingUi) && rooms.length > 0 && (
                    <AdminImageEditButton
                      label={`Đổi ảnh 0${(activeRoomIdx % rooms.length) + 1}`}
                      className="absolute top-3 right-3"
                      onClick={() => {
                        const targetIdx = activeRoomIdx % rooms.length
                        const slide = rooms[targetIdx]
                        setEditingImageTarget({
                          slotKey: `room-${targetIdx}`,
                          label: `Ảnh Trải nghiệm #0${targetIdx + 1} — ${slide.title}`,
                          currentUrl: sanitizeImage(slide.image, targetIdx),
                          defaultUrl: FALLBACK_IMAGES[targetIdx % FALLBACK_IMAGES.length],
                          onSave: (newUrl) =>
                            saveCmsPatchImmediate((base) => {
                              const nextRooms = [...base.rooms]
                              if (nextRooms[targetIdx]) {
                                nextRooms[targetIdx] = { ...nextRooms[targetIdx], image: newUrl }
                              }
                              return { ...base, rooms: nextRooms }
                            }),
                        })
                      }}
                    />
                  )}

                  <div
                    className="absolute inset-x-0 bottom-0 p-4 sm:p-5 flex flex-wrap items-end justify-between gap-3"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(10,25,41,0) 0%, rgba(10,25,41,0.88) 100%)',
                    }}
                  >
                    <div>
                      <span
                        className="inline-block rounded-md bg-[#19864C] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider"
                        style={{ color: '#FFFFFF' }}
                      >
                        {currentRoom.tag}
                      </span>
                      <h3
                        className="mt-1.5 mb-0 text-lg sm:text-xl font-bold"
                        style={{ color: '#FFFFFF' }}
                      >
                        {currentRoom.title}
                      </h3>
                    </div>
                    <Link
                      href={currentRoom.href || '/documents'}
                      className="inline-flex h-9 items-center gap-1 rounded-lg bg-white px-3.5 text-xs font-bold text-[#102A4C] no-underline shadow-sm transition-colors hover:bg-emerald-50"
                    >
                      <span>Trải nghiệm ngay</span>
                      <span className="material-symbols-outlined text-[15px]">north_east</span>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =================================================================
            5. KHÔNG GIAN LỚP HỌC & ĐĂNG KÝ TƯ VẤN LỘ TRÌNH
            ================================================================= */}
        <section
          className="furniro-container py-12 lg:py-16 space-y-10"
          aria-labelledby="gallery-title"
          data-tq-reveal
        >
          <div className="text-center max-w-2xl mx-auto">
            <p
              contentEditable={isEditingUi}
              suppressContentEditableWarning
              onBlur={(e) =>
                setDraftCms({ ...draftCms, galleryEyebrow: e.currentTarget.textContent || '' })
              }
              className={`mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#19864C] ${editHighlight}`}
            >
              {activeCms.galleryEyebrow}
            </p>
            <h2
              id="gallery-title"
              contentEditable={isEditingUi}
              suppressContentEditableWarning
              onBlur={(e) =>
                setDraftCms({ ...draftCms, galleryHashtag: e.currentTarget.textContent || '' })
              }
              className={`furniro-h2 mb-0 font-extrabold text-[#0F2942] dark:text-white ${editHighlight}`}
            >
              {activeCms.galleryHashtag}
            </h2>
          </div>

          {/* Clean 3-Card Real Studio & Learning Gallery */}
          <ul className="mb-0 grid list-none grid-cols-1 md:grid-cols-3 gap-5 ps-0">
            {cleanGalleryPhotos.map((imgSrc, idx) => {
              const cap = CLASSROOM_CAPTIONS[idx % CLASSROOM_CAPTIONS.length]
              return (
                <li
                  key={idx}
                  className="group relative overflow-hidden rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-100 aspect-[16/10.5] shadow-xs"
                >
                  <OptimizedImage
                    src={imgSrc}
                    alt={cap.title}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                  />

                  {isAdmin && (showAdminImageBtns || isEditingUi) && (
                    <AdminImageEditButton
                      label="Đổi ảnh"
                      className="absolute top-2.5 right-2.5"
                      onClick={() =>
                        setEditingImageTarget({
                          slotKey: `gallery-${idx}`,
                          label: `Ảnh Không gian lớp học #0${idx + 1} — ${cap.title}`,
                          currentUrl: imgSrc,
                          defaultUrl: FALLBACK_IMAGES[idx % FALLBACK_IMAGES.length],
                          onSave: (newUrl) =>
                            saveCmsPatchImmediate((base) => {
                              const nextGallery = Array.isArray(base.galleryImages)
                                ? [...base.galleryImages]
                                : [...FALLBACK_IMAGES]
                              nextGallery[idx] = newUrl
                              return { ...base, galleryImages: nextGallery }
                            }),
                        })
                      }
                    />
                  )}

                  <div
                    className="absolute inset-x-0 bottom-0 p-4"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(15,41,66,0) 0%, rgba(15,41,66,0.84) 100%)',
                    }}
                  >
                    <span
                      className="text-[10.5px] font-bold uppercase tracking-wider"
                      style={{ color: '#6EE7B7' }}
                    >
                      {cap.tag}
                    </span>
                    <p
                      className="mt-0.5 mb-0 text-sm font-bold leading-snug"
                      style={{ color: '#FFFFFF' }}
                    >
                      {cap.title}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>

          {/* Direct Academic Consultation Banner */}
          <div className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-[#F8FAFC] dark:bg-[#131C2B] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-[0_4px_20px_rgba(15,41,66,0.04)]">
            <div className="flex items-start gap-4 max-w-2xl">
              <span className="hidden sm:inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#102A4C] text-white shadow-xs"
                style={{ color: '#FFFFFF' }}
              >
                <span className="material-symbols-outlined text-[24px]">support_agent</span>
              </span>
              <div>
                <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#19864C]">
                  TƯ VẤN HỌC VỤ 1–1
                </p>
                <h3 className="mb-1 text-lg sm:text-xl font-extrabold text-[#0F2942] dark:text-white">
                  Cần tư vấn chọn lộ trình hoặc xếp ca tối phù hợp lịch làm việc?
                </h3>
                <p className="mb-0 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Ban Đào tạo TQ Academy hỗ trợ kiểm tra nền tảng hiện tại, gợi ý lớp phù hợp và gửi đề cương chi tiết qua Gmail trước khi ghi danh.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href="/contact"
                className="furniro-btn-gold h-11 px-6 text-xs sm:text-sm no-underline"
                style={{ color: '#FFFFFF' }}
              >
                <span>Nhận tư vấn lộ trình</span>
                <span className="material-symbols-outlined text-[17px]">arrow_forward</span>
              </Link>
              <Link
                href="/documents"
                className="furniro-btn-outline h-11 px-5 text-xs sm:text-sm no-underline"
              >
                <span>Xem tài liệu mẫu</span>
              </Link>
            </div>
          </div>
        </section>

        {/* =================================================================
            6. CAM KẾT ĐÀO TẠO STRIP
            ================================================================= */}
        <FurniroFeaturesStrip items={activeCms.features} />
      </main>

      {/* Quick Course Detail Modal: Giáo trình đầy đủ, Lịch học, Học phí, Nút đăng ký */}
      {previewCourse && (() => {
        const isEnrolled = purchasedCourseIds.has(previewCourse.id)
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="home-course-preview-title"
            onClick={() => setPreviewCourse(null)}
          >
            <div
              className="w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden rounded-2xl bg-white dark:bg-[#131C2B] shadow-2xl border border-slate-200 dark:border-white/10"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex items-start justify-between gap-4 shrink-0">
                <div className="min-w-0">
                  <p className="mb-0 text-[11px] font-bold uppercase tracking-[0.14em] text-[#19864C]">
                    {previewCourse.courseType === 'combo' ? 'Lộ trình Combo' : 'Chi tiết khóa học'}
                  </p>
                  <h3
                    id="home-course-preview-title"
                    className="mt-1 mb-0 text-lg sm:text-xl font-extrabold text-[#0F2942] dark:text-white leading-snug"
                  >
                    {previewCourse.title}
                  </h3>
                  <p className="mt-1 mb-0 text-xs text-slate-500 dark:text-slate-400">
                    {previewCourse.subtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewCourse(null)}
                  className="grid size-8 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#102A4C] dark:text-slate-300 dark:hover:bg-white/10 shrink-0"
                  aria-label="Đóng chi tiết khóa học"
                >
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
                {previewCourse.description && (
                  <p className="mb-0 text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                    {previewCourse.description}
                  </p>
                )}

                {/* Lịch học */}
                <div className="space-y-2.5">
                  <h4 className="mb-0 text-xs font-bold uppercase tracking-wider text-[#102A4C] dark:text-emerald-300 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-[#19864C]">
                      calendar_month
                    </span>
                    <span>Lịch học trực tuyến</span>
                  </h4>
                  {previewCourse.schedules.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {previewCourse.schedules.map((sched) => (
                        <div
                          key={sched.id}
                          className="rounded-xl border border-slate-200/90 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] px-3.5 py-2.5 space-y-0.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#0F2942] dark:text-white">
                              {sched.name}
                            </span>
                            <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#19864C]/12 text-[#19864C] dark:text-emerald-300 shrink-0">
                              Live
                            </span>
                          </div>
                          <p className="mb-0 text-xs text-slate-600 dark:text-slate-300">
                            {[sched.days, sched.time].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/15 bg-slate-50/70 dark:bg-white/[0.02] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <p className="mb-0 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                        Khóa học chưa mở ca cố định mới — vui lòng liên hệ học vụ để được xếp ca gần nhất.
                      </p>
                      <Link
                        href="/contact"
                        className="text-xs font-semibold text-[#19864C] hover:underline no-underline shrink-0"
                      >
                        Liên hệ học vụ →
                      </Link>
                    </div>
                  )}
                </div>

                {/* Giáo trình (toàn bộ, không cắt cụt) */}
                <div className="space-y-2.5">
                  <h4 className="mb-0 text-xs font-bold uppercase tracking-wider text-[#102A4C] dark:text-emerald-300 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-[#19864C]">
                      menu_book
                    </span>
                    <span>Giáo trình chi tiết ({previewCourse.curriculum.length} buổi)</span>
                  </h4>
                  {previewCourse.curriculum.length > 0 ? (
                    <ol className="space-y-2.5 ps-0 list-none border-y border-slate-200 dark:border-white/10 py-4 mb-0">
                      {previewCourse.curriculum.map((item, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200"
                        >
                          <span
                            className="grid size-5 shrink-0 place-items-center rounded-md bg-[#102A4C] text-[11px] font-bold mt-0.5"
                            style={{ color: '#FFFFFF' }}
                          >
                            {idx + 1}
                          </span>
                          <span className="leading-relaxed">{item}</span>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="mb-0 text-sm text-slate-500 dark:text-slate-400">
                      Giáo trình chi tiết đang được cập nhật.
                    </p>
                  )}
                </div>
              </div>

              {/* Học phí & Nút đăng ký */}
              <div className="p-5 sm:px-6 border-t border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-[#0D1522] flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div>
                  <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                    Học phí trọn khóa
                  </span>
                  <div className="flex flex-wrap items-baseline gap-2 mt-0.5">
                    <span className="text-lg font-extrabold text-[#0F2942] dark:text-white tabular-nums">
                      {formatVnd(previewCourse.price)}
                    </span>
                    {previewCourse.oldPrice && (
                      <>
                        <del className="text-xs text-slate-400 tabular-nums">
                          {formatVnd(previewCourse.oldPrice)}
                        </del>
                        {previewCourse.discountPct && (
                          <span
                            className="px-2 py-0.5 rounded-md bg-[#19864C] text-[11px] font-bold text-white"
                            style={{ color: '#FFFFFF' }}
                          >
                            -{previewCourse.discountPct}%
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={previewCourse.href}
                    className="furniro-btn-outline h-10 px-4 text-xs no-underline"
                  >
                    <span>Mở trang khóa học</span>
                  </Link>
                  <Link
                    href={getEnrollHref(previewCourse.id, isEnrolled, isPaidCourse({ price: previewCourse.price }))}
                    className={`${isEnrolled ? 'furniro-btn-emerald' : 'furniro-btn-gold'} h-10 px-5 text-xs no-underline`}
                    style={{ color: '#FFFFFF' }}
                  >
                    <span>
                      {isEnrolled ? 'Đã nhập học · Vào lớp' : isPaidCourse({ price: previewCourse.price }) ? CONTACT_TO_ENROLL_LABEL : 'Tiếp tục Ghi danh'}
                    </span>
                    <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )
      })()}

      <InlineImageEditorModal
        target={editingImageTarget}
        onClose={() => setEditingImageTarget(null)}
      />

      <Footer />
    </div>
  )
}
