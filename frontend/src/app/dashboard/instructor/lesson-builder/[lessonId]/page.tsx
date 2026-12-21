'use client'

import { useParams } from 'next/navigation'
import LessonBuilderWorkspace from '@/components/lesson-builder/LessonBuilderWorkspace'

export default function LessonBuilderPage() {
  const params = useParams<{ lessonId: string }>()
  const lessonId = Array.isArray(params?.lessonId) ? params.lessonId[0] : params?.lessonId
  if (!lessonId) return null
  return (
    <div className="min-w-0 max-w-full">
      <LessonBuilderWorkspace key={lessonId} lessonId={lessonId} />
    </div>
  )
}
