'use client'

import { useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Spinner from '@/components/ui/Spinner'

function RegisterRedirectContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  useEffect(() => {
    const invite = searchParams.get('invite')
    const ref = searchParams.get('ref')
    if (invite) {
      router.replace(`/login?invite=${invite}`)
    } else if (ref) {
      router.replace(`/login?ref=${ref}`)
    } else {
      router.replace('/login')
    }
  }, [router, searchParams])

  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <Spinner size={36} className="text-[#0A54C2] dark:text-[#8EC5FF]" label="Đang chuyển hướng" />
    </div>
  )
}

export default function RegisterRedirectPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background flex items-center justify-center"><Spinner size={36} className="text-[#0A54C2] dark:text-[#8EC5FF]" label="Đang tải" /></div>}>
      <RegisterRedirectContent />
    </Suspense>
  )
}
