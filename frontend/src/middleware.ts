import { NextResponse, type NextRequest } from 'next/server'
import {
  getStorefrontOrigin,
  isLmsPath,
  isStorefrontPath,
  resolveSiteSurface,
} from '@/lib/siteSurface'

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const host =
    request.headers.get('x-forwarded-host') ||
    request.headers.get('host') ||
    request.nextUrl.hostname
  const surface = resolveSiteSurface(host)

  if (surface === 'all') {
    return NextResponse.next()
  }

  if (surface === 'lms') {
    if (pathname === '/') {
      return NextResponse.redirect(new URL('/dashboard', request.url), 307)
    }
    if (isStorefrontPath(pathname)) {
      const target = new URL(`${pathname}${search}`, getStorefrontOrigin())
      return NextResponse.redirect(target, 307)
    }
    return NextResponse.next()
  }

  // surface === 'storefront' (www.tqacademy.click / tqacademy.click)
  if (isLmsPath(pathname)) {
    const bridge = new URL('/sso', request.url)
    bridge.searchParams.set('to', 'lms')
    bridge.searchParams.set('next', `${pathname}${search}`)
    return NextResponse.redirect(bridge, 307)
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4|vtt|woff2?|css|js|map|txt|xml|json)$).*)',
  ],
}
