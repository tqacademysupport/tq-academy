'use client'

import { useState, Suspense } from 'react'
import AuthTurnstile, { authTurnstileError, useAuthTurnstile } from '@/components/AuthTurnstile'
import { useSearchParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import '@/components/store/store.css'

function ResetPasswordForm() {
  const searchParams = useSearchParams()
  const token = searchParams.get('token')
  const router = useRouter()

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const challenge = useAuthTurnstile()

  if (!token) {
    return (
      <div className="text-center space-y-4">
        <div className="p-3.5 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-300 text-xs font-medium">
          Đường dẫn không hợp lệ hoặc đã thiếu mã xác thực.
        </div>
        <Link
          href="/login"
          className="inline-block text-xs font-semibold text-[#086fb5] dark:text-[#7dc1ff] hover:underline"
        >
          ← Quay lại đăng nhập
        </Link>
      </div>
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (password !== confirmPassword) {
      setError('Mật khẩu nhập lại không khớp.')
      return
    }
    if (password.length < 6) {
      setError('Mật khẩu phải có ít nhất 6 ký tự.')
      return
    }
    if (loading) return
    const turnstileToken = challenge.takeToken()
    if (!turnstileToken) return

    setLoading(true)
    setError('')
    setMessage('')

    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password, turnstileToken }),
      })
      const data = await res.json()

      if (!res.ok) {
        throw new Error(authTurnstileError(data.error) || 'Lỗi hệ thống')
      }

      setMessage('Đặt lại mật khẩu thành công! Đang chuyển hướng về trang đăng nhập…')
      setTimeout(() => router.push('/login'), 2500)
    } catch (err: any) {
      setError(err.message)
    } finally {
      challenge.reset()
      setLoading(false)
    }
  }

  return (
    <>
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
            htmlFor="reset-password"
            className="text-xs font-semibold text-[#5f6b7e] dark:text-slate-300"
          >
            Mật khẩu mới
          </label>
          <input
            id="reset-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full bg-[#f7f9fc] dark:bg-[#111822] border border-[#d5dce6] dark:border-white/15 rounded-xl h-12 px-4 text-sm text-[#182033] dark:text-white placeholder:text-[#9CAEB8] focus:border-[#086fb5] focus:bg-white dark:focus:bg-[#172130] focus:outline-none transition-colors"
            placeholder="Nhập mật khẩu mới..."
            required
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="reset-confirm"
            className="text-xs font-semibold text-[#5f6b7e] dark:text-slate-300"
          >
            Nhập lại mật khẩu mới
          </label>
          <input
            id="reset-confirm"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full bg-[#f7f9fc] dark:bg-[#111822] border border-[#d5dce6] dark:border-white/15 rounded-xl h-12 px-4 text-sm text-[#182033] dark:text-white placeholder:text-[#9CAEB8] focus:border-[#086fb5] focus:bg-white dark:focus:bg-[#172130] focus:outline-none transition-colors"
            placeholder="Xác nhận mật khẩu..."
            required
          />
        </div>

        <AuthTurnstile
          key={challenge.attempt}
          onToken={challenge.onToken}
          retry={challenge.reset}
        />

        <button
          type="submit"
          disabled={loading || !!message || !challenge.ready}
          style={{ color: '#FFFFFF' }}
          className="flex h-12 w-full items-center justify-center rounded-xl bg-[#f05a28] hover:bg-[#d94d1e] px-4 text-sm font-bold !text-white shadow-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? 'Đang xử lý…' : 'Lưu mật khẩu mới'}
        </button>
      </form>
    </>
  )
}

export default function ResetPasswordPage() {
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
            Đặt lại mật khẩu
          </h1>
          <p className="mt-1 text-sm text-[#5f6b7e] dark:text-slate-400">
            Nhập mật khẩu mới cho tài khoản của bạn.
          </p>
        </div>

        <Suspense
          fallback={
            <p role="status" className="text-xs text-[#5f6b7e] text-center py-6">
              Đang tải…
            </p>
          }
        >
          <ResetPasswordForm />
        </Suspense>
      </section>
    </main>
  )
}
