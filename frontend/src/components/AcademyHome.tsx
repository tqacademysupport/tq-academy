'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import type { StudyDocumentItem } from '@/components/StudyDocumentsHub'
import { useRole } from '@/context/RoleContext'
import { useCourses, type Course } from '@/hooks/useCourses'
import { usePaginatedList } from '@/hooks/usePaginatedList'

const frame = 'mx-auto w-full max-w-[1424px] px-5 sm:px-8 lg:px-12'
const sectionSpacing = 'py-14 sm:py-20 lg:py-24'
const rule = 'border-[#E5E4DE]'
const serif = 'font-[Georgia,serif] font-normal tracking-tight'
const sectionTitle = serif + ' text-[2.125rem] leading-[1.12] sm:text-[3.25rem]'
const eyebrow = 'text-[0.6875rem] font-semibold uppercase leading-relaxed tracking-[0.15em]'
const muted = 'text-[#505A66]'
const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4'
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2.5 text-center text-sm font-semibold transition-colors ' + focus
const navyButton = button + ' bg-[#0B213F] hover:bg-[#183755]'
const textLink = 'inline-flex items-center gap-2 text-sm font-semibold underline decoration-[#0B213F]/30 underline-offset-4 hover:decoration-current ' + focus
const whiteInk = { color: '#FFFFFF' }

const documentLimit = 6
const documentsUrl = '/api/documents?page=1&pageSize=6&sort=createdAt&order=desc'
const newestFirst = (items: StudyDocumentItem[]) => [...items].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
const numberFormat = new Intl.NumberFormat('vi-VN')

function cleanCourseTitle(title: string) {
  return title.normalize('NFC')
    .replace(/(?:tặng\s+kèm\s+)?(?:\(\s*dịch\s+vụ\s+mxh\s*\)|dịch\s+vụ\s+mxh)/giu, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s:–—-]+|[\s:–—-]+$/g, '')
}

function countLessons(course: Course) {
  return course.curriculum?.length || course.lessons || 0
}

function Arrow() {
  return <span aria-hidden="true">→</span>
}

function LoadFeedback({ loading, error, label, retry }: {
  loading: boolean
  error: boolean
  label: string
  retry: () => void
}) {
  if (loading) return <p role="status" className="py-6">Đang tải {label}…</p>
  if (error) {
    return (
      <p role="alert" className="py-6">
        Chưa tải được {label}.{' '}
        <button type="button" onClick={retry} className={textLink}>Thử lại</button>
      </p>
    )
  }
  return <p className="py-6">Chưa có {label}.</p>
}

