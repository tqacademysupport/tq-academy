import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import StudyDocumentsHub from '@/components/StudyDocumentsHub'

export default function PublicDocumentsPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <TopNavbar />
      <main className="tqs-container flex-1">
        <StudyDocumentsHub mode="public" />
      </main>
      <Footer />
    </div>
  )
}
