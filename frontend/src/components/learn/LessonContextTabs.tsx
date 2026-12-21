'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ROUTES } from '@/lib/constants'
import CourseAiTutorPanel from '@/components/ai/CourseAiTutorPanel'
import LessonNotebookPanel from './LessonNotebookPanel'
import LessonBlocksRenderer from '@/components/lesson-builder/LessonBlocksRenderer'
import type { LessonBlock } from '@/components/lesson-builder/builderTypes'
import {
  formatLessonContent,
  formatPosition,
  learnFetch,
  type CompletionRule,
  type CourseAssignmentItem,
  type LessonItem,
} from './learnShared'

export type LessonTabId = 'content' | 'docs' | 'notes' | 'assignments' | 'qa'

interface Props {
  courseId: string
  lesson: LessonItem
  courseAssignments: CourseAssignmentItem[]
  completionRule?: CompletionRule | null
  activeTab: LessonTabId
  onTabChange: (tab: LessonTabId) => void
  noteCount: number
  canSeek: boolean
  getCurrentTime: () => number
  onSeekTo: (sec: number) => void
  notebookFocusSignal: number
  onNoteCountChange: (lessonId: string, count: number) => void
}

interface DiscussionPost {
  id: string
  content: string
  isInstructorReply?: boolean
  createdAt: string
  author: { id: string; name: string; role: string }
}

interface DiscussionEntry {
  id: string
  title: string
  content: string
  isResolved: boolean
  createdAt: string
  author: { id: string; name: string; role: string }
  posts: DiscussionPost[]
}

const isStaff = (role?: string) => role === 'INSTRUCTOR' || role === 'ADMIN'

