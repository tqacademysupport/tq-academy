'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'

interface OptimizedImageProps {
  src?: string | null
  alt: string
  className?: string
  fill?: boolean
  width?: number
  height?: number
  sizes?: string
  priority?: boolean
  quality?: number
  draggable?: boolean
  fallbackSrc?: string
}

function isNextImageCompatible(src: string): boolean {
  const trimmed = src.trim()
  if (!trimmed) return false
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return false
  if (trimmed.startsWith('/media/') || trimmed.startsWith('/api/media/')) return false
  if (/\.svg(\?.*)?$/i.test(trimmed)) return false
  return (
    trimmed.startsWith('/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  )
}

export default function OptimizedImage({
  src,
  alt,
  className,
  fill = false,
  width,
  height,
  sizes,
  priority = false,
  quality = 80,
  draggable,
  fallbackSrc,
}: OptimizedImageProps) {
  const resolvedSrc = (src || fallbackSrc || '').trim()
  const [useNativeFallback, setUseNativeFallback] = useState(false)

  useEffect(() => {
    setUseNativeFallback(false)
  }, [resolvedSrc])

  if (!resolvedSrc) return null

  const canOptimize = !useNativeFallback && isNextImageCompatible(resolvedSrc)

  if (canOptimize) {
    if (fill) {
      return (
        <Image
          src={resolvedSrc}
          alt={alt}
          fill
          sizes={sizes || '(max-width: 768px) 100vw, 50vw'}
          priority={priority}
          loading={priority ? undefined : 'lazy'}
          decoding="async"
          quality={quality}
          draggable={draggable}
          className={className}
          onError={() => setUseNativeFallback(true)}
        />
      )
    }

    if (width && height) {
      return (
        <Image
          src={resolvedSrc}
          alt={alt}
          width={width}
          height={height}
          sizes={sizes}
          priority={priority}
          loading={priority ? undefined : 'lazy'}
          decoding="async"
          quality={quality}
          draggable={draggable}
          className={className}
          onError={() => setUseNativeFallback(true)}
        />
      )
    }
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={priority ? 'high' : 'low'}
      draggable={draggable}
      className={fill ? `absolute inset-0 size-full ${className || ''}` : className}
    />
  )
}
