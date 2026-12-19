'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ROUTES } from '@/lib/constants'
import { deliveryModeLabel, type DeliveryMode } from '@/lib/courseDelivery'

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

export default function CourseLearnPage() {
  const params = useParams<{ courseId: string }>()
  const courseId = String(params?.courseId || '')
  const [data, setData] = useState<LearnCoursePayload | null>(null)
  const [activeLessonId, setActiveLessonId] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [savingProgress, setSavingProgress] = useState(false)

  const loadCourse = useCallback(async () => {
    if (!courseId) return
    setLoading(true)
    setError('')
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/learn/courses/${encodeURIComponent(courseId)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(payload?.error || 'Không thể mở phòng học bài giảng.')
      setData(payload)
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

  const toggleCompleted = async (lesson: LessonItem, completed: boolean) => {
    setSavingProgress(true)
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/learn/lessons/${encodeURIComponent(lesson.id)}/progress`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ completed, progress: completed ? 100 : 0 }),
      })
      if (res.ok) await loadCourse()
    } finally {
      setSavingProgress(false)
    }
  }

  return (
    <div className="space-y-5 min-w-0">
      <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link href={ROUTES.my_courses} className="font-semibold text-[#3385F0] hover:underline">
              ← Khóa học của tôi
            </Link>
            {data?.course.deliveryMode && (
              <span className="rounded-full bg-[#EAF3FD] dark:bg-[#143560] px-2.5 py-0.5 text-[11px] font-bold text-[#3385F0] dark:text-[#7DB1F5]">
                {deliveryModeLabel(data.course.deliveryMode)}
              </span>
            )}
          </div>
          <h1 className="text-lg sm:text-xl font-bold text-[#1B2124] dark:text-white break-words">
            {data?.course.title || 'Phòng học bài giảng'}
          </h1>
        </div>
        {data && (
          <div className="w-full sm:w-56 shrink-0 space-y-1">
            <div className="flex items-center justify-between text-xs font-semibold text-[#4D595E] dark:text-slate-300">
              <span>Tiến độ bài giảng video</span>
              <span className="tabular-nums text-[#146B34] dark:text-emerald-300">
                {data.stats.completedLessons}/{data.stats.totalLessons} ({data.stats.percent}%)
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#EBF2F5] dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#099F69] transition-all"
                style={{ width: `${data.stats.percent}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {loading ? (
        <div className="h-72 rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] animate-pulse" />
      ) : error ? (
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 p-6 text-center space-y-2">
          <p className="text-sm font-bold text-rose-800 dark:text-rose-200">{error}</p>
          <Link href={ROUTES.my_courses} className="inline-flex rounded-xl bg-[#146B34] px-4 py-2 text-xs font-semibold text-white">
            Quay lại Khóa học của tôi
          </Link>
        </div>
      ) : allLessons.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#111822] p-10 text-center space-y-2">
          <span className="material-symbols-outlined text-4xl text-[#77878F]">play_lesson</span>
          <p className="text-sm font-bold text-[#1B2124] dark:text-white">Khóa học chưa có bài giảng video nào được xuất bản</p>
          <p className="text-xs text-[#77878F] dark:text-slate-400">
            Bạn có thể xem lịch buổi học trực tuyến ở mục Lịch học của tôi hoặc video ghi hình ở mục Video buổi học.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-5 items-start">
          {/* Main Video & Content */}
          <div className="min-w-0 space-y-4">
            {activeLesson && (
              <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] overflow-hidden">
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
                      <video src={embed.src} controls className="w-full h-full" />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-white gap-3">
                        <span className="material-symbols-outlined text-4xl text-slate-300">smart_display</span>
                        <a
                          href={embed.src}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-xl bg-[#099F69] px-4 py-2 text-xs font-bold text-white"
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
                      <h2 className="text-base sm:text-lg font-bold text-[#1B2124] dark:text-white break-words">
                        Bài {activeLesson.orderNo}: {activeLesson.title}
                      </h2>
                      {activeLesson.durationMinutes ? (
                        <p className="text-xs text-[#77878F] dark:text-slate-400 mt-0.5">
                          Thời lượng dự kiến: {activeLesson.durationMinutes} phút
                        </p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      disabled={savingProgress}
                      onClick={() => void toggleCompleted(activeLesson, activeLesson.myProgress.status !== 'COMPLETED')}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors shrink-0 disabled:opacity-50 ${
                        activeLesson.myProgress.status === 'COMPLETED'
                          ? 'border border-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 text-[#146B34] dark:text-emerald-300'
                          : 'bg-[#146B34] hover:bg-[#0F5428] text-white'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        {activeLesson.myProgress.status === 'COMPLETED' ? 'check_circle' : 'task_alt'}
                      </span>
                      {activeLesson.myProgress.status === 'COMPLETED' ? 'Đã hoàn thành' : 'Đánh dấu hoàn thành'}
                    </button>
                  </div>

                  {activeLesson.summary && (
                    <p className="text-xs sm:text-sm font-medium text-[#4D595E] dark:text-slate-300">
                      {activeLesson.summary}
                    </p>
                  )}

                  {activeLesson.content && (
                    <div className="rounded-xl border border-[#EBF2F5] dark:border-white/10 bg-[#FAFCFE] dark:bg-white/[0.03] p-4 text-xs sm:text-sm text-[#1B2124] dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {activeLesson.content}
                    </div>
                  )}

                  {activeLesson.studyDocuments && activeLesson.studyDocuments.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#77878F]">Tài liệu bài học</h3>
                      <div className="flex flex-wrap gap-2">
                        {activeLesson.studyDocuments.map((doc) => (
                          <a
                            key={doc.id}
                            href={doc.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE6EB] dark:border-white/15 px-3 py-1.5 text-xs font-semibold text-[#3385F0] hover:bg-[#EAF3FD] dark:hover:bg-[#143560]/50"
                          >
                            <span className="material-symbols-outlined text-[15px]">description</span>
                            {doc.title}
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-3 border-t border-[#EBF2F5] dark:border-white/10">
                    <button
                      type="button"
                      disabled={activeIndex <= 0}
                      onClick={() => activeIndex > 0 && setActiveLessonId(allLessons[activeIndex - 1].id)}
                      className="rounded-lg border border-[#DBE6EB] dark:border-white/15 px-3 py-1.5 text-xs font-semibold text-[#4D595E] dark:text-slate-300 disabled:opacity-40"
                    >
                      ← Bài trước
                    </button>
                    <button
                      type="button"
                      disabled={activeIndex < 0 || activeIndex >= allLessons.length - 1}
                      onClick={() => activeIndex < allLessons.length - 1 && setActiveLessonId(allLessons[activeIndex + 1].id)}
                      className="rounded-lg border border-[#DBE6EB] dark:border-white/15 px-3 py-1.5 text-xs font-semibold text-[#4D595E] dark:text-slate-300 disabled:opacity-40"
                    >
                      Bài tiếp →
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Chapter & Lesson List */}
          <aside className="min-w-0 rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-4 space-y-4">
            <h2 className="text-sm font-bold text-[#1B2124] dark:text-white">Nội dung khóa học</h2>
            <div className="space-y-4">
              {data?.chapters.map((chapter) => (
                <div key={chapter.id} className="space-y-1.5">
                  <div className="text-xs font-bold text-[#4D595E] dark:text-slate-300">
                    Chương {chapter.orderNo}: {chapter.title}
                  </div>
                  <div className="space-y-1">
                    {chapter.lessons.map((lesson) => {
                      const active = lesson.id === activeLessonId
                      const done = lesson.myProgress.status === 'COMPLETED'
                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          onClick={() => setActiveLessonId(lesson.id)}
                          className={`w-full text-left flex items-start gap-2 rounded-lg px-3 py-2 text-xs transition-colors ${
                            active
                              ? 'bg-[#E6F5F0] dark:bg-emerald-950/60 font-bold text-[#146B34] dark:text-emerald-300'
                              : 'hover:bg-[#F4F8FB] dark:hover:bg-white/5 text-[#1B2124] dark:text-slate-200'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5">
                            {done ? 'check_circle' : 'play_circle'}
                          </span>
                          <span className="min-w-0 flex-1 break-words">
                            {lesson.orderNo}. {lesson.title}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}

              {data && data.ungroupedLessons.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-[#4D595E] dark:text-slate-300">Bài học khác</div>
                  <div className="space-y-1">
                    {data.ungroupedLessons.map((lesson) => {
                      const active = lesson.id === activeLessonId
                      const done = lesson.myProgress.status === 'COMPLETED'
                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          onClick={() => setActiveLessonId(lesson.id)}
                          className={`w-full text-left flex items-start gap-2 rounded-lg px-3 py-2 text-xs transition-colors ${
                            active
                              ? 'bg-[#E6F5F0] dark:bg-emerald-950/60 font-bold text-[#146B34] dark:text-emerald-300'
                              : 'hover:bg-[#F4F8FB] dark:hover:bg-white/5 text-[#1B2124] dark:text-slate-200'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5">
                            {done ? 'check_circle' : 'play_circle'}
                          </span>
                          <span className="min-w-0 flex-1 break-words">
                            {lesson.orderNo}. {lesson.title}
                          </span>
                        </button>
                      )
                    })}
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
