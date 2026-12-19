'use client'

import { useEffect, useState } from 'react'

type PublicLesson = {
  id: string
  title: string
  orderNo: number
  durationMinutes: number | null
  isPreview: boolean
  videoUrl: string | null
}

function toEmbedUrl(raw: string): string | null {
  try {
    const u = new URL(raw)
    if (u.hostname.includes('youtube.com') && u.searchParams.get('v')) {
      return `https://www.youtube.com/embed/${u.searchParams.get('v')}`
    }
    if (u.hostname === 'youtu.be' && u.pathname.length > 1) {
      return `https://www.youtube.com/embed/${u.pathname.slice(1)}`
    }
    if (u.hostname.includes('drive.google.com') && u.pathname.includes('/file/d/')) {
      const id = u.pathname.split('/file/d/')[1]?.split('/')[0]
      if (id) return `https://drive.google.com/file/d/${id}/preview`
    }
  } catch {
    return null
  }
  return null
}

export default function CoursePreviewLessons({ courseId }: { courseId: string }) {
  const [lessons, setLessons] = useState<PublicLesson[]>([])
  const [previewOpen, setPreviewOpen] = useState(false)

  useEffect(() => {
    let active = true
    fetch(`/api/courses/${encodeURIComponent(courseId)}/public-lessons`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.items)) setLessons(data.items)
      })
      .catch(() => {})
    return () => { active = false }
  }, [courseId])

  if (lessons.length === 0) return null

  const firstPreview = lessons.find((l) => l.isPreview && l.videoUrl)
  const embedUrl = firstPreview?.videoUrl ? toEmbedUrl(firstPreview.videoUrl) : null

  return (
    <section className="tqs-section">
      <h2>Bài học video &amp; Học thử ({lessons.length} bài)</h2>
      {firstPreview && previewOpen && (
        <div style={{ marginBottom: 14 }}>
          {embedUrl ? (
            <div style={{ position: 'relative', paddingBottom: '56.25%', height: 0, overflow: 'hidden', borderRadius: 12 }}>
              <iframe
                src={embedUrl}
                title={firstPreview.title}
                allowFullScreen
                style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', border: 0 }}
              />
            </div>
          ) : (
            <a href={firstPreview.videoUrl!} target="_blank" rel="noreferrer" className="tqs-btn small">
              Mở video học thử ↗
            </a>
          )}
        </div>
      )}
      <ol className="tqs-lessons">
        {lessons.map((lesson) => (
          <li key={lesson.id}>
            <span>
              Bài {lesson.orderNo}: {lesson.title}
              {lesson.durationMinutes ? ` (${lesson.durationMinutes} phút)` : ''}
            </span>
            {lesson.isPreview && lesson.videoUrl ? (
              <button
                type="button"
                className="tqs-btn small"
                onClick={() => setPreviewOpen((v) => !v)}
              >
                {previewOpen ? 'Ẩn học thử' : 'Học thử miễn phí'}
              </button>
            ) : (
              <span className="tqs-muted">Đã khóa</span>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}
