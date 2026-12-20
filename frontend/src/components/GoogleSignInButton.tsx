'use client'

import { useEffect, useRef, useState } from 'react'

const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim()
const scriptId = 'google-gsi-script'

export const googleSignInEnabled = Boolean(clientId)

const messages = {
  vi: 'Không tải được đăng nhập Google. Kiểm tra kết nối rồi thử lại.',
  en: 'Could not load Google sign-in. Check your connection and try again.',
}

type GoogleId = {
  initialize: (options: { client_id: string; callback: (response: { credential?: string }) => void }) => void
  renderButton: (parent: HTMLElement, options: Record<string, string | number>) => void
}

const getGoogleId = (): GoogleId | undefined => (window as any).google?.accounts?.id

function loadGoogleScript() {
  return new Promise<void>((resolve, reject) => {
    if (getGoogleId()) return resolve()

    let script = document.getElementById(scriptId) as HTMLScriptElement | null
    if (!script) {
      script = document.createElement('script')
      script.id = scriptId
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      document.head.appendChild(script)
    }
    const element = script
    element.addEventListener('load', () => resolve(), { once: true })
    element.addEventListener('error', () => {
      element.remove()
      reject(new Error('Google script failed to load'))
    }, { once: true })
  })
}

export default function GoogleSignInButton({ onCredential, locale = 'vi' }: {
  onCredential: (credential: string) => void
  locale?: 'vi' | 'en'
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const onCredentialRef = useRef(onCredential)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    onCredentialRef.current = onCredential
  })

  useEffect(() => {
    if (!clientId) return
    let cancelled = false
    setFailed(false)

    loadGoogleScript()
      .then(() => {
        const googleId = getGoogleId()
        const container = containerRef.current
        if (cancelled || !googleId || !container) return
        googleId.initialize({
          client_id: clientId,
          callback: response => {
            if (response.credential) onCredentialRef.current(response.credential)
          },
        })
        container.replaceChildren()
        googleId.renderButton(container, {
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          // Google chỉ nhận chiều rộng tối đa 400px
          width: Math.min(400, container.offsetWidth || 320),
          locale,
        })
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })

    return () => { cancelled = true }
  }, [locale])

  if (!clientId) return null

  return (
    <div>
      <div ref={containerRef} className="flex min-h-[44px] w-full justify-center [color-scheme:light]" />
      {failed && <p role="status" className="text-center text-sm leading-5">{messages[locale]}</p>}
    </div>
  )
}
