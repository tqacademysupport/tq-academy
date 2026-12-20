'use client'

import { useState } from 'react'
import Link from 'next/link'
import '@/components/store/store.css'
import AuthTurnstile, { authTurnstileError, useAuthTurnstile } from '@/components/AuthTurnstile'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const challenge = useAuthTurnstile()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim()) {
      setError('Vui lòng nhập email')
      return
    }
    if (loading) return
    const turnstileToken = challenge.takeToken()
    if (!turnstileToken) return

    setLoading(true)
    setError('')
    setMessage('')

    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), turnstileToken }),
      })
      const data = await res.json()

      if (!res.ok) {
        throw new Error(authTurnstileError(data.error) || 'Lỗi hệ thống')
      }

      setMessage(
        data.message || 'Email khôi phục đã được gửi. Vui lòng kiểm tra hộp thư của bạn.'
      )
    } catch (err: any) {
      setError(err.message)
    } finally {
      challenge.reset()
      setLoading(false)
    }
  }

  return (
    <main className="academy-dashboard-shell tq-auth min-h-[100dvh] flex items-center justify-center p-4 bg-[#f7f9fc] dark:bg-[#0B1120] text-[#182033] dark:text-slate-100">
      <section className="w-full max-w-[432px] rounded-2xl border border-[#e4eaf2] dark:border-white/10 bg-white dark:bg-[#111827] p-6 sm:p-8 shadow-[0_12px_40px_-16px_rgba(24,32,51,0.12)]">
        <div className="mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-lg font-extrabold tracking-tight no-underline"
            aria-label="TQ Academy, trang chủ"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-[10px_10px_10px_3px] bg-[#086fb5] text-xs font-extrabold !text-white shadow-xs">
              TQ
            </span>
            <span>
              <span className="text-[#f05a28]">TQ</span>
              <span className="ml-1 text-[#086fb5] dark:text-[#7dc1ff]">Academy</span>
            </span>
          </Link>
          <h1 className="mt-5 text-xl sm:text-2xl font-bold text-[#182033] dark:text-white">
            Quên mật khẩu
          </h1>
          <p className="mt-1 text-sm text-[#5f6b7e] dark:text-slate-400">
            Nhập email tài khoản của bạn để nhận liên kết đặt lại mật khẩu.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 p-3.5 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-300 text-xs font-medium"
          >
            {error}
          </div>
        )}

        {message && (
          <div
            role="status"
            className="mb-5 p-3.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-medium"
          >
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="forgot-email"
              className="text-xs font-semibold text-[#5f6b7e] dark:text-slate-300"
            >
              Email truy cập
            </label>
            <input
              id="forgot-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-[#f7f9fc] dark:bg-[#111822] border border-[#d5dce6] dark:border-white/15 rounded-xl h-12 px-4 text-sm text-[#182033] dark:text-white placeholder:text-[#9CAEB8] focus:border-[#086fb5] focus:bg-white dark:focus:bg-[#172130] focus:outline-none transition-colors"
              placeholder="name@company.com"
            />
          </div>

          <AuthTurnstile
            key={challenge.attempt}
            onToken={challenge.onToken}
            retry={challenge.reset}
          />

          <button
            type="submit"
            disabled={loading || !challenge.ready}
            style={{ color: '#FFFFFF' }}
            className="flex h-12 w-full items-center justify-center rounded-xl bg-[#f05a28] hover:bg-[#d94d1e] px-4 text-sm font-bold !text-white shadow-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? 'Đang gửi…' : 'Gửi liên kết khôi phục'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <Link
            href="/login"
            className="text-xs font-semibold text-[#086fb5] dark:text-[#7dc1ff] hover:underline"
          >
            ← Quay lại đăng nhập
          </Link>
        </div>
      </section>
    </main>
  )
}
