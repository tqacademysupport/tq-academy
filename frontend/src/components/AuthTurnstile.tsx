'use client'

import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'

const Turnstile = dynamic(() => import('@marsidev/react-turnstile').then(module => module.Turnstile), { ssr: false })
const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()
const scriptId = 'cf-turnstile-script'

const messages = {
  vi: {
    loading: 'Đang tải xác minh chống robot…',
    expired: 'Xác minh đã hết hạn. Đang tải lượt mới…',
    failed: 'Xác minh chống robot chưa thành công. Vui lòng thử lại.',
    network: 'Không tải được xác minh Cloudflare. Kiểm tra kết nối rồi thử lại.',
    configuration: 'Xác minh Cloudflare chưa được cấu hình đúng cho trang này. Vui lòng liên hệ hỗ trợ.',
    unsupported: 'Trình duyệt này không hỗ trợ xác minh Cloudflare. Vui lòng dùng trình duyệt khác.',
    retry: 'Thử xác minh lại',
  },
  en: {
    loading: 'Loading the security check…',
    expired: 'The check expired. Refreshing it now…',
    failed: 'The security check failed. Please try again.',
    network: 'Could not load the Cloudflare check. Check your connection and try again.',
    configuration: 'The Cloudflare check is not configured for this page. Please contact support.',
    unsupported: 'This browser does not support the Cloudflare check. Please use a different browser.',
    retry: 'Retry security check',
  },
}

export function authTurnstileError(message: unknown, locale: 'vi' | 'en' = 'vi') {
  if (typeof message !== 'string') return ''
  if (message === 'Captcha service error') return messages[locale].network
  if (/^(Missing captcha token|Captcha validation failed)\b/i.test(message)) return messages[locale].failed
  return message
}

type Status = 'loading' | 'ready' | 'expired' | 'failed' | 'network' | 'configuration' | 'unsupported'

export function useAuthTurnstile() {
  const tokenRef = useRef<string | null>(siteKey ? null : 'turnstile-disabled')
  const [ready, setReady] = useState(!siteKey)
  const [attempt, setAttempt] = useState(0)

  function onToken(token: string | null) {
    tokenRef.current = token
    setReady(Boolean(token))
  }

  function takeToken() {
    if (!siteKey) return 'turnstile-disabled'
    const token = tokenRef.current
    onToken(null)
    return token
  }

  function reset() {
    if (!siteKey) {
      tokenRef.current = 'turnstile-disabled'
      setReady(true)
      return
    }
    onToken(null)
    setAttempt(previous => previous + 1)
  }

  return { ready, attempt, onToken, takeToken, reset }
}

export default function AuthTurnstile({ onToken, retry, locale = 'vi' }: {
  onToken: (token: string | null) => void
  retry: () => void
  locale?: 'vi' | 'en'
}) {
  const [status, setStatus] = useState<Status>(siteKey ? 'loading' : 'ready')
  const copy = messages[locale]

  useEffect(() => {
    if (!siteKey || status !== 'loading') return
    const timeout = window.setTimeout(() => setStatus('network'), 12000)
    return () => window.clearTimeout(timeout)
  }, [status])

  if (!siteKey) return null

  function report(nextStatus: Status) {
    onToken(null)
    setStatus(nextStatus)
  }

  return (
    <div className="mt-2 flex flex-col items-center gap-2">
      {siteKey && (
        <Turnstile
          siteKey={siteKey}
          options={{ size: 'flexible', responseField: false }}
          className="w-full max-w-[340px] max-[380px]:[zoom:0.8] max-[340px]:[zoom:0.72]"
          scriptOptions={{
            id: scriptId,
            onError: () => {
              document.getElementById(scriptId)?.remove()
              report('network')
            },
          }}
          onWidgetLoad={() => setStatus('ready')}
          onSuccess={token => {
            onToken(token)
            setStatus('ready')
          }}
          onExpire={() => report('expired')}
          onTimeout={() => report('failed')}
          onUnsupported={() => report('unsupported')}
          onError={code => {
            const isConfiguration = /^(110100|110110|110200|400020|400021|400070)$/.test(String(code))
            report(isConfiguration ? 'configuration' : 'failed')
            return true
          }}
        />
      )}
      {status !== 'ready' && <p role="status" className="text-center text-sm leading-5">{copy[status]}</p>}
      {(status === 'failed' || status === 'network' || status === 'expired') && (
        <button type="button" onClick={retry} className="min-h-9 text-sm font-semibold underline underline-offset-4">
          {copy.retry}
        </button>
      )}
    </div>
  )
}
