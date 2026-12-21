'use client'

import React from 'react'

interface SpinnerProps {
  /** Pixel size (default 20) */
  size?: number
  className?: string
  label?: string
}

/**
 * Pure inline SVG loading spinner — never depends on external icon fonts,
 * eliminating raw ligature flashes such as "progress_activity" on slow/cold loads.
 */
export default function Spinner({ size = 20, className = '', label }: SpinnerProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      role={label ? 'status' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`inline-block shrink-0 animate-spin motion-reduce:animate-none ${className}`}
    >
      <circle
        cx="12"
        cy="12"
        r="9.5"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeOpacity="0.22"
      />
      <path
        d="M21.5 12a9.5 9.5 0 0 0-9.5-9.5"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  )
}
