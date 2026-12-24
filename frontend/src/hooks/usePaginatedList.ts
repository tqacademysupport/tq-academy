'use client'

import { useEffect, useState } from 'react'
import { parsePageResult, type PageResult } from '@/lib/pagination'

export function usePaginatedList<T>(
  url: string | null,
  page: number,
  pageSize: number,
  transformLegacy: (items: T[]) => T[],
  onPageChange: (page: number) => void,
  sessionKey?: string | null,
) {
  const [result, setResult] = useState<PageResult<T>>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    if (!url) return
    const requestUrl = url
    const controller = new AbortController()
    setLoading(true)
    setError(false)

    async function load() {
      try {
        const token = localStorage.getItem('tq_token')
        const res = await fetch(requestUrl, { credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
          headers: token ? { ...(token ? { Authorization: `Bearer ${token}` } : {}) } : {},
        })
        if (!res.ok) throw new Error(`GET ${url}: ${res.status}`)
        const data = await res.json()
        if (controller.signal.aborted) return
        const next = parsePageResult<T>(data, page, pageSize, transformLegacy)
        const lastPage = Math.max(1, next.totalPages)
        if (page > lastPage) {
          onPageChange(lastPage)
        } else {
          setResult(next)
        }
      } catch (err) {
        if (controller.signal.aborted) return
        console.error(err)
        setError(true)
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    void load()
    return () => controller.abort()
  }, [url, page, pageSize, transformLegacy, onPageChange, revision, sessionKey])

  return {
    result,
    setResult,
    loading,
    error,
    refresh: () => setRevision(value => value + 1),
  }
}

export function useDebouncedSearch(query: string) {
  const [value, setValue] = useState(query.trim())

  useEffect(() => {
    const timer = setTimeout(() => setValue(query.trim()), 250)
    return () => clearTimeout(timer)
  }, [query])

  return value
}
