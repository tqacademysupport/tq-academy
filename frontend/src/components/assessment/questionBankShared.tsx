'use client'

import type { ReactNode } from 'react'

export type QuestionType = 'SINGLE_CHOICE' | 'MULTI_CHOICE' | 'TRUE_FALSE' | 'SHORT_ANSWER' | 'ESSAY' | 'PRACTICAL'
export type BloomLevel = 'REMEMBER' | 'UNDERSTAND' | 'APPLY' | 'ANALYZE' | 'EVALUATE' | 'CREATE'
export type WorkflowStatus = 'DRAFT' | 'IN_REVIEW' | 'APPROVED' | 'PUBLISHED' | 'ARCHIVED'

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  SINGLE_CHOICE: 'Một đáp án',
  MULTI_CHOICE: 'Nhiều đáp án',
  TRUE_FALSE: 'Đúng / Sai',
  SHORT_ANSWER: 'Điền khuyết',
  ESSAY: 'Tự luận',
  PRACTICAL: 'Thực hành',
}
export const DIFFICULTY_LABEL: Record<string, string> = { EASY: 'Dễ', MEDIUM: 'Trung bình', HARD: 'Khó' }
export const BLOOM_LABEL: Record<BloomLevel, string> = {
  REMEMBER: 'Nhớ',
  UNDERSTAND: 'Hiểu',
  APPLY: 'Vận dụng',
  ANALYZE: 'Phân tích',
  EVALUATE: 'Đánh giá',
  CREATE: 'Sáng tạo',
}
export const BLOOM_ORDER = Object.keys(BLOOM_LABEL) as BloomLevel[]
export const STATUS_LABEL: Record<WorkflowStatus, string> = {
  DRAFT: 'Nháp',
  IN_REVIEW: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  PUBLISHED: 'Đã công bố',
  ARCHIVED: 'Lưu trữ',
}
export const STATUS_ORDER = Object.keys(STATUS_LABEL) as WorkflowStatus[]
export const SORT_LABEL: Record<string, string> = {
  newest: 'Mới nhất',
  oldest: 'Cũ nhất',
  usage: 'Dùng nhiều nhất',
  accuracy_asc: 'Tỷ lệ đúng thấp → cao',
  accuracy_desc: 'Tỷ lệ đúng cao → thấp',
}

export const STATUS_BADGE: Record<string, string> = {
  DRAFT: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200',
  IN_REVIEW: 'bg-amber-50 text-[#B45309] dark:bg-amber-500/15 dark:text-amber-300',
  APPROVED: 'bg-[#EAF2FF] text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]',
  PUBLISHED: 'bg-emerald-50 text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-emerald-300',
  ARCHIVED: 'bg-rose-50 text-[#BE123C] dark:bg-rose-500/15 dark:text-rose-300',
}
export const BLOOM_BADGE: Record<string, string> = {
  REMEMBER: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200',
  UNDERSTAND: 'bg-sky-50 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300',
  APPLY: 'bg-[#EAF2FF] text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]',
  ANALYZE: 'bg-teal-50 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300',
  EVALUATE: 'bg-amber-50 text-[#B45309] dark:bg-amber-500/15 dark:text-amber-300',
  CREATE: 'bg-emerald-50 text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-emerald-300',
}

export interface BankOption { content: string; isCorrect: boolean }
export interface OptionStat { key: string; label: string; count: number; percent: number; isCorrect?: boolean }
export interface QuestionStats {
  usageCount: number
  attemptCount: number
  correctCount: number
  wrongCount: number
  correctPercent: number | null
  optionDistribution: OptionStat[]
}
export interface BankQuestion {
  id: string
  courseId: string
  chapterId?: string | null
  chapter?: { id?: string; title?: string; name?: string } | string | null
  categoryId?: string | null
  category?: { id: string; name: string } | null
  topic?: string | null
  learningObjective?: string | null
  bloomLevel?: BloomLevel | string | null
  questionType: QuestionType
  difficulty: string
  prompt: string
  points: number
  defaultPoints?: number | null
  options?: BankOption[]
  answerKey?: string | null
  rubricGuide?: string | null
  explanation?: string | null
  status: string
  tagsList?: string[]
  tags?: string | string[] | null
  version?: number | null
  authorName?: string | null
  reviewedAt?: string | null
  reviewNote?: string | null
  stats?: any
}
export interface Category { id: string; name: string; courseId?: string | null; questionCount?: number }
export interface CourseLite { id: string; title: string }
export interface ChapterLite { id: string; title: string; courseId?: string | null }

export const num = (v: unknown, fallback = 0) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

/** Đọc số đếm từ map `{KEY: n}` hoặc mảng `[{key|value|status|bloomLevel, count}]`. */
export function countOf(src: any, key: string): number {
  if (!src) return 0
  if (Array.isArray(src)) {
    const hit = src.find((x) => [x?.key, x?.value, x?.status, x?.bloomLevel, x?.level].includes(key))
    return num(hit?.count ?? hit?.total ?? hit?._count)
  }
  if (typeof src === 'object') return num(src[key])
  return 0
}

