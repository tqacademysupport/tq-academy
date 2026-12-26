'use client'

import Link from 'next/link'
import { useParams, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ROUTES } from '@/lib/constants'
import { deliveryModeLabel, type DeliveryMode } from '@/lib/courseDelivery'
import SmartVideoPlayer, { type SmartVideoPlayerHandle } from '@/components/learn/SmartVideoPlayer'
import LessonContextTabs, { type LessonTabId } from '@/components/learn/LessonContextTabs'
import {
  formatPosition,
  formatPrefixedTitle,
  getVideoEmbed,
  learnFetch,
  type CompletionRule,
  type CourseAssignmentItem,
  type LessonItem,
  type LessonProgress,
} from '@/components/learn/learnShared'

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
  courseAssignments?: CourseAssignmentItem[]
  completionRule?: CompletionRule | null
  stats: {
    totalLessons: number
    completedLessons: number
    percent: number
    totalWatchedSeconds?: number
    totalNotes?: number
  }
}

type ErrorKind = 'forbidden' | 'network' | 'other'

function formatDuration(sec: number): string {
  const total = Math.max(0, Math.floor(sec))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  if (h > 0) return `${h} giờ ${m} phút`
  if (m > 0) return `${m} phút`
  return `${total} giây`
}

function isTypingTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null
  if (!el || !el.tagName) return false
  const tag = el.tagName.toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable
}

