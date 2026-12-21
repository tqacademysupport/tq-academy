'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import TeacherAiDraftButton from '@/components/ai/TeacherAiDraftButton'

interface ManagedLesson {
  id: string
  chapterId: string | null
  title: string
  summary: string | null
  videoUrl: string | null
  durationMinutes: number | null
  orderNo: number
  isPreview: boolean
  status: string
}

interface ManagedChapter {
  id: string
  title: string
  description: string | null
  orderNo: number
  isPublished: boolean
  lessons: ManagedLesson[]
}

export default function CurriculumManagerModal({
  courseId,
  courseTitle,
  onClose,
}: {
  courseId: string
  courseTitle: string
  onClose: () => void
}) {
  const [chapters, setChapters] = useState<ManagedChapter[]>([])
  const [ungrouped, setUngrouped] = useState<ManagedLesson[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Chapter form
  const [chapterTitle, setChapterTitle] = useState('')
  // Lesson form
  const [lessonChapterId, setLessonChapterId] = useState('')
  const [lessonTitle, setLessonTitle] = useState('')
  const [lessonVideoUrl, setLessonVideoUrl] = useState('')
  const [lessonDuration, setLessonDuration] = useState('')
  const [lessonSummary, setLessonSummary] = useState('')
  const [lessonPreview, setLessonPreview] = useState(false)

  const loadCurriculum = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}/curriculum`, { credentials: 'include',
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        cache: 'no-store',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Không tải được giáo trình.')
      setChapters(Array.isArray(data?.chapters) ? data.chapters : [])
      setUngrouped(Array.isArray(data?.ungroupedLessons) ? data.ungroupedLessons : [])
      if (Array.isArray(data?.chapters) && data.chapters.length > 0) {
        setLessonChapterId((prev) => prev || data.chapters[0].id)
      }
    } catch (err: any) {
      setError(err?.message || 'Lỗi kết nối.')
    } finally {
      setLoading(false)
    }
  }, [courseId])

  useEffect(() => {
    void loadCurriculum()
  }, [loadCurriculum])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  const addChapter = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!chapterTitle.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/admin/courses/${encodeURIComponent(courseId)}/chapters`, { credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ title: chapterTitle.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Không tạo được chương.')
      setChapterTitle('')
      await loadCurriculum()
    } catch (err: any) {
      setError(err?.message || 'Không tạo được chương.')
    } finally {
      setBusy(false)
    }
  }

  const deleteChapter = async (id: string) => {
    if (!confirm('Xóa chương này? Các bài học bên trong sẽ chuyển sang mục chưa phân chương.')) return
    setBusy(true)
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/admin/chapters/${encodeURIComponent(id)}`, { credentials: 'include',
        method: 'DELETE',
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      })
      if (res.ok) await loadCurriculum()
    } finally {
      setBusy(false)
    }
  }

  const addLesson = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!lessonTitle.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/admin/courses/${encodeURIComponent(courseId)}/lessons`, { credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          chapterId: lessonChapterId || null,
          title: lessonTitle.trim(),
          videoUrl: lessonVideoUrl.trim() || null,
          durationMinutes: lessonDuration ? Number(lessonDuration) : null,
          summary: lessonSummary.trim() || null,
          isPreview: lessonPreview,
          status: 'PUBLISHED',
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Không tạo được bài học.')
      setLessonTitle('')
      setLessonVideoUrl('')
      setLessonDuration('')
      setLessonSummary('')
      setLessonPreview(false)
      await loadCurriculum()
    } catch (err: any) {
      setError(err?.message || 'Không tạo được bài học.')
    } finally {
      setBusy(false)
    }
  }

  const deleteLesson = async (id: string) => {
    if (!confirm('Xóa bài học này?')) return
    setBusy(true)
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/admin/lessons/${encodeURIComponent(id)}`, { credentials: 'include',
        method: 'DELETE',
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      })
      if (res.ok) await loadCurriculum()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[1px]" role="dialog" aria-modal="true">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden rounded-2xl border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#111822] shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-outline-variant dark:border-white/10 px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-primary dark:text-primary">
              Chương &amp; Bài giảng video
            </p>
            <h2 className="text-base sm:text-lg font-bold text-on-surface dark:text-white truncate">
              {courseTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4EAF2] dark:border-white/15 text-on-surface-variant dark:text-slate-300"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-200">
              {error}
            </div>
          )}

          {/* Add Chapter */}
          <form onSubmit={addChapter} className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-surface-container-low dark:bg-white/[0.03] p-4 space-y-2.5">
            <div className="text-xs font-bold text-on-surface dark:text-white">Thêm chương mới</div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={chapterTitle}
                onChange={(e) => setChapterTitle(e.target.value)}
                placeholder="VD: Chương 1: Tổng quan & cài đặt tài khoản"
                className="flex-1 rounded-lg border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs sm:text-sm text-on-surface dark:text-white"
              />
              <button
                type="submit"
                disabled={busy || !chapterTitle.trim()}
                className="rounded-lg bg-primary hover:bg-primary/90 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                + Thêm chương
              </button>
            </div>
          </form>

          {/* Add Lesson */}
          <form onSubmit={addLesson} className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-surface-container-low dark:bg-white/[0.03] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-on-surface dark:text-white">Thêm bài học mới</div>
              <TeacherAiDraftButton
                mode="LESSON_OUTLINE"
                courseId={courseId}
                context={{ courseTitle, lessonTitle: lessonTitle.trim() || undefined }}
                onApply={(outline) => setLessonSummary((prev) => (prev.trim() ? `${prev.trim()}\n${outline}` : outline))}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={lessonChapterId}
                onChange={(e) => setLessonChapterId(e.target.value)}
                className="rounded-lg border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs text-on-surface dark:text-white"
              >
                <option value="">Không gắn chương</option>
                {chapters.map((ch) => (
                  <option key={ch.id} value={ch.id}>Chương {ch.orderNo}: {ch.title}</option>
                ))}
              </select>
              <input
                type="text"
                required
                value={lessonTitle}
                onChange={(e) => setLessonTitle(e.target.value)}
                placeholder="Tiêu đề bài học *"
                className="rounded-lg border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs text-on-surface dark:text-white"
              />
              <input
                type="url"
                value={lessonVideoUrl}
                onChange={(e) => setLessonVideoUrl(e.target.value)}
                placeholder="Link video (YouTube, Google Drive, MP4...)"
                className="rounded-lg border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs text-on-surface dark:text-white"
              />
              <input
                type="number"
                min="0"
                value={lessonDuration}
                onChange={(e) => setLessonDuration(e.target.value)}
                placeholder="Thời lượng (phút)"
                className="rounded-lg border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs text-on-surface dark:text-white"
              />
            </div>
            <textarea
              rows={lessonSummary.includes('\n') ? 5 : 2}
              value={lessonSummary}
              onChange={(e) => setLessonSummary(e.target.value)}
              placeholder="Tóm tắt / dàn ý bài học (tùy chọn)"
              className="w-full rounded-lg border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs text-on-surface dark:text-white"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-on-surface-variant dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={lessonPreview}
                  onChange={(e) => setLessonPreview(e.target.checked)}
                />
                Cho phép học thử công khai (Preview)
              </label>
              <button
                type="submit"
                disabled={busy || !lessonTitle.trim()}
                className="rounded-lg bg-primary hover:bg-[#065d95] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                + Thêm bài học
              </button>
            </div>
          </form>

          {/* Existing Tree */}
          {loading ? (
            <div className="h-28 rounded-xl bg-surface-container-low dark:bg-white/5 animate-pulse" />
          ) : chapters.length === 0 && ungrouped.length === 0 ? (
            <p className="text-center text-xs text-on-surface-variant py-4">Chưa có chương hay bài học nào cho khóa này.</p>
          ) : (
            <div className="space-y-3">
              {chapters.map((ch) => (
                <div key={ch.id} className="rounded-xl border border-[#E4EAF2] dark:border-white/10 overflow-hidden">
                  <div className="flex items-center justify-between gap-2 bg-surface-container-low dark:bg-white/[0.04] px-4 py-2.5">
                    <span className="text-xs sm:text-sm font-bold text-on-surface dark:text-white">
                      Chương {ch.orderNo}: {ch.title} ({ch.lessons.length} bài)
                    </span>
                    <button
                      type="button"
                      onClick={() => void deleteChapter(ch.id)}
                      className="text-xs font-semibold text-rose-600 hover:underline"
                    >
                      Xóa chương
                    </button>
                  </div>
                  <div className="divide-y divide-outline-variant dark:divide-white/10">
                    {ch.lessons.length === 0 ? (
                      <div className="px-4 py-3 text-xs text-on-surface-variant">Chưa có bài học trong chương này.</div>
                    ) : (
                      ch.lessons.map((l) => (
                        <div key={l.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                          <div className="min-w-0">
                            <span className="font-semibold text-on-surface dark:text-white">
                              Bài {l.orderNo}: {l.title}
                            </span>
                            {l.isPreview && (
                              <span className="ml-2 rounded-full bg-emerald-100 dark:bg-primary/20 px-2 py-0.5 text-[10px] font-bold text-primary dark:text-primary">
                                Học thử
                              </span>
                            )}
                            {l.durationMinutes ? (
                              <span className="ml-2 text-on-surface-variant">{l.durationMinutes} phút</span>
                            ) : null}
                          </div>
                          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                            <Link
                              href={`/dashboard/instructor/lesson-builder/${l.id}`}
                              className="rounded-md border border-[#0A54C2]/40 px-2 py-1 font-semibold text-[#0A54C2] hover:bg-[#0A54C2]/10 dark:text-sky-300"
                            >
                              Mở trình soạn bài
                            </Link>
                            <button
                              type="button"
                              onClick={() => void deleteLesson(l.id)}
                              className="font-semibold text-rose-600 hover:underline"
                            >
                              Xóa
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ))}

              {ungrouped.length > 0 && (
                <div className="rounded-xl border border-[#E4EAF2] dark:border-white/10 overflow-hidden">
                  <div className="bg-surface-container-low dark:bg-white/[0.04] px-4 py-2.5 text-xs font-bold text-on-surface dark:text-white">
                    Bài học chưa phân chương ({ungrouped.length})
                  </div>
                  <div className="divide-y divide-outline-variant dark:divide-white/10">
                    {ungrouped.map((l) => (
                      <div key={l.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                        <span className="font-semibold text-on-surface dark:text-white">
                          Bài {l.orderNo}: {l.title}
                        </span>
                        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                          <Link
                            href={`/dashboard/instructor/lesson-builder/${l.id}`}
                            className="rounded-md border border-[#0A54C2]/40 px-2 py-1 font-semibold text-[#0A54C2] hover:bg-[#0A54C2]/10 dark:text-sky-300"
                          >
                            Mở trình soạn bài
                          </Link>
                          <button
                            type="button"
                            onClick={() => void deleteLesson(l.id)}
                            className="font-semibold text-rose-600 hover:underline"
                          >
                            Xóa
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
