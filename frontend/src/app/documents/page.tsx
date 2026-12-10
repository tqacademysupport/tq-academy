import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import StudyDocumentsHub from '@/components/StudyDocumentsHub'
import { FurniroPageBanner, FurniroFeaturesStrip } from '@/components/FurniroSections'

export default function PublicDocumentsPage() {
  return (
    <div className="furniro-public min-h-screen flex flex-col bg-[#FDFCFA] dark:bg-[#11100E]">
      <TopNavbar />
      <FurniroPageBanner
        title="Thư Viện Học Liệu"
        bannerKey="documentsBannerTitle"
        crumbs={[
          { label: 'Trang chủ', href: '/' },
          { label: 'Tài liệu' },
        ]}
      />
      <main className="flex-1 py-8 lg:py-10 furniro-container">
        <StudyDocumentsHub mode="public" />
      </main>
      <FurniroFeaturesStrip />
      <Footer />
    </div>
  )
}
