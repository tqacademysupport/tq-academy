'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ROUTES } from '@/lib/constants'
import { deliveryModeLabel, type DeliveryMode } from '@/lib/courseDelivery'
import DuotoneIcon from '@/components/ui/DuotoneIcon'
import CourseAiTutorPanel from '@/components/ai/CourseAiTutorPanel'

interface LessonDoc {
  id: string
  title: string
  fileUrl: string
  fileType: string
  category: string
}

interface LessonItem {
  id: string
  courseId: string
  chapterId: string | null
  title: string
  summary: string | null
  content: string | null
  videoUrl: string | null
  durationMinutes: number | null
  orderNo: number
  isPreview: boolean
  studyDocuments?: LessonDoc[]
  myProgress: {
    status: string
    progress: number
    lastPositionSec: number
    completedAt: string | null
  }
}

interface ChapterItem {
  id: string
  title: string
  description: string | null
  orderNo: number
  lessons: LessonItem[]
}

interface LearnCoursePayload {
  course: {
    id: string
    title: string
    deliveryMode?: DeliveryMode
    instructor: string
    videoDemo?: string | null
  }
  chapters: ChapterItem[]
  ungroupedLessons: LessonItem[]
  stats: {
    totalLessons: number
    completedLessons: number
    percent: number
  }
}

function getVideoEmbed(url?: string | null): { type: 'iframe' | 'video' | 'link'; src: string } | null {
  if (!url) return null
  const yt = url.match(/^.*(youtu\.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/)
  if (yt && yt[2] && yt[2].length === 11) {
    return { type: 'iframe', src: `https://www.youtube.com/embed/${yt[2]}?rel=0` }
  }
  const drive = url.match(/drive\.google\.com\/file\/d\/([^/]+)/)
  if (drive && drive[1]) {
    return { type: 'iframe', src: `https://drive.google.com/file/d/${drive[1]}/preview` }
  }
  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(url)) {
    return { type: 'video', src: url }
  }
  return { type: 'link', src: url }
}

function formatPosition(sec: number): string {
  const total = Math.max(0, Math.floor(sec))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

function formatPrefixedTitle(prefix: 'Bài' | 'Chương', orderNo: number, title: string): string {
  const clean = (title || '').trim()
  if (!clean) return `${prefix} ${orderNo}`
  if (new RegExp(`^${prefix}\\s*\\d+\\s*[:.\\-–]`, 'i').test(clean)) return clean
  return `${prefix} ${orderNo}: ${clean}`
}

function formatLessonContent(raw: string): string {
  return raw
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|li|h[1-6]|blockquote)\s*>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('tq_token') : null
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra
}

const SAVE_INTERVAL_MS = 10_000

