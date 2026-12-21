'use client'

import { useParams } from 'next/navigation'
import LiveTeachingCockpitWorkspace from '@/components/cockpit/LiveTeachingCockpitWorkspace'

export default function TeachingCockpitPage() {
  const params = useParams<{ scheduleId: string }>()
  const scheduleId = Array.isArray(params?.scheduleId) ? params.scheduleId[0] : params?.scheduleId
  if (!scheduleId) return null
  return (
    <div className="min-w-0 max-w-full">
      <LiveTeachingCockpitWorkspace key={scheduleId} scheduleId={scheduleId} />
    </div>
  )
}
