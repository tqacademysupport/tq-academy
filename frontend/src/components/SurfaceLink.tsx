'use client'

import Link from 'next/link'
import { useEffect, useState, type AnchorHTMLAttributes, type MouseEvent, type ReactNode } from 'react'
import {
  buildSurfaceUrl,
  getClientSiteSurface,
  isDualSurfaceEnabled,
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
  const fullTargetUrl = buildSurfaceUrl(surface, safeHref)
  // On Storefront SSR (www.tqacademy.click), LMS links already emit https://lms.tqacademy.click/... in HTML
  // so hovering, inspecting, or opening in a new tab always points to the LMS domain.
  const initialCrossSurface = surface === 'lms' && isDualSurfaceEnabled()
  const [isCrossSurface, setIsCrossSurface] = useState<boolean>(initialCrossSurface)

  useEffect(() => {
    const currentSurface = getClientSiteSurface()
    setIsCrossSurface(currentSurface !== 'all' && currentSurface !== surface)
  }, [surface])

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

  if (isCrossSurface) {
    return (
      <a href={fullTargetUrl} onClick={handleClick} {...rest}>
        {children}
      </a>
    )
  }

  return (
    <Link href={safeHref} prefetch={false} onClick={handleClick} {...rest}>
      {children}
    </Link>
  )
}
