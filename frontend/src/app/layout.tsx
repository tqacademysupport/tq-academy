import type { Metadata } from 'next'
import { Inter, Geist, Oswald, Montserrat, Lora } from 'next/font/google'
import './globals.css'
import { serverApiFetch } from '@/lib/api'

const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  variable: '--font-inter',
  display: 'swap',
})

const lora = Lora({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-lora',
  display: 'swap',
})

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
  display: 'swap',
})

const oswald = Oswald({
  subsets: ['latin', 'vietnamese'],
  weight: ['200', '300', '400', '500', '600', '700'],
  variable: '--font-oswald',
  display: 'swap',
})

const montserrat = Montserrat({
  subsets: ['latin', 'vietnamese'],
  weight: ['100', '200', '300', '400', '500', '600', '700', '800', '900'],
  variable: '--font-montserrat',
  display: 'swap',
})

export async function generateMetadata(): Promise<Metadata> {
  let faviconUrl = '/favicon.ico';
  try {
    const res = await serverApiFetch('/api/settings', {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(1500),
    });
    if (res && res.ok) {
      const data = await res.json();
      if (data.ui_favicon) {
        faviconUrl = data.ui_favicon;
      }
    }
  } catch (err) {
    console.warn('Could not fetch dynamic favicon during SSR');
  }

  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://tqacademy.click'),
    title: {
      default: 'TQ ACADEMY — Trung tâm Đào tạo',
      template: '%s | TQ ACADEMY',
    },
    description: 'Trung tâm đào tạo thực chiến với lịch học cố định cùng giảng viên, video ghi hình buổi học, tài liệu theo lớp và thông báo lịch học qua Gmail.',
    icons: {
      icon: faviconUrl,
    }
  }
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
}

import { RoleProvider } from '@/context/RoleContext'
import { ThemeProvider } from '@/context/ThemeContext'
import EventConceptLayer from '@/components/layout/EventConceptLayer'
import Chatbot from '@/components/Chatbot'

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="vi" className={`${inter.variable} ${geist.variable} ${oswald.variable} ${montserrat.variable} ${lora.variable}`} suppressHydrationWarning>
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,200..600,0..1,0&display=block"
          rel="stylesheet"
        />
        {/* Prevent flash of incorrect theme */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                if (localStorage.getItem('tq_theme') === 'dark') {
                  document.documentElement.classList.add('dark')
                } else {
                  document.documentElement.classList.remove('dark')
                }
              } catch (_) {}
            `,
          }}
        />
      </head>
      <body className="bg-background text-on-background font-body-md min-h-screen antialiased flex flex-col">
        <ThemeProvider>
          <RoleProvider>
            <EventConceptLayer />
            {children}
            <Chatbot />
          </RoleProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