export function chapterName(q: BankQuestion): string {
  if (!q.chapter) return ''
  if (typeof q.chapter === 'string') return q.chapter
  return q.chapter.title || q.chapter.name || ''
}

export function questionTags(q: BankQuestion): string[] {
  if (Array.isArray(q.tagsList)) return q.tagsList
  if (Array.isArray(q.tags)) return q.tags
  if (typeof q.tags === 'string') return q.tags.split(',').map((t) => t.trim()).filter(Boolean)
  return []
}

/** Chuẩn hoá `stats` từ backend, không bịa số: thiếu dữ liệu → 0 / null. */
export function normalizeStats(raw: any): QuestionStats {
  const s = raw || {}
  const attemptCount = num(s.attemptCount ?? s.attempts ?? s.totalAnswers)
  const usageCount = num(s.usageCount ?? s.examCount ?? s.usage)
  let correctCount = num(s.correctCount ?? s.correct, NaN)
  let wrongCount = num(s.wrongCount ?? s.incorrectCount ?? s.wrong, NaN)
  if (!Number.isFinite(correctCount)) {
    const rate = s.correctRate ?? s.accuracy ?? s.correctPercent
    if (rate !== undefined && rate !== null && attemptCount > 0) {
      const frac = num(rate) > 1 ? num(rate) / 100 : num(rate)
      correctCount = Math.round(frac * attemptCount)
    } else correctCount = 0
  }
  if (!Number.isFinite(wrongCount)) wrongCount = Math.max(0, attemptCount - correctCount)
  const correctPercent = attemptCount > 0 ? Math.round((correctCount / attemptCount) * 1000) / 10 : null

  const dist = s.optionDistribution ?? s.optionStats ?? []
  let optionDistribution: OptionStat[] = []
  if (Array.isArray(dist)) {
    const total = dist.reduce((a: number, d: any) => a + num(d?.count ?? d?.selected), 0)
    optionDistribution = dist.map((d: any, i: number) => {
      const count = num(d?.count ?? d?.selected)
      const key = String(d?.key ?? d?.label ?? String.fromCharCode(65 + i))
      const pct = d?.percent !== undefined ? num(d.percent) : d?.rate !== undefined ? num(d.rate) * (num(d.rate) <= 1 ? 100 : 1) : total ? (count / total) * 100 : 0
      return { key, label: key, count, percent: Math.round(pct * 10) / 10, isCorrect: d?.isCorrect }
    })
  } else if (dist && typeof dist === 'object') {
    const entries = Object.entries(dist as Record<string, any>)
    const total = entries.reduce((a, [, v]) => a + num(typeof v === 'object' ? v?.count : v), 0)
    optionDistribution = entries.map(([k, v]) => {
      const count = num(typeof v === 'object' ? v?.count : v)
      return { key: k, label: k, count, percent: total ? Math.round((count / total) * 1000) / 10 : 0 }
    })
  }
  return { usageCount, attemptCount, correctCount, wrongCount, correctPercent, optionDistribution }
}

/** Phần trăm tương đồng: backend có thể trả 0–1 hoặc 0–100. */
export function similarityPercent(v: unknown): number {
  const n = num(v)
  return Math.round((n <= 1 ? n * 100 : n) * 10) / 10
}

export function Badge({ className = '', children, title }: { className?: string; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={`inline-flex max-w-full items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${className}`}>
      <span className="truncate">{children}</span>
    </span>
  )
}

export const StatusBadge = ({ status }: { status: string }) => (
  <Badge className={STATUS_BADGE[status] || STATUS_BADGE.DRAFT}>{STATUS_LABEL[status as WorkflowStatus] || status}</Badge>
)
export const BloomBadge = ({ level }: { level?: string | null }) =>
  level ? <Badge className={BLOOM_BADGE[level] || BLOOM_BADGE.REMEMBER}>Bloom: {BLOOM_LABEL[level as BloomLevel] || level}</Badge> : null

export const modalShell = 'fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 sm:p-4'
export const modalCard = 'relative z-10 w-full max-h-[92vh] overflow-y-auto overflow-x-hidden rounded-2xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#111822] p-4 sm:p-5 shadow-2xl'
export const lblCls = 'block text-xs font-semibold text-[#1B2124] dark:text-slate-200'
export const noticeOk = 'rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs font-semibold text-[#0E7A5F] dark:text-emerald-200'
export const noticeErr = 'rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-semibold text-[#BE123C] dark:text-rose-200'
export const noticeWarn = 'rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200'
export const btnDanger = 'rounded-xl border border-rose-300 dark:border-rose-500/40 px-4 py-2 text-xs font-semibold text-[#BE123C] dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors disabled:opacity-50'
export const btnSuccess = 'rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2 text-xs font-bold text-[#0E7A5F] dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 transition-colors disabled:opacity-50'
