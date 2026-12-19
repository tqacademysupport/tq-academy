import type { Metadata } from 'next'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import ContactForm from '@/components/ContactForm'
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
    <div className="min-h-screen flex flex-col">
      <TopNavbar />
      <main className="tqs tqs-container flex-1">
        <div className="tqs-section-head">
          <div>
            <h1>Liên hệ học vụ</h1>
            <p>Tư vấn lộ trình, xếp lịch ca học và hỗ trợ học viên.</p>
          </div>
        </div>
        <div className="tqs-contact">
          <section className="tqs-buy">
            <h2>Văn phòng đào tạo</h2>
            <p className="tqs-muted">Địa chỉ</p>
            <p>{address}</p>
            <p className="tqs-muted">Hotline</p>
            <p><a href={`tel:${hotline.replace(/[^\d+]/g, '')}`}>{hotline}</a></p>
            <p className="tqs-muted">Email</p>
            <p className="break-all"><a href={`mailto:${email}`}>{email}</a></p>
            <p className="tqs-muted">Giờ trực</p>
            <p className="whitespace-pre-wrap">{workingHours}</p>
          </section>
          <section className="tqs-buy">
            <h2 className="mb-4">Gửi câu hỏi hoặc đăng ký tư vấn</h2>
            <ContactForm />
          </section>
        </div>
      </main>
      <Footer />
    </div>
  )
}
