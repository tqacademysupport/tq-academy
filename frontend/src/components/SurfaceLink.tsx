'use client'

import Link from 'next/link'
import type { AnchorHTMLAttributes, MouseEvent, ReactNode } from 'react'
import {
  getClientSiteSurface,
  sanitizeRelativePath,
  startSurfaceHandoff,
  type TargetSurface,
} from '@/lib/siteSurface'

interface SurfaceLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  surface: TargetSurface
  href: string
  children: ReactNode
}

export default function SurfaceLink({
  surface,
  href,
  onClick,
  children,
  ...rest
}: SurfaceLinkProps) {
  const safeHref = sanitizeRelativePath(href, surface === 'lms' ? '/dashboard' : '/')

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)
    if (event.defaultPrevented) return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return

    const currentSurface = getClientSiteSurface()
    if (currentSurface !== 'all' && currentSurface !== surface) {
      event.preventDefault()
      void startSurfaceHandoff(surface, safeHref)
    }
  }

  return (
    <Link href={safeHref} onClick={handleClick} {...rest}>
      {children}
    </Link>
  )
}
