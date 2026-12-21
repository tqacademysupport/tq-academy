import { learnFetch } from '@/components/learn/learnShared'

export type BlockType =
  | 'HEADING'
  | 'RICH_TEXT'
  | 'IMAGE'
  | 'VIDEO'
  | 'ATTACHMENT'
  | 'TABLE'
  | 'CALLOUT'
  | 'EXAMPLE'
  | 'QUICK_CHECK'
  | 'ASSIGNMENT'

export type QuickCheckKind = 'SINGLE_CHOICE' | 'MULTI_CHOICE' | 'TRUE_FALSE' | 'SHORT_ANSWER'
export type CalloutTone = 'INFO' | 'TIP' | 'WARNING' | 'DANGER'

export interface LessonBlock {
  id: string
  type: BlockType
  order: number
  data: Record<string, any>
}

export interface QuickCheckOption {
  id: string
  label: string
}

export interface QuickCheckStateItem {
  blockId?: string
  attempts?: number
  attemptsUsed?: number
  maxAttempts?: number | null
  isCorrect?: boolean | null
  correct?: boolean | null
  canRetry?: boolean
  explanation?: string | null
  revealedExplanation?: string | null
  selectedOptionIds?: string[]
  textAnswer?: string | null
  correctOptionIds?: string[] | null
  revealedCorrectOptionIds?: string[] | null
  revealedAcceptedAnswers?: string[] | null
  latestAttempt?: {
    attemptNo?: number
    isCorrect?: boolean
    score?: number
    maxScore?: number
    answer?: { selectedOptionIds?: string[]; answerText?: string; textAnswer?: string } | null
    answeredAt?: string
  } | null
}

export type QuickCheckStateMap = Record<string, QuickCheckStateItem> | QuickCheckStateItem[] | null | undefined

export interface BuilderLessonInfo {
  id: string
  courseId?: string
  chapterId?: string | null
  title: string
  summary?: string | null
  content?: string | null
  videoUrl?: string | null
  status?: string
  [key: string]: any
}

export interface BuilderDocumentRef {
  id: string
  title: string
  fileUrl?: string
  fileType?: string
  sizeBytes?: number | null
  mimeType?: string | null
}

export interface BuilderAssignmentRef {
  id: string
  title: string
  dueAt?: string | null
}

export interface BuilderPayload {
  lesson: BuilderLessonInfo
  draftBlocks: LessonBlock[]
  publishedBlocks: LessonBlock[]
  hasUnpublishedChanges: boolean
  versionsCount: number
  courseAssignments: BuilderAssignmentRef[]
  courseDocuments: BuilderDocumentRef[]
}

export interface ValidationError {
  blockId?: string
  message: string
}

export interface BlockMeta {
  label: string
  icon: string
  hint: string
}

export const BLOCK_ORDER: BlockType[] = [
  'HEADING',
  'RICH_TEXT',
  'IMAGE',
  'VIDEO',
  'ATTACHMENT',
  'TABLE',
  'CALLOUT',
  'EXAMPLE',
  'QUICK_CHECK',
  'ASSIGNMENT',
]

export const BLOCK_META: Record<BlockType, BlockMeta> = {
  HEADING: { label: 'Tiêu đề', icon: 'title', hint: 'Tiêu đề mục (H1–H3)' },
  RICH_TEXT: { label: 'Văn bản', icon: 'notes', hint: 'Đoạn văn có định dạng' },
  IMAGE: { label: 'Hình ảnh', icon: 'image', hint: 'Ảnh minh họa kèm chú thích' },
  VIDEO: { label: 'Video', icon: 'play_circle', hint: 'Video bài giảng' },
  ATTACHMENT: { label: 'Tệp đính kèm', icon: 'attach_file', hint: 'Tài liệu tải về' },
  TABLE: { label: 'Bảng', icon: 'table_chart', hint: 'Bảng dữ liệu' },
  CALLOUT: { label: 'Ghi chú nổi bật', icon: 'campaign', hint: 'Lưu ý, mẹo, cảnh báo' },
  EXAMPLE: { label: 'Ví dụ', icon: 'code_blocks', hint: 'Tình huống, mã hoặc các bước' },
  QUICK_CHECK: { label: 'Kiểm tra nhanh', icon: 'quiz', hint: 'Câu hỏi tương tác trong bài' },
  ASSIGNMENT: { label: 'Bài tập', icon: 'assignment', hint: 'Liên kết bài tập thực hành' },
}

