'use client'

import { useCallback, useEffect, useState } from 'react'

type QaItem = {
  id: string
  authorName: string
  question: string
  reply: string | null
  status: string
  createdAt: string
}

export default function CourseQaSection({ courseId }: { courseId: string }) {
  const [items, setItems] = useState<QaItem[]>([])
  const [canReply, setCanReply] = useState(false)
  const [loading, setLoading] = useState(true)
  const [question, setQuestion] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [replyingId, setReplyingId] = useState<string | null>(null)
  const [replyText, setReplyText] = useState('')
  const [savingReply, setSavingReply] = useState(false)

  const load = useCallback(async () => {
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}/qa`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      if (!res.ok) return
      const data = await res.json()
      setItems(Array.isArray(data?.items) ? data.items : [])
      setCanReply(Boolean(data?.canReply))
    } finally {
      setLoading(false)
    }
  }, [courseId])

  useEffect(() => {
    void load()
  }, [load])

  const submitQuestion = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = question.trim()
    if (!trimmed) return
    setSubmitting(true)
    setError('')
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}/qa`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ question: trimmed }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data?.error || 'Không thể gửi câu hỏi.')
        return
      }
      setQuestion('')
      await load()
    } finally {
      setSubmitting(false)
    }
  }

  const submitReply = async (qaId: string) => {
    const trimmed = replyText.trim()
    if (!trimmed) return
    setSavingReply(true)
    setError('')
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}/qa/${encodeURIComponent(qaId)}/reply`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reply: trimmed }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data?.error || 'Không thể gửi câu trả lời.')
        return
      }
      setReplyingId(null)
      setReplyText('')
      await load()
    } finally {
      setSavingReply(false)
    }
  }

  return (
    <section className="rounded-2xl border border-outline-variant/60 bg-surface p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-on-surface">Hỏi đáp với giảng viên</h2>
        <span className="text-xs text-on-surface-variant">{items.length} câu hỏi</span>
      </div>

      <form onSubmit={submitQuestion} className="space-y-2">
        <textarea
          rows={2}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={submitting}
          placeholder="Đặt câu hỏi về bài học này cho giảng viên..."
          className="w-full rounded-xl border border-outline-variant/60 bg-background px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary resize-none"
        />
        <div className="flex items-center justify-between gap-2">
          {error ? <p className="text-xs text-red-600 dark:text-red-400">{error}</p> : <span />}
          <button
            type="submit"
            disabled={submitting || !question.trim()}
            className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-on-primary hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? 'Đang gửi…' : 'Gửi câu hỏi'}
          </button>
        </div>
      </form>

      {loading ? (
        <p className="text-xs text-on-surface-variant">Đang tải hỏi đáp…</p>
      ) : items.length === 0 ? (
        <p className="text-xs text-on-surface-variant">Chưa có câu hỏi nào trong khóa học này.</p>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.id} className="rounded-xl border border-outline-variant/50 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs text-on-surface-variant">
                <span className="font-semibold text-on-surface">{item.authorName}</span>
                <span>{new Date(item.createdAt).toLocaleString('vi-VN')}</span>
              </div>
              <p className="text-sm text-on-surface whitespace-pre-wrap">{item.question}</p>
              {item.reply ? (
                <div className="rounded-xl bg-primary/5 border border-primary/20 p-3 space-y-1">
                  <p className="text-[11px] font-bold text-primary">Phản hồi từ giảng viên</p>
                  <p className="text-sm text-on-surface whitespace-pre-wrap">{item.reply}</p>
                </div>
              ) : (
                <p className="text-xs text-amber-700 dark:text-amber-300">Đang chờ giảng viên phản hồi</p>
              )}
              {canReply && (
                replyingId === item.id ? (
                  <div className="space-y-2 pt-1">
                    <textarea
                      rows={2}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      disabled={savingReply}
                      placeholder="Nhập câu trả lời cho học viên..."
                      className="w-full rounded-xl border border-outline-variant/60 bg-background px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary resize-none"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={savingReply || !replyText.trim()}
                        onClick={() => void submitReply(item.id)}
                        className="rounded-xl bg-primary px-3.5 py-1.5 text-xs font-bold text-on-primary disabled:opacity-50"
                      >
                        {savingReply ? 'Đang lưu…' : 'Lưu câu trả lời'}
                      </button>
                      <button
                        type="button"
                        disabled={savingReply}
                        onClick={() => { setReplyingId(null); setReplyText('') }}
                        className="rounded-xl border border-outline-variant px-3.5 py-1.5 text-xs font-semibold text-on-surface-variant"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => { setReplyingId(item.id); setReplyText(item.reply || '') }}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    {item.reply ? 'Sửa câu trả lời' : 'Trả lời học viên'}
                  </button>
                )
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
