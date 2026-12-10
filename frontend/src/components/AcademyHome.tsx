'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Swal from 'sweetalert2'
import withReactContent from 'sweetalert2-react-content'
import { useRole } from '@/context/RoleContext'
import { useCourses, type Course } from '@/hooks/useCourses'
import { usePublicUiCms } from '@/hooks/usePublicUiCms'
import type { PublicUiCmsConfig, RoomSlideItem } from '@/lib/publicUiCms'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import { FurniroFeaturesStrip } from '@/components/FurniroSections'
import OptimizedImage from '@/components/OptimizedImage'
import { publicCourseTitle } from '@/lib/publicCourseTitle'

const MySwal = withReactContent(Swal)
const SAVED_COURSES_STORAGE_KEY = 'tq_saved_courses'

interface CatalogCourseCard {
  id: string
  title: string
  subtitle: string
  instructor: string
  lessons: number
  price: number
  oldPrice?: number
  badge?: { label: string; tone: 'danger' | 'info' }
  image: string
  href: string
  curriculum: string[]
}

const FALLBACK_CATALOG_COURSES: CatalogCourseCard[] = [
  {
    id: 'fb-ads-mastery',
    title: 'Quản trị Ads Thực chiến',
    subtitle: 'GV. Lâm Trần Quân · 16 buổi Live',
    instructor: 'Lâm Trần Quân',
    lessons: 16,
    price: 2_500_000,
    oldPrice: 3_500_000,
    badge: { label: '-28%', tone: 'danger' },
    image: '/images/hero-studio.jpg',
    href: '/academy',
    curriculum: [
      'Thiết lập kiến trúc chiến dịch & phân tách nhóm đối tượng chuẩn',
      'Đọc chỉ số chuyển đổi trực tiếp trên tài khoản thật tại lớp',
      'Chẩn đoán điểm rơi ngân sách và mở rộng quy mô an toàn',
    ],
  },
  {
    id: 'tiktok-commerce',
    title: 'Vận hành Kênh & Live Studio',
    subtitle: 'Ban Giảng huấn TQ · 14 buổi Live',
    instructor: 'Ban Giảng huấn TQ',
    lessons: 14,
    price: 2_800_000,
    badge: { label: 'Mới', tone: 'info' },
    image: '/images/classroom-session.jpg',
    href: '/academy',
    curriculum: [
      'Khung kịch bản giữ chân người xem & tổ chức phiên Live thực tế',
      'Điều phối nhịp vận hành ca phát sóng và kiểm soát chỉ số thời gian thực',
      'Xây dựng thư viện nội dung chuyển đổi cao theo từng ngành',
    ],
  },
  {
    id: 'growth-analytics',
    title: 'Phân tích Chỉ số Tăng trưởng',
    subtitle: 'GV. Lâm Trần Quân · 12 buổi Live',
    instructor: 'Lâm Trần Quân',
    lessons: 12,
    price: 3_200_000,
    oldPrice: 4_500_000,
    badge: { label: '-29%', tone: 'danger' },
    image: '/images/library-materials.jpg',
    href: '/academy',
    curriculum: [
      'Thiết lập bảng theo dõi phễu chuyển đổi và chi phí theo ngày',
      'Xử lý biến động chi phí quảng cáo và tối ưu điểm chạm khách hàng',
      'Bảo vệ kế hoạch tối ưu thực tế 1-1 cùng giảng viên',
    ],
  },
  {
    id: 'content-system',
    title: 'Biên tập Nội dung Chuyển đổi',
    subtitle: 'Ban Giảng huấn TQ · 10 buổi Live',
    instructor: 'Ban Giảng huấn TQ',
    lessons: 10,
    price: 1_950_000,
    badge: { label: 'Mới', tone: 'info' },
    image: '/images/furniro/gallery-desk.webp',
    href: '/academy',
    curriculum: [
      'Cấu trúc thông điệp thuyết phục & tiêu đề thu hút đúng tệp',
      'Thực hành sản xuất và sửa bài trực tiếp từng học viên trên lớp',
      'Chuẩn hóa quy trình kiểm duyệt nội dung trước khi phân phối',
    ],
  },
  {
    id: 'multi-channel-combo',
    title: 'Lộ trình Đa kênh Toàn diện',
    subtitle: 'Combo Thực chiến · 28 buổi Live',
    instructor: 'Lâm Trần Quân',
    lessons: 28,
    price: 4_900_000,
    oldPrice: 7_000_000,
    badge: { label: '-30%', tone: 'danger' },
    image: '/images/furniro/range-living.webp',
    href: '/academy',
    curriculum: [
      'Kết hợp đồng bộ chiến dịch quảng cáo, nội dung và vận hành phiên Live',
      'Kèm cặp sát sao qua từng giai đoạn triển khai dự án thật',
      'Trọn bộ giáo trình, biểu mẫu và lưu trữ video ghi hình 24/7',
    ],
  },
  {
    id: 'creative-production',
    title: 'Sản xuất Video Ngắn Thực tế',
    subtitle: 'Studio Thực hành · 12 buổi Live',
    instructor: 'Ban Giảng huấn TQ',
    lessons: 12,
    price: 2_200_000,
    image: '/images/furniro/room-bright-dining.webp',
    href: '/academy',
    curriculum: [
      'Thiết lập góc máy, ánh sáng tự nhiên và bố cục khung hình gọn đẹp',
      'Dựng nhịp nhanh, chèn điểm nhấn thị giác và tối ưu tỷ lệ xem hết',
      'Sửa trực tiếp sản phẩm của học viên sau mỗi ca học',
    ],
  },
  {
    id: 'crm-automation',
    title: 'Tối ưu Chăm sóc & Giữ chân',
    subtitle: 'Chuyên đề Vận hành · 08 buổi Live',
    instructor: 'Lâm Trần Quân',
    lessons: 8,
    price: 1_650_000,
    badge: { label: 'Mới', tone: 'info' },
    image: '/images/furniro/range-dining.webp',
    href: '/academy',
    curriculum: [
      'Thiết kế kịch bản phản hồi nhanh và phân nhóm khách hàng tiềm năng',
      'Đo lường tỷ lệ quay lại và tối ưu quy trình phối hợp đội nhóm',
    ],
  },
  {
    id: 'executive-mentoring',
    title: 'Cố vấn Chiến lược 1-1 Tại lớp',
    subtitle: 'Lớp giới hạn sĩ số · 15 buổi Live',
    instructor: 'Lâm Trần Quân',
    lessons: 15,
    price: 5_500_000,
    oldPrice: 6_800_000,
    badge: { label: '-19%', tone: 'danger' },
    image: '/images/furniro/room-inner-peace.webp',
    href: '/academy',
    curriculum: [
      'Chẩn đoán trực tiếp mô hình và tài khoản vận hành của từng học viên',
      'Xây dựng lộ trình tối ưu riêng và theo dõi kết quả hàng tuần',
    ],
  },
]

