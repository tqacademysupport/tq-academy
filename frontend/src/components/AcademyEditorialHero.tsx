import Image from 'next/image'
import Link from 'next/link'

const frame = 'mx-auto w-full max-w-[1424px] px-5 sm:px-8 lg:px-12'

function Arrow() {
  return <span aria-hidden="true" className="motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-out motion-safe:group-hover:translate-x-0.5">→</span>
}

export default function AcademyEditorialHero({
  portalHref,
  programDescription,
  libraryDescription,
}: {
  portalHref: string
  programDescription: string
  libraryDescription: string
}) {
  const sections = [
    { href: '#chuong-trinh', title: 'Chương trình đào tạo', detail: programDescription },
    { href: '#lop-hoc', title: 'Cách tổ chức lớp', detail: 'Lịch học và video ghi hình' },
    { href: '#tai-lieu', title: 'Thư viện học liệu', detail: libraryDescription },
  ]

  return (
    <section aria-labelledby="academy-headline" className="border-b border-outline-variant">
      <div className={`${frame} grid items-center gap-8 py-10 sm:py-14 lg:grid-cols-12 lg:gap-12 lg:py-16`}>
        <div className="min-w-0 lg:col-span-5">
          <p className="academy-section-label">Đào tạo thực hành</p>
          <h1 id="academy-headline" className="academy-editorial mt-5 max-w-[15ch] text-[clamp(2.125rem,5vw,4.5rem)]">
            Học theo lớp, làm bài cùng giảng viên
          </h1>
          <p className="mt-5 max-w-[41ch] text-base leading-7 text-on-surface-variant sm:text-lg sm:leading-8">
            Học theo ca cố định và được sửa bài trực tiếp. Sau buổi học, mở video ghi hình và giáo trình của lớp để thực hành tiếp.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/academy" className="group btn-primary inline-flex min-h-12 items-center gap-3 rounded-md px-4 py-2.5 text-sm font-semibold">
              Xem khóa học <Arrow />
            </Link>
            <Link href={portalHref} className="btn-social inline-flex min-h-12 items-center rounded-md px-4 py-2.5 text-sm font-semibold">
              Cổng học viên
            </Link>
          </div>
        </div>
        <figure className="min-w-0 lg:col-span-7">
          <div className="relative aspect-[4/3] overflow-hidden rounded-lg border border-outline-variant bg-surface-container sm:aspect-[3/2]">
            <Image src="/images/hero-studio.jpg" alt="Giảng viên hướng dẫn một nhóm học viên thực hành quanh bàn gỗ" fill priority sizes="(min-width: 1424px) 744px, (min-width: 1024px) 56vw, 100vw" className="object-cover object-[50%_60%]" />
          </div>
          <figcaption className="mt-3 flex items-start gap-3 text-xs leading-5 text-on-surface-variant">
            <span aria-hidden="true" className="mt-2.5 h-px w-6 shrink-0 bg-[var(--academy-accent)]" />
            Minh họa một buổi thực hành có giảng viên hướng dẫn
          </figcaption>
        </figure>
      </div>
      <nav aria-label="Khám phá học viện" className="border-t border-outline-variant bg-surface">
        <ul className={`${frame} grid divide-y divide-outline-variant sm:grid-cols-3 sm:divide-x sm:divide-y-0`}>
          {sections.map(section => (
            <li key={section.href} className="min-w-0 sm:[&:not(:first-child)]:pl-6 sm:[&:not(:last-child)]:pr-6">
              <Link href={section.href} className="group flex min-h-20 items-center justify-between gap-3 py-4 text-sm">
                <span>
                  <span className="block font-semibold group-hover:underline">{section.title}</span>
                  <span className="mt-1 block tabular-nums text-on-surface-variant">{section.detail}</span>
                </span>
                <Arrow />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  )
}
