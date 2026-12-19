'use client'

import { useCallback, useEffect, useState } from 'react'

type ReviewItem = {
  id: string
  authorName: string
  rating: number
  comment: string
  createdAt: string
}

export default function CourseReviewsSection({ courseId, canReview }: { courseId: string; canReview: boolean }) {
  const [items, setItems] = useState<ReviewItem[]>([])
  const [averageRating, setAverageRating] = useState(0)
  const [totalReviews, setTotalReviews] = useState(0)
  const [loading, setLoading] = useState(true)
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [savedMsg, setSavedMsg] = useState('')

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}/reviews`, { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      setItems(Array.isArray(data?.items) ? data.items : [])
      setAverageRating(Number(data?.averageRating) || 0)
      setTotalReviews(Number(data?.totalReviews) || 0)
    } finally {
      setLoading(false)
    }
  }, [courseId])

  useEffect(() => {
    void load()
  }, [load])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!comment.trim()) return
    setSubmitting(true)
    setError('')
    setSavedMsg('')
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rating, comment: comment.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data?.error || 'Không thể gửi đánh giá.')
        return
      }
      setComment('')
      setSavedMsg('Đã lưu đánh giá của bạn.')
      await load()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="tqs-section">
      <h2>
        Đánh giá của học viên{' '}
        {totalReviews > 0 && <span className="tqs-muted">({averageRating}/5 · {totalReviews} đánh giá)</span>}
      </h2>

      {canReview && (
        <form onSubmit={submit} style={{ marginBottom: 16, display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="tqs-muted">Chọn số sao:</span>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                className={star <= rating ? 'tqs-btn small' : 'tqs-btn secondary small'}
              >
                {star} ★
              </button>
            ))}
          </div>
          <textarea
            rows={2}
            className="tqs-field"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            disabled={submitting}
            placeholder="Chia sẻ trải nghiệm học tập của bạn về khóa học này..."
          />
          {error && <p className="tqs-muted" style={{ color: '#dc2626' }}>{error}</p>}
          {savedMsg && <p className="tqs-muted" style={{ color: '#15803d' }}>{savedMsg}</p>}
          <div>
            <button type="submit" className="tqs-btn small" disabled={submitting || !comment.trim()}>
              {submitting ? 'Đang gửi…' : 'Gửi đánh giá'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="tqs-muted">Đang tải đánh giá…</p>
      ) : items.length === 0 ? (
        <p className="tqs-muted">Chưa có đánh giá nào cho khóa học này.</p>
      ) : (
        <ul className="tqs-rows">
          {items.map((item) => (
            <li key={item.id} className="tqs-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: 8 }}>
                <strong>{item.authorName}</strong>
                <span style={{ color: '#d97706', fontWeight: 700 }}>{'★'.repeat(item.rating)}{'☆'.repeat(5 - item.rating)}</span>
              </div>
              <p style={{ margin: 0 }}>{item.comment}</p>
              <span className="tqs-muted" style={{ fontSize: 12 }}>
                {new Date(item.createdAt).toLocaleDateString('vi-VN')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
