'use client'

import { useEffect, useState } from 'react'
import { lmsFetch } from '@/lib/lmsFetch'

export interface AiStatus {
  enabled: boolean
  studentTutorEnabled: boolean
  teacherAssistantEnabled: boolean
  providerConfigured?: boolean
  remainingToday?: number | null
}

export type AiStatusState =
  | { state: 'loading' }
  | { state: 'unavailable' } // lỗi mạng/403: coi như AI chưa dùng được, không làm rối giao diện
  | { state: 'ready'; status: AiStatus }

/** Đọc GET /api/ai/status một lần khi mount. */
export function useAiStatus(): AiStatusState {
  const [value, setValue] = useState<AiStatusState>({ state: 'loading' })
  useEffect(() => {
    let alive = true
    lmsFetch<AiStatus>('/api/ai/status')
      .then((status) => alive && setValue({ state: 'ready', status }))
      .catch(() => alive && setValue({ state: 'unavailable' }))
    return () => { alive = false }
  }, [])
  return value
}
