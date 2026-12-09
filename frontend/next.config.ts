import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Keep local production output separate from local dev cache; use default `.next` on Vercel.
  ...(process.env.VERCEL ? {} : { distDir: '.next-build' }),
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 3600,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
      {
        protocol: 'http',
        hostname: '**',
      },
    ],
  },
  async redirects() {
    const legacyToAcademy = [
      '/dashboard/services',
      '/dashboard/tiktok',
      '/dashboard/facebook',
      '/dashboard/google',
      '/dashboard/instagram',
      '/dashboard/youtube',
      '/dashboard/shopee',
      '/dashboard/telegram',
      '/dashboard/threads',
      '/dashboard/lazada',
      '/dashboard/x-twitter',
      '/dashboard/ads/:path*',
      '/dashboard/resources',
      '/dashboard/api-docs',
      '/pricing',
    ].map((source) => ({
      source,
      destination: '/academy',
      permanent: false,
    }))

    return [
      ...legacyToAcademy,
      { source: '/dashboard/orders', destination: '/dashboard/my-courses', permanent: false },
      { source: '/dashboard/my-resources', destination: '/dashboard/my-courses', permanent: false },
      ...[
        '/dashboard/deposit',
        '/dashboard/transactions',
        '/dashboard/refunds',
        '/dashboard/upgrade',
        '/dashboard/admin/deposits',
        '/dashboard/admin/transactions',
        '/dashboard/admin/analytics',
      ].map((source) => ({ source, destination: '/dashboard', permanent: false })),
      { source: '/invite/:code', destination: '/academy', permanent: false },
      { source: '/dashboard/affiliate', destination: '/dashboard', permanent: false },
      { source: '/dashboard/ktv/:path*', destination: '/dashboard', permanent: false },
      { source: '/dashboard/admin/services', destination: '/dashboard/admin/courses', permanent: false },
      { source: '/dashboard/admin/orders', destination: '/dashboard/admin/enrollments', permanent: false },
      { source: '/dashboard/admin/agencies', destination: '/dashboard/admin/users', permanent: false },
      { source: '/dashboard/admin/resources', destination: '/dashboard/admin/courses', permanent: false },
      { source: '/dashboard/admin/resource-orders', destination: '/dashboard/admin/enrollments', permanent: false },
      { source: '/dashboard/admin/referrals', destination: '/dashboard/admin/users', permanent: false },
    ]
  },
  async rewrites() {
    const apiBase = (
      process.env.BACKEND_INTERNAL_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      'http://localhost:4000'
    ).replace(/\/+$/, '')

    return [
      {
        source: '/api/:path*',
        destination: `${apiBase}/api/:path*`,
      },
    ]
  },
}

export default nextConfig
