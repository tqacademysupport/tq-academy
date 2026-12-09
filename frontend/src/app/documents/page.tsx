import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import StudyDocumentsHub from '@/components/StudyDocumentsHub'

export default function PublicDocumentsPage() {
  return (
    <div className="public-academy min-h-screen bg-background text-on-surface flex flex-col">
      <TopNavbar />
      <main className="flex-1 pt-24 pb-16 px-5 sm:px-8 lg:px-12 max-w-[1424px] w-full mx-auto">
        <StudyDocumentsHub mode="public" />
      </main>
      <Footer />
    </div>
  )
}
