import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

function getBackendOrigin(): string {
  return (
    process.env.BACKEND_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'https://tq-academy-bhx2.vercel.app'
  ).replace(/\/+$/, '')
}

export async function GET(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params
    const safeSlug = String(slug || '').trim()
    if (!safeSlug || !/^[a-zA-Z0-9_-]+$/.test(safeSlug)) {
      return new NextResponse('Invalid media key', { status: 400 })
    }

    const res = await fetch(
      `${getBackendOrigin()}/api/pages/${encodeURIComponent(safeSlug)}`,
      { cache: 'no-store' }
    )

    if (!res.ok) {
      return new NextResponse('Media not found', { status: 404 })
    }

    const page = await res.json()
    const content = typeof page?.content === 'string' ? page.content.trim() : ''
    if (!content) {
      return new NextResponse('Empty media', { status: 404 })
    }

    const match = content.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/)
    if (match) {
      const mimeType = match[1]
      const base64Data = match[2]
      const buffer = Buffer.from(base64Data, 'base64')
      const url = new URL(req.url)
      const hasVersion = url.searchParams.has('v')

      return new NextResponse(buffer, {
        status: 200,
        headers: {
          'Content-Type': mimeType,
          'Content-Length': String(buffer.byteLength),
          'Cache-Control': hasVersion
            ? 'public, max-age=31536000, immutable'
            : 'public, max-age=60, stale-while-revalidate=300',
        },
      })
    }

    if (content.startsWith('https://') || content.startsWith('http://') || content.startsWith('/')) {
      return NextResponse.redirect(new URL(content, req.url), 302)
    }

    return new NextResponse('Unsupported media format', { status: 415 })
  } catch {
    return new NextResponse('Server error loading media', { status: 500 })
  }
}
