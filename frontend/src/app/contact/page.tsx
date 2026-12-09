import type { Metadata } from 'next'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import ContactForm from '@/components/ContactForm'
import { FurniroPageBanner, FurniroFeaturesStrip } from '@/components/FurniroSections'
import { serverApiFetch } from '@/lib/api'

export const metadata: Metadata = {
  title: 'Liên hệ Học vụ',
  description: 'Liên hệ Văn phòng Học vụ TQ Academy — Tư vấn lộ trình, lịch khai giảng và hỗ trợ học viên.',
}

export default async function ContactPage() {
  let settings: Record<string, string> = {}
  try {
    const res = await serverApiFetch('/api/settings', {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(1500),
    })
    if (res && res.ok) {
      settings = await res.json()
    }
  } catch {}

  const hotline = settings.contact_hotline || '0853.111.999'
  const email = settings.contact_email || 'daotao@tqacademy.click'
  const address = settings.contact_address || '123 Đường Tôn Đức Thắng, Quận 1, TP. Hồ Chí Minh'
  const workingHours =
    settings.contact_working_hours || 'Thứ 2 - Thứ 6: 08:30 - 21:30\nThứ 7 - Chủ nhật: 09:00 - 17:30'

  return (
    <div className="furniro-public min-h-screen flex flex-col">
      <TopNavbar />

      <FurniroPageBanner
        title="Liên Hệ Học Vụ"
        crumbs={[
          { label: 'Trang chủ', href: '/' },
          { label: 'Liên hệ' },
        ]}
      />

      <main className="flex-1 furniro-container pt-14 pb-16 lg:pt-20 lg:pb-20">
        <div className="text-center">
          <h2 className="mb-0 text-[1.75rem] sm:text-4xl font-semibold text-[#000000] dark:text-white">
            Kết Nối Cùng Ban Đào Tạo TQ Academy
          </h2>
          <p className="mx-auto mt-2 mb-0 max-w-[40rem] text-sm sm:text-base leading-[1.6] text-[#9F9F9F]">
            Để nhận tư vấn chi tiết về lộ trình học thực chiến, lịch khai giảng ca tối hoặc hỗ trợ tài khoản học viên, bạn vui lòng để lại lời nhắn bên dưới.
          </p>
        </div>

        <div className="mx-auto mt-12 lg:mt-16 grid max-w-[62rem] gap-12 md:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] lg:gap-16">
          <ul className="mb-0 flex list-none flex-col gap-8 ps-0 sm:gap-10">
            <li className="flex gap-5">
              <span className="material-symbols-outlined text-[28px] text-[#000000] dark:text-[#D9B56A] shrink-0">
                location_on
              </span>
              <div>
                <h3 className="mb-1 text-xl font-semibold text-[#000000] dark:text-white">Địa chỉ</h3>
                <p className="mb-0 text-sm sm:text-base text-[#333333] dark:text-slate-300 leading-relaxed">
                  {address}
                </p>
              </div>
            </li>

            <li className="flex gap-5">
              <span className="material-symbols-outlined text-[28px] text-[#000000] dark:text-[#D9B56A] shrink-0">
                call
              </span>
              <div>
                <h3 className="mb-1 text-xl font-semibold text-[#000000] dark:text-white">Điện thoại &amp; Email</h3>
                <p className="mb-0 text-sm sm:text-base text-[#333333] dark:text-slate-300">
                  Hotline: {hotline}
                </p>
                <p className="mb-0 text-sm sm:text-base text-[#333333] dark:text-slate-300 break-all">
                  {email}
                </p>
              </div>
            </li>

            <li className="flex gap-5">
              <span className="material-symbols-outlined text-[28px] text-[#000000] dark:text-[#D9B56A] shrink-0">
                schedule
              </span>
              <div>
                <h3 className="mb-1 text-xl font-semibold text-[#000000] dark:text-white">Giờ trực học vụ</h3>
                <p className="mb-0 text-sm sm:text-base text-[#333333] dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {workingHours}
                </p>
              </div>
            </li>
          </ul>

          <div>
            <ContactForm />
          </div>
        </div>
      </main>

      <FurniroFeaturesStrip />
      <Footer />
    </div>
  )
}