/**
 * Calibrated 9-tile collage coordinates (scaled proportionally to 0.84x so it fits
 * comfortably without overpowering laptop viewports).
 */
const GALLERY_BOXES: readonly [number, number, number, number][] = [
  [-150, 48, 232, 320],
  [-150, 384, 320, 270],
  [92, 108, 378, 262],
  [182, 384, 288, 204],
  [484, 178, 248, 328],
  [746, 132, 244, 292],
  [746, 438, 150, 204],
  [910, 438, 218, 166],
  [1004, 60, 356, 364],
]

const FALLBACK_IMAGES = [
  '/images/hero-studio.jpg',
  '/images/classroom-session.jpg',
  '/images/library-materials.jpg',
  '/images/furniro/gallery-desk.webp',
  '/images/furniro/range-living.webp',
  '/images/furniro/room-bright-dining.webp',
  '/images/furniro/range-dining.webp',
  '/images/furniro/room-inner-peace.webp',
]

function formatVnd(price: number) {
  return new Intl.NumberFormat('vi-VN').format(price || 0) + 'đ'
}

function mapLiveCourseToCard(course: Course, idx: number): CatalogCourseCard {
  const cleanTitle = publicCourseTitle(course.title) || course.title
  const lessons = course.curriculum?.length || course.lessons || 12
  const sale = course.salePrice || 2_500_000
  const orig = course.originalPrice && course.originalPrice > sale ? course.originalPrice : undefined
  const pct = orig ? Math.round(((orig - sale) / orig) * 100) : 0

  let badge: CatalogCourseCard['badge'] = undefined
  if (pct >= 5) {
    badge = { label: `-${pct}%`, tone: 'danger' }
  } else if (idx % 2 === 1) {
    badge = { label: 'Mới', tone: 'info' }
  }

  return {
    id: course.id,
    title: cleanTitle,
    subtitle: `${course.instructor || 'Giảng viên TQ'} · ${lessons} bài học`,
    instructor: course.instructor || 'Giảng viên TQ',
    lessons,
    price: sale,
    oldPrice: orig,
    badge,
    image: course.thumbnail || FALLBACK_IMAGES[idx % FALLBACK_IMAGES.length],
    href: '/academy',
    curriculum:
      course.curriculum && course.curriculum.length > 0
        ? course.curriculum
        : ['Thực hành trực tiếp theo lịch cố định cùng giảng viên và xem lại video ghi hình 24/7.'],
  }
}