export const CALLOUT_TONES: Array<{ id: CalloutTone; label: string; icon: string }> = [
  { id: 'INFO', label: 'Thông tin', icon: 'info' },
  { id: 'TIP', label: 'Mẹo hay', icon: 'lightbulb' },
  { id: 'WARNING', label: 'Lưu ý', icon: 'warning' },
  { id: 'DANGER', label: 'Cảnh báo', icon: 'error' },
]

export const QUICK_CHECK_KINDS: Array<{ id: QuickCheckKind; label: string }> = [
  { id: 'SINGLE_CHOICE', label: 'Một đáp án đúng' },
  { id: 'MULTI_CHOICE', label: 'Nhiều đáp án đúng' },
  { id: 'TRUE_FALSE', label: 'Đúng / Sai' },
  { id: 'SHORT_ANSWER', label: 'Trả lời ngắn' },
]

export function uid(prefix = 'b'): string {
  const rnd =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14)
  return `${prefix}_${rnd}`
}

export function trueFalseOptions(): QuickCheckOption[] {
  return [
    { id: 'true', label: 'Đúng' },
    { id: 'false', label: 'Sai' },
  ]
}

export function defaultBlockData(type: BlockType): Record<string, any> {
  switch (type) {
    case 'HEADING':
      return { level: 2, text: 'Tiêu đề mới', subtitle: '' }
    case 'RICH_TEXT':
      return { html: '<p>Nhập nội dung bài giảng tại đây…</p>' }
    case 'IMAGE':
      return { url: '', alt: '', caption: '', width: 'wide' }
    case 'VIDEO':
      return { url: '', title: '', caption: '' }
    case 'ATTACHMENT':
      return { title: 'Tài liệu đính kèm', url: '', fileType: '' }
    case 'TABLE':
      return { caption: '', headers: ['Cột 1', 'Cột 2'], rows: [['', ''], ['', '']] }
    case 'CALLOUT':
      return { tone: 'INFO', title: 'Lưu ý', text: '' }
    case 'EXAMPLE':
      return { title: 'Ví dụ minh họa', scenario: '', codeOrSteps: '', language: '', takeaway: '' }
    case 'QUICK_CHECK': {
      const a = uid('o')
      const b = uid('o')
      return {
        question: '',
        kind: 'SINGLE_CHOICE',
        options: [
          { id: a, label: '' },
          { id: b, label: '' },
        ],
        correctOptionIds: [a],
        explanation: '',
        points: 1,
        maxAttempts: 3,
      }
    }
    case 'ASSIGNMENT':
      return { title: 'Bài tập thực hành', instructions: '', dueHint: '', submissionNote: '' }
  }
}

export function createBlock(type: BlockType, order = 0): LessonBlock {
  return { id: uid('blk'), type, order, data: defaultBlockData(type) }
}

export function cloneBlock(block: LessonBlock): LessonBlock {
  const data = JSON.parse(JSON.stringify(block.data || {}))
  return { ...block, id: uid('blk'), data }
}

export function reorder(blocks: LessonBlock[]): LessonBlock[] {
  return blocks.map((b, i) => ({ ...b, order: i + 1 }))
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list
  const next = list.slice()
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

export function normalizeBlocks(raw: unknown): LessonBlock[] {
  if (!Array.isArray(raw)) return []
  return reorder(
    (raw as any[])
      .filter((b) => b && typeof b === 'object' && typeof b.type === 'string')
      .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
      .map((b) => ({
        id: typeof b.id === 'string' && b.id ? b.id : uid('blk'),
        type: b.type as BlockType,
        order: Number(b.order) || 0,
        data: b.data && typeof b.data === 'object' ? b.data : {},
      })),
  )
}

/** Tóm tắt ngắn của khối để hiện trong cây cấu trúc. */
export function blockSummary(block: LessonBlock): string {
  const d = block.data || {}
  const strip = (s: unknown) => String(s ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  switch (block.type) {
    case 'HEADING':
      return strip(d.text) || 'Chưa có tiêu đề'
    case 'RICH_TEXT':
      return strip(d.html) || 'Chưa có nội dung'
    case 'IMAGE':
      return strip(d.caption || d.alt) || (d.url ? 'Hình ảnh' : 'Chưa chọn ảnh')
    case 'VIDEO':
      return strip(d.title) || (d.url ? 'Video' : 'Chưa gắn video')
    case 'ATTACHMENT':
      return strip(d.title) || 'Tệp đính kèm'
    case 'TABLE':
      return strip(d.caption) || `Bảng ${(d.rows || []).length} hàng × ${(d.headers || []).length} cột`
    case 'CALLOUT':
      return strip(d.title || d.text) || 'Ghi chú'
    case 'EXAMPLE':
      return strip(d.title) || 'Ví dụ'
    case 'QUICK_CHECK':
      return strip(d.question) || 'Câu hỏi chưa có nội dung'
    case 'ASSIGNMENT':
      return strip(d.title) || 'Bài tập'
  }
}

/* ------------------------------------------------------------------ */
/* Bộ lọc HTML an toàn phía client (phòng thủ nhiều lớp, không eval)   */
/* ------------------------------------------------------------------ */

const ALLOWED_TAGS = new Set([
  'P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'A', 'H2', 'H3', 'H4', 'CODE', 'PRE', 'SPAN', 'DIV', 'HR',
])
const DROP_WITH_CONTENT = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'SVG', 'MATH', 'TEMPLATE', 'NOSCRIPT'])

