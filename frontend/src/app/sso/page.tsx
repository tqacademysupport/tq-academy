'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { invalidateClientCache } from '@/lib/clientCache'
import { useRole } from '@/context/RoleContext'
import {
  getClientSiteSurface,
  getLmsOrigin,
  getStorefrontOrigin,
  isLmsPath,
  sanitizeRelativePath,
  startSurfaceHandoff,
  type TargetSurface,
} from '@/lib/siteSurface'

function SsoBridgeContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { refreshUser } = useRole()
  const startedRef = useRef(false)
  const [statusText, setStatusText] = useState('Đang đồng bộ phiên đăng nhập TQ Academy...')

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true

    // Đồng bộ đăng xuất xuyên 2 tên miền (www.tqacademy.click <-> lms.tqacademy.click)
    if (searchParams.get('logout') === '1') {
      setStatusText('Đang đăng xuất khỏi TQ Academy...')
      localStorage.removeItem('tq_token')
      localStorage.removeItem('tq_user')
      invalidateClientCache()
      const from = searchParams.get('from')?.trim().toLowerCase()
      const currentSurface = getClientSiteSurface()
      if (from === 'lms') {
        window.location.replace(currentSurface === 'all' ? '/login' : `${getLmsOrigin()}/login`)
      } else {
        window.location.replace(currentSurface === 'all' ? '/' : `${getStorefrontOrigin()}/`)
      }
      return
    }

    const code = searchParams.get('code')?.trim() || ''
    const toParam = searchParams.get('to')?.trim().toLowerCase()
    const targetSurface: TargetSurface | null =
      toParam === 'lms' || toParam === 'storefront' ? toParam : null
    const defaultNext = targetSurface === 'storefront' ? '/' : '/dashboard'
    const nextPath = sanitizeRelativePath(searchParams.get('next'), defaultNext)

    // Chiều gửi đi: từ www.tqacademy.click -> lms.tqacademy.click (hoặc ngược lại)
    if (!code && targetSurface) {
      const currentSurface = getClientSiteSurface()
      if (currentSurface === 'all' || currentSurface === targetSurface) {
        router.replace(nextPath)
        return
      }
      setStatusText(
        targetSurface === 'lms'
          ? 'Đang chuyển sang Cổng học tập LMS (lms.tqacademy.click)...'
          : 'Đang chuyển sang trang khóa học TQ Academy (www.tqacademy.click)...'
      )
      void startSurfaceHandoff(targetSurface, nextPath)
      return
    }

    // Chiều nhận mã chuyển phiên một lần trên tên miền đích
    if (code) {
      const exchange = async () => {
        try {
          const res = await fetch('/api/auth/handoff/exchange', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code }),
            cache: 'no-store',
          })
          const data = await res.json().catch(() => null)
          if (res.ok && data?.success && typeof data.token === 'string') {
            localStorage.setItem('tq_token', data.token)
            invalidateClientCache()
            await refreshUser()
            const resolvedNext = sanitizeRelativePath(data.targetPath || nextPath, defaultNext)
            router.replace(resolvedNext)
            return
          }
        } catch {
          // Fall through to graceful fallback below.
        }

        // Nếu người dùng đã có sẵn phiên trên tên miền đích (hoặc vừa F5 sau khi đổi mã)
        if (localStorage.getItem('tq_token')) {
          router.replace(nextPath)
          return
        }
        if (isLmsPath(nextPath)) {
          router.replace(`/login?redirect=${encodeURIComponent(nextPath)}`)
          return
        }
        router.replace(nextPath)
      }
      void exchange()
      return
    }

    router.replace(nextPath)
  }, [refreshUser, router, searchParams])

  return (
    <main className="min-h-[100dvh] flex items-center justify-center bg-[#F4F8FB] dark:bg-[#0B111A] px-4">
      <div className="max-w-md w-full rounded-2xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-8 text-center shadow-sm space-y-3">
        <div className="mx-auto size-11 rounded-xl bg-[#EAF3FD] dark:bg-[#143560] text-[#0872b6] dark:text-[#7DB1F5] flex items-center justify-center font-extrabold text-sm">
          TQ
        </div>
        <h1 className="text-base font-bold text-[#1B2124] dark:text-white">TQ Academy</h1>
        <p className="text-sm text-[#4D595E] dark:text-slate-300">{statusText}</p>
      </div>
    </main>
  )
}

export default function SsoPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-[100dvh] flex items-center justify-center bg-[#F4F8FB] dark:bg-[#0B111A]" />
      }
    >
      <SsoBridgeContent />
    </Suspense>
  )
}
