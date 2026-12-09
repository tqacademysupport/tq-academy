'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { useRole } from '@/context/RoleContext'
import { useCourses } from '@/hooks/useCourses'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'

interface StudyDocumentPreview {
  id: string
  title: string
  category: string
  courseTitle?: string | null
  fileType: string
  accessLevel: 'PUBLIC' | 'STUDENT'
  authorName: string
  locked?: boolean
}

export default function HomePage() {
  const { user } = useRole()
  const { courses, isLoaded } = useCourses()
  const [recentDocs, setRecentDocs] = useState<StudyDocumentPreview[]>([])

  useEffect(() => {
    const loadDocs = async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('tq_token') : null
        const headers: Record<string, string> = {}
        if (token) headers.Authorization = `Bearer ${token}`
        const res = await fetch('/api/documents', { cache: 'no-store', headers })
        if (res.ok) {
          const data = await res.json()
          if (Array.isArray(data)) setRecentDocs(data.slice(0, 4))
        }
      } catch {}
    }
    loadDocs()
  }, [user?.id])

  const activeCourses = useMemo(
    () => courses.filter((c) => c.status === 'active'),
    [courses]
  )

  const stats = useMemo(() => {
    const instructors = new Set(
      activeCourses.map((c) => (c.instructor || '').trim()).filter(Boolean)
    )
    const schedules = activeCourses.reduce((sum, c) => sum + (c.schedules?.length || 0), 0)
    const lessons = activeCourses.reduce(
      (sum, c) => sum + (c.curriculum?.length || c.lessons || 0),
      0
    )
    return {
      coursesCount: activeCourses.length,
      schedulesCount: schedules,
      instructorsCount: instructors.size,
      lessonsCount: lessons,
    }
  }, [activeCourses])

  const formatPrice = (price: number) =>
    new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(price || 0)

  const centerPillars = [
    {
      icon: 'calendar_month',
      title: 'Xếp lớp & lịch học rõ ràng',
      desc: 'Giảng viên sắp xếp từng học viên vào đúng lớp, đúng ca cố định và cập nhật link phòng học Google Meet.',
    },
    {
      icon: 'smart_display',
      title: 'Video ghi hình mỗi buổi học',
      desc: 'Sau mỗi buổi, giảng viên đăng lại bản ghi hình để học viên bận việc hoặc cần ôn tập xem lại bất cứ lúc nào.',
    },
    {
      icon: 'fact_check',
      title: 'Xin vắng & giảng viên xác nhận',
      desc: 'Học viên gửi đơn báo vắng ngay trên hệ thống, giảng viên duyệt kèm lời nhắn và phản hồi trực tiếp.',
    },
    {
      icon: 'mail',
      title: 'Nhắc lịch & thông báo qua Gmail',
      desc: 'Tự động gửi Gmail khi trung tâm ra thông báo mới, sắp tới giờ học hoặc có video và tài liệu mới.',
    },
  ]

  const rolePortals = [
    {
      role: 'Học viên',
      tag: 'Góc học tập',
      icon: 'school',
      accent: 'text-[#1A8742] bg-[#EDF7F0] border-[#D3EBD9] dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
      points: [
        'Xem lịch học theo lớp & ca đã được giảng viên xếp.',
        'Mở lại video buổi học (Recording) và tải tài liệu bài giảng.',
        'Gửi đơn xin vắng mặt và nhận xác nhận trực tiếp qua Gmail.',
      ],
      cta: 'Vào góc học tập',
      href: user ? '/dashboard/schedule' : '/login',
    },
    {
      role: 'Giảng viên',
      tag: 'Phòng giảng dạy',
      icon: 'cast_for_education',
      accent: 'text-[#0B213F] bg-slate-100 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
      points: [
        'Xếp học viên vào từng lớp, từng ca và gửi lịch học qua Gmail.',
        'Đăng video Recording buổi học và tài liệu cho lớp phụ trách.',
        'Xác nhận đơn xin vắng mặt và gửi nhắc lịch học trước giờ lên lớp.',
      ],
      cta: 'Vào khu vực giảng viên',
      href: user ? '/dashboard/instructor/schedule' : '/login',
    },
    {
      role: 'Ban Đào tạo',
      tag: 'Quản lý trung tâm',
      icon: 'admin_panel_settings',
      accent: 'text-amber-800 bg-amber-50 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
      points: [
        'Mở khóa học mới, thiết lập ca học và phân công giảng viên.',
        'Quản lý tài khoản học viên, giảng viên, học phí và mã ưu đãi.',
        'Gửi thông báo học vụ qua Gmail và theo dõi lịch sử gửi email.',
      ],
      cta: 'Vào trang quản lý',
      href: user ? '/dashboard' : '/login',
    },
  ]

  return (
    <div className="min-h-screen bg-white dark:bg-[#0B1120] text-[#0B213F] dark:text-slate-100">
      <TopNavbar />

      <main className="pt-[72px]">
        {/* HERO — CRISP MINT-WHITE & OXFORD NAVY + EMERALD MATCHING LOGO */}
        <section className="relative border-b border-slate-200/80 dark:border-slate-800 bg-gradient-to-b from-[#F4FAF6] via-[#F9FCFA] to-white dark:from-[#091812] dark:via-[#0B1120] dark:to-[#0B1120]">
          <div className="max-w-[1220px] mx-auto px-5 md:px-8 py-14 md:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              {/* Left Column */}
              <div className="lg:col-span-7 space-y-6">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-[#D3EBD9] dark:border-emerald-500/30 text-xs font-semibold text-[#157336] dark:text-emerald-300 shadow-xs">
                  <span className="w-2 h-2 rounded-full bg-[#1A8742]" />
                  Trung tâm Đào tạo TQ Academy · Tuyển sinh 2026
                </div>

                <h1 className="text-3xl sm:text-[36px] lg:text-[38px] font-extrabold tracking-[-0.025em] leading-[1.2] text-[#0B213F] dark:text-white">
                  Học thực chiến cùng giảng viên.
                  <span className="block text-[#1A8742] dark:text-emerald-400 mt-1">
                    Rõ lịch học, đủ tài liệu mỗi buổi.
                  </span>
                </h1>

                <p className="text-base sm:text-[17px] text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  Học viên được xếp lớp và ca học cố định, xem lại video ghi hình sau từng buổi, tải giáo trình theo lớp và nhận thông báo nhắc lịch trực tiếp qua Gmail.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href={user ? '/dashboard/schedule' : '/register'}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#1A8742] hover:bg-[#157336] text-white text-sm font-bold shadow-sm transition-colors"
                  >
                    <span className="material-symbols-outlined text-[19px]">
                      {user ? 'calendar_month' : 'school'}
                    </span>
                    {user ? 'Xem lịch học của tôi' : 'Đăng ký học ngay'}
                  </Link>
                  <Link
                    href="/academy"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-[#0B213F] dark:hover:border-slate-500 text-[#0B213F] dark:text-slate-100 text-sm font-bold transition-colors"
                  >
                    <span className="material-symbols-outlined text-[19px] text-[#1A8742]">
                      menu_book
                    </span>
                    Xem chương trình học
                  </Link>
                </div>

                {/* Clean Inline Numbers */}
                <div className="pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-6 max-w-xl">
                  {[
                    { value: isLoaded ? stats.coursesCount : '—', label: 'Lớp đang mở' },
                    { value: isLoaded ? stats.schedulesCount : '—', label: 'Ca học trực tuyến' },
                    { value: isLoaded ? stats.instructorsCount : '—', label: 'Giảng viên' },
                    { value: isLoaded ? stats.lessonsCount : '—', label: 'Bài giảng' },
                  ].map((item) => (
                    <div key={item.label}>
                      <div className="text-2xl font-extrabold text-[#0B213F] dark:text-white tracking-tight">
                        {item.value}
                      </div>
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                        {item.label}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right Column: Clean White Schedule Board with Navy Top Header */}
              <div className="lg:col-span-5">
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-[0_18px_40px_-15px_rgba(11,33,63,0.14)] overflow-hidden">
                  {/* Top Bar in Brand Navy #0B213F */}
                  <div className="px-6 py-4 bg-[#0B213F] text-white flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-lg bg-[#1A8742] text-white flex items-center justify-center">
                        <span className="material-symbols-outlined text-[18px]">calendar_month</span>
                      </span>
                      <div>
                        <div className="text-xs font-extrabold uppercase tracking-wider text-white">
                          Lịch khai giảng hiện tại
                        </div>
                        <div className="text-[11px] text-slate-300">
                          Cập nhật trực tiếp từ Phòng Đào tạo
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#1A8742]/25 border border-[#2E9E46]/40 text-emerald-200 text-[11px] font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      Đang mở
                    </span>
                  </div>

                  {/* Clean High-Contrast Course List */}
                  <div className="p-4 divide-y divide-slate-100 dark:divide-slate-800">
                    {!isLoaded ? (
                      <div className="space-y-3 p-2">
                        {[1, 2, 3].map((i) => (
                          <div key={i} className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
                        ))}
                      </div>
                    ) : activeCourses.length === 0 ? (
                      <div className="py-10 text-center text-sm text-slate-500">
                        Chưa có khóa học đang mở.
                      </div>
                    ) : (
                      activeCourses.slice(0, 3).map((course) => (
                        <Link
                          key={course.id}
                          href="/academy"
                          className="flex items-center justify-between gap-3.5 py-3.5 px-2.5 rounded-xl hover:bg-[#F4FAF6] dark:hover:bg-slate-800/70 transition-colors group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-xl bg-[#EDF7F0] dark:bg-emerald-500/15 text-[#1A8742] dark:text-emerald-300 flex items-center justify-center shrink-0 font-extrabold text-sm border border-[#D3EBD9] dark:border-emerald-500/30">
                              <span className="material-symbols-outlined text-[20px]">school</span>
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-[#0B213F] dark:text-white truncate group-hover:text-[#1A8742] transition-colors">
                                {course.title}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                GV. {course.instructor} · {course.curriculum?.length || course.lessons || 0} bài học
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-sm font-extrabold text-[#1A8742] dark:text-emerald-400">
                              {formatPrice(course.salePrice)}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {course.schedules?.length || 0} ca học
                            </div>
                          </div>
                        </Link>
                      ))
                    )}
                  </div>

                  {/* Card Footer */}
                  <div className="px-6 py-3.5 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                    <span className="text-slate-500 font-medium">
                      Có lưu video ghi hình sau mỗi buổi
                    </span>
                    <Link
                      href="/academy"
                      className="inline-flex items-center gap-1 font-bold text-[#1A8742] dark:text-emerald-400 hover:underline"
                    >
                      Xem thời khóa biểu
                      <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: 4 REAL TRAINING CENTER PILLARS */}
        <section className="max-w-[1220px] mx-auto px-5 md:px-8 py-14 border-b border-slate-200/70 dark:border-slate-800">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {centerPillars.map((p) => (
              <div
                key={p.title}
                className="p-5 rounded-2xl bg-[#F8FAF9] dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2.5"
              >
                <div className="w-10 h-10 rounded-xl bg-[#EDF7F0] dark:bg-emerald-500/15 text-[#1A8742] dark:text-emerald-300 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[21px]">{p.icon}</span>
                </div>
                <h2 className="text-sm font-extrabold text-[#0B213F] dark:text-white">{p.title}</h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{p.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION 3: ACTIVE COURSES */}
        <section className="max-w-[1220px] mx-auto px-5 md:px-8 py-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-9">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#1A8742]">
                Chương trình đào tạo
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B213F] dark:text-white tracking-tight mt-1.5">
                Các lớp học đang tuyển sinh
              </h2>
            </div>
            <Link
              href="/academy"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1A8742] hover:underline"
            >
              Xem tất cả khóa học
              <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
            </Link>
          </div>

          {!isLoaded ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-72 rounded-2xl bg-slate-100 dark:bg-slate-900 animate-pulse" />
              ))}
            </div>
          ) : activeCourses.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
              Chưa có khóa học đang tuyển sinh.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {activeCourses.slice(0, 6).map((course) => (
                <div
                  key={course.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between hover:border-[#1A8742]/50 hover:shadow-md transition-all"
                >
                  <div>
                    <div className="relative aspect-[16/9] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      {course.thumbnail ? (
                        <img
                          src={course.thumbnail}
                          alt={course.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-[#0B213F] text-white">
                          <span className="material-symbols-outlined text-5xl">school</span>
                        </div>
                      )}
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md text-[11px] font-bold bg-[#0B213F]/90 text-white">
                        {course.type === 'combo' ? 'Lộ trình Combo' : 'Khóa học'}
                      </span>
                    </div>

                    <div className="p-5 space-y-3">
                      <h3 className="text-base font-extrabold text-[#0B213F] dark:text-white line-clamp-2 leading-snug">
                        {course.title}
                      </h3>

                      <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                        <span className="w-6 h-6 rounded-full bg-[#EDF7F0] dark:bg-emerald-500/15 text-[#1A8742] dark:text-emerald-300 font-bold flex items-center justify-center text-[11px] shrink-0">
                          {(course.instructor || 'G').charAt(0).toUpperCase()}
                        </span>
                        <span className="font-medium truncate">GV. {course.instructor}</span>
                      </div>

                      <div className="flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 font-medium">
                          <span className="material-symbols-outlined text-[14px]">play_lesson</span>
                          {course.curriculum?.length || course.lessons || 0} bài học
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 font-medium">
                          <span className="material-symbols-outlined text-[14px]">videocam</span>
                          {course.schedules?.length || 0} ca học
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="px-5 py-4 bg-[#F8FAF9] dark:bg-slate-900/80 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-base font-extrabold text-[#0B213F] dark:text-white">
                        {formatPrice(course.salePrice)}
                      </div>
                      {course.originalPrice > course.salePrice && (
                        <div className="text-[11px] text-slate-400 line-through">
                          {formatPrice(course.originalPrice)}
                        </div>
                      )}
                    </div>
                    <Link
                      href="/academy"
                      className="px-4 py-2 rounded-lg bg-[#0B213F] hover:bg-[#1A8742] text-white text-xs font-bold transition-colors"
                    >
                      Xem giáo trình
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* SECTION 4: LATEST STUDY DOCUMENTS */}
        <section className="border-y border-slate-200/80 dark:border-slate-800 bg-[#F8FAF9] dark:bg-slate-950/60">
          <div className="max-w-[1220px] mx-auto px-5 md:px-8 py-16">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-9">
              <div>
                <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#1A8742]">
                  Thư viện học liệu
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B213F] dark:text-white tracking-tight mt-1.5">
                  Tài liệu học tập mới nhất
                </h2>
              </div>
              <Link
                href="/documents"
                className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1A8742] hover:underline"
              >
                Mở toàn bộ thư viện
                <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
              </Link>
            </div>

            {recentDocs.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
                Tài liệu bài giảng mới sẽ được giảng viên cập nhật tại mục Thư viện.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                {recentDocs.map((doc) => (
                  <Link
                    key={doc.id}
                    href="/documents"
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-[#1A8742]/50 hover:shadow-sm transition-all"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-md bg-[#EDF7F0] dark:bg-emerald-500/15 text-[#157336] dark:text-emerald-300 text-[11px] font-bold">
                          {doc.category}
                        </span>
                        <span className="text-[11px] font-bold text-slate-400">{doc.fileType}</span>
                      </div>
                      <h3 className="text-sm font-extrabold text-[#0B213F] dark:text-white line-clamp-2 leading-snug">
                        {doc.title}
                      </h3>
                      {doc.courseTitle && (
                        <p className="text-xs text-slate-500 truncate">{doc.courseTitle}</p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="truncate">{doc.authorName}</span>
                      <span
                        className={`font-bold shrink-0 ${
                          doc.accessLevel === 'STUDENT' ? 'text-amber-700 dark:text-amber-400' : 'text-[#1A8742]'
                        }`}
                      >
                        {doc.accessLevel === 'STUDENT' ? 'Học viên' : 'Công khai'}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* SECTION 5: 3 ROLE PORTALS */}
        <section className="max-w-[1220px] mx-auto px-5 md:px-8 py-16">
          <div className="mb-9">
            <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#1A8742]">
              Cổng đăng nhập lớp học
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B213F] dark:text-white tracking-tight mt-1.5">
              Dành cho Học viên, Giảng viên và Ban Đào tạo
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {rolePortals.map((item) => (
              <div
                key={item.role}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-6"
              >
                <div className="space-y-4">
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-bold ${item.accent}`}>
                    <span className="material-symbols-outlined text-[15px]">{item.icon}</span>
                    {item.tag}
                  </span>
                  <h3 className="text-xl font-extrabold text-[#0B213F] dark:text-white">{item.role}</h3>
                  <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2">
                        <span className="material-symbols-outlined text-[17px] text-[#1A8742] shrink-0 mt-0.5">
                          check_circle
                        </span>
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={item.href}
                  className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-[#0B213F] hover:text-white dark:bg-slate-800 dark:hover:bg-[#1A8742] text-[#0B213F] dark:text-white text-sm font-bold transition-colors"
                >
                  {item.cta}
                  <span className="material-symbols-outlined text-[17px]">arrow_forward</span>
                </Link>
              </div>
            ))}
          </div>
        </section>

        <Footer />
      </main>
    </div>
  )
}
