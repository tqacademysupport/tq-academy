'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import type { StudyDocumentItem } from '@/components/StudyDocumentsHub'
import { useRole } from '@/context/RoleContext'
import { useCourses, type Course } from '@/hooks/useCourses'
import { usePaginatedList } from '@/hooks/usePaginatedList'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import AcademyEditorialHero from '@/components/AcademyEditorialHero'
import { publicCourseTitle } from '@/lib/publicCourseTitle'

const frame = 'mx-auto w-full max-w-[1424px] px-5 sm:px-8 lg:px-12'
const sectionSpacing = 'py-12 sm:py-16 lg:py-20'
const rule = 'border-outline-variant'
const serif = 'academy-editorial'
const sectionTitle = serif + ' text-[2rem] leading-[1.15] sm:text-[2.75rem]'
const muted = 'text-on-surface-variant'
const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4'
const button = 'group inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2.5 text-center text-sm font-semibold active:scale-[0.98] duration-150 ease-out motion-reduce:transition-none motion-reduce:transform-none ' + focus
const primaryButton = button + ' btn-primary'
const textLink = 'group inline-flex items-center gap-2 text-sm font-semibold text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-current ' + focus

const documentLimit = 6
const documentsUrl = '/api/documents?page=1&pageSize=6&sort=createdAt&order=desc'
const newestFirst = (items: StudyDocumentItem[]) => [...items].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
const numberFormat = new Intl.NumberFormat('vi-VN')

function countLessons(course: Course) {
  return course.curriculum?.length || course.lessons || 0
}

function Arrow() {
  return <span aria-hidden="true" className="motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-out motion-safe:group-hover:translate-x-0.5">→</span>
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
  const activeCourses = courses.filter(course => course.status === 'active' && publicCourseTitle(course.title))
  const lessonCount = activeCourses.reduce((total, course) => total + countLessons(course), 0)
  const documents = documentResult?.items.slice(0, documentLimit) ?? []
  const programDescription = !coursesLoading && !coursesError && activeCourses.length
    ? `${numberFormat.format(activeCourses.length)} lớp đang mở · ${numberFormat.format(lessonCount)} bài giảng`
    : 'Lớp theo ca với giảng viên'
  const libraryDescription = !documentsLoading && !documentsError && documentResult?.total
    ? `${numberFormat.format(documentResult.total)} tài liệu học tập`
    : 'Giáo trình, slide và bài tập'

  return (
    <div className="public-academy min-h-screen bg-background text-on-surface">
      <TopNavbar />

      <main className="pt-[72px]">
        <AcademyEditorialHero portalHref={portalHref} programDescription={programDescription} libraryDescription={libraryDescription} />

        <section id="lop-hoc" aria-labelledby="academy-classroom" className={`scroll-mt-24 border-b bg-surface ${rule}`}>
          <div className={`${frame} ${sectionSpacing}`}>
            <p className="academy-section-label">Trải nghiệm học viên</p>
            <h2 id="academy-classroom" className={`${sectionTitle} mt-3 max-w-[25ch]`}>Một buổi học diễn ra thế nào?</h2>
            <div className={`mt-8 grid items-center gap-6 border-t py-8 md:grid-cols-2 md:gap-12 lg:gap-20 lg:py-10 ${rule}`}>
              <div className="relative aspect-[16/10] overflow-hidden rounded-lg bg-[#E5E4DE]">
                <Image src="/images/classroom-session.jpg" alt="Laptop mở video buổi học cạnh sổ ghi chép trên bàn" fill sizes="(min-width: 1440px) 624px, (min-width: 768px) 48vw, 100vw" className="object-cover" />
              </div>
              <div>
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
              <div className="relative aspect-[16/10] overflow-hidden rounded-lg bg-[#E5E4DE] md:col-start-2 md:row-start-1">
                <Image src="/images/library-materials.jpg" alt="Giáo trình và bìa tài liệu màu navy, xanh lá xếp trên bàn" fill sizes="(min-width: 1440px) 624px, (min-width: 768px) 48vw, 100vw" className="object-cover" />
              </div>
              <div className="md:col-start-1 md:row-start-1">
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

        <section id="chuong-trinh" aria-labelledby="academy-programs" className={`scroll-mt-24 border-b ${rule}`}>
          <div className={`${frame} ${sectionSpacing}`}>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 id="academy-programs" className={sectionTitle}>Chương trình đào tạo đang mở</h2>
              </div>
              <Link href="/academy" className={textLink}>Tất cả khóa học <Arrow /></Link>
            </div>
            {coursesLoading || coursesError || !activeCourses.length ? (
              <div className={`mt-7 border-y ${rule} ${muted}`}>
                <LoadFeedback loading={coursesLoading} error={coursesError} label="chương trình đang mở" retry={refreshCourses} />
              </div>
            ) : (
              <ul className={`mt-7 divide-y divide-outline-variant overflow-hidden rounded-lg border bg-surface ${rule}`}>
                {activeCourses.slice(0, 3).map(course => {
                  const title = publicCourseTitle(course.title)
                  const instructor = course.instructor?.trim()
                  return (
                    <li key={course.id} className="grid items-start gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:p-6">
                      <div className="min-w-0 break-words">
                        <h3 className={`${serif} text-[1.625rem] leading-tight sm:text-3xl`}>{title}</h3>
                        <p className={`mt-2 text-sm ${muted}`}>
                          {instructor ? `GV. ${instructor.replace(/^GV\.?\s+/i, '')}` : 'Giảng viên đang cập nhật'}
                          {' · '}{numberFormat.format(countLessons(course))} bài giảng
                        </p>
                        {course.description?.trim() && <p className={`mt-2 line-clamp-3 max-w-[70ch] text-sm leading-6 ${muted}`}>{course.description}</p>}
                      </div>
                      <Link href="/academy" aria-label={'Xem lộ trình ' + title} className={`${button} btn-social w-fit sm:self-center`}>
                        Xem lộ trình <Arrow />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </section>

        <section id="tai-lieu" aria-labelledby="academy-library" className="scroll-mt-24 bg-surface">
          <div className={`${frame} ${sectionSpacing}`}>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 id="academy-library" className={sectionTitle}>Tài liệu học thuật mới đăng</h2>
              </div>
              <Link href="/documents" className={textLink}>Xem toàn bộ kho tài liệu <Arrow /></Link>
            </div>
            {documentsLoading || documentsError || !documents.length ? (
              <div className={`mt-7 border-y ${rule} ${muted}`}>
                <LoadFeedback loading={documentsLoading} error={documentsError} label="tài liệu" retry={refreshDocuments} />
              </div>
            ) : (
              <ul aria-label="Tài liệu mới nhất" className={`mt-7 divide-y divide-outline-variant border-y ${rule}`}>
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

      <div className="border-t border-outline-variant bg-surface-container text-on-surface">
        <section aria-labelledby="academy-portal" className={`${frame} flex flex-wrap items-end justify-between gap-6 py-12 sm:py-16`}>
          <div>
            <h2 id="academy-portal" className={sectionTitle}>Cổng học viên TQ Academy</h2>
            <p className="mt-3 max-w-[48ch] leading-7">Xem lịch ca học, mở video ghi hình và tra cứu tài liệu của lớp bạn.</p>
          </div>
          <Link href={portalHref} className={primaryButton} style={{ color: '#FFFFFF' }}>
            {user ? 'Vào cổng học viên' : 'Đăng nhập cổng học viên'} <Arrow />
          </Link>
        </section>
      </div>
      <Footer />
    </div>
  )
}
