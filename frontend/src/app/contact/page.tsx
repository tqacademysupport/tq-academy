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
    <div className="furniro-public min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B111B]">
      <TopNavbar />

      <FurniroPageBanner
        title="Liên Hệ Học Vụ"
        bannerKey="contactBannerTitle"
        crumbs={[
          { label: 'Trang chủ', href: '/' },
          { label: 'Liên hệ' },
        ]}
      />

      <main className="flex-1 furniro-container py-9 lg:py-12">
        <div className="grid gap-8 lg:grid-cols-12 items-start">
          {/* Left: Structured Office Cards */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#131C2B] p-6 space-y-5 shadow-[0_2px_12px_rgba(15,41,66,0.04)]">
              <div className="border-b border-slate-100 dark:border-white/10 pb-3.5">
                <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#19864C]">
                  KÊNH HỖ TRỢ CHÍNH THỨC
                </p>
                <h2 className="mb-0 text-lg font-extrabold text-[#0F2942] dark:text-white">
                  Văn phòng Đào tạo TQ Academy
                </h2>
              </div>

              <ul className="mb-0 flex list-none flex-col gap-4 ps-0">
                <li className="flex items-start gap-3.5">
                  <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-[#19864C]">
                    <span className="material-symbols-outlined text-[19px]">location_on</span>
                  </span>
                  <div className="min-w-0">
                    <h3 className="mb-0.5 text-sm font-bold text-[#0F2942] dark:text-white">Địa chỉ văn phòng</h3>
                    <p className="mb-0 text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {address}
                    </p>
                  </div>
                </li>

                <li className="flex items-start gap-3.5">
                  <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-[#102A4C] dark:text-sky-400">
                    <span className="material-symbols-outlined text-[19px]">call</span>
                  </span>
                  <div className="min-w-0">
                    <h3 className="mb-0.5 text-sm font-bold text-[#0F2942] dark:text-white">Hotline &amp; Email học vụ</h3>
                    <p className="mb-0 text-xs sm:text-[13px] text-slate-600 dark:text-slate-300">
                      Hotline: <strong className="text-[#0F2942] dark:text-white">{hotline}</strong>
                    </p>
                    <p className="mb-0 text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 break-all">
                      {email}
                    </p>
                  </div>
                </li>

                <li className="flex items-start gap-3.5">
                  <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-[#19864C]">
                    <span className="material-symbols-outlined text-[19px]">schedule</span>
                  </span>
                  <div className="min-w-0">
                    <h3 className="mb-0.5 text-sm font-bold text-[#0F2942] dark:text-white">Giờ trực học vụ</h3>
                    <p className="mb-0 text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {workingHours}
                    </p>
                  </div>
                </li>
              </ul>
            </div>
          </div>

          {/* Right: Clean Architectural Form Card */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#131C2B] p-6 sm:p-7 shadow-[0_2px_12px_rgba(15,41,66,0.04)]">
            <div className="mb-5">
              <h2 className="mb-1 text-lg sm:text-xl font-extrabold text-[#0F2942] dark:text-white">
                Gửi câu hỏi hoặc đăng ký tư vấn xếp ca
              </h2>
              <p className="mb-0 text-xs sm:text-[13.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Hệ thống sẽ gửi xác nhận tự động tới Email của bạn và chuyên viên học vụ sẽ phản hồi trong ngày làm việc.
              </p>
            </div>
            <ContactForm />
          </div>
        </div>
      </main>

      <FurniroFeaturesStrip />
      <Footer />
    </div>
  )
}
