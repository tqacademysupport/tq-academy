'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import '@/components/store/store.css'
import Image from 'next/image'
import { invalidateClientCache } from '@/lib/clientCache'
import { useRole, UserRole } from '@/context/RoleContext'
import AuthTurnstile, { authTurnstileError, useAuthTurnstile } from '@/components/AuthTurnstile'
import GoogleSignInButton, { googleSignInEnabled } from '@/components/GoogleSignInButton'



const DICT = {
  vi: {
    title1: 'Học bài bản cùng',
    title2: 'TQ Academy.',
    subtitle: 'Đăng nhập để vào lớp học, xem lịch dạy Live của giảng viên và theo dõi tiến độ từng buổi.',
    feat1_title: 'Lớp học & giáo trình rõ ràng',
    feat1_desc: 'Xem trước nội dung từng buổi, đăng ký lớp và đánh dấu bài đã hoàn thành.',
    feat2_title: 'Lịch học Live trực tiếp',
    feat2_desc: 'Chọn khung giờ phù hợp và mở phòng Google Meet ngay trên hệ thống.',
    feat3_title: 'Góc làm việc riêng từng vai trò',
    feat3_desc: 'Học viên, Giảng viên và Ban Đào tạo đều có màn hình gọn gàng, dễ thao tác.',
    login: 'Đăng nhập',
    register: 'Tạo tài khoản',
    login_sub: 'Chào mừng bạn quay trở lại TQ Academy.',
    register_sub: 'Tạo tài khoản mới để bắt đầu đăng ký khóa học.',
    name: 'Họ và tên',
    name_ph: 'Nguyễn Văn A',
    email: 'Email truy cập',
    email_ph: 'name@company.com',
    password: 'Mật khẩu',
    forgot_pw: 'Quên mật khẩu?',
    continue: 'Tiếp tục',
    create: 'Xác nhận tạo',
    or: 'Hoặc tiếp tục với',
    no_account: 'Chưa có tài khoản? ',
    has_account: 'Đã có tài khoản? ',
    register_now: 'Đăng ký ngay',
    login_now: 'Đăng nhập',
    err_invalid: 'Thông tin đăng nhập không hợp lệ.',
    err_exists: 'Email này đã tồn tại trong hệ thống.',
    err_incomplete: 'Vui lòng hoàn tất thông tin.',
    err_google: 'Đăng nhập bằng Google không thành công.',
  },
  en: {
    title1: 'Learn by doing',
    title2: 'with TQ Academy.',
    subtitle: 'Sign in to join your class, see your schedule, and track your progress.',
    feat1_title: 'Classes and course materials',
    feat1_desc: 'Find your lessons, resources, and assignments in one place.',
    feat2_title: 'Live classes',
    feat2_desc: 'Check your schedule and join your live sessions.',
    feat3_title: 'Your learning space',
    feat3_desc: 'Open the workspace for your role.',
    login: 'Sign In',
    register: 'Create Account',
    login_sub: 'Welcome back to TQ Academy.',
    register_sub: 'Create an account to enroll in your first course.',
    name: 'Full Name',
    name_ph: 'John Doe',
    email: 'Work Email',
    email_ph: 'name@company.com',
    password: 'Password',
    forgot_pw: 'Forgot password?',
    continue: 'Continue',
    create: 'Confirm Creation',
    or: 'Or continue with',
    no_account: "Don't have an account? ",
    has_account: 'Already have an account? ',
    register_now: 'Sign up now',
    login_now: 'Sign in',
    err_invalid: 'Invalid login credentials.',
    err_exists: 'This email already exists in the system.',
    err_incomplete: 'Please complete all fields.',
    err_google: 'Google sign-in failed.',
  }
}

