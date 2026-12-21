'use client'

import { useCallback, useEffect, useState } from 'react'
import { useCourses } from '@/hooks/useCourses'
import { useRole } from '@/context/RoleContext'

interface DiscussionReply {
  id: string
  content: string
  isInstructorReply: boolean
  createdAt: string
  author: { id: string; name: string; role: string }
}

interface DiscussionItem {
  id: string
  courseId: string
  title: string
  content: string
  isResolved: boolean
  createdAt: string
  course: { id: string; title: string }
  lesson?: { id: string; title: string; orderNo: number } | null
  author: { id: string; name: string; role: string }
  posts: DiscussionReply[]
}

export default function QuestionsPage() {
  const { user, role } = useRole()
  const { courses, purchasedCourseIds } = useCourses({ status: 'active' })
  const accessibleCourses = role === 'ADMIN'
    ? courses
    : role === 'INSTRUCTOR'
      ? courses.filter((c) => c.instructorId === user?.id || (c.schedules || []).some((s) => s.teacherId === user?.id))
      : courses.filter((c) => purchasedCourseIds.has(c.id))

  const [items, setItems] = useState<DiscussionItem[]>([])
  const [courseFilter, setCourseFilter] = useState('ALL')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [askCourseId, setAskCourseId] = useState('')
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!askCourseId && accessibleCourses.length > 0) setAskCourseId(accessibleCourses[0].id)
  }, [askCourseId, accessibleCourses])

  const loadDiscussions = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const token = localStorage.getItem('tq_token')
      const query = courseFilter !== 'ALL' ? `?courseId=${encodeURIComponent(courseFilter)}` : ''
      const res = await fetch('/api/discussions' + query, { credentials: 'include',
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        cache: 'no-store',
      })
      const data = await res.json().catch(() => [])
      if (!res.ok) throw new Error(data?.error || 'Không tải được mục hỏi đáp.')
      setItems(Array.isArray(data) ? data : [])
    } catch (err: any) {
      setError(err?.message || 'Lỗi tải hỏi đáp.')
    } finally {
      setLoading(false)
    }
  }, [courseFilter])

  useEffect(() => {
    void loadDiscussions()
  }, [loadDiscussions])

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!askCourseId || !title.trim() || !content.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch('/api/discussions', { credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ courseId: askCourseId, title: title.trim(), content: content.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Không gửi được câu hỏi.')
      setTitle('')
      setContent('')
      await loadDiscussions()
    } catch (err: any) {
      setError(err?.message || 'Không gửi được câu hỏi.')
    } finally {
      setBusy(false)
    }
  }

  const handleReply = async (discussionId: string) => {
    const text = (replyDrafts[discussionId] || '').trim()
    if (!text || busy) return
    setBusy(true)
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/discussions/${encodeURIComponent(discussionId)}/posts`, { credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ content: text }),
      })
      if (res.ok) {
        setReplyDrafts((prev) => ({ ...prev, [discussionId]: '' }))
        await loadDiscussions()
      }
    } finally {
      setBusy(false)
    }
  }

  const toggleResolve = async (item: DiscussionItem) => {
    const token = localStorage.getItem('tq_token')
    const res = await fetch(`/api/discussions/${encodeURIComponent(item.id)}/resolve`, { credentials: 'include',
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ isResolved: !item.isResolved }),
    })
    if (res.ok) await loadDiscussions()
  }

  return (
    <div className="space-y-5 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="academy-page-title text-on-surface">Hỏi đáp học tập</h1>
          <p className="text-[13px] text-on-surface-variant mt-1">
            Trao đổi bài học và giải đáp thắc mắc trực tiếp với giảng viên theo từng khóa học.
          </p>
        </div>
        {accessibleCourses.length > 0 && (
          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="w-full sm:w-auto max-w-full rounded-xl border border-outline-variant bg-surface px-3.5 py-2 text-xs font-semibold text-on-surface focus:outline-none focus:border-primary"
          >
            <option value="ALL">Tất cả khóa học</option>
            {accessibleCourses.map((c) => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </select>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {accessibleCourses.length > 0 && (
        <form onSubmit={handleAsk} className="tq-card p-5 space-y-3">
          <h2 className="text-[14.5px] font-bold text-on-surface">Đặt câu hỏi mới</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={askCourseId}
              onChange={(e) => setAskCourseId(e.target.value)}
              className="rounded-xl border border-outline-variant bg-background px-3.5 py-2 text-xs sm:text-sm text-on-surface focus:outline-none focus:border-primary"
            >
              {accessibleCourses.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Tiêu đề câu hỏi *"
              className="rounded-xl border border-outline-variant bg-background px-3.5 py-2 text-xs sm:text-sm text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
          <textarea
            rows={2}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Mô tả chi tiết phần bạn đang vướng mắc..."
            className="w-full rounded-xl border border-outline-variant bg-background px-3.5 py-2 text-xs sm:text-sm text-on-surface focus:outline-none focus:border-primary"
          />
          <div className="flex justify-end">
            <button type="submit" disabled={busy} className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50">
              Gửi câu hỏi
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="h-36 tq-card animate-pulse" />
      ) : items.length === 0 ? (
        <div className="tq-card p-10 text-center text-xs text-on-surface-variant">
          Chưa có câu hỏi thảo luận nào.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <div key={item.id} className="tq-card p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-primary">{item.course.title}</span>
                    {item.isResolved && (
                      <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        Đã giải quyết
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm sm:text-[15px] font-bold text-on-surface mt-0.5">{item.title}</h3>
                  <p className="text-xs text-on-surface-variant mt-1 whitespace-pre-wrap">{item.content}</p>
                  <p className="text-[11px] text-on-surface-variant/80 mt-1">Hỏi bởi {item.author.name}</p>
                </div>
                {(item.author.id === user?.id || role === 'ADMIN' || role === 'INSTRUCTOR') && (
                  <button
                    type="button"
                    onClick={() => void toggleResolve(item)}
                    className="rounded-lg border border-outline-variant bg-surface px-3 py-1 text-xs font-semibold text-on-surface-variant hover:border-primary hover:text-primary transition-colors"
                  >
                    {item.isResolved ? 'Mở lại' : 'Đánh dấu đã giải quyết'}
                  </button>
                )}
              </div>

              {item.posts.length > 0 && (
                <div className="space-y-2 border-t border-outline-variant/75 pt-3">
                  {item.posts.map((post) => (
                    <div key={post.id} className="rounded-xl bg-background border border-outline-variant/65 px-3.5 py-2.5 text-xs space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-on-surface">{post.author.name}</span>
                        {post.isInstructorReply && (
                          <span className="rounded-full bg-[#086fb5] px-2 py-0.5 text-[10px] font-bold !text-white">
                            Giảng viên
                          </span>
                        )}
                      </div>
                      <p className="text-on-surface-variant whitespace-pre-wrap">{post.content}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={replyDrafts[item.id] || ''}
                  onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))}
                  placeholder="Viết phản hồi..."
                  className="flex-1 min-w-0 rounded-xl border border-outline-variant bg-background px-3 py-1.5 text-xs text-on-surface focus:outline-none focus:border-primary"
                />
                <button
                  type="button"
                  disabled={busy || !(replyDrafts[item.id] || '').trim()}
                  onClick={() => void handleReply(item.id)}
                  className="btn-primary rounded-xl px-3.5 py-1.5 text-xs font-semibold disabled:opacity-40"
                >
                  Trả lời
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