export default function CourseLearnPage() {
  const params = useParams<{ courseId: string }>()
  const searchParams = useSearchParams()
  const requestedLessonId = searchParams.get('lessonId') || ''
  const courseId = String(params?.courseId || '')
  const [data, setData] = useState<LearnCoursePayload | null>(null)
  const [activeLessonId, setActiveLessonId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [errorKind, setErrorKind] = useState<ErrorKind>('other')
  const [savingProgress, setSavingProgress] = useState(false)
  const [actionError, setActionError] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [focusMode, setFocusMode] = useState(false)
  const [tocDrawer, setTocDrawer] = useState(false)
  const [tocDesktop, setTocDesktop] = useState(true)
  const [tab, setTab] = useState<LessonTabId>('content')
  const [notebookFocus, setNotebookFocus] = useState(0)
  const [noteCounts, setNoteCounts] = useState<Record<string, number>>({})
  const playerRef = useRef<SmartVideoPlayerHandle | null>(null)

  const loadCourse = useCallback(
    async (silent = false) => {
      if (!courseId) return
      if (!silent) setLoading(true)
      setError('')
      try {
        const res = await learnFetch(`/api/learn/courses/${encodeURIComponent(courseId)}`)
        const payload = await res.json().catch(() => ({}))
        if (!res.ok) {
          setErrorKind(res.status === 403 || res.status === 401 ? 'forbidden' : 'other')
          throw new Error(
            res.status === 403
              ? payload?.error || 'Bạn chưa được ghi danh hoặc quyền học khóa này đã bị thu hồi.'
              : payload?.error || 'Không thể mở phòng học bài giảng.',
          )
        }
        const next: LearnCoursePayload = {
          ...payload,
          chapters: payload.chapters || [],
          ungroupedLessons: payload.ungroupedLessons || [],
        }
        setData(next)
        const all: LessonItem[] = [...next.chapters.flatMap((c) => c.lessons || []), ...next.ungroupedLessons]
        setActiveLessonId((prev) => {
          if (prev && all.some((l) => l.id === prev)) return prev
          if (requestedLessonId && all.some((l) => l.id === requestedLessonId)) return requestedLessonId
          const inProg = all.find(
            (l) =>
              l.myProgress?.status !== 'COMPLETED' &&
              (l.myProgress?.status === 'IN_PROGRESS' || Number(l.myProgress?.lastPositionSec || 0) > 0),
          )
          return inProg?.id || all.find((l) => l.myProgress?.status !== 'COMPLETED')?.id || all[0]?.id || ''
        })
      } catch (err: any) {
        if (!silent) {
          if (err instanceof TypeError) setErrorKind('network')
          setError(err?.message || 'Lỗi kết nối máy chủ.')
        }
      } finally {
        setLoading(false)
      }
    },
    [courseId],
  )

  useEffect(() => {
    void loadCourse()
  }, [loadCourse])

  const allLessons = useMemo<LessonItem[]>(() => (data ? [...data.chapters.flatMap((c) => c.lessons || []), ...data.ungroupedLessons] : []), [data])
  const activeIndex = allLessons.findIndex((l) => l.id === activeLessonId)
  const activeLesson = activeIndex >= 0 ? allLessons[activeIndex] : null
  const embed = getVideoEmbed(activeLesson?.videoUrl)
  const canSeek = embed?.type === 'video'

  const goTo = useCallback((id: string) => {
    setActiveLessonId(id)
    setTocDrawer(false)
  }, [])
  const goPrev = useCallback(() => {
    if (activeIndex > 0) goTo(allLessons[activeIndex - 1].id)
  }, [activeIndex, allLessons, goTo])
  const goNext = useCallback(() => {
    if (activeIndex >= 0 && activeIndex < allLessons.length - 1) goTo(allLessons[activeIndex + 1].id)
  }, [activeIndex, allLessons, goTo])

  const getCurrentTime = useCallback(() => playerRef.current?.getCurrentTime() ?? 0, [])
  const seekTo = useCallback((sec: number) => playerRef.current?.seekTo(sec), [])

  // Cập nhật tiến độ cục bộ khi trình phát lưu thành công.
  const handleProgressSaved = useCallback((lessonId: string, progress: Partial<LessonProgress>) => {
    setData((prev) => {
      if (!prev) return prev
      const patch = (l: LessonItem): LessonItem => (l.id === lessonId ? { ...l, myProgress: { ...l.myProgress, ...progress } } : l)
      return {
        ...prev,
        chapters: prev.chapters.map((c) => ({ ...c, lessons: c.lessons.map(patch) })),
        ungroupedLessons: prev.ungroupedLessons.map(patch),
      }
    })
  }, [])

  const handleNoteCount = useCallback((lessonId: string, count: number) => {
    setNoteCounts((p) => (p[lessonId] === count ? p : { ...p, [lessonId]: count }))
  }, [])

  const toggleCompleted = async (lesson: LessonItem, completed: boolean) => {
    setSavingProgress(true)
    setActionError('')
    try {
      const res = await learnFetch(`/api/learn/lessons/${encodeURIComponent(lesson.id)}/progress`, {
        method: 'PUT',
        body: JSON.stringify({ completed, progress: completed ? 100 : 0 }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(payload?.error || 'Không cập nhật được trạng thái hoàn thành.')
      if (payload?.progress) handleProgressSaved(lesson.id, payload.progress)
      await loadCourse(true)
    } catch (err: any) {
      setActionError(err?.message || 'Không cập nhật được trạng thái hoàn thành.')
    } finally {
      setSavingProgress(false)
    }
  }

  // Phím tắt: N, [, ], Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFocusMode(false)
        setTocDrawer(false)
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return
      if (e.key === 'n' || e.key === 'N') {
        if (!activeLesson) return
        e.preventDefault()
        setTab('notes')
        setNotebookFocus((v) => v + 1)
      } else if (e.key === '[') goPrev()
      else if (e.key === ']') goNext()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activeLesson, goPrev, goNext])

  const totalWatched = useMemo(() => {
    if (data?.stats.totalWatchedSeconds != null) return data.stats.totalWatchedSeconds
    return allLessons.reduce((sum, l) => sum + Number(l.myProgress?.watchedSeconds || 0), 0)
  }, [data, allLessons])

  const totalNotes = useMemo(
    () => allLessons.reduce((s, l) => s + (noteCounts[l.id] ?? l.noteCount ?? 0), 0),
    [allLessons, noteCounts],
  )

  const stats = useMemo(() => {
    if (!data) return null
    const completed = allLessons.filter((l) => l.myProgress?.status === 'COMPLETED').length
    const total = allLessons.length || data.stats.totalLessons
    return { completed, total, percent: total ? Math.round((completed / total) * 100) : 0 }
  }, [data, allLessons])

  const renderLessonBtn = (lesson: LessonItem) => {
    const active = lesson.id === activeLessonId
    const done = lesson.myProgress?.status === 'COMPLETED'
    const notes = noteCounts[lesson.id] ?? lesson.noteCount ?? 0
    const resume = !done ? Number(lesson.myProgress?.lastPositionSec || 0) : 0
    const label = /^Bài\s*\d+\s*[:.\-–]|^\d+\s*\./i.test(lesson.title.trim()) ? lesson.title.trim() : `${lesson.orderNo}. ${lesson.title.trim()}`
    return (
      <li key={lesson.id}>
        <button
          type="button"
          aria-current={active ? 'true' : undefined}
          onClick={() => goTo(lesson.id)}
          className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-[background-color,color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A54C2] ${
            active ? 'bg-[#0A54C2] font-semibold text-white' : 'text-[var(--lms-ink)] hover:bg-[var(--lms-surface-subtle)]'
          }`}
        >
          <span
            className={`material-symbols-outlined mt-px shrink-0 text-[18px] ${
              active ? 'text-white' : done ? 'text-[#0E7A5F] dark:text-emerald-300' : 'text-[var(--lms-ink-muted)]'
            }`}
            style={done ? { fontVariationSettings: "'FILL' 1" } : undefined}
          >
            {done ? 'check_circle' : active ? 'pause_circle' : 'play_circle'}
          </span>
          <span className="min-w-0 flex-1 break-words">
            {label}
            {resume > 0 && <span className={`mt-0.5 block text-[11px] font-semibold tabular-nums ${active ? 'text-white/85' : 'text-[#0A54C2] dark:text-sky-300'}`}>Tiếp tục từ {formatPosition(resume)}</span>}
          </span>
          <span className="flex shrink-0 flex-col items-end gap-0.5 text-[11px] tabular-nums">
            {lesson.durationMinutes ? <span className={active ? 'text-white/85' : 'text-[var(--lms-ink-muted)]'}>{lesson.durationMinutes} phút</span> : null}
            {notes > 0 && (
              <span className={`inline-flex items-center gap-0.5 ${active ? 'text-white/85' : 'text-[var(--lms-ink-muted)]'}`}>
                <span className="material-symbols-outlined text-[12px]">edit_note</span>
                {notes}
              </span>
            )}
          </span>
        </button>
      </li>
    )
  }

  const showAside = tocDesktop && !focusMode
  const instructorName = data?.course.instructor || 'Giảng viên'
  const instructorInitial = (instructorName.trim().charAt(0) || 'G').toUpperCase()
  const doneNow = activeLesson?.myProgress?.status === 'COMPLETED'

  const headerBtn =
    'inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[var(--lms-border-strong)] bg-[var(--lms-surface)] px-3 text-xs font-semibold text-[var(--lms-ink)] transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[var(--lms-surface-subtle)] active:scale-[0.97] disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A54C2]'

  return (
    <div className="min-w-0 max-w-full space-y-4">
      {/* Thanh tiêu đề bài học */}
      <header className="min-w-0 rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-4">
        <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-1">
            <nav aria-label="Đường dẫn" className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-[var(--lms-ink-muted)]">
              <Link href={ROUTES.my_courses} className="font-semibold text-[#0A54C2] hover:underline dark:text-sky-300">
                Khóa học của tôi
              </Link>
              <span aria-hidden>/</span>
              <span className="min-w-0 break-words">{data?.course.title || 'Phòng học bài giảng'}</span>
              {data?.course.deliveryMode && (
                <span className="rounded-md bg-[#0A54C2]/10 px-2 py-0.5 text-[11px] font-semibold text-[#0A54C2] dark:text-sky-300">{deliveryModeLabel(data.course.deliveryMode)}</span>
              )}
            </nav>
            <h1 className="break-words text-lg font-bold text-[var(--lms-ink)] sm:text-xl">
              {activeLesson ? formatPrefixedTitle('Bài', activeLesson.orderNo, activeLesson.title) : 'Phòng học bài giảng'}
            </h1>
          </div>

          {activeLesson && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={headerBtn} onClick={goPrev} disabled={activeIndex <= 0} title="Bài trước ( [ )">
                <span className="material-symbols-outlined text-[16px]">chevron_left</span>
                Bài trước
              </button>
              <button type="button" className={headerBtn} onClick={goNext} disabled={activeIndex >= allLessons.length - 1} title="Bài tiếp ( ] )">
                Bài tiếp
                <span className="material-symbols-outlined text-[16px]">chevron_right</span>
              </button>
              <button
                type="button"
                className={`${headerBtn} ${focusMode ? '!border-[#0A54C2] !text-[#0A54C2] dark:!text-sky-300' : ''}`}
                aria-pressed={focusMode}
                onClick={() => setFocusMode((v) => !v)}
                title="Chế độ tập trung (Esc để thoát)"
              >
                <span className="material-symbols-outlined text-[16px]">{focusMode ? 'close_fullscreen' : 'center_focus_strong'}</span>
                {focusMode ? 'Thoát tập trung' : 'Chế độ tập trung'}
              </button>
              <button
                type="button"
                className={`${headerBtn} ${focusMode ? '' : 'xl:hidden'}`}
                onClick={() => (focusMode ? setFocusMode(false) : setTocDrawer(true))}
              >
                <span className="material-symbols-outlined text-[16px]">list</span>
                Mục lục
              </button>
              <button
                type="button"
                className={`${headerBtn} hidden ${focusMode ? '' : 'xl:inline-flex'}`}
                aria-pressed={tocDesktop}
                onClick={() => {
                  setFocusMode(false)
                  setTocDesktop((v) => (focusMode ? true : !v))
                }}
              >
                <span className="material-symbols-outlined text-[16px]">{tocDesktop && !focusMode ? 'right_panel_close' : 'right_panel_open'}</span>
                {tocDesktop && !focusMode ? 'Thu gọn mục lục' : 'Mở mục lục'}
              </button>
              <button
                type="button"
                disabled={savingProgress}
                onClick={() => void toggleCompleted(activeLesson, !doneNow)}
                className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold transition-colors disabled:opacity-50 ${
                  doneNow ? 'border border-[#0E7A5F]/40 bg-[#0E7A5F]/10 text-[#0E7A5F] dark:text-emerald-300' : 'btn-primary'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">{doneNow ? 'check_circle' : 'task_alt'}</span>
                {doneNow ? 'Đã hoàn thành' : 'Đánh dấu hoàn thành'}
              </button>
            </div>
          )}
        </div>
        {actionError && (
          <p role="alert" className="mt-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
            {actionError}
          </p>
        )}
      </header>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]" aria-busy="true">
          <div className="space-y-3">
            <div className="aspect-video animate-pulse rounded-2xl bg-[var(--lms-surface-subtle)]" />
            <div className="h-40 animate-pulse rounded-2xl bg-[var(--lms-surface-subtle)]" />
          </div>
          <div className="hidden h-96 animate-pulse rounded-2xl bg-[var(--lms-surface-subtle)] xl:block" />
        </div>
      ) : error ? (
        <div role="alert" className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center dark:border-rose-500/30 dark:bg-rose-950/30">
          <span className="material-symbols-outlined text-3xl text-rose-700 dark:text-rose-300">{errorKind === 'forbidden' ? 'lock' : errorKind === 'network' ? 'wifi_off' : 'error'}</span>
          <p className="break-words text-sm font-bold text-rose-800 dark:text-rose-200">{error}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {errorKind !== 'forbidden' && (
              <button type="button" onClick={() => void loadCourse()} className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold">
                Thử lại
              </button>
            )}
            <Link href={ROUTES.my_courses} className="rounded-xl border border-rose-300 px-4 py-2 text-xs font-semibold text-rose-800 dark:border-rose-400/40 dark:text-rose-200">
              Quay lại Khóa học của tôi
            </Link>
          </div>
        </div>
      ) : allLessons.length === 0 ? (
        <div className="space-y-2 rounded-2xl border border-dashed border-[var(--lms-border-strong)] bg-[var(--lms-surface)] p-10 text-center">
          <span className="material-symbols-outlined text-4xl text-[var(--lms-ink-muted)]">play_lesson</span>
          <p className="text-sm font-bold text-[var(--lms-ink)]">Khóa học chưa có bài giảng video nào được xuất bản</p>
          <p className="text-xs text-[var(--lms-ink-muted)]">Bạn có thể xem lịch buổi học trực tuyến ở mục Lịch học của tôi hoặc video ghi hình ở mục Video buổi học.</p>
        </div>
      ) : (
        <div className={`grid min-w-0 grid-cols-1 items-start gap-4 ${showAside ? 'xl:grid-cols-[minmax(0,1fr)_340px]' : ''}`}>
          {/* Cột chính */}
          <div className="min-w-0 space-y-4">
            {activeLesson && (
              <>
                <SmartVideoPlayer
                  key={activeLesson.id}
                  ref={playerRef}
                  lessonId={activeLesson.id}
                  title={activeLesson.title}
                  videoUrl={activeLesson.videoUrl}
                  initialPositionSec={activeLesson.myProgress?.status === 'COMPLETED' ? 0 : Number(activeLesson.myProgress?.lastPositionSec || 0)}
                  initialPlaybackRate={Number(activeLesson.myProgress?.playbackRate || 1)}
                  chapters={activeLesson.chapters || []}
                  subtitles={activeLesson.subtitles || []}
                  onProgressSaved={handleProgressSaved}
                />
                <LessonContextTabs
                  courseId={courseId}
                  lesson={activeLesson}
                  courseAssignments={data?.courseAssignments || []}
                  completionRule={data?.completionRule}
                  activeTab={tab}
                  onTabChange={setTab}
                  noteCount={noteCounts[activeLesson.id] ?? activeLesson.noteCount ?? 0}
                  canSeek={!!canSeek}
                  getCurrentTime={getCurrentTime}
                  onSeekTo={seekTo}
                  notebookFocusSignal={notebookFocus}
                  onNoteCountChange={handleNoteCount}
                />
              </>
            )}
          </div>

          {/* Mục lục bài học */}
          {(showAside || tocDrawer || focusMode) && (
            <>
              {tocDrawer && <div className="fixed inset-0 z-40 bg-black/50 xl:hidden" onClick={() => setTocDrawer(false)} aria-hidden />}
              <aside
                aria-label="Mục lục bài học"
                className={`min-w-0 space-y-4 border border-[var(--lms-border)] bg-[var(--lms-surface)] p-4 ${
                  tocDrawer ? 'fixed inset-y-0 right-0 z-50 w-[min(92vw,380px)] overflow-y-auto shadow-2xl' : 'hidden'
                } ${showAside ? 'xl:static xl:z-auto xl:block xl:w-auto xl:overflow-visible xl:rounded-2xl xl:shadow-none' : 'xl:hidden'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[var(--lms-ink)]">Mục lục bài học</h2>
                  <button type="button" onClick={() => setTocDrawer(false)} aria-label="Đóng mục lục" className="rounded-lg p-1 text-[var(--lms-ink-muted)] hover:bg-[var(--lms-surface-subtle)] xl:hidden">
                    <span className="material-symbols-outlined text-[20px]">close</span>
                  </button>
                </div>

                {stats && (
                  <div className="space-y-2 rounded-xl bg-[var(--lms-surface-subtle)] p-3">
                    <div className="flex items-center justify-between text-xs font-semibold text-[var(--lms-ink)]">
                      <span>Tiến độ khóa học</span>
                      <span className="tabular-nums text-[#0A54C2] dark:text-sky-300">
                        {stats.completed}/{stats.total} · {stats.percent}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--lms-border)]">
                      <div
                        className="h-full rounded-full bg-[#0E7A5F] transition-[width] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)]"
                        role="progressbar"
                        aria-label="Tiến độ khóa học"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={stats.percent}
                        style={{ width: `${stats.percent}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[var(--lms-ink-muted)]">
                      Đã xem thực tế: <span className="font-semibold tabular-nums text-[var(--lms-ink)]">{formatDuration(totalWatched)}</span>
                      {totalNotes > 0 && (
                        <>
                          {' '}· <span className="font-semibold tabular-nums text-[var(--lms-ink)]">{totalNotes}</span> ghi chú
                        </>
                      )}
                    </p>
                  </div>
                )}

                <div className="space-y-3">
                  {data?.chapters.map((chapter) => {
                    const doneCount = chapter.lessons.filter((l) => l.myProgress?.status === 'COMPLETED').length
                    const total = chapter.lessons.length
                    const isOpen = !collapsed[chapter.id]
                    return (
                      <div key={chapter.id} className="space-y-1">
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => setCollapsed((p) => ({ ...p, [chapter.id]: isOpen }))}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-1.5 py-1.5 text-left text-xs font-bold text-[var(--lms-ink)] transition-colors hover:bg-[var(--lms-surface-subtle)]"
                        >
                          <span className="min-w-0 break-words">{formatPrefixedTitle('Chương', chapter.orderNo, chapter.title)}</span>
                          <span className="flex shrink-0 items-center gap-1 tabular-nums text-[var(--lms-ink-muted)]">
                            {doneCount}/{total}
                            <span className="material-symbols-outlined text-[18px]">{isOpen ? 'expand_less' : 'expand_more'}</span>
                          </span>
                        </button>
                        {isOpen && <ul className="space-y-0.5">{chapter.lessons.map(renderLessonBtn)}</ul>}
                      </div>
                    )
                  })}
                  {data && data.ungroupedLessons.length > 0 && (
                    <div className="space-y-1">
                      <div className="px-1.5 py-1.5 text-xs font-bold text-[var(--lms-ink)]">Bài học khác</div>
                      <ul className="space-y-0.5">{data.ungroupedLessons.map(renderLessonBtn)}</ul>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 border-t border-[var(--lms-border)] pt-3">
                  <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0A54C2] text-sm font-bold text-white">
                    {instructorInitial}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[var(--lms-ink)]">{instructorName}</p>
                    <p className="text-xs text-[var(--lms-ink-muted)]">Giảng viên phụ trách</p>
                  </div>
                </div>
              </aside>
            </>
          )}
        </div>
      )}
    </div>
  )
}