export default function CourseLearnPage() {
  const params = useParams<{ courseId: string }>()
  const courseId = String(params?.courseId || '')
  const [data, setData] = useState<LearnCoursePayload | null>(null)
  const [activeLessonId, setActiveLessonId] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [savingProgress, setSavingProgress] = useState(false)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const lastSavedAtRef = useRef(0)
  const lastPositionRef = useRef(0)
  const savedPositions = useRef<Record<string, number>>({})
  const [savedHint, setSavedHint] = useState<Record<string, number>>({})
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

  const loadCourse = useCallback(async () => {
    if (!courseId) return
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`/api/learn/courses/${encodeURIComponent(courseId)}`, {
        headers: authHeaders(),
        credentials: 'include',
        cache: 'no-store',
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(payload?.error || 'Không thể mở phòng học bài giảng.')
      setData(payload)
      const positions: Record<string, number> = {}
      for (const l of [
        ...(payload.chapters || []).flatMap((ch: ChapterItem) => ch.lessons || []),
        ...(payload.ungroupedLessons || []),
      ] as LessonItem[]) {
        const pos = Number(l.myProgress?.lastPositionSec || 0)
        if (pos > 0) positions[l.id] = pos
      }
      savedPositions.current = { ...positions, ...savedPositions.current }
      setSavedHint(savedPositions.current)
      const all: LessonItem[] = [
        ...(payload.chapters || []).flatMap((ch: ChapterItem) => ch.lessons || []),
        ...(payload.ungroupedLessons || []),
      ]
      setActiveLessonId((prev) => {
        if (prev && all.some((l) => l.id === prev)) return prev
        const firstIncomplete = all.find((l) => l.myProgress?.status !== 'COMPLETED')
        return firstIncomplete?.id || all[0]?.id || ''
      })
    } catch (err: any) {
      setError(err?.message || 'Lỗi kết nối máy chủ.')
    } finally {
      setLoading(false)
    }
  }, [courseId])

  useEffect(() => {
    void loadCourse()
  }, [loadCourse])

  const allLessons = useMemo(() => {
    if (!data) return []
    return [
      ...data.chapters.flatMap((ch) => ch.lessons),
      ...data.ungroupedLessons,
    ]
  }, [data])

  const activeIndex = allLessons.findIndex((l) => l.id === activeLessonId)
  const activeLesson = activeIndex >= 0 ? allLessons[activeIndex] : null
  const embed = getVideoEmbed(activeLesson?.videoUrl)

  const savePosition = useCallback(async (lessonId: string, sec: number, duration?: number) => {
    const position = Math.floor(sec)
    if (!lessonId || !Number.isFinite(position) || position < 0) return
    lastSavedAtRef.current = Date.now()
    savedPositions.current = { ...savedPositions.current, [lessonId]: position }
    setSavedHint(savedPositions.current)
    const progress = duration && duration > 0 ? Math.min(99, Math.round((position / duration) * 100)) : undefined
    try {
      await fetch(`/api/learn/lessons/${encodeURIComponent(lessonId)}/progress`, {
        method: 'PUT',
        credentials: 'include',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ lastPositionSec: position, ...(progress !== undefined ? { progress } : {}) }),
      })
    } catch {
      /* lưu vị trí là best-effort, không chặn việc xem */
    }
  }, [])

  // Lưu vị trí khi chuyển bài hoặc rời trang.
  useEffect(() => {
    const lessonId = activeLessonId
    return () => {
      const v = videoRef.current
      const pos = v ? v.currentTime : lastPositionRef.current
      if (lessonId && pos > 0) void savePosition(lessonId, pos, v?.duration)
    }
  }, [activeLessonId, savePosition])

  const toggleCompleted = async (lesson: LessonItem, completed: boolean) => {
    setSavingProgress(true)
    try {
      const res = await fetch(`/api/learn/lessons/${encodeURIComponent(lesson.id)}/progress`, {
        method: 'PUT',
        credentials: 'include',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ completed, progress: completed ? 100 : 0 }),
      })
      if (res.ok) await loadCourse()
    } finally {
      setSavingProgress(false)
    }
  }

  const renderLessonBtn = (lesson: LessonItem) => {
    const active = lesson.id === activeLessonId
    const done = lesson.myProgress.status === 'COMPLETED'
    const resume = !done ? savedHint[lesson.id] ?? 0 : 0
    return (
      <button
        key={lesson.id}
        type="button"
        aria-current={active ? 'true' : undefined}
        onClick={() => setActiveLessonId(lesson.id)}
        className={`w-full text-left flex items-start gap-2 rounded-lg px-3 py-2 text-xs transition-[background-color,color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] ${
          active
            ? 'border-l-2 border-[#0A54C2] bg-primary-container dark:bg-primary/20 font-bold text-[#0A54C2] dark:text-sky-300'
            : 'border-l-2 border-transparent hover:bg-surface-container-low dark:hover:bg-white/5 text-on-surface dark:text-slate-200'
        }`}
      >
        <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5">
          {done ? 'check_circle' : active ? 'play_circle' : 'radio_button_unchecked'}
        </span>
        <span className="min-w-0 flex-1 break-words">
          {/^Bài\s*\d+\s*[:.\-–]|^\d+\s*\./i.test(lesson.title.trim()) ? lesson.title.trim() : `${lesson.orderNo}. ${lesson.title.trim()}`}
          {resume > 0 && (
            <span className="mt-0.5 block text-[11px] font-semibold tabular-nums text-[#086fb5]">
              Tiếp tục từ {formatPosition(resume)}
            </span>
          )}
        </span>
      </button>
    )
  }

  return (
    <div className="space-y-5 min-w-0">
      <div className="tq-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link href={ROUTES.my_courses} className="font-semibold text-primary hover:underline">
              ← Khóa học của tôi
            </Link>
            {data?.course.deliveryMode && (
              <span className="rounded-md bg-primary-container px-2 py-0.5 text-[11px] font-semibold text-on-primary-container">
                {deliveryModeLabel(data.course.deliveryMode)}
              </span>
            )}
          </div>
          <h1 className="text-lg sm:text-xl font-bold text-on-surface break-words">
            {data?.course.title || 'Phòng học bài giảng'}
          </h1>
        </div>
        {data && (
          <div className="w-full sm:w-56 shrink-0 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-on-surface-variant">
              <span>Tiến độ bài giảng</span>
              <span className="tabular-nums text-primary">
                {data.stats.completedLessons}/{data.stats.totalLessons} ({data.stats.percent}%)
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-surface-container-high overflow-hidden">
              <div
                className="h-full rounded-full bg-[#086fb5] transition-[width] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)]"
                role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={data.stats.percent}
                style={{ width: `${data.stats.percent}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {data && (
        <nav aria-label="Liên kết nhanh" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { href: ROUTES.assignments, icon: 'assignment', label: 'Bài tập' },
            { href: ROUTES.exams, icon: 'quiz', label: 'Thi thử' },
            { href: ROUTES.grades, icon: 'fact_check', label: 'Bảng điểm' },
            { href: ROUTES.dashboard_documents, icon: 'folder_copy', label: 'Tài liệu' },
          ].map((l) => (
            <Link
              key={l.label}
              href={l.href}
              className="flex items-center gap-2 rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#111822] px-3 py-2 text-xs font-semibold text-[#182033] dark:text-slate-200 transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#F4F8FB] dark:hover:bg-white/5 active:scale-[0.98]"
            >
              <DuotoneIcon name={l.icon} size={20} />
              {l.label}
            </Link>
          ))}
        </nav>
      )}

      {loading ? (
        <div className="h-72 rounded-xl border border-outline-variant bg-surface animate-pulse" />
      ) : error ? (
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 p-6 text-center space-y-2">
          <p className="text-sm font-bold text-rose-800 dark:text-rose-200">{error}</p>
          <Link href={ROUTES.my_courses} className="inline-flex rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white">
            Quay lại Khóa học của tôi
          </Link>
        </div>
      ) : allLessons.length === 0 ? (
        <div className="rounded-xl border border-dashed border-outline-variant bg-surface p-10 text-center space-y-2">
          <span className="material-symbols-outlined text-4xl text-on-surface-variant">play_lesson</span>
          <p className="text-sm font-bold text-on-surface dark:text-white">Khóa học chưa có bài giảng video nào được xuất bản</p>
          <p className="text-xs text-on-surface-variant dark:text-slate-400">
            Bạn có thể xem lịch buổi học trực tuyến ở mục Lịch học của tôi hoặc video ghi hình ở mục Video buổi học.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-5 items-start">
          {/* Main Video & Content */}
          <div className="min-w-0 space-y-4">
            {activeLesson && (
              <div className="tq-card overflow-hidden">
                {embed && (
                  <div className="aspect-video bg-black">
                    {embed.type === 'iframe' ? (
                      <iframe
                        src={embed.src}
                        title={activeLesson.title}
                        className="w-full h-full"
                        allow="autoplay; fullscreen"
                        allowFullScreen
                      />
                    ) : embed.type === 'video' ? (
                      <video
                        key={activeLesson.id}
                        ref={videoRef}
                        src={embed.src}
                        controls
                        playsInline
                        className="w-full h-full"
                        onLoadedMetadata={(e) => {
                          const pos = savedPositions.current[activeLesson.id] ?? activeLesson.myProgress.lastPositionSec ?? 0
                          const v = e.currentTarget
                          if (pos > 0 && (!v.duration || pos < v.duration - 3)) v.currentTime = pos
                        }}
                        onTimeUpdate={(e) => {
                          const v = e.currentTarget
                          lastPositionRef.current = v.currentTime
                          if (Date.now() - lastSavedAtRef.current >= SAVE_INTERVAL_MS && v.currentTime > 0) {
                            void savePosition(activeLesson.id, v.currentTime, v.duration)
                          }
                        }}
                        onPause={(e) => {
                          const v = e.currentTarget
                          if (v.currentTime > 0 && !v.ended) void savePosition(activeLesson.id, v.currentTime, v.duration)
                        }}
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-white gap-3">
                        <span className="material-symbols-outlined text-4xl text-slate-300">smart_display</span>
                        <a
                          href={embed.src}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold !text-white"
                        >
                          Mở video bài học
                        </a>
                      </div>
                    )}
                  </div>
                )}

                <div className="p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-base sm:text-lg font-bold text-on-surface dark:text-white break-words">
                        {formatPrefixedTitle('Bài', activeLesson.orderNo, activeLesson.title)}
                      </h2>
                      {activeLesson.durationMinutes ? (
                        <p className="text-xs text-on-surface-variant dark:text-slate-400 mt-0.5">
                          Thời lượng dự kiến: {activeLesson.durationMinutes} phút
                        </p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      disabled={savingProgress}
                      onClick={() => void toggleCompleted(activeLesson, activeLesson.myProgress.status !== 'COMPLETED')}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors shrink-0 disabled:opacity-50 ${
                        activeLesson.myProgress.status === 'COMPLETED'
                          ? 'border border-primary/30 bg-primary-container text-on-primary-container'
                          : 'btn-primary'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        {activeLesson.myProgress.status === 'COMPLETED' ? 'check_circle' : 'task_alt'}
                      </span>
                      {activeLesson.myProgress.status === 'COMPLETED' ? 'Đã hoàn thành' : 'Đánh dấu hoàn thành'}
                    </button>
                  </div>

                  {embed?.type === 'video' && (savedHint[activeLesson.id] ?? 0) > 0 && activeLesson.myProgress.status !== 'COMPLETED' && (
                    <p className="inline-flex items-center gap-1.5 rounded-lg bg-[#eaf2ff] px-3 py-1.5 text-xs font-semibold text-[#086fb5]">
                      <span className="material-symbols-outlined text-[15px]">history</span>
                      Tiếp tục từ {formatPosition(savedHint[activeLesson.id])}
                    </p>
                  )}

                  {activeLesson.summary && (
                    <p className="text-xs sm:text-sm font-medium text-on-surface-variant dark:text-slate-300">
                      {activeLesson.summary}
                    </p>
                  )}

                  {activeLesson.content && (
                    <div className="rounded-xl border border-outline-variant dark:border-white/10 bg-surface-container-low dark:bg-white/[0.03] p-4 text-xs sm:text-sm text-on-surface dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {formatLessonContent(activeLesson.content)}
                    </div>
                  )}

                  {activeLesson.studyDocuments && activeLesson.studyDocuments.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">Tài liệu bài học</h3>
                      <div className="flex flex-wrap gap-2">
                        {activeLesson.studyDocuments.map((doc) => (
                          <a
                            key={doc.id}
                            href={doc.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-background px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary-container"
                          >
                            <span className="material-symbols-outlined text-[15px]">description</span>
                            {doc.title}
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-3 border-t border-outline-variant dark:border-white/10">
                    <button
                      type="button"
                      disabled={activeIndex <= 0}
                      onClick={() => activeIndex > 0 && setActiveLessonId(allLessons[activeIndex - 1].id)}
                      className="rounded-lg border border-outline-variant dark:border-white/15 px-3 py-1.5 text-xs font-semibold text-on-surface-variant dark:text-slate-300 disabled:opacity-40"
                    >
                      ← Bài trước
                    </button>
                    <button
                      type="button"
                      disabled={activeIndex < 0 || activeIndex >= allLessons.length - 1}
                      onClick={() => activeIndex < allLessons.length - 1 && setActiveLessonId(allLessons[activeIndex + 1].id)}
                      className="rounded-lg border border-outline-variant dark:border-white/15 px-3 py-1.5 text-xs font-semibold text-on-surface-variant dark:text-slate-300 disabled:opacity-40"
                    >
                      Bài tiếp →
                    </button>
                  </div>
                  <CourseAiTutorPanel courseId={courseId} lessonId={activeLesson.id} lessonTitle={activeLesson.title} />
                </div>
              </div>
            )}
          </div>

          {/* Chapter & Lesson List */}
          <aside className="min-w-0 tq-card p-4 space-y-4">
            <h2 className="text-sm font-bold text-on-surface dark:text-white">Nội dung khóa học</h2>
            <div className="space-y-4">
              {data?.chapters.map((chapter) => {
                const doneCount = chapter.lessons.filter((l) => l.myProgress.status === 'COMPLETED').length
                const total = chapter.lessons.length
                const pct = total ? Math.round((doneCount / total) * 100) : 0
                const isOpen = !collapsed[chapter.id]
                return (
                  <div key={chapter.id} className="space-y-1.5">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setCollapsed((p) => ({ ...p, [chapter.id]: isOpen }))}
                      className="w-full space-y-1.5 rounded-lg px-1 py-1 text-left transition-colors hover:bg-surface-container-low dark:hover:bg-white/5"
                    >
                      <span className="flex items-center justify-between gap-2 text-xs font-bold text-on-surface-variant dark:text-slate-300">
                        <span className="min-w-0 break-words">{formatPrefixedTitle('Chương', chapter.orderNo, chapter.title)}</span>
                        <span className="flex shrink-0 items-center gap-1 tabular-nums">
                          {doneCount}/{total} bài
                          <DuotoneIcon name={isOpen ? 'expand_less' : 'expand_more'} size={16} />
                        </span>
                      </span>
                      <span className="block h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high">
                        <span
                          className="block h-full rounded-full bg-[#0A54C2] transition-[width] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)]"
                          style={{ width: `${pct}%` }}
                        />
                      </span>
                    </button>
                    {isOpen && (
                      <div className="space-y-1">
                        {chapter.lessons.map((lesson) => renderLessonBtn(lesson))}
                      </div>
                    )}
                  </div>
                )
              })}

              {data && data.ungroupedLessons.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-on-surface-variant dark:text-slate-300">Bài học khác</div>
                  <div className="space-y-1">
                    {data.ungroupedLessons.map((lesson) => renderLessonBtn(lesson))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