function fmtDate(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function docIcon(type: string, url: string): string {
  const t = `${type} ${url}`.toLowerCase()
  if (/pdf/.test(t)) return 'picture_as_pdf'
  if (/(ppt|slide|presentation)/.test(t)) return 'slideshow'
  if (/(xls|sheet|csv)/.test(t)) return 'table_chart'
  if (/(doc|word)/.test(t)) return 'article'
  if (/(zip|rar|7z)/.test(t)) return 'folder_zip'
  if (/(png|jpe?g|gif|webp|image)/.test(t)) return 'image'
  if (/(mp4|webm|video)/.test(t)) return 'movie'
  return 'description'
}

function submissionLabel(a: CourseAssignmentItem): { text: string; tone: 'ok' | 'warn' | 'muted' } {
  const sub = a.mySubmission
  if (sub) {
    const st = (sub.status || '').toUpperCase()
    if (st === 'GRADED' || sub.score != null) {
      return { text: `Đã chấm: ${sub.score ?? '—'}/${sub.maxScore ?? a.maxScore ?? '—'}`, tone: 'ok' }
    }
    return { text: 'Đã nộp, chờ chấm', tone: 'ok' }
  }
  if (a.dueAt && new Date(a.dueAt).getTime() < Date.now()) return { text: 'Quá hạn, chưa nộp', tone: 'warn' }
  return { text: 'Chưa nộp', tone: 'muted' }
}

export default function LessonContextTabs({
  courseId,
  lesson,
  courseAssignments,
  completionRule,
  activeTab,
  onTabChange,
  noteCount,
  canSeek,
  getCurrentTime,
  onSeekTo,
  notebookFocusSignal,
  onNoteCountChange,
}: Props) {
  const docs = lesson.studyDocuments || []
  const chapters = useMemo(() => [...(lesson.chapters || [])].sort((a, b) => a.timeSec - b.timeSec), [lesson.chapters])
  const content = useMemo(() => (lesson.content ? formatLessonContent(lesson.content) : ''), [lesson.content])
  const hasBlocks = Array.isArray(lesson.publishedBlocks) && lesson.publishedBlocks.length > 0
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({})

  const tabs: Array<{ id: LessonTabId; label: string; badge?: number }> = [
    { id: 'content', label: 'Nội dung bài học' },
    { id: 'docs', label: 'Tài liệu', badge: docs.length },
    { id: 'notes', label: 'Ghi chú cá nhân', badge: noteCount },
    { id: 'assignments', label: 'Bài tập thực hành', badge: courseAssignments.length },
    { id: 'qa', label: 'Hỏi đáp giảng viên' },
  ]

  useEffect(() => {
    tabRefs.current[activeTab]?.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' })
  }, [activeTab])

  /* ---------- Hỏi đáp ---------- */
  const [discussions, setDiscussions] = useState<DiscussionEntry[]>([])
  const [qaLoading, setQaLoading] = useState(false)
  const [qaError, setQaError] = useState('')
  const [qaLoadedFor, setQaLoadedFor] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [newContent, setNewContent] = useState('')
  const [asking, setAsking] = useState(false)
  const [askError, setAskError] = useState('')
  const [replyDraft, setReplyDraft] = useState<Record<string, string>>({})
  const [replyBusy, setReplyBusy] = useState<string | null>(null)
  const [replyError, setReplyError] = useState<Record<string, string>>({})

  const loadQa = useCallback(async () => {
    setQaLoading(true)
    setQaError('')
    try {
      const res = await learnFetch(`/api/discussions?courseId=${encodeURIComponent(courseId)}&lessonId=${encodeURIComponent(lesson.id)}`)
      const payload = await res.json().catch(() => [])
      if (!res.ok) throw new Error((payload as any)?.error || 'Không tải được hỏi đáp.')
      setDiscussions(Array.isArray(payload) ? payload : [])
      setQaLoadedFor(lesson.id)
    } catch (err: any) {
      setQaError(navigator.onLine ? err?.message || 'Không tải được hỏi đáp.' : 'Đang ngoại tuyến, chưa tải được hỏi đáp.')
    } finally {
      setQaLoading(false)
    }
  }, [courseId, lesson.id])

  useEffect(() => {
    if (activeTab === 'qa' && qaLoadedFor !== lesson.id) void loadQa()
  }, [activeTab, qaLoadedFor, lesson.id, loadQa])

  const ask = async () => {
    const title = newTitle.trim()
    const text = newContent.trim()
    if (!title || !text) {
      setAskError('Hãy nhập cả tiêu đề và nội dung câu hỏi.')
      return
    }
    setAsking(true)
    setAskError('')
    try {
      const res = await learnFetch('/api/discussions', {
        method: 'POST',
        body: JSON.stringify({ courseId, lessonId: lesson.id, title, content: text }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(payload?.error || 'Không gửi được câu hỏi.')
      setNewTitle('')
      setNewContent('')
      await loadQa()
    } catch (err: any) {
      setAskError(err?.message || 'Không gửi được câu hỏi.')
    } finally {
      setAsking(false)
    }
  }

  const reply = async (id: string) => {
    const text = (replyDraft[id] || '').trim()
    if (!text) return
    setReplyBusy(id)
    setReplyError((p) => ({ ...p, [id]: '' }))
    try {
      const res = await learnFetch(`/api/discussions/${encodeURIComponent(id)}/posts`, {
        method: 'POST',
        body: JSON.stringify({ content: text }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(payload?.error || 'Không gửi được trả lời.')
      setReplyDraft((p) => ({ ...p, [id]: '' }))
      await loadQa()
    } catch (err: any) {
      setReplyError((p) => ({ ...p, [id]: err?.message || 'Không gửi được trả lời.' }))
    } finally {
      setReplyBusy(null)
    }
  }

  const field =
    'w-full rounded-xl border border-[var(--lms-border-strong)] bg-[var(--lms-surface)] px-3 py-2 text-sm text-[var(--lms-ink)] placeholder:text-[var(--lms-ink-muted)] focus:border-[#0A54C2] focus:outline-none focus:ring-2 focus:ring-[#0A54C2]/25'

  const rule = completionRule
  const ruleItems: string[] = []
  if (rule) {
    if (rule.minLessonPercent != null) ruleItems.push(`Hoàn thành tối thiểu ${rule.minLessonPercent}% bài giảng`)
    if (rule.minAttendancePercent != null) ruleItems.push(`Chuyên cần tối thiểu ${rule.minAttendancePercent}%`)
    if (rule.minAverageScore != null) ruleItems.push(`Điểm trung bình tối thiểu ${rule.minAverageScore}`)
    if (rule.requiredExamIds && rule.requiredExamIds.length > 0) ruleItems.push(`Hoàn thành ${rule.requiredExamIds.length} bài thi bắt buộc`)
  }

  return (
    <section className="min-w-0 rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)]" aria-label="Thông tin bài học">
      <div role="tablist" aria-label="Nội dung bổ trợ bài học" className="flex gap-1 overflow-x-auto border-b border-[var(--lms-border)] px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map((t) => {
          const active = t.id === activeTab
          return (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[t.id] = el
              }}
              type="button"
              role="tab"
              id={`lesson-tab-${t.id}`}
              aria-selected={active}
              aria-controls={`lesson-panel-${t.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => onTabChange(t.id)}
              onKeyDown={(e) => {
                const idx = tabs.findIndex((x) => x.id === t.id)
                if (e.key === 'ArrowRight') onTabChange(tabs[(idx + 1) % tabs.length].id)
                if (e.key === 'ArrowLeft') onTabChange(tabs[(idx - 1 + tabs.length) % tabs.length].id)
              }}
              className={`relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0A54C2] ${
                active ? 'text-[#0A54C2] dark:text-sky-300' : 'text-[var(--lms-ink-muted)] hover:text-[var(--lms-ink)]'
              }`}
            >
              {t.label}
              {t.badge != null && t.badge > 0 && (
                <span className="rounded-full bg-[#0A54C2]/10 px-1.5 text-[11px] font-bold tabular-nums text-[#0A54C2] dark:text-sky-300">{t.badge}</span>
              )}
              {active && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-[#0A54C2] dark:bg-sky-300" />}
            </button>
          )
        })}
      </div>

      <div role="tabpanel" id={`lesson-panel-${activeTab}`} aria-labelledby={`lesson-tab-${activeTab}`} className="min-w-0 p-4 sm:p-5">
        {activeTab === 'content' && (
          <div className="space-y-5">
            {lesson.summary && <p className="text-sm font-medium leading-relaxed text-[var(--lms-ink)]">{lesson.summary}</p>}

            {hasBlocks && (
              <LessonBlocksRenderer
                blocks={lesson.publishedBlocks as LessonBlock[]}
                lessonId={lesson.id}
                quickCheckState={lesson.quickCheckState as any}
              />
            )}

            {hasBlocks ? null : content ? (
              <div className="whitespace-pre-wrap break-words text-sm leading-7 text-[var(--lms-ink)]">{content}</div>
            ) : (
              !lesson.summary && <p className="text-sm text-[var(--lms-ink-muted)]">Bài học này chưa có phần mô tả nội dung.</p>
            )}

            {chapters.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--lms-ink-muted)]">Mốc nội dung video</h3>
                <ul className="divide-y divide-[var(--lms-border)] rounded-xl border border-[var(--lms-border)]">
                  {chapters.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        disabled={!canSeek}
                        onClick={() => onSeekTo(c.timeSec)}
                        className="flex w-full items-start gap-3 px-3 py-2 text-left text-sm hover:bg-[var(--lms-surface-subtle)] disabled:cursor-default disabled:hover:bg-transparent"
                      >
                        <span className="mt-0.5 shrink-0 rounded-md bg-[#0A54C2]/10 px-2 py-0.5 text-xs font-bold tabular-nums text-[#0A54C2] dark:text-sky-300">{formatPosition(c.timeSec)}</span>
                        <span className="min-w-0">
                          <span className="block break-words font-semibold text-[var(--lms-ink)]">{c.title}</span>
                          {c.description && <span className="block break-words text-xs text-[var(--lms-ink-muted)]">{c.description}</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {ruleItems.length > 0 && (
              <div className="space-y-2 rounded-xl border border-[#0E7A5F]/30 bg-[#0E7A5F]/5 p-3">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0E7A5F] dark:text-emerald-300">
                  <span className="material-symbols-outlined text-[16px]">workspace_premium</span>
                  Điều kiện hoàn thành khóa
                </h3>
                <ul className="space-y-1 text-sm text-[var(--lms-ink)]">
                  {ruleItems.map((r) => (
                    <li key={r} className="flex items-start gap-2">
                      <span className="material-symbols-outlined mt-0.5 text-[16px] text-[#0E7A5F] dark:text-emerald-300">check_circle</span>
                      <span className="min-w-0 break-words">{r}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <CourseAiTutorPanel courseId={courseId} lessonId={lesson.id} lessonTitle={lesson.title} />
          </div>
        )}

        {activeTab === 'docs' &&
          (docs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--lms-border-strong)] p-6 text-center text-sm text-[var(--lms-ink-muted)]">Bài học này chưa có tài liệu đính kèm.</div>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {docs.map((doc) => (
                <li key={doc.id} className="flex min-w-0 items-center gap-3 rounded-xl border border-[var(--lms-border)] p-3">
                  <span className="material-symbols-outlined shrink-0 text-[28px] text-[#0A54C2] dark:text-sky-300">{docIcon(doc.fileType, doc.fileUrl)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-semibold text-[var(--lms-ink)]">{doc.title}</span>
                    <span className="block truncate text-[11px] uppercase text-[var(--lms-ink-muted)]">{doc.fileType || doc.category}</span>
                  </span>
                  <a href={doc.fileUrl} target="_blank" rel="noopener noreferrer" className="shrink-0 rounded-lg border border-[var(--lms-border-strong)] px-3 py-1.5 text-xs font-semibold text-[#0A54C2] hover:bg-[#0A54C2]/10 dark:text-sky-300">
                    Mở / tải
                  </a>
                </li>
              ))}
            </ul>
          ))}

        {activeTab === 'notes' && (
          <LessonNotebookPanel
            lessonId={lesson.id}
            getCurrentTime={getCurrentTime}
            onSeekTo={onSeekTo}
            canSeek={canSeek}
            focusSignal={notebookFocusSignal}
            onCountChange={onNoteCountChange}
          />
        )}

        {activeTab === 'assignments' &&
          (courseAssignments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--lms-border-strong)] p-6 text-center text-sm text-[var(--lms-ink-muted)]">Khóa học này chưa có bài tập thực hành nào.</div>
          ) : (
            <ul className="space-y-2">
              {courseAssignments.map((a) => {
                const st = submissionLabel(a)
                return (
                  <li key={a.id} className="flex min-w-0 flex-col gap-2 rounded-xl border border-[var(--lms-border)] p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-0.5">
                      <p className="break-words text-sm font-bold text-[var(--lms-ink)]">{a.title}</p>
                      {(a.scheduleName || a.scheduleCode) && <p className="text-[11px] text-[var(--lms-ink-muted)]">Lớp: {a.scheduleName || a.scheduleCode}</p>}
                      <p className="text-xs text-[var(--lms-ink-muted)]">
                        {a.dueAt ? `Hạn nộp: ${fmtDate(a.dueAt)}` : 'Không giới hạn hạn nộp'}
                        {a.maxScore != null ? ` · Tối đa ${a.maxScore} điểm` : ''}
                      </p>
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold ${
                          st.tone === 'ok'
                            ? 'bg-[#0E7A5F]/10 text-[#0E7A5F] dark:text-emerald-300'
                            : st.tone === 'warn'
                              ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200'
                              : 'bg-[var(--lms-surface-subtle)] text-[var(--lms-ink-muted)]'
                        }`}
                      >
                        {st.text}
                      </span>
                    </div>
                    <Link href={`${ROUTES.assignments}?id=${encodeURIComponent(a.id)}`} className="btn-primary shrink-0 rounded-xl px-4 py-2 text-center text-xs font-semibold">
                      {a.mySubmission ? 'Xem bài nộp' : 'Mở bài tập'}
                    </Link>
                  </li>
                )
              })}
            </ul>
          ))}

        {activeTab === 'qa' && (
          <div className="space-y-4">
            <div className="space-y-2 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)] p-3">
              <p className="text-xs font-bold text-[var(--lms-ink)]">Đặt câu hỏi cho giảng viên về bài này</p>
              <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} maxLength={160} placeholder="Tiêu đề câu hỏi" aria-label="Tiêu đề câu hỏi" className={field} />
              <textarea value={newContent} onChange={(e) => setNewContent(e.target.value)} rows={3} placeholder="Mô tả cụ thể điều bạn chưa hiểu…" aria-label="Nội dung câu hỏi" className={`${field} resize-y`} />
              {askError && (
                <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {askError}
                </p>
              )}
              <div className="flex justify-end">
                <button type="button" onClick={() => void ask()} disabled={asking} className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60">
                  {asking ? 'Đang gửi…' : 'Gửi câu hỏi'}
                </button>
              </div>
            </div>

            {qaLoading && discussions.length === 0 ? (
              <div className="space-y-2" aria-busy="true">
                {[0, 1].map((i) => (
                  <div key={i} className="h-20 animate-pulse rounded-xl bg-[var(--lms-surface-subtle)]" />
                ))}
              </div>
            ) : qaError ? (
              <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200">
                <span className="min-w-0 break-words">{qaError}</span>
                <button type="button" onClick={() => void loadQa()} className="rounded-lg border border-rose-300 px-3 py-1 font-bold dark:border-rose-400/40">
                  Thử lại
                </button>
              </div>
            ) : discussions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--lms-border-strong)] p-6 text-center text-sm text-[var(--lms-ink-muted)]">Chưa có câu hỏi nào cho bài học này. Hãy là người đầu tiên đặt câu hỏi.</div>
            ) : (
              <ul className="space-y-3">
                {discussions.map((d) => (
                  <li key={d.id} className="min-w-0 space-y-2 rounded-xl border border-[var(--lms-border)] p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="min-w-0 break-words text-sm font-bold text-[var(--lms-ink)]">{d.title}</p>
                      {isStaff(d.author?.role) && <span className="rounded-md bg-[#0A54C2]/10 px-2 py-0.5 text-[11px] font-bold text-[#0A54C2] dark:text-sky-300">Giảng viên</span>}
                      {d.isResolved && <span className="rounded-md bg-[#0E7A5F]/10 px-2 py-0.5 text-[11px] font-bold text-[#0E7A5F] dark:text-emerald-300">Đã giải quyết</span>}
                    </div>
                    <p className="whitespace-pre-wrap break-words text-sm text-[var(--lms-ink)]">{d.content}</p>
                    <p className="text-[11px] text-[var(--lms-ink-muted)]">
                      {d.author?.name} · {fmtDate(d.createdAt)}
                    </p>

                    {d.posts?.length > 0 && (
                      <ul className="space-y-2 border-l-2 border-[var(--lms-border-strong)] pl-3">
                        {d.posts.map((p) => (
                          <li key={p.id} className="space-y-0.5">
                            <p className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[var(--lms-ink)]">
                              {p.author?.name}
                              {(p.isInstructorReply || isStaff(p.author?.role)) && <span className="rounded-md bg-[#0A54C2]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#0A54C2] dark:text-sky-300">Giảng viên</span>}
                              <span className="font-normal text-[var(--lms-ink-muted)]">{fmtDate(p.createdAt)}</span>
                            </p>
                            <p className="whitespace-pre-wrap break-words text-sm text-[var(--lms-ink)]">{p.content}</p>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        value={replyDraft[d.id] || ''}
                        onChange={(e) => setReplyDraft((prev) => ({ ...prev, [d.id]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void reply(d.id)
                        }}
                        placeholder="Viết trả lời…"
                        aria-label={`Trả lời: ${d.title}`}
                        className={`${field} min-w-0 flex-1`}
                      />
                      <button type="button" disabled={replyBusy === d.id || !(replyDraft[d.id] || '').trim()} onClick={() => void reply(d.id)} className="btn-primary shrink-0 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60">
                        {replyBusy === d.id ? 'Đang gửi…' : 'Trả lời'}
                      </button>
                    </div>
                    {replyError[d.id] && (
                      <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                        {replyError[d.id]}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
