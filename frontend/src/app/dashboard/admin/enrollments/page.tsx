'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ROUTES } from '@/lib/constants'

export default function RemovedAdminEnrollmentsRedirect() {
  const router = useRouter()

  useEffect(() => {
    router.replace(ROUTES.admin_schedules)
  }, [router])

  return null
}