export function isSafeUrl(url: string, allowRelative = true): boolean {
  const v = (url || '').trim().replace(/[\u0000-\u001f\u007f\s]+/g, '')
  if (!v) return false
  if (/^(https?:|mailto:|tel:)/i.test(v)) return true
  if (allowRelative && (v.startsWith('/') || v.startsWith('#')) && !v.startsWith('//')) return true
  return false
}

export function isSafeMediaUrl(url: string): boolean {
  const v = (url || '').trim()
  if (!v) return false
  return /^https?:\/\//i.test(v) || (v.startsWith('/') && !v.startsWith('//'))
}

function fallbackStrip(html: string): string {
  return html
    .replace(/<\s*(script|style|iframe|object|embed|svg|math)[\s\S]*?<\/\s*\1\s*>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export function sanitizeHtml(input: unknown): string {
  const html = typeof input === 'string' ? input : ''
  if (!html) return ''
  if (typeof DOMParser === 'undefined') return fallbackStrip(html)
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')

  const clean = (node: Node, parent: Node) => {
    node.childNodes.forEach((child) => {
      if (child.nodeType === 3) {
        parent.appendChild(doc.createTextNode(child.textContent || ''))
        return
      }
      if (child.nodeType !== 1) return
      const el = child as Element
      const tag = el.tagName.toUpperCase()
      if (DROP_WITH_CONTENT.has(tag)) return
      if (!ALLOWED_TAGS.has(tag)) {
        clean(el, parent) // giữ chữ, bỏ thẻ
        return
      }
      const out = doc.createElement(tag.toLowerCase())
      if (tag === 'A') {
        const href = el.getAttribute('href') || ''
        if (isSafeUrl(href)) {
          out.setAttribute('href', href.trim())
          out.setAttribute('rel', 'noopener noreferrer nofollow')
          if (!href.trim().startsWith('#')) out.setAttribute('target', '_blank')
        }
      }
      clean(el, out)
      parent.appendChild(out)
    })
  }

  const wrapper = doc.createElement('div')
  clean(doc.body, wrapper)
  return wrapper.innerHTML
}

/* ------------------------------------------------------------------ */
/* API helpers                                                         */
/* ------------------------------------------------------------------ */

export class BuilderApiError extends Error {
  status: number
  validationErrors: ValidationError[]
  constructor(message: string, status: number, validationErrors: ValidationError[] = []) {
    super(message)
    this.status = status
    this.validationErrors = validationErrors
  }
}

export async function builderApi<T = any>(url: string, init: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await learnFetch(url, init)
  } catch {
    throw new BuilderApiError(
      typeof navigator !== 'undefined' && !navigator.onLine ? 'Đang ngoại tuyến, chưa kết nối được máy chủ.' : 'Không kết nối được máy chủ.',
      0,
    )
  }
  const payload = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new BuilderApiError(
      (payload as any)?.error || (payload as any)?.message || `Yêu cầu thất bại (${res.status}).`,
      res.status,
      Array.isArray((payload as any)?.validationErrors) ? (payload as any).validationErrors : [],
    )
  }
  return payload as T
}

export function lessonBuilderHref(lessonId: string): string {
  return `/dashboard/instructor/lesson-builder/${encodeURIComponent(lessonId)}`
}
