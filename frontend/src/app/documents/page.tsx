import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'
import StudyDocumentsHub from '@/components/StudyDocumentsHub'

export default function PublicDocumentsPage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col">
      <TopNavbar />
      <main className="flex-1 pt-24 pb-16 px-5 md:px-8 max-w-[1240px] w-full mx-auto">
        <StudyDocumentsHub mode="public" />
      </main>
      <Footer />
    </div>
  )
}
