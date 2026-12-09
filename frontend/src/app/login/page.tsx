'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { useRole, UserRole } from '@/context/RoleContext'
import AuthTurnstile, { authTurnstileError, useAuthTurnstile } from '@/components/AuthTurnstile'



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
  }
}

export default function LoginPage() {
  const router = useRouter()
  const { setRole, settings, user } = useRole()
  
  const [lang, setLang] = useState<'vi'|'en'>('vi')
  const t = DICT[lang]

  useEffect(() => {
    if (user) {
      router.push('/dashboard')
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
          localStorage.removeItem('pending_invite_code')
          setRole(data.user.role as UserRole)
          router.push('/dashboard')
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
          localStorage.removeItem('pending_invite_code')
          setRole(data.user.role as UserRole)
          router.push('/dashboard')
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

      if (data.requireEmailVerification) {
        setIsEmailVerification(true)
        setTempToken(data.tempToken)
        return
      }

      if (isLogin && data.require2FA) {
        setIs2FA(true)
        setTempToken(data.tempToken)
        return
      }

      if (data.success) {
        localStorage.setItem('tq_token', data.token)
        localStorage.removeItem('pending_invite_code')
        setRole(data.user.role as UserRole)
        router.push('/dashboard')
      } else {
        setErrorMsg(authTurnstileError(data.error, lang) || (isLogin ? t.err_invalid : t.err_exists))
      }
    } catch {
      setErrorMsg('Lỗi kết nối máy chủ')
    } finally {
      challenge.reset()
      setSubmittingCredentials(false)
    }
  }

  const fillTestCredentials = (testEmail: string) => { setEmail(testEmail); setPassword('123') }

  return (
    <main className="public-academy min-h-[100dvh] bg-background text-on-surface px-4 py-6 sm:px-8 sm:py-10">
      <header className="mx-auto mb-6 flex w-full max-w-[1000px] items-center justify-between gap-3">
        <Link href="/" className="min-w-0" aria-label="TQ Academy, trang chủ">
          <Image src={settings?.ui_logo || '/tq-academy-header.svg'} alt="TQ Academy" width={166} height={38} className="h-8 w-auto max-w-full object-contain dark:rounded-md dark:bg-white dark:px-2" priority />
        </Link>
        <div className="flex shrink-0 items-center gap-1 rounded-lg border border-outline-variant bg-surface p-1" aria-label={lang === 'vi' ? 'Ngôn ngữ' : 'Language'}>
          <button type="button" aria-pressed={lang === 'vi'} onClick={() => setLang('vi')} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${lang === 'vi' ? 'bg-primary-container text-on-primary-container' : 'text-on-surface-variant'}`}>VI</button>
          <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${lang === 'en' ? 'bg-primary-container text-on-primary-container' : 'text-on-surface-variant'}`}>EN</button>
        </div>
      </header>
      <div lang={lang} className="mx-auto grid w-full max-w-[1000px] items-stretch overflow-hidden rounded-lg border border-outline-variant bg-surface md:grid-cols-2">
        <aside className="hidden border-r border-outline-variant bg-surface-container p-8 text-on-surface md:block lg:p-12">
          <div>
            <p className="public-eyebrow mb-4 text-primary">TQ Academy</p>
            <h2 className="text-[36px] sm:text-[40px] font-semibold text-on-surface mb-6 tracking-tight leading-[1.1]">
              {settings?.login_title1 || t.title1}<br/>{settings?.login_title2 || t.title2}
            </h2>
            <p className="text-on-surface-variant leading-relaxed mb-10 max-w-md">
              {settings?.login_subtitle || t.subtitle}
            </p>

            <div className="space-y-5">
              {(() => {
                let features = [];
                try {
                  if (settings?.login_features_list) {
                    features = JSON.parse(settings.login_features_list);
                  }
                } catch(e) {}
                
                if (features.length === 0) {
                  features = [
                    { icon: 'dashboard', color: 'text-secondary', title: t.feat1_title, desc: t.feat1_desc },
                    { icon: 'analytics', color: 'text-primary', title: t.feat2_title, desc: t.feat2_desc },
                    { icon: 'groups', color: 'text-primary', title: t.feat3_title, desc: t.feat3_desc }
                  ];
                }

                return features.map((f: any, idx: number) => (
                  <div key={idx} className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-md bg-surface border border-outline-variant flex items-center justify-center shrink-0">
                      <span className={`material-symbols-outlined ${f.color || 'text-primary'} text-[20px]`}>{f.icon || 'star'}</span>
                    </div>
                    <div>
                      <h4 className="text-on-surface font-medium text-sm">{f.title}</h4>
                      <p className="text-on-surface-variant text-xs mt-1">{f.desc}</p>
                    </div>
                  </div>
                ));
              })()}
            </div>
          </div>

        </aside>
        <div className="min-w-0 p-5 sm:p-8 lg:p-12 flex flex-col justify-center">
          <div className="max-w-md w-full mx-auto">
            <div className="mb-6 sm:mb-8">
              <h1 className="academy-page-title mb-2">
                {isEmailVerification ? 'Xác thực Email' : (is2FA ? 'Xác thực 2 bước' : (isLogin ? t.login : t.register))}
              </h1>
              <p className="text-on-surface-variant text-sm">
                {isEmailVerification ? 'Vui lòng nhập mã 6 số được gửi tới email của bạn.' : (is2FA ? 'Vui lòng nhập mã 6 số từ ứng dụng Google Authenticator của bạn.' : (isLogin ? t.login_sub : t.register_sub))}
              </p>
            </div>

            <form className="space-y-5" onSubmit={handleSubmit}>
              {errorMsg && (
                <div role="alert" className="p-3 bg-error-container/15 border border-error/30 rounded-md text-red-700 dark:text-red-300 text-sm flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px]">error</span>
                  {errorMsg}
                </div>
              )}

              {isEmailVerification ? (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-on-surface-variant ml-1" htmlFor="emailcode">Mã Xác Thực Email</label>
                  <div className="relative group">
                    <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant group-focus-within:text-secondary transition-colors">mark_email_read</span>
                    <input autoFocus className="w-full bg-surface border border-outline-variant rounded-md py-3.5 pl-12 pr-4 text-on-surface text-sm placeholder:text-on-surface-variant/50 focus:border-secondary focus:bg-surface-variant/50 transition-colors duration-150 ease-out motion-reduce:transition-none tracking-[0.5em] text-center font-mono text-xl" id="emailcode" placeholder="000000" type="text" maxLength={6} value={emailCode} onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, ''))} />
                  </div>
                </div>
              ) : is2FA ? (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-on-surface-variant ml-1" htmlFor="code">Mã Authenticator</label>
                  <div className="relative group">
                    <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant group-focus-within:text-secondary transition-colors">pin</span>
                    <input autoFocus className="w-full bg-surface border border-outline-variant rounded-md py-3.5 pl-12 pr-4 text-on-surface text-sm placeholder:text-on-surface-variant/50 focus:border-secondary focus:bg-surface-variant/50 transition-colors duration-150 ease-out motion-reduce:transition-none tracking-[0.5em] text-center font-mono text-xl" id="code" placeholder="000000" type="text" maxLength={6} value={twoFactorCode} onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, ''))} />
                  </div>
                </div>
              ) : (
                <>
                  {!isLogin && (
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-on-surface-variant ml-1" htmlFor="name">{t.name}</label>
                      <div className="relative group">
                        <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant group-focus-within:text-secondary transition-colors">badge</span>
                        <input className="w-full bg-surface border border-outline-variant rounded-md py-3.5 pl-12 pr-4 text-on-surface text-sm placeholder:text-on-surface-variant/50 focus:border-secondary focus:bg-surface-variant/50 transition-colors duration-150 ease-out motion-reduce:transition-none" id="name" placeholder={t.name_ph} type="text" value={name} onChange={(e) => setName(e.target.value)} />
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-on-surface-variant ml-1" htmlFor="email">{t.email}</label>
                    <div className="relative group">
                      <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant group-focus-within:text-secondary transition-colors">mail</span>
                      <input className="w-full bg-surface border border-outline-variant rounded-md py-3.5 pl-12 pr-4 text-on-surface text-sm placeholder:text-on-surface-variant/50 focus:border-secondary focus:bg-surface-variant/50 transition-colors duration-150 ease-out motion-reduce:transition-none" id="email" placeholder={t.email_ph} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between ml-1">
                      <label className="text-xs font-medium text-on-surface-variant" htmlFor="password">{t.password}</label>
                      {isLogin && <Link className="text-xs text-secondary hover:underline transition-colors duration-150 ease-out motion-reduce:transition-none" href="/forgot-password">{t.forgot_pw}</Link>}
                    </div>
                    <div className="relative group">
                      <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant group-focus-within:text-secondary transition-colors">lock</span>
                      <input className="w-full bg-surface border border-outline-variant rounded-md py-3.5 pl-12 pr-12 text-on-surface text-sm placeholder:text-on-surface-variant/50 focus:border-secondary focus:bg-surface-variant/50 transition-colors duration-150 ease-out motion-reduce:transition-none" id="password" placeholder="••••••••" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} />
                      <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={lang === 'vi' ? (showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu') : (showPassword ? 'Hide password' : 'Show password')} className="absolute inset-y-0 right-1 grid w-10 place-items-center text-on-surface-variant hover:text-on-surface">
                        <span className="material-symbols-outlined text-[18px]">{showPassword ? 'visibility_off' : 'visibility'}</span>
                      </button>
                    </div>
                  </div>
                </>
              )}

              
              {/* Turnstile Captcha */}
              {!(isEmailVerification || is2FA) && (
                <AuthTurnstile key={challenge.attempt} onToken={challenge.onToken} retry={challenge.reset} locale={lang} />
              )}

              <button type="submit" disabled={submittingCredentials || (!(isEmailVerification || is2FA) && !challenge.ready)} className="group mt-4 flex min-h-11 w-full items-center justify-center gap-2 px-4 py-3 text-sm font-semibold btn-primary disabled:opacity-50 disabled:cursor-not-allowed" style={{ color: '#FFFFFF' }}>
                  {(isEmailVerification || is2FA) ? 'Xác thực' : (isLogin ? t.continue : t.create)}
                  <span aria-hidden="true" className="material-symbols-outlined text-[18px] transition-transform duration-150 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none">arrow_forward</span>
              </button>
              
              {(isEmailVerification || is2FA) && (
                <button type="button" onClick={() => { setIsEmailVerification(false); setIs2FA(false); setTempToken(''); setEmailCode(''); setTwoFactorCode('') }} className="w-full text-center text-sm text-on-surface-variant hover:text-on-surface mt-2">
                  Quay lại
                </button>
              )}
            </form>

            {!(isEmailVerification || is2FA) && (
              <>
                <div className="mt-8 text-center">
                  <p className="text-sm text-on-surface-variant">
                    {isLogin ? t.no_account : t.has_account}
                    <button onClick={() => { setIsLogin(!isLogin); setErrorMsg('') }} className="text-secondary font-medium hover:underline underline-offset-4 ml-1">
                      {isLogin ? t.register_now : t.login_now}
                    </button>
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <footer className="mx-auto mt-6 text-center text-xs text-on-surface-variant">© 2026 TQ Academy</footer>

    </main>
  )
}
