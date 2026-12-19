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
      if (!token) return
      const query = courseFilter !== 'ALL' ? `?courseId=${encodeURIComponent(courseFilter)}` : ''
      const res = await fetch('/api/discussions' + query, {
        headers: { Authorization: `Bearer ${token}` },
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
      const res = await fetch('/api/discussions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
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
      const res = await fetch(`/api/discussions/${encodeURIComponent(discussionId)}/posts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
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
    const res = await fetch(`/api/discussions/${encodeURIComponent(item.id)}/resolve`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ isResolved: !item.isResolved }),
    })
    if (res.ok) await loadDiscussions()
  }

  return (
    <div className="space-y-6 min-w-0">
      <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#1B2124] dark:text-white">Hỏi đáp học tập</h1>
          <p className="text-xs sm:text-sm text-[#4D595E] dark:text-slate-400 mt-0.5">
            Trao đổi bài học và giải đáp thắc mắc trực tiếp với giảng viên theo từng khóa học.
          </p>
        </div>
        {accessibleCourses.length > 0 && (
          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="w-full sm:w-auto max-w-full rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs font-semibold text-[#1B2124] dark:text-white"
          >
            <option value="ALL">Tất cả khóa học của tôi</option>
            {accessibleCourses.map((c) => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </select>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs font-semibold text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {accessibleCourses.length > 0 && (
        <form onSubmit={handleAsk} className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#1B2124] dark:text-white">Đặt câu hỏi mới</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={askCourseId}
              onChange={(e) => setAskCourseId(e.target.value)}
              className="rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs sm:text-sm text-[#1B2124] dark:text-white"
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
              className="rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs sm:text-sm text-[#1B2124] dark:text-white"
            />
          </div>
          <textarea
            rows={2}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Mô tả chi tiết phần bạn đang vướng mắc..."
            className="w-full rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs sm:text-sm text-[#1B2124] dark:text-white"
          />
          <div className="flex justify-end">
            <button type="submit" disabled={busy} className="rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
              Gửi câu hỏi
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="h-36 rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] animate-pulse" />
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#111822] p-10 text-center text-xs text-[#77878F]">
          Chưa có câu hỏi thảo luận nào.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <div key={item.id} className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-[#3385F0]">{item.course.title}</span>
                    {item.isResolved && (
                      <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-[#146B34] dark:text-emerald-300">
                        Đã giải quyết
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-[#1B2124] dark:text-white mt-0.5">{item.title}</h3>
                  <p className="text-xs text-[#4D595E] dark:text-slate-300 mt-1 whitespace-pre-wrap">{item.content}</p>
                  <p className="text-[11px] text-[#77878F] mt-1">Hỏi bởi {item.author.name}</p>
                </div>
                {(item.author.id === user?.id || role === 'ADMIN' || role === 'INSTRUCTOR') && (
                  <button
                    type="button"
                    onClick={() => void toggleResolve(item)}
                    className="rounded-lg border border-[#DBE6EB] dark:border-white/15 px-3 py-1 text-xs font-semibold text-[#4D595E] dark:text-slate-300"
                  >
                    {item.isResolved ? 'Mở lại' : 'Đánh dấu đã giải quyết'}
                  </button>
                )}
              </div>

              {item.posts.length > 0 && (
                <div className="space-y-2 border-t border-[#EBF2F5] dark:border-white/10 pt-3">
                  {item.posts.map((post) => (
                    <div key={post.id} className="rounded-lg bg-[#F4F8FB] dark:bg-white/[0.04] px-3.5 py-2.5 text-xs space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#1B2124] dark:text-white">{post.author.name}</span>
                        {post.isInstructorReply && (
                          <span className="rounded-full bg-[#146B34] px-2 py-0.5 text-[10px] font-bold text-white">
                            Giảng viên
                          </span>
                        )}
                      </div>
                      <p className="text-[#4D595E] dark:text-slate-300 whitespace-pre-wrap">{post.content}</p>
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
                  className="flex-1 min-w-0 rounded-lg border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-1.5 text-xs text-[#1B2124] dark:text-white"
                />
                <button
                  type="button"
                  disabled={busy || !(replyDrafts[item.id] || '').trim()}
                  onClick={() => void handleReply(item.id)}
                  className="rounded-lg bg-[#0872b6] hover:bg-[#065d95] px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-40"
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
