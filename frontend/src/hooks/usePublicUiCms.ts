'use client'

import { useCallback, useEffect, useState } from 'react'
import { fetchPublicPage, setClientCache } from '@/lib/clientCache'
import {
  DEFAULT_PUBLIC_UI_CMS,
  parsePublicUiCms,
  type PublicUiCmsConfig,
} from '@/lib/publicUiCms'

const cmsListeners = new Set<(next: PublicUiCmsConfig) => void>()
let latestCmsSnapshot: PublicUiCmsConfig = DEFAULT_PUBLIC_UI_CMS

function broadcastCms(next: PublicUiCmsConfig) {
  latestCmsSnapshot = next
  cmsListeners.forEach((listener) => listener(next))
}

export function usePublicUiCms(options: { enabled?: boolean } = {}) {
  const { enabled = true } = options
  const [cms, setCms] = useState<PublicUiCmsConfig>(latestCmsSnapshot)
  const [cmsLoaded, setCmsLoaded] = useState(false)

  useEffect(() => {
    cmsListeners.add(setCms)
    return () => {
      cmsListeners.delete(setCms)
    }
  }, [])

  const refreshCms = useCallback(async (force = false) => {
    try {
      const data = await fetchPublicPage('home-furniro', { force })
      if (data?.content) {
        const parsed = parsePublicUiCms(data.content)
        broadcastCms(parsed)
      }
    } catch {
      // Fallback to DEFAULT_PUBLIC_UI_CMS when offline
    } finally {
      setCmsLoaded(true)
    }
  }, [])

  useEffect(() => {
    if (!enabled) {
      setCmsLoaded(true)
      return
    }
    refreshCms()
  }, [enabled, refreshCms])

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
    setClientCache('/api/pages/home-furniro', {
      title: 'Cấu hình Giao diện Furniro TQ Academy',
      content: JSON.stringify(nextConfig),
    })
    broadcastCms(nextConfig)
    return true
  }, [])

  return { cms, setCms, cmsLoaded, refreshCms, saveCms }
}
