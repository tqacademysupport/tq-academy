import Link from 'next/link'
import TqBrandLogo from '@/components/layout/TqBrandLogo'

export default function MaintenancePage() {
  return (
    <main className="grid min-h-[100dvh] place-items-center bg-background px-4 py-8">
      <section aria-labelledby="maintenance-title" className="academy-auth-panel text-center">
        <Link href="/" className="inline-flex items-center justify-center">
          <TqBrandLogo variant="auto" size="md" />
        </Link>
        <div className="mx-auto mt-6 grid size-12 place-items-center rounded-lg bg-primary-container text-on-primary-container">
          <span className="material-symbols-outlined" aria-hidden="true">construction</span>
        </div>
        <h1 id="maintenance-title" className="academy-page-title mt-4">Hệ thống đang bảo trì</h1>
        <p className="mt-3 text-sm leading-6 text-on-surface-variant">
          Một số chức năng có thể tạm thời gián đoạn. Vui lòng quay lại sau.
        </p>
      </section>
    </main>
  )
}