function RoomsInspirationCarousel({ rooms }: { rooms: RoomSlideItem[] }) {
  const n = Math.max(1, rooms.length)
  const track = [...rooms, ...rooms]
  const [pos, setPos] = useState(0)
  const [animate, setAnimate] = useState(true)
  const drag = useRef<{ x: number } | null>(null)
  const active = pos % n

  useEffect(() => {
    if (animate) return
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setAnimate(true)))
    return () => cancelAnimationFrame(id)
  }, [animate])

  const next = () => setPos((p) => Math.min(p + 1, 2 * n - 1))
  const prev = () => {
    if (pos === 0) {
      setAnimate(false)
      setPos(n)
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          setAnimate(true)
          setPos(n - 1)
        })
      )
    } else {
      setPos((p) => p - 1)
    }
  }

  const handleTransitionEnd = (e: React.TransitionEvent) => {
    if (e.target !== e.currentTarget) return
    if (pos >= n) {
      setAnimate(false)
      setPos(pos - n)
    }
  }

  return (
    <div
      className="relative overflow-hidden py-1 pe-5 sm:pe-0"
      role="region"
      aria-roledescription="carousel"
      aria-label="Không gian học tập tại TQ Academy"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault()
          next()
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          prev()
        }
      }}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return
        drag.current = { x: e.clientX }
      }}
      onPointerUp={(e) => {
        if (!drag.current) return
        const dx = e.clientX - drag.current.x
        drag.current = null
        if (Math.abs(dx) > 40) (dx < 0 ? next : prev)()
      }}
    >
      {/* Calibrated height: 22rem mobile / 28.5rem desktop */}
      <div
        className="flex h-[21.5rem] sm:h-[28rem] items-start gap-4 sm:gap-5 select-none"
        style={{
          transform: `translateX(calc(${pos} * -1 * (min(18.5rem, 64vw) + 1.25rem)))`,
          transition: animate ? 'transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
        }}
        onTransitionEnd={handleTransitionEnd}
      >
        {track.map((room, i) => {
          const isActive = i === pos
          return (
            <div
              key={`${room.title}-${i}`}
              className="relative shrink-0 overflow-hidden transition-all duration-500"
              style={{
                width: isActive ? 'min(20.75rem, 72vw)' : 'min(18.5rem, 64vw)',
                height: isActive ? '100%' : '86%',
              }}
            >
              <OptimizedImage
                src={room.image}
                alt={room.title}
                fill
                sizes="(max-width: 640px) 72vw, 332px"
                draggable={false}
                className="object-cover"
              />
              <div
                className={`absolute bottom-4 left-4 right-4 sm:right-auto flex items-end transition-all duration-500 ${
                  isActive
                    ? 'translate-y-0 opacity-100'
                    : 'pointer-events-none translate-y-3 opacity-0'
                }`}
              >
                <div className="bg-white/90 dark:bg-[#181614]/92 px-4 pt-4 pb-3.5 backdrop-blur-xs sm:px-5 sm:pt-5 sm:pb-4 max-w-[14.5rem]">
                  <p className="mb-0 flex items-center gap-1.5 text-xs font-medium text-[#616161] dark:text-slate-300">
                    <span>{String((i % n) + 1).padStart(2, '0')}</span>
                    <span className="h-px w-5 bg-[#616161] dark:bg-slate-400" aria-hidden="true" />
                    <span className="truncate">{room.tag}</span>
                  </p>
                  <h3 className="mt-1 mb-0 text-base sm:text-xl leading-[1.25] font-bold text-[#3A3A3A] dark:text-white">
                    {room.title}
                  </h3>
                </div>
                <Link
                  href={room.href}
                  className="grid size-10 shrink-0 place-items-center bg-[#B88E2F] text-white transition-colors hover:bg-[#A07A24]"
                  style={{ color: '#FFFFFF' }}
                  aria-label={`Khám phá ${room.title}`}
                >
                  <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
                </Link>
              </div>
            </div>
          )
        })}
      </div>

      {/* Calibrated 42px Circular Next Button */}
      <button
        type="button"
        onClick={next}
        className="absolute top-1/2 -translate-y-1/2 right-4 sm:right-6 grid size-10 cursor-pointer place-items-center rounded-full bg-white text-[#B88E2F] shadow-[0_4px_14px_1px_rgba(0,0,0,0.16)] transition-colors hover:bg-[#B88E2F] hover:text-white"
        aria-label="Không gian tiếp theo"
      >
        <span className="material-symbols-outlined text-[22px]">chevron_right</span>
      </button>

      {/* Furniro Active Ring Dots */}
      <div
        className="mt-4 flex items-center justify-center sm:justify-start sm:ps-[min(22rem,74vw)] gap-1"
        role="group"
        aria-label="Chọn trang trình chiếu"
      >
        {rooms.map((room, i) => (
          <button
            key={`${room.title}-dot-${i}`}
            type="button"
            className="furniro-dot cursor-pointer"
            aria-label={`Xem ${room.title}`}
            aria-current={i === active}
            onClick={() => setPos(i)}
          />
        ))}
      </div>
    </div>
  )
}