export default function LoginPage() {
  const router = useRouter()
  const { setRole, settings, user, refreshUser } = useRole()
  
  const [lang, setLang] = useState<'vi'|'en'>('vi')
  const t = DICT[lang]

  const getSafeRedirectTarget = () => {
    if (typeof window === 'undefined') return '/dashboard'
    const raw = new URLSearchParams(window.location.search).get('redirect')
    if (raw && raw.startsWith('/') && !raw.startsWith('//')) {
      return raw
    }
    return '/dashboard'
  }

  useEffect(() => {
    if (user) {
      router.push(getSafeRedirectTarget())
    }
  }, [user, router])

  const [isLogin, setIsLogin] = useState(true)
  const [showPassword, setShowPassword] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  // 2FA states
  const [is2FA, setIs2FA] = useState(false)
  const [twoFactorCode, setTwoFactorCode] = useState('')
  const [tempToken, setTempToken] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [refCode, setRefCode] = useState('')

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const inv = params.get('invite') || localStorage.getItem('pending_invite_code');
    const ref = params.get('ref');
    
    if (inv) {
      setInviteCode(inv);
      setIsLogin(false); // auto switch to register tab
    }
    if (ref) {
      setRefCode(ref);
      setIsLogin(false);
    }
  }, [])

  // Email Verification states
  const [isEmailVerification, setIsEmailVerification] = useState(false)
  const [emailCode, setEmailCode] = useState('')
  const challenge = useAuthTurnstile()
  const [submittingCredentials, setSubmittingCredentials] = useState(false)



  // Dùng chung cho đăng nhập/đăng ký bằng mật khẩu và Google
  const handleAuthResponse = async (data: any, allow2FA: boolean, fallbackError: string) => {
    if (data.requireEmailVerification) {
      setIsEmailVerification(true)
      setTempToken(data.tempToken)
      return
    }

    if (allow2FA && data.require2FA) {
      setIs2FA(true)
      setTempToken(data.tempToken)
      return
    }

    if (data.success) {
      localStorage.setItem('tq_token', data.token)
      invalidateClientCache()
      localStorage.removeItem('pending_invite_code')
      setRole(data.user.role as UserRole)
      await refreshUser()
      router.push(getSafeRedirectTarget())
    } else {
      setErrorMsg(fallbackError)
    }
  }

  const handleGoogleCredential = async (credential: string) => {
    if (submittingCredentials) return
    setErrorMsg('')
    setSubmittingCredentials(true)
    try {
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential, inviteCode: inviteCode || undefined, ref: refCode || undefined })
      })
      const data = await res.json()
      await handleAuthResponse(data, true, data.error || t.err_google)
    } catch {
      setErrorMsg('Lỗi kết nối máy chủ')
    } finally {
      setSubmittingCredentials(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')

    if (isEmailVerification) {
      try {
        const res = await fetch('/api/auth/verify-login-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tempToken, code: emailCode })
        })
        const data = await res.json()
        if (data.require2FA) {
          setIsEmailVerification(false)
          setIs2FA(true)
          setTempToken(data.tempToken)
          return
        }
        if (data.success) {
          localStorage.setItem('tq_token', data.token)
          invalidateClientCache()
          localStorage.removeItem('pending_invite_code')
          setRole(data.user.role as UserRole)
          await refreshUser()
          router.push(getSafeRedirectTarget())
        } else {
          setErrorMsg(data.error || 'Mã xác thực không hợp lệ')
        }
      } catch (err) {
        setErrorMsg('Lỗi kết nối máy chủ')
      }
      return;
    }

    if (is2FA) {
      try {
        const res = await fetch('/api/auth/2fa/verify-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tempToken, code: twoFactorCode })
        })
        const data = await res.json()
        if (data.success) {
          localStorage.setItem('tq_token', data.token)
          invalidateClientCache()
          localStorage.removeItem('pending_invite_code')
          setRole(data.user.role as UserRole)
          await refreshUser()
          router.push(getSafeRedirectTarget())
        } else {
          setErrorMsg(data.error || 'Mã xác thực không hợp lệ')
        }
      } catch (err) {
        setErrorMsg('Lỗi kết nối máy chủ')
      }
      return;
    }

    if (submittingCredentials) return
    if (!isLogin && (!name || !email || !password)) {
      setErrorMsg(t.err_incomplete)
      return
    }

    const turnstileToken = challenge.takeToken()
    if (!turnstileToken) return

    setSubmittingCredentials(true)
    try {
      const res = await fetch(isLogin ? '/api/auth/login' : '/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isLogin
          ? { email, password, turnstileToken, inviteCode }
          : { name, email, password, turnstileToken, inviteCode, ref: refCode })
      })
      const data = await res.json()

      await handleAuthResponse(data, isLogin, authTurnstileError(data.error, lang) || (isLogin ? t.err_invalid : t.err_exists))
    } catch {
      setErrorMsg('Lỗi kết nối máy chủ')
    } finally {
      challenge.reset()
      setSubmittingCredentials(false)
    }
  }

  const fillTestCredentials = (testEmail: string) => { setEmail(testEmail); setPassword('123') }

  return (
    <main className="academy-dashboard-shell min-h-[100dvh] bg-white dark:bg-[#0B1017] text-[#182033] dark:text-slate-100 grid md:grid-cols-12">
      {/* Left Aurora Split Panel: Top-left Logo + Centered Pastel Illustration */}
      <aside className="hidden md:flex md:col-span-6 flex-col justify-between border-r border-[#e5e8ee] dark:border-white/10 bg-[#eef5fc] dark:bg-[#111822] p-8 lg:p-12">
        <div className="flex items-center justify-between">
          <Link href="/" aria-label="TQ Academy, trang chủ" className="inline-flex items-center">
            <Image
              src={settings?.ui_logo || '/tq-academy-header.svg'}
              alt="TQ Academy"
              width={172}
              height={38}
              priority
              className="h-8 w-auto object-contain dark:rounded dark:bg-white dark:px-2 dark:py-1"
            />
          </Link>
          <Link
            href="/academy"
            className="text-xs font-semibold text-[#5f6b7e] dark:text-slate-300 hover:text-[#0872b6] no-underline"
          >
            ← Xem chương trình học
          </Link>
        </div>

        <div className="my-auto py-6 flex flex-col items-center text-center max-w-sm mx-auto">
          <div className="tqs w-full mb-6" aria-hidden="true">
            <div className="tqs-art">
              <div className="tqs-orbit" />
              <div className="tqs-art-card text-left">
                <span className="tqs-pill">TQ ACADEMY</span>
                <strong>Tri thức vững vàng.<br />Tự tin tiến bước.</strong>
                <div className="tqs-art-bars"><span /><span /><span /><span /></div>
              </div>
              <div className="tqs-art-note">✦ Mỗi ngày, một bước tiến</div>
            </div>
          </div>
          <h2 className="text-xl lg:text-2xl font-bold text-[#182033] dark:text-white leading-snug">
            {settings?.login_title1 || t.title1} {settings?.login_title2 || t.title2}
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-[#5f6b7e] dark:text-slate-400 leading-relaxed">
            {settings?.login_subtitle || t.subtitle}
          </p>

        </div>

        <div className="flex items-center justify-between text-xs text-[#5f6b7e]">
          <span>Cổng Học viên &amp; Giảng viên</span>
          <span>© 2026 TQ Academy</span>
        </div>
      </aside>

      {/* Right Aurora Form Column */}
      <section lang={lang} className="md:col-span-6 flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-white dark:bg-[#0B1017]">
        <div className="flex items-center justify-between">
          <Link href="/" className="md:hidden inline-flex items-center" aria-label="TQ Academy, trang chủ">
            <Image
              src={settings?.ui_logo || '/tq-academy-header.svg'}
              alt="TQ Academy"
              width={154}
              height={34}
              priority
              className="h-7 w-auto object-contain dark:rounded dark:bg-white dark:px-2"
            />
          </Link>
          <div className="ms-auto flex items-center gap-1 rounded-full bg-[#eef5fc] dark:bg-[#172130] p-1" aria-label={lang === 'vi' ? 'Ngôn ngữ' : 'Language'}>
            <button
              type="button"
              aria-pressed={lang === 'vi'}
              onClick={() => setLang('vi')}
              style={lang === 'vi' ? { color: '#FFFFFF' } : undefined}
              className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                lang === 'vi' ? 'bg-[#0872b6] text-white' : 'text-[#5f6b7e] dark:text-slate-300'
              }`}
            >
              VI
            </button>
            <button
              type="button"
              aria-pressed={lang === 'en'}
              onClick={() => setLang('en')}
              style={lang === 'en' ? { color: '#FFFFFF' } : undefined}
              className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                lang === 'en' ? 'bg-[#0872b6] text-white' : 'text-[#5f6b7e] dark:text-slate-300'
              }`}
            >
              EN
            </button>
          </div>
        </div>

        <div className="my-auto py-6 w-full max-w-[24.5rem] mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1.5 mb-5">
            <h1 className="text-xl sm:text-2xl font-bold text-[#182033] dark:text-white">
              {isEmailVerification ? 'Xác thực Email' : is2FA ? 'Xác thực 2 bước' : isLogin ? t.login : t.register}
            </h1>
            {!(isEmailVerification || is2FA) && (
              <p className="text-xs sm:text-sm text-[#5f6b7e] dark:text-slate-400">
                {isLogin ? t.no_account : t.has_account}
                <button
                  type="button"
                  onClick={() => {
                    setIsLogin(!isLogin)
                    setErrorMsg('')
                  }}
                  className="text-[#0872b6] dark:text-[#6db8ee] font-semibold hover:underline ml-1"
                >
                  {isLogin ? t.register_now : t.login_now}
                </button>
              </p>
            )}
          </div>
          <p className="text-sm text-[#5f6b7e] dark:text-slate-400 mb-6 -mt-4">
            {isEmailVerification
              ? 'Vui lòng nhập mã 6 số được gửi tới email của bạn.'
              : is2FA
              ? 'Vui lòng nhập mã 6 số từ ứng dụng Google Authenticator của bạn.'
              : isLogin
              ? t.login_sub
              : t.register_sub}
          </p>

          <form className="space-y-4" onSubmit={handleSubmit}>
            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 bg-[#F9E2E6] dark:bg-red-950/50 border border-[#E17286] rounded-xl text-[#91182D] dark:text-red-300 text-sm flex items-center gap-2 font-medium"
              >
                <span className="material-symbols-outlined text-[18px]">error</span>
                {errorMsg}
              </div>
            )}

            {isEmailVerification ? (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#5f6b7e] dark:text-slate-300" htmlFor="emailcode">
                  Mã Xác Thực Email
                </label>
                <input
                  autoFocus
                  className="w-full bg-[#f7f9fc] dark:bg-[#111822] border border-[#d5dce6] dark:border-white/15 rounded-xl py-3.5 px-4 text-[#182033] dark:text-white focus:border-[#0872b6] focus:bg-white dark:focus:bg-[#172130] focus:outline-none tracking-[0.5em] text-center font-mono text-xl"
                  id="emailcode"
                  placeholder="000000"
                  type="text"
                  maxLength={6}
                  value={emailCode}
                  onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, ''))}
                />
              </div>
            ) : is2FA ? (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#5f6b7e] dark:text-slate-300" htmlFor="code">
                  Mã Authenticator
                </label>
                <input
                  autoFocus
                  className="w-full bg-[#f7f9fc] dark:bg-[#111822] border border-[#d5dce6] dark:border-white/15 rounded-xl py-3.5 px-4 text-[#182033] dark:text-white focus:border-[#0872b6] focus:bg-white dark:focus:bg-[#172130] focus:outline-none tracking-[0.5em] text-center font-mono text-xl"
                  id="code"
                  placeholder="000000"
                  type="text"
                  maxLength={6}
                  value={twoFactorCode}
                  onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, ''))}
                />
              </div>
            ) : (
              <>
                {!isLogin && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#5f6b7e] dark:text-slate-300" htmlFor="name">
                      {t.name}
                    </label>
                    <input
                      className="w-full bg-[#f7f9fc] dark:bg-[#111822] border border-[#d5dce6] dark:border-white/15 rounded-xl h-12 px-4 text-sm text-[#182033] dark:text-white placeholder:text-[#9CAEB8] focus:border-[#0872b6] focus:bg-white dark:focus:bg-[#172130] focus:outline-none transition-colors"
                      id="name"
                      placeholder={t.name_ph}
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#5f6b7e] dark:text-slate-300" htmlFor="email">
                    {t.email}
                  </label>
                  <input
                    className="w-full bg-[#f7f9fc] dark:bg-[#111822] border border-[#d5dce6] dark:border-white/15 rounded-xl h-12 px-4 text-sm text-[#182033] dark:text-white placeholder:text-[#9CAEB8] focus:border-[#0872b6] focus:bg-white dark:focus:bg-[#172130] focus:outline-none transition-colors"
                    id="email"
                    placeholder={t.email_ph}
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-[#5f6b7e] dark:text-slate-300" htmlFor="password">
                      {t.password}
                    </label>
                    {isLogin && (
                      <Link className="text-xs font-semibold text-[#0872b6] dark:text-[#6db8ee] hover:underline" href="/forgot-password">
                        {t.forgot_pw}
                      </Link>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      className="w-full bg-[#f7f9fc] dark:bg-[#111822] border border-[#d5dce6] dark:border-white/15 rounded-xl h-12 pl-4 pr-11 text-sm text-[#182033] dark:text-white placeholder:text-[#9CAEB8] focus:border-[#0872b6] focus:bg-white dark:focus:bg-[#172130] focus:outline-none transition-colors"
                      id="password"
                      placeholder="••••••••"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={
                        lang === 'vi'
                          ? showPassword
                            ? 'Ẩn mật khẩu'
                            : 'Hiện mật khẩu'
                          : showPassword
                          ? 'Hide password'
                          : 'Show password'
                      }
                      className="absolute inset-y-0 right-1 grid w-10 place-items-center text-[#5f6b7e] hover:text-[#182033] dark:hover:text-white"
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {showPassword ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* Turnstile Captcha */}
            {!(isEmailVerification || is2FA) && (
              <AuthTurnstile
                key={challenge.attempt}
                onToken={challenge.onToken}
                retry={challenge.reset}
                locale={lang}
              />
            )}

            <button
              type="submit"
              disabled={submittingCredentials || (!(isEmailVerification || is2FA) && !challenge.ready)}
              className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#d9480f] hover:bg-[#b93c0b] px-4 text-sm font-bold text-white shadow-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ color: '#FFFFFF' }}
            >
              {isEmailVerification || is2FA ? 'Xác thực' : isLogin ? t.continue : t.create}
            </button>

            {(isEmailVerification || is2FA) && (
              <button
                type="button"
                onClick={() => {
                  setIsEmailVerification(false)
                  setIs2FA(false)
                  setTempToken('')
                  setEmailCode('')
                  setTwoFactorCode('')
                }}
                className="w-full text-center text-sm text-[#5f6b7e] hover:text-[#182033] mt-2"
              >
                Quay lại
              </button>
            )}
          </form>

          {googleSignInEnabled && !(isEmailVerification || is2FA) && (
            <div className="mt-5 space-y-4">
              <div className="flex items-center gap-3 text-xs text-[#5f6b7e] dark:text-slate-400">
                <span className="h-px flex-1 bg-[#e5e8ee] dark:bg-white/10" />
                {t.or}
                <span className="h-px flex-1 bg-[#e5e8ee] dark:bg-white/10" />
              </div>
              <GoogleSignInButton onCredential={handleGoogleCredential} locale={lang} />
            </div>
          )}
        </div>

        <div className="text-center text-xs text-[#5f6b7e]">
          <Link href="/contact" className="hover:text-[#0872b6] no-underline">
            Gặp khó khăn khi đăng nhập? Liên hệ Văn phòng Học vụ
          </Link>
        </div>
      </section>
    </main>
  )
}
