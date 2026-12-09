'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRole } from '@/context/RoleContext'
import { useCourses } from '@/hooks/useCourses'

const features = [
  { icon: 'calendar_month', title: 'Lịch học & xếp ca', text: 'Xem lịch từng lớp, giờ học và ca đã đăng ký.', href: '/dashboard/schedule' },
  { icon: 'play_circle', title: 'Video ghi hình buổi học', text: 'Xem lại từng buổi và ôn bài theo tiến độ của bạn.', href: '/dashboard/recordings' },
  { icon: 'folder_open', title: 'Kho tài liệu học thuật', text: 'Tải giáo trình, slide và bài tập theo lớp.', href: '/documents' },
  { icon: 'notifications', title: 'Xin nghỉ phép & thông báo Gmail', text: 'Gửi yêu cầu nghỉ và theo dõi cập nhật lịch học.', href: '/dashboard/attendance' },
]

const previewRows = [
  { icon: 'calendar_month', name: 'Lịch học sắp tới', detail: 'Xem giờ học và ca đã đăng ký' },
  { icon: 'play_circle', name: 'Video ghi hình mới', detail: 'Xem lại bài giảng sau mỗi buổi' },
  { icon: 'folder_open', name: 'Tài liệu học thuật', detail: 'Giáo trình và bài tập theo lớp' },
]

const primaryLink = 'inline-flex min-h-11 items-center justify-center rounded-lg bg-[#1A8742] px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-[#157336] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1A8742]'

function cleanCourseTitle(title: string) {
  return title.replace(/\(\s*DỊCH\s+VỤ\s+MXH\s*\)|DỊCH\s+VỤ\s+MXH/giu, '').replace(/\s{2,}/g, ' ').replace(/^[\s:–—-]+|[\s:–—-]+$/g, '')
}

function Icon({ name }: { name: string }) {
  return <span aria-hidden="true" className="material-symbols-outlined text-[22px] leading-none">{name}</span>
}