export default function AcademyHome() {
  const { user, role } = useRole()
  const isAdmin = role === 'ADMIN'
  const rootRef = useRef<HTMLDivElement>(null)
  const { courses } = useCourses({ status: 'active' })
  const { cms, saveCms } = usePublicUiCms()

  const [savedIds, setSavedIds] = useState<string[]>([])
  const [previewCourse, setPreviewCourse] = useState<CatalogCourseCard | null>(null)
  const [openOverlayId, setOpenOverlayId] = useState<string | null>(null)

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
  const [draftCms, setDraftCms] = useState<PublicUiCmsConfig>(cms)
  const [isSavingUi, setIsSavingUi] = useState(false)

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

  const liveActive = courses.filter(
    (c) => c.status === 'active' && publicCourseTitle(c.title)
  )
  const catalogCards: CatalogCourseCard[] =
    liveActive.length > 0
      ? liveActive.slice(0, 8).map(mapLiveCourseToCard)
      : FALLBACK_CATALOG_COURSES

  const getEnrollHref = (courseId: string) => {
    const target = `/dashboard/courses?courseId=${encodeURIComponent(courseId)}`
    return user ? target : `/login?redirect=${target}`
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
        '[data-furniro-hero]',
        { y: 16, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.65,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        }
      )

      gsap.utils.toArray<HTMLElement>('[data-furniro-reveal]').forEach((el) => {
        gsap.fromTo(
          el,
          { y: 20, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.65,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: el,
              start: 'top 87%',
              once: true,
            },
          }
        )
      })
    }, rootRef)

    return () => ctx.revert()
  }, [])

  const editHighlight = isEditingUi
    ? 'ring-2 ring-dashed ring-[#B88E2F] rounded px-1 -mx-1 cursor-text bg-white/40 dark:bg-black/20'
    : ''

  return (
    <div ref={rootRef} className="furniro-public min-h-screen flex flex-col">
      <TopNavbar />

      {/* Admin Floating Live Edit Toolbar (Visible ONLY to Admin role) */}
      {isAdmin && (
        <div className="fixed bottom-5 left-5 z-50 flex flex-wrap items-center gap-2">
          {isEditingUi ? (
            <div className="flex items-center gap-2 rounded-full bg-[#1B2124] px-3.5 py-2 shadow-xl border border-white/15">
              <span className="text-xs font-semibold text-[#D9B56A] px-1">
                Chế độ sửa trực tiếp
              </span>
              <button
                type="button"
                disabled={isSavingUi}
                onClick={handleSaveLiveUi}
                className="rounded-full bg-[#B88E2F] hover:bg-[#A07A24] px-3.5 py-1.5 text-xs font-bold text-white transition-colors"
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
                className="rounded-full bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-medium text-slate-200"
                style={{ color: '#FFFFFF' }}
              >
                Hủy
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsEditingUi(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1B2124] hover:bg-[#2F373B] px-4 py-2.5 text-xs font-bold text-white shadow-lg border border-white/15 transition-colors"
                style={{ color: '#FFFFFF' }}
              >
                <span className="material-symbols-outlined text-[16px]">edit_note</span>
                Sửa nhanh giao diện
              </button>
              <Link
                href="/dashboard/admin/settings"
                className="inline-flex items-center gap-1 rounded-full bg-white hover:bg-[#FFF3E3] px-3.5 py-2.5 text-xs font-bold text-[#1B2124] shadow-lg border border-black/10 no-underline transition-colors"
              >
                <span className="material-symbols-outlined text-[16px] text-[#B88E2F]">tune</span>
                Quản trị CMS
              </Link>
            </div>
          )}
        </div>
      )}

      <main className="flex-1">
        {/* =================================================================
            1. FURNIRO HERO — Calibrated Viewport Height (37.5rem) & Card (33rem)
            ================================================================= */}
        <section className="relative mx-auto max-w-[110rem] lg:h-[37.5rem] xl:h-[39.5rem]">
          <div className="relative h-[19rem] w-full overflow-hidden sm:h-[24rem] lg:absolute lg:inset-0 lg:h-full">
            <OptimizedImage
              src={activeCms.hero.heroImage || '/images/hero-studio.jpg'}
              alt="Giảng viên trực tiếp hướng dẫn nhóm học viên thực hành tại TQ Academy"
              fill
              priority
              sizes="(max-width: 1760px) 100vw, 1760px"
              className="object-cover object-[35%_center]"
            />
          </div>

          <div
            data-furniro-hero
            className="relative z-10 mx-4 -mt-16 rounded-[0.625rem] bg-[var(--furniro-cream)] px-5 pt-7 pb-6 shadow-[0_12px_32px_rgba(0,0,0,0.08)] sm:mx-auto sm:max-w-[33rem] sm:px-8 lg:absolute lg:top-1/2 lg:-translate-y-1/2 lg:right-[max(1.75rem,calc(50%-35.5rem))] lg:mt-0 lg:w-[32.5rem] lg:max-w-none lg:px-9 lg:py-9"
          >
            <p
              contentEditable={isEditingUi}
              suppressContentEditableWarning
              onBlur={(e) =>
                setDraftCms({
                  ...draftCms,
                  hero: { ...draftCms.hero, eyebrow: e.currentTarget.textContent || '' },
                })
              }
              className={`mb-0 text-xs sm:text-[0.8125rem] leading-5 font-semibold uppercase tracking-[0.16em] text-[#333333] dark:text-slate-200 ${editHighlight}`}
            >
              {activeCms.hero.eyebrow}
            </p>

            <h1 className="furniro-h1 mt-1.5 mb-0 font-bold text-[#B88E2F]">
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
                className={`block ${editHighlight}`}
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
              className={`mt-3 mb-0 max-w-[30rem] text-sm sm:text-[0.95rem] leading-6 font-medium text-[#333333] dark:text-slate-300 ${editHighlight}`}
            >
              {activeCms.hero.description}
            </p>

            <div className="mt-6 lg:mt-7 flex flex-wrap items-center gap-3">
              <Link
                href={activeCms.hero.primaryCtaHref || '/academy'}
                className="furniro-btn-gold h-11 sm:h-12 w-full sm:w-auto px-7 sm:px-8 text-xs sm:text-[0.8125rem] uppercase tracking-wider no-underline"
                style={{ color: '#FFFFFF' }}
              >
                {activeCms.hero.primaryCtaLabel}
              </Link>
              <Link
                href={user ? '/dashboard' : activeCms.hero.secondaryCtaHref || '/login'}
                className="furniro-btn-outline h-11 sm:h-12 w-full sm:w-auto px-6 text-xs sm:text-[0.8125rem] uppercase tracking-wider bg-white/65 dark:bg-transparent no-underline"
              >
                {activeCms.hero.secondaryCtaLabel}
              </Link>
            </div>
          </div>
        </section>

        {/* =================================================================
            2. BROWSE THE RANGE — Calibrated 3 Rounded Cards
            ================================================================= */}
        <section
          className="furniro-container pt-12 lg:pt-14"
          aria-labelledby="range-title"
          data-furniro-reveal
        >
          <div className="text-center max-w-xl mx-auto">
            <h2
              id="range-title"
              contentEditable={isEditingUi}
              suppressContentEditableWarning
              onBlur={(e) =>
                setDraftCms({ ...draftCms, rangeTitle: e.currentTarget.textContent || '' })
              }
              className={`furniro-h2 mb-0 font-bold text-[#333333] dark:text-white ${editHighlight}`}
            >
              {activeCms.rangeTitle}
            </h2>
            <p
              contentEditable={isEditingUi}
              suppressContentEditableWarning
              onBlur={(e) =>
                setDraftCms({ ...draftCms, rangeSubtitle: e.currentTarget.textContent || '' })
              }
              className={`mt-1.5 mb-0 text-sm sm:text-[0.95rem] leading-6 text-[#666666] dark:text-slate-400 ${editHighlight}`}
            >
              {activeCms.rangeSubtitle}
            </p>
          </div>

          <ul className="mx-auto mt-7 mb-0 grid max-w-[68rem] list-none grid-cols-1 sm:grid-cols-3 gap-5 ps-0 lg:mt-9">
            {activeCms.categories.map((cat, idx) => (
              <li key={`${cat.label}-${idx}`}>
                <Link href={cat.href} className="group block text-center no-underline">
                  <span className="relative block aspect-[4/4.3] overflow-hidden rounded-[0.625rem] bg-[#F4F5F7]">
                    <OptimizedImage
                      src={cat.image}
                      alt={cat.label}
                      fill
                      sizes="(max-width: 640px) 100vw, 33vw"
                      className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                  </span>
                  <span className="mt-3.5 block text-base sm:text-lg font-semibold text-[#333333] dark:text-white transition-colors group-hover:text-[#B88E2F]">
                    {cat.label}
                  </span>
                  <span className="mt-0.5 block text-xs sm:text-[0.8125rem] text-[#898989]">
                    {cat.subtitle}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* =================================================================
            3. CHƯƠNG TRÌNH ĐÀO TẠO — Calibrated 4x2 Card Grid
            ================================================================= */}
        <section
          id="chuong-trinh"
          className="furniro-container scroll-mt-24 pt-12 lg:pt-14"
          aria-labelledby="courses-title"
          data-furniro-reveal
        >
          <div className="text-center max-w-xl mx-auto">
            <h2
              id="courses-title"
              contentEditable={isEditingUi}
              suppressContentEditableWarning
              onBlur={(e) =>
                setDraftCms({ ...draftCms, coursesTitle: e.currentTarget.textContent || '' })
              }
              className={`furniro-h2 mb-0 font-bold text-[#3A3A3A] dark:text-white ${editHighlight}`}
            >
              {activeCms.coursesTitle}
            </h2>
            <p
              contentEditable={isEditingUi}
              suppressContentEditableWarning
              onBlur={(e) =>
                setDraftCms({ ...draftCms, coursesSubtitle: e.currentTarget.textContent || '' })
              }
              className={`mt-1.5 mb-0 text-sm text-[#898989] ${editHighlight}`}
            >
              {activeCms.coursesSubtitle}
            </p>
          </div>

          <ul className="mx-auto mt-7 lg:mt-9 mb-0 grid list-none grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-6 ps-0 lg:grid-cols-4">
            {catalogCards.map((course) => {
              const isSaved = savedIds.includes(course.id)
              const isOpen = openOverlayId === course.id
              return (
                <li key={course.id} className="flex [&>*]:w-full">
                  <article
                    data-open={isOpen ? 'true' : undefined}
                    onClick={(e) => {
                      if (
                        typeof window !== 'undefined' &&
                        window.matchMedia('(hover: hover)').matches
                      )
                        return
                      if ((e.target as HTMLElement).closest('button,a')) return
                      setOpenOverlayId(isOpen ? null : course.id)
                    }}
                    onMouseLeave={() => setOpenOverlayId(null)}
                    className="furniro-card relative flex flex-col justify-between h-full overflow-hidden bg-[var(--furniro-card)]"
                  >
                    <div>
                      <div className="relative aspect-[4/3.8] w-full overflow-hidden bg-[#E8E8E8]">
                        <OptimizedImage
                          src={course.image}
                          alt={course.title}
                          fill
                          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                          className="object-cover"
                        />
                        {course.badge && (
                          <span
                            className={`absolute top-3 right-3 grid size-10 place-items-center rounded-full text-xs font-semibold text-white ${
                              course.badge.tone === 'danger' ? 'bg-[#E97171]' : 'bg-[#2EC1AC]'
                            }`}
                            style={{ color: '#FFFFFF' }}
                          >
                            {course.badge.label}
                          </span>
                        )}
                      </div>

                      <div className="px-3.5 pt-3.5 pb-4 sm:px-4 sm:pt-4 sm:pb-5">
                        <h3 className="furniro-h3 mb-0 font-semibold text-[#3A3A3A] dark:text-white line-clamp-2">
                          <Link
                            href={`/academy?course=${encodeURIComponent(course.id)}`}
                            className="text-inherit no-underline hover:text-[#B88E2F]"
                          >
                            {course.title}
                          </Link>
                        </h3>
                        <p className="mt-1 mb-0 text-xs sm:text-[0.8125rem] font-medium text-[#898989] truncate">
                          {course.subtitle}
                        </p>
                        <p className="mt-2 mb-0 flex flex-wrap items-baseline justify-between gap-x-2 whitespace-nowrap">
                          <span className="text-[0.95rem] sm:text-base font-bold text-[#3A3A3A] dark:text-white tabular-nums">
                            {formatVnd(course.price)}
                          </span>
                          {course.oldPrice && (
                            <del className="text-xs text-[#B0B0B0] tabular-nums">
                              {formatVnd(course.oldPrice)}
                            </del>
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Furniro Hover / Focus Scrim Overlay */}
                    <div className="furniro-card-overlay absolute inset-0 flex flex-col items-center justify-center bg-[#3A3A3A]/75 px-4">
                      <div className="furniro-overlay-inner flex flex-col items-center gap-4 w-full">
                        <Link
                          href={getEnrollHref(course.id)}
                          className="furniro-btn-light h-10 w-[11rem] max-w-full text-xs sm:text-sm shadow-md no-underline"
                        >
                          Đăng ký học
                        </Link>

                        <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1.5 text-xs font-semibold text-white">
                          <button
                            type="button"
                            onClick={() => setPreviewCourse(course)}
                            className="flex cursor-pointer items-center gap-1 hover:text-[#D9B56A]"
                            style={{ color: '#FFFFFF' }}
                          >
                            <span className="material-symbols-outlined text-[15px]">menu_book</span>
                            Đề cương
                          </button>
                          <button
                            type="button"
                            onClick={() => handleShareCourse(course.id)}
                            className="flex cursor-pointer items-center gap-1 hover:text-[#D9B56A]"
                            style={{ color: '#FFFFFF' }}
                          >
                            <span className="material-symbols-outlined text-[15px]">share</span>
                            Chia sẻ
                          </button>
                          <button
                            type="button"
                            aria-pressed={isSaved}
                            onClick={() => toggleSave(course.id)}
                            className="flex cursor-pointer items-center gap-1 hover:text-[#D9B56A]"
                            style={{ color: isSaved ? '#D9B56A' : '#FFFFFF' }}
                          >
                            <span
                              className="material-symbols-outlined text-[15px]"
                              style={isSaved ? { fontVariationSettings: "'FILL' 1" } : undefined}
                            >
                              favorite
                            </span>
                            {isSaved ? 'Đã lưu' : 'Lưu'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                </li>
              )
            })}
          </ul>

          <div className="mt-8 text-center">
            <Link
              href="/academy"
              className="furniro-btn-outline h-11 w-[13.5rem] text-sm no-underline"
            >
              Xem tất cả khóa học
            </Link>
          </div>
        </section>

        {/* =================================================================
            4. ROOMS INSPIRATION BAND — Calibrated Proportions
            ================================================================= */}
        <section
          id="khong-gian"
          className="mt-14 scroll-mt-24 bg-[var(--furniro-sand)] py-10 lg:mt-16 lg:py-12"
          aria-labelledby="rooms-title"
          data-furniro-reveal
        >
          <div className="flex flex-col gap-8 ps-5 md:ps-8 lg:flex-row lg:items-center lg:gap-10 lg:ps-[max(1.75rem,calc(50%-35.5rem))]">
            <div className="pe-5 md:pe-8 lg:w-[23rem] lg:shrink-0 lg:pe-0">
              <h2
                id="rooms-title"
                contentEditable={isEditingUi}
                suppressContentEditableWarning
                onBlur={(e) =>
                  setDraftCms({ ...draftCms, roomsTitle: e.currentTarget.textContent || '' })
                }
                className={`furniro-h2 mb-0 font-bold text-[#3A3A3A] dark:text-white ${editHighlight}`}
              >
                {activeCms.roomsTitle}
              </h2>
              <p
                contentEditable={isEditingUi}
                suppressContentEditableWarning
                onBlur={(e) =>
                  setDraftCms({ ...draftCms, roomsDescription: e.currentTarget.textContent || '' })
                }
                className={`mt-2.5 mb-0 max-w-[22rem] text-sm sm:text-[0.9375rem] font-medium text-[#616161] dark:text-slate-300 leading-relaxed ${editHighlight}`}
              >
                {activeCms.roomsDescription}
              </p>
              <Link
                href={activeCms.roomsCtaHref || '/documents'}
                className="furniro-btn-gold mt-6 h-11 px-7 text-sm no-underline"
                style={{ color: '#FFFFFF' }}
              >
                {activeCms.roomsCtaLabel}
              </Link>
            </div>

            <div className="min-w-0 grow">
              <RoomsInspirationCarousel rooms={activeCms.rooms} />
            </div>
          </div>
        </section>

        {/* =================================================================
            5. #TQAcademy 9-TILE COLLAGE GALLERY (Scaled 0.84x for Laptop Balance)
            ================================================================= */}
        <section
          className="relative mt-14 overflow-hidden pb-10 lg:mt-16 xl:h-[43.5rem] xl:pb-0"
          aria-labelledby="gallery-title"
          data-furniro-reveal
        >
          <div className="relative z-10 px-5 text-center">
            <p
              contentEditable={isEditingUi}
              suppressContentEditableWarning
              onBlur={(e) =>
                setDraftCms({ ...draftCms, galleryEyebrow: e.currentTarget.textContent || '' })
              }
              className={`mb-0 text-sm sm:text-base leading-6 font-semibold text-[#616161] dark:text-slate-400 ${editHighlight}`}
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
              className={`furniro-h2 mt-0.5 mb-0 font-bold text-[#3A3A3A] dark:text-white ${editHighlight}`}
            >
              {activeCms.galleryHashtag}
            </h2>
          </div>

          <ul className="mt-6 mb-0 list-none columns-2 gap-3.5 px-5 ps-5 sm:columns-3 md:px-8 xl:mt-0 xl:columns-auto xl:p-0">
            {GALLERY_BOXES.map((box, idx) => {
              const [x, y, w, h] = box
              const imgSrc =
                activeCms.galleryImages[idx] || FALLBACK_IMAGES[idx % FALLBACK_IMAGES.length]
              return (
                <li
                  key={idx}
                  className="mb-3.5 break-inside-avoid overflow-hidden xl:absolute xl:mb-0"
                  style={
                    {
                      '--x': `${x / 16}rem`,
                      '--y': `${y / 16}rem`,
                      '--w': `${w / 16}rem`,
                      '--h': `${h / 16}rem`,
                      top: 'var(--y)',
                      left: 'calc(50% - 38rem + var(--x))',
                      width: 'var(--w)',
                      height: 'var(--h)',
                    } as React.CSSProperties
                  }
                >
                  <OptimizedImage
                    src={imgSrc}
                    alt={`Hình ảnh hoạt động TQ Academy ${idx + 1}`}
                    width={w}
                    height={h}
                    sizes="(max-width: 640px) 50vw, (max-width: 1280px) 33vw, 378px"
                    className="w-full h-auto transition-transform duration-700 ease-out hover:scale-[1.04] xl:size-full xl:object-cover"
                  />
                </li>
              )
            })}
          </ul>
        </section>

        {/* =================================================================
            6. FURNIRO WARM HIGHLIGHT FEATURES STRIP
            ================================================================= */}
        <FurniroFeaturesStrip items={activeCms.features} />
      </main>

      {/* Quick Syllabus Preview Modal */}
      {previewCourse && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewCourse(null)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-[#1C1A18] p-6 shadow-2xl space-y-4 border border-black/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#B88E2F]">
                  Đề cương tóm tắt
                </p>
                <h3 className="mt-1 text-xl font-bold text-[#3A3A3A] dark:text-white">
                  {previewCourse.title}
                </h3>
                <p className="mt-0.5 text-xs text-[#898989]">{previewCourse.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewCourse(null)}
                className="grid size-8 place-items-center text-[#3A3A3A] dark:text-white hover:text-[#B88E2F]"
                aria-label="Đóng đề cương"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <ul className="space-y-2 ps-0 list-none border-y border-black/10 dark:border-white/10 py-3.5">
              {previewCourse.curriculum.slice(0, 5).map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-sm text-[#333333] dark:text-slate-200">
                  <span className="grid size-5 shrink-0 place-items-center bg-[#FFF3E3] text-[#B88E2F] text-[11px] font-bold mt-0.5">
                    {idx + 1}
                  </span>
                  <span className="leading-relaxed">{item}</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-lg font-bold text-[#3A3A3A] dark:text-white tabular-nums">
                  {formatVnd(previewCourse.price)}
                </span>
                {previewCourse.oldPrice && (
                  <del className="ms-2 text-xs text-[#B0B0B0] tabular-nums">
                    {formatVnd(previewCourse.oldPrice)}
                  </del>
                )}
              </div>
              <Link
                href={getEnrollHref(previewCourse.id)}
                className="furniro-btn-gold h-10 px-6 text-xs uppercase tracking-wider no-underline"
                style={{ color: '#FFFFFF' }}
              >
                Xem chi tiết &amp; Ghi danh
              </Link>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  )
}
