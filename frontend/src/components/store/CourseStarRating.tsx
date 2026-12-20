'use client'

import React, { useId } from 'react'

const STAR_PATH =
  'M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.286 3.96a1 1 0 0 0 .95.69h4.162c.969 0 1.371 1.24.588 1.81l-3.368 2.447a1 1 0 0 0-.364 1.118l1.287 3.96c.3.921-.755 1.688-1.54 1.118l-3.368-2.447a1 1 0 0 0-1.175 0l-3.368 2.447c-.784.57-1.838-.197-1.539-1.118l1.287-3.96a1 1 0 0 0-.364-1.118L2.063 9.387c-.783-.57-.38-1.81.588-1.81h4.162a1 1 0 0 0 .95-.69l1.286-3.96Z'

export default function CourseStarRating({
  score,
  reviewCount,
  compact = false,
  size = 'md',
}: {
  score: number
  reviewCount: number
  compact?: boolean
  size?: 'sm' | 'md' | 'lg'
}) {
  const uid = useId().replace(/:/g, '')
  const clamped = Math.max(0, Math.min(5, score))
  const starSize = size === 'lg' ? 16 : size === 'sm' || compact ? 13 : 14

  return (
    <div
      className={`tq-rating-row ${size === 'lg' ? 'is-lg' : ''}`}
      aria-label={`Đánh giá ${clamped.toFixed(1)} trên 5 sao từ ${reviewCount} lượt đánh giá`}
    >
      <span className="tq-rating-score">{clamped.toFixed(1)}</span>
      <span className="tq-rating-stars" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((idx) => {
          const fillRatio = Math.max(0, Math.min(1, clamped - idx))
          const pct = Math.round(fillRatio * 100)
          if (pct >= 100) {
            return (
              <svg key={idx} width={starSize} height={starSize} viewBox="0 0 20 20">
                <path d={STAR_PATH} fill="#f59e0b" />
              </svg>
            )
          }
          if (pct <= 0) {
            return (
              <svg key={idx} width={starSize} height={starSize} viewBox="0 0 20 20">
                <path d={STAR_PATH} fill="#e2e8f0" />
              </svg>
            )
          }
          const gradId = `tq-star-${uid}-${idx}`
          return (
            <svg key={idx} width={starSize} height={starSize} viewBox="0 0 20 20">
              <defs>
                <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset={`${pct}%`} stopColor="#f59e0b" />
                  <stop offset={`${pct}%`} stopColor="#e2e8f0" />
                </linearGradient>
              </defs>
              <path d={STAR_PATH} fill={`url(#${gradId})`} />
            </svg>
          )
        })}
      </span>
      <span className="tq-rating-count">
        ({reviewCount}
        {compact ? '' : ' đánh giá'})
      </span>
    </div>
  )
}