export default function AcademyHome() {
  const { user } = useRole()
  const { courses, coursesLoading, coursesError, refreshCourses } = useCourses({ status: 'active' })
  const [documentPage, setDocumentPage] = useState(1)
  const { result: documentResult, loading: documentsLoading, error: documentsError, refresh: refreshDocuments } =
    usePaginatedList<StudyDocumentItem>(documentsUrl, documentPage, documentLimit, newestFirst, setDocumentPage, user?.id)

  const portalHref = user ? '/dashboard' : '/login'
  const activeCourses = courses.filter(course => course.status === 'active' && cleanCourseTitle(course.title))
  const lessonCount = activeCourses.reduce((total, course) => total + countLessons(course), 0)
  const documents = documentResult?.items.slice(0, documentLimit) ?? []
  const showCourseCounts = !coursesLoading && !coursesError
  const stats = [
    { value: showCourseCounts ? activeCourses.length : null, label: 'Lớp đang mở', href: '#chuong-trinh' },
    { value: showCourseCounts ? lessonCount : null, label: 'Bài giảng', href: '#chuong-trinh' },
    { value: !documentsLoading && !documentsError ? documentResult?.total ?? null : null, label: 'Tài liệu học thuật', href: '#tai-lieu' },
    { value: null, label: 'Ghi hình mỗi buổi', href: '#lop-hoc' },
  ]

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#0B213F] [font-family:var(--font-inter),sans-serif]">
      <header className={`sticky top-0 z-40 border-b bg-[#FAF9F6]/95 ${rule}`}>
        <div className={`${frame} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-x-6`}>
          <Link href="/" className={`col-start-1 row-start-1 inline-flex w-fit max-w-full py-3 ${focus}`} aria-label="TQ Academy, trang chủ">
            <Image src="/tq-academy-header.svg" alt="TQ Academy" width={172} height={40} priority className="h-9 w-36 object-contain object-left sm:w-auto" />
          </Link>
          <nav aria-label="Điều hướng chính" className={`col-span-2 row-start-2 flex flex-wrap items-center gap-x-4 border-t py-1 text-[0.8125rem] font-semibold sm:gap-x-6 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:border-0 lg:py-0 ${rule}`}>
            <Link href="#chuong-trinh" className={`py-2 hover:underline ${focus}`}>Chương trình</Link>
            <Link href="#lop-hoc" className={`py-2 hover:underline ${focus}`}>Cách tổ chức lớp</Link>
            <Link href="#tai-lieu" className={`py-2 hover:underline ${focus}`}>Kho tài liệu</Link>
            <Link href="/academy" className={`py-2 hover:underline ${focus}`}>Học viện</Link>
          </nav>
          <div className="col-start-2 row-start-1 flex items-center justify-end gap-4 lg:col-start-3">
            <Link href="/documents" className={`hidden text-sm font-semibold hover:underline sm:inline ${focus}`}>Tài liệu</Link>
            <Link href={portalHref} className={navyButton} style={whiteInk}>{user ? 'Cổng học viên' : 'Đăng nhập'}</Link>
          </div>
        </div>
      </header>

      <main>
        <section aria-labelledby="academy-headline" className={`border-b ${rule}`}>
          <div className={`${frame} grid items-center gap-8 pb-10 pt-10 sm:pb-14 sm:pt-14 lg:grid-cols-12 lg:gap-8 lg:py-16 xl:gap-12`}>
            <div className="min-w-0 lg:col-span-5">
              <p className={`${eyebrow} flex items-start gap-3`}>
                <span aria-hidden="true" className="mt-2 h-px w-6 shrink-0 bg-[#1A8742]" />
                TQ ACADEMY · ĐÀO TẠO THỰC CHIẾN THEO LỚP
              </p>
              <h1 id="academy-headline" className={`${serif} mt-5 max-w-[17ch] text-[clamp(2.375rem,4.1vw,4.25rem)] leading-[1.08] lg:max-w-none`}>
                Học theo lớp <span className="whitespace-nowrap">cố định,</span> làm thật cùng giảng viên.
              </h1>
              <p className={`mt-5 max-w-[46ch] text-base leading-7 ${muted}`}>
                Vào lớp theo ca đã xếp, làm bài ngay trong buổi học và được giảng viên sửa trực tiếp.
                Sau mỗi buổi, bạn có thể xem lại video và mở tài liệu của lớp để thực hành tiếp.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href={portalHref} className={navyButton} style={whiteInk}>Vào cổng học viên <Arrow /></Link>
                <Link href="#chuong-trinh" className={`${button} border border-[#0B213F]/25 hover:border-[#0B213F] hover:bg-white`}>
                  Xem chương trình mở lớp
                </Link>
              </div>
              <ul aria-label="Thông tin đào tạo" className={`mt-8 grid grid-cols-2 gap-4 border-t pt-4 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 ${rule}`}>
                {stats.map(stat => (
                  <li key={stat.label}>
                    <Link href={stat.href} className={`flex h-full flex-col justify-center text-sm font-medium leading-snug hover:underline ${focus}`}>
                      {stat.value !== null && <span className={`${serif} mb-1 text-2xl leading-none tabular-nums`}>{numberFormat.format(stat.value)}</span>}
                      {stat.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <figure className="min-w-0 lg:col-span-7">
              <div className={`relative aspect-[16/10] overflow-hidden rounded-lg border bg-[#E5E4DE] ${rule}`}>
                <Image src="/images/hero-studio.jpg" alt="Giảng viên hướng dẫn một nhóm học viên thực hành quanh bàn gỗ" fill priority sizes="(min-width: 1440px) 760px, (min-width: 1024px) 56vw, 100vw" className="object-cover" />
              </div>
              <figcaption className={`mt-3 border-l border-[#1A8742] pl-3 text-right text-xs leading-relaxed sm:ml-auto sm:w-fit ${muted}`}>
                Lớp thực chiến quy mô nhỏ · Giảng viên sửa bài trực tiếp theo từng ca học
              </figcaption>
            </figure>
          </div>
        </section>

        <section id="lop-hoc" aria-labelledby="academy-classroom" className={`scroll-mt-36 border-b bg-white lg:scroll-mt-20 ${rule}`}>
          <div className={`${frame} ${sectionSpacing}`}>
            <h2 id="academy-classroom" className={`${sectionTitle} max-w-[25ch]`}>Cách một lớp học vận hành tại TQ ACADEMY</h2>
            <div className={`mt-8 grid items-center gap-6 border-t py-8 md:grid-cols-2 md:gap-12 lg:gap-20 lg:py-10 ${rule}`}>
              <div className="relative aspect-[16/10] overflow-hidden rounded-md bg-[#E5E4DE]">
                <Image src="/images/classroom-session.jpg" alt="Laptop mở video buổi học cạnh sổ ghi chép trên bàn" fill sizes="(min-width: 1440px) 624px, (min-width: 768px) 48vw, 100vw" className="object-cover" />
              </div>
              <div>
                <p className={`${eyebrow} ${muted}`}>01</p>
                <h3 className={`${serif} mt-2 max-w-[25ch] text-3xl leading-tight sm:text-4xl`}>Lịch học cố định và video ghi hình sau mỗi buổi</h3>
                <p className={`mt-4 max-w-[55ch] leading-7 ${muted}`}>
                  Xem lịch và giờ của ca đã xếp trong cổng học viên. Nếu bận, bạn có thể gửi đơn xin vắng mặt để giảng viên xác nhận,
                  rồi mở video ghi hình để xem lại trọn buổi học.
                </p>
                <div className="mt-5 flex flex-wrap gap-x-6 gap-y-4">
                  <Link href="/dashboard/schedule" className={textLink}>Xem lịch học <Arrow /></Link>
                  <Link href="/dashboard/recordings" className={textLink}>Xem video ghi hình <Arrow /></Link>
                </div>
              </div>
            </div>
            <div className={`grid items-center gap-6 border-t pt-8 md:grid-cols-2 md:gap-12 lg:gap-20 lg:pt-10 ${rule}`}>
              <div className="relative aspect-[16/10] overflow-hidden rounded-md bg-[#E5E4DE] md:col-start-2 md:row-start-1">
                <Image src="/images/library-materials.jpg" alt="Giáo trình và bìa tài liệu màu navy, xanh lá xếp trên bàn" fill sizes="(min-width: 1440px) 624px, (min-width: 768px) 48vw, 100vw" className="object-cover" />
              </div>
              <div className="md:col-start-1 md:row-start-1">
                <p className={`${eyebrow} ${muted}`}>02</p>
                <h3 className={`${serif} mt-2 max-w-[25ch] text-3xl leading-tight sm:text-4xl`}>Giáo trình theo lớp và nhắc lịch qua Gmail</h3>
                <p className={`mt-4 max-w-[55ch] leading-7 ${muted}`}>
                  Mỗi lớp có kho giáo trình, slide, bài tập và tài liệu tham khảo để bạn tìm lại theo nhu cầu.
                  Hệ thống gửi email nhắc ca học sắp tới và thông báo khi có lớp mới.
                </p>
                <div className="mt-5 flex flex-wrap gap-x-6 gap-y-4">
                  <Link href="/documents" className={textLink}>Mở kho tài liệu <Arrow /></Link>
                  <Link href="/dashboard/notifications" className={textLink}>Xem thông báo <Arrow /></Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="chuong-trinh" aria-labelledby="academy-programs" className={`scroll-mt-36 border-b lg:scroll-mt-20 ${rule}`}>
          <div className={`${frame} ${sectionSpacing}`}>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className={`${eyebrow} mb-2 ${muted}`}>03</p>
                <h2 id="academy-programs" className={sectionTitle}>Chương trình đào tạo đang mở</h2>
              </div>
              <Link href="/academy" className={textLink}>Tất cả khóa học <Arrow /></Link>
            </div>
            {coursesLoading || coursesError || !activeCourses.length ? (
              <div className={`mt-7 border-y ${rule} ${muted}`}>
                <LoadFeedback loading={coursesLoading} error={coursesError} label="chương trình đang mở" retry={refreshCourses} />
              </div>
            ) : (
              <ol className={`mt-7 divide-y divide-[#E5E4DE] border bg-white ${rule}`}>
                {activeCourses.slice(0, 3).map((course, index) => {
                  const title = cleanCourseTitle(course.title)
                  const instructor = course.instructor?.trim()
                  return (
                    <li key={course.id} className="grid grid-cols-[2rem_minmax(0,1fr)] items-start gap-x-3 gap-y-3 p-4 sm:grid-cols-[3rem_minmax(0,1fr)_auto] sm:gap-x-5 sm:p-6">
                      <span aria-hidden="true" className={`pt-1 font-mono text-sm tabular-nums ${muted}`}>{String(index + 1).padStart(2, '0')}</span>
                      <div className="min-w-0 break-words">
                        <h3 className={`${serif} text-[1.625rem] leading-tight sm:text-3xl`}>{title}</h3>
                        <p className={`mt-2 text-sm ${muted}`}>
                          {instructor ? `GV. ${instructor.replace(/^GV\.?\s+/i, '')}` : 'Giảng viên đang cập nhật'}
                          {' · '}{numberFormat.format(countLessons(course))} bài giảng
                        </p>
                        {course.description?.trim() && <p className={`mt-2 line-clamp-3 max-w-[70ch] text-sm leading-6 ${muted}`}>{course.description}</p>}
                      </div>
                      <Link href="/academy" aria-label={'Xem lộ trình ' + title} className={`${button} col-start-2 w-fit border border-[#0B213F]/25 hover:border-[#0B213F] sm:col-start-3 sm:self-center`}>
                        Xem lộ trình <Arrow />
                      </Link>
                    </li>
                  )
                })}
              </ol>
            )}
          </div>
        </section>

        <section id="tai-lieu" aria-labelledby="academy-library" className="scroll-mt-36 bg-white lg:scroll-mt-20">
          <div className={`${frame} ${sectionSpacing}`}>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className={`${eyebrow} mb-2 ${muted}`}>04</p>
                <h2 id="academy-library" className={sectionTitle}>Tài liệu học thuật mới đăng</h2>
              </div>
              <Link href="/documents" className={textLink}>Xem toàn bộ kho tài liệu <Arrow /></Link>
            </div>
            {documentsLoading || documentsError || !documents.length ? (
              <div className={`mt-7 border-y ${rule} ${muted}`}>
                <LoadFeedback loading={documentsLoading} error={documentsError} label="tài liệu" retry={refreshDocuments} />
              </div>
            ) : (
              <ul aria-label="Tài liệu mới nhất" className={`mt-7 divide-y divide-[#E5E4DE] border-y ${rule}`}>
                {documents.map(doc => (
                  <li key={doc.id} className="grid items-baseline gap-x-4 gap-y-2 py-4 sm:py-5 md:grid-cols-[minmax(8rem,1fr)_minmax(0,3.4fr)_minmax(3.5rem,auto)_minmax(8rem,auto)_auto] lg:gap-x-6">
                    <span className={`text-sm font-medium ${muted}`}>{doc.category}</span>
                    <h3 className="min-w-0 break-words text-base font-semibold">{doc.title}</h3>
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-2 text-sm md:contents">
                      <span className={`font-mono text-xs ${muted}`}>{doc.fileType}</span>
                      <span className={muted}>{doc.accessLevel === 'PUBLIC' ? 'Mở công khai' : 'Dành cho học viên'}</span>
                      <Link href="/documents" aria-label={'Mở xem ' + doc.title} className={textLink}>Mở xem <Arrow /></Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </main>

      <div className="bg-[#0B213F]" style={whiteInk}>
        <section aria-labelledby="academy-portal" className={`${frame} flex flex-wrap items-end justify-between gap-6 py-12 sm:py-16`}>
          <div>
            <h2 id="academy-portal" className={sectionTitle}>Cổng học viên TQ Academy</h2>
            <p className="mt-3 max-w-[48ch] leading-7">Xem lịch ca học, mở video ghi hình và tra cứu tài liệu của lớp bạn.</p>
          </div>
          <Link href={portalHref} className={`${button} bg-[#1A8742] hover:bg-[#157336]`} style={whiteInk}>
            {user ? 'Vào cổng học viên' : 'Đăng nhập cổng học viên'} <Arrow />
          </Link>
        </section>
        <footer className="border-t border-[#66788D]">
          <div className={`${frame} flex flex-wrap items-center justify-between gap-4 py-6 text-sm`}>
            <p className="font-semibold">© TQ ACADEMY</p>
            <nav aria-label="Điều hướng chân trang" className="flex flex-wrap gap-x-5 gap-y-3">
              <Link href="/academy" className={`hover:underline ${focus}`}>Học viện</Link>
              <Link href="/documents" className={`hover:underline ${focus}`}>Tài liệu</Link>
              <Link href="/login" className={`hover:underline ${focus}`}>Đăng nhập</Link>
            </nav>
          </div>
        </footer>
      </div>
    </div>
  )
}
