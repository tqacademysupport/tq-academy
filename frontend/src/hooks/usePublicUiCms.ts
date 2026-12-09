'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  DEFAULT_PUBLIC_UI_CMS,
  parsePublicUiCms,
  type PublicUiCmsConfig,
} from '@/lib/publicUiCms'

export function usePublicUiCms() {
  const [cms, setCms] = useState<PublicUiCmsConfig>(DEFAULT_PUBLIC_UI_CMS)
  const [cmsLoaded, setCmsLoaded] = useState(false)

  const refreshCms = useCallback(async () => {
    try {
      const res = await fetch('/api/pages/home-furniro', { cache: 'no-store' })
      if (res.ok) {
        const data = await res.json()
        if (data?.content) {
          setCms(parsePublicUiCms(data.content))
        }
      }
    } catch {
      // Fallback to DEFAULT_PUBLIC_UI_CMS when offline
    } finally {
      setCmsLoaded(true)
    }
  }, [])

  useEffect(() => {
    refreshCms()
  }, [refreshCms])

  const saveCms = useCallback(async (nextConfig: PublicUiCmsConfig) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('tq_token') : null
    if (!token) throw new Error('Chưa đăng nhập quyền Quản trị.')
    const res = await fetch('/api/admin/pages/home-furniro', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        title: 'Cấu hình Giao diện Furniro TQ Academy',
        content: JSON.stringify(nextConfig),
      }),
    })
    if (!res.ok) {
      throw new Error('Không thể lưu cấu hình giao diện.')
    }
    setCms(nextConfig)
    return true
  }, [])

  return { cms, setCms, cmsLoaded, refreshCms, saveCms }
}
