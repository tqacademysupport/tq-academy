export interface LessonDoc {
  id: string
  title: string
  fileUrl: string
  fileType: string
  category: string
}

export interface LessonVideoChapter {
  id: string
  timeSec: number
  title: string
  description?: string | null
}

export interface LessonSubtitle {
  lang: string
  label: string
  src: string
  isDefault?: boolean
}

export type WatchedInterval = [number, number]

export interface LessonProgress {
  status: string
  progress: number
  lastPositionSec: number
  watchedSeconds?: number
  watchedRanges?: WatchedInterval[]
  playbackRate?: number
  sessionRevision?: number
  lastHeartbeatAt?: string | null
  completedAt: string | null
}

export interface PublishedLessonBlock {
  id: string
  type: string
  order: number
  data: Record<string, any>
}

export interface LessonItem {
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
  chapters?: LessonVideoChapter[]
  subtitles?: LessonSubtitle[]
  noteCount?: number
  bookmarkCount?: number
  publishedVersion?: number | null
  publishedBlocks?: PublishedLessonBlock[] | null
  quickCheckState?: Record<string, any> | any[] | null
  myProgress: LessonProgress
}

export interface CourseAssignmentItem {
  id: string
  title: string
  description?: string | null
  dueAt?: string | null
  maxScore?: number | null
  scheduleCode?: string | null
  scheduleName?: string | null
  status?: string | null
  mySubmission?: {
    id: string
    status: string
    score: number | null
    maxScore: number | null
    submittedAt: string | null
  } | null
}

export interface CompletionRule {
  minLessonPercent?: number | null
  minAttendancePercent?: number | null
  minAverageScore?: number | null
  requiredExamIds?: string[]
}

export function formatPosition(sec: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

export function formatPrefixedTitle(prefix: 'Bài' | 'Chương', orderNo: number, title: string): string {
  const clean = (title || '').trim()
  if (!clean) return `${prefix} ${orderNo}`
  if (new RegExp(`^${prefix}\\s*\\d+\\s*[:.\\-–]`, 'i').test(clean)) return clean
  return `${prefix} ${orderNo}: ${clean}`
}

export function formatLessonContent(raw: string): string {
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

export function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('tq_token') : null
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra
}

/** fetch luôn kèm cookie (SSO cookie-only) + Bearer dự phòng nếu có tq_token. */
export function learnFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = authHeaders({
    ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    ...((init.headers as Record<string, string>) || {}),
  })
  return fetch(input, { cache: 'no-store', ...init, headers, credentials: 'include' })
}

export type VideoEmbed = { type: 'iframe' | 'video' | 'link'; src: string }

export function getVideoEmbed(url?: string | null): VideoEmbed | null {
  if (!url) return null
  const yt = url.match(/^.*(youtu\.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/)
  if (yt && yt[2] && yt[2].length === 11) {
    return { type: 'iframe', src: `https://www.youtube.com/embed/${yt[2]}?rel=0` }
  }
  const drive = url.match(/drive\.google\.com\/file\/d\/([^/]+)/)
  if (drive && drive[1]) {
    return { type: 'iframe', src: `https://drive.google.com/file/d/${drive[1]}/preview` }
  }
  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(url)) return { type: 'video', src: url }
  return { type: 'link', src: url }
}

/** Gộp các đoạn xem chồng nhau, làm tròn 0.1s. */
export function mergeIntervals(list: WatchedInterval[]): WatchedInterval[] {
  const clean = list
    .filter((i) => Array.isArray(i) && Number.isFinite(i[0]) && Number.isFinite(i[1]) && i[1] > i[0])
    .map((i) => [Math.max(0, Math.round(i[0] * 10) / 10), Math.round(i[1] * 10) / 10] as WatchedInterval)
    .sort((a, b) => a[0] - b[0])
  const out: WatchedInterval[] = []
  for (const cur of clean) {
    const last = out[out.length - 1]
    if (last && cur[0] <= last[1] + 0.5) last[1] = Math.max(last[1], cur[1])
    else out.push([cur[0], cur[1]])
  }
  return out
}