export default function AcademyHome() {
  const { user } = useRole()
  const { courses, coursesLoading, coursesError, refreshCourses } = useCourses({ status: 'active' })
  const portalHref = user ? '/dashboard' : '/login'
  const featuredCourses = courses.filter(course => cleanCourseTitle(course.title)).slice(0, 3)

  return (
    <div className="min-h-screen bg-white text-[#0B213F]">
      <header className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-5 gap-y-2 px-4 py-3 sm:px-8">
          <Link href="/" className="shrink-0" aria-label="TQ Academy, trang chủ">
            <Image src="/tq-academy-header.svg" alt="TQ Academy" width={172} height={40} priority className="h-9 w-auto sm:h-10" />
          </Link>
          <nav aria-label="Điều hướng chính" className="contents text-sm font-semibold sm:flex sm:items-center sm:gap-6">
            <div className="order-last flex w-full gap-5 sm:order-none sm:w-auto">
              <Link href="/academy" className="py-2 hover:text-[#1A8742]">Khóa học</Link>
              <Link href="/documents" className="py-2 hover:text-[#1A8742]">Tài liệu học thuật</Link>
            </div>
            <Link href={portalHref} className={primaryLink}>{user ? 'Vào cổng học viên' : 'Đăng nhập học viên'}</Link>
          </nav>
        </div>
      </header>

      <main>
        <section aria-labelledby="academy-headline" className="border-b border-[#E2E8F0]" style={{ background: 'linear-gradient(110deg, #fff 22%, #F4FAF6 100%)' }}>
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1.2fr_1fr] lg:gap-14">
            <div>
              <p className="text-xs font-bold tracking-[.12em] text-[#157336]">TRUNG TÂM ĐÀO TẠO TQ ACADEMY</p>
              <h1 id="academy-headline" className="mt-4 text-balance text-3xl font-bold leading-tight tracking-tight sm:text-[2.5rem] lg:text-[2.75rem]">
                Đào tạo thực chiến bài bản — Học rõ lịch, đủ tài liệu &amp; video ghi hình
              </h1>
              <p className="mt-5 max-w-[60ch] text-pretty text-base leading-7 text-slate-600">
                Mỗi học viên có tài khoản riêng để xem lịch học theo ca, xem lại video ghi hình sau từng buổi, tải giáo trình theo lớp và nhận thông báo tự động qua Gmail.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href={portalHref} className={primaryLink}>Vào cổng học viên</Link>
                <Link href="/academy" className="inline-flex min-h-11 items-center rounded-lg border border-[#CBD5E1] bg-white px-4 py-2.5 text-sm font-semibold hover:border-[#1A8742]">Xem chương trình học</Link>
              </div>
            </div>

            <aside aria-label="Xem trước cổng học tập" className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_14px_40px_#0b213f0d] sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
                <h2 className="text-lg font-bold">Cổng học tập</h2>
                <span className="rounded-full bg-[#E8F5ED] px-3 py-1 text-xs font-semibold text-[#157336]">Thông báo qua Gmail</span>
              </div>
              <ul className="divide-y divide-[#E2E8F0]">
                {previewRows.map(row => (
                  <li key={row.name} className="flex items-center gap-3 py-4 last:pb-0">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#F4FAF6] text-[#157336]"><Icon name={row.icon} /></span>
                    <div>
                      <p className="text-sm font-semibold">{row.name}</p>
                      <p className="mt-0.5 text-sm text-slate-600">{row.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </aside>
          </div>
        </section>

        <section aria-labelledby="academy-features" className="bg-[#F8FAFC]">
          <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
            <h2 id="academy-features" className="text-2xl font-bold tracking-tight sm:text-3xl">Tiện ích dành cho học viên</h2>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {features.map(feature => (
                <li key={feature.href} className="rounded-xl border border-[#E2E8F0] bg-white p-5 hover:border-[#1A8742]">
                  <Link href={feature.href} className="block text-base font-semibold hover:text-[#157336]">
                    <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-[#E8F5ED] text-[#157336]"><Icon name={feature.icon} /></span>
                    {feature.title}
                  </Link>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{feature.text}</p>
                  {feature.href === '/dashboard/attendance' && (
                    <Link href="/dashboard/notifications" className="mt-2 inline-block text-sm font-semibold text-[#157336] underline underline-offset-4">Xem thông báo</Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="academy-programs" className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="academy-programs" className="text-2xl font-bold tracking-tight sm:text-3xl">Chương trình đào tạo đang mở</h2>
            <Link href="/academy" className="text-sm font-semibold text-[#157336] underline underline-offset-4">Tất cả khóa học</Link>
          </div>
          {coursesLoading ? (
            <p role="status" className="mt-6 text-slate-600">Đang tải chương trình đào tạo…</p>
          ) : coursesError ? (
            <p role="alert" className="mt-6 text-slate-600">Không thể tải khóa học. <button onClick={refreshCourses} className="font-semibold text-[#157336] underline">Thử lại</button></p>
          ) : featuredCourses.length ? (
            <ul className="mt-6 grid gap-4 md:grid-cols-3">
              {featuredCourses.map(course => (
                <li key={course.id} className="flex flex-col items-start rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
                  <h3 className="text-pretty text-lg font-bold">{cleanCourseTitle(course.title)}</h3>
                  <p className="mt-2 text-sm text-slate-600">Giảng viên: {course.instructor || 'Đang cập nhật'}</p>
                  <p className="mb-5 mt-1 text-sm text-slate-600">{course.lessons} bài giảng</p>
                  <Link href="/academy" aria-label={'Xem chi tiết ' + cleanCourseTitle(course.title)} className="mt-auto text-sm font-semibold text-[#157336] hover:underline">
                    Xem chi tiết <span aria-hidden="true">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-6 text-slate-600">Chưa có chương trình đang mở.</p>
          )}
        </section>
      </main>

      <footer className="bg-[#0B213F] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-6 text-sm sm:px-8">
          <p className="font-semibold">TQ ACADEMY · Trung tâm đào tạo</p>
          <div className="flex flex-wrap gap-5">
            <Link href="/academy" className="hover:underline">Khóa học</Link>
            <Link href="/documents" className="hover:underline">Tài liệu học thuật</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
