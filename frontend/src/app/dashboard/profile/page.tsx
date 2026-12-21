'use client'

import React, { useEffect, useState } from 'react'
import SuccessModal from '@/components/ui/SuccessModal'
import { useRole } from '@/context/RoleContext'
import { getAcademicRoleMeta } from '@/lib/constants'

type Tab = 'info' | 'security' | 'password'

export default function ProfilePage() {
  const [activeTab, setActiveTab] = useState<Tab>('info')

  const [showModal, setShowModal] = useState(false)
  const [modalTitle, setModalTitle] = useState('')
  const [modalMessage, setModalMessage] = useState('')

  const [showEmailModal, setShowEmailModal] = useState(false)
  const [emailCode, setEmailCode] = useState('')
  const [isSendingEmail, setIsSendingEmail] = useState(false)

  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordError, setPasswordError] = useState('')

  const [loginLogs, setLoginLogs] = useState<any[]>([])
  const [qrCodeUrl, setQrCodeUrl] = useState('')
  const [twoFactorSecret, setTwoFactorSecret] = useState('')
  const [twoFactorCode, setTwoFactorCode] = useState('')
  const [show2FAModal, setShow2FAModal] = useState(false)
  const [is2FAEnabled, setIs2FAEnabled] = useState(false)
  const [selectedLog, setSelectedLog] = useState<any>(null)

  const { user, role, refreshUser } = useRole()
  const roleMeta = getAcademicRoleMeta(role)

  const [name, setName] = useState(user?.name || '')
  const [phone, setPhone] = useState(user?.phone || '')

  useEffect(() => {
    if (user?.name) setName(user.name)
    if (user?.phone) setPhone(user.phone)
    if (user?.isTwoFactorEnabled !== undefined) setIs2FAEnabled(user.isTwoFactorEnabled)
  }, [user])

  useEffect(() => {
    if (activeTab !== 'security') return
    const fetchLogs = async () => {
      try {
        const token = localStorage.getItem('tq_token')
        const res = await fetch('/api/auth/login-logs', { credentials: 'include',
          headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        })
        const data = await res.json()
        if (data.success) setLoginLogs(data.logs)
      } catch (err) {
        console.error('Failed to fetch login logs', err)
      }
    }
    void fetchLogs()
  }, [activeTab])

  const formatDate = (isoStr: string | undefined) => {
    if (!isoStr) return ''
    const date = new Date(isoStr)
    return date.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
  }

  const initials = (user?.name || user?.email || 'TQ')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()

  const handleUpdateInfo = async () => {
    if (!name.trim()) return
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch('/api/auth/profile', { credentials: 'include',
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ name: name.trim(), phone }),
      })
      const data = await res.json()
      if (data.success) {
        await refreshUser()
        setModalTitle('Cập nhật thành công')
        setModalMessage('Thông tin tài khoản của bạn đã được lưu lại.')
        setShowModal(true)
      } else {
        alert(data.error || 'Lỗi cập nhật')
      }
    } catch {
      alert('Lỗi kết nối')
    }
  }

  const handleSendVerificationEmail = async () => {
    setIsSendingEmail(true)
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch('/api/auth/send-verification', { credentials: 'include',
        method: 'POST',
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      })
      const data = await res.json()
      if (data.success) {
        setEmailCode('')
        setShowEmailModal(true)
      } else {
        alert(data.error || 'Gửi email thất bại')
      }
    } catch {
      alert('Lỗi kết nối máy chủ')
    } finally {
      setIsSendingEmail(false)
    }
  }

  const handleVerifyEmail = async () => {
    if (!emailCode || emailCode.length !== 6) {
      alert('Vui lòng nhập mã 6 số!')
      return
    }
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch('/api/auth/verify-email', { credentials: 'include',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ code: emailCode }),
      })
      const data = await res.json()
      if (data.success) {
        setShowEmailModal(false)
        await refreshUser()
        setModalTitle('Xác thực thành công')
        setModalMessage('Email của bạn đã được xác thực.')
        setShowModal(true)
      } else {
        alert(data.error || 'Mã xác nhận không đúng')
      }
    } catch {
      alert('Lỗi kết nối')
    }
  }

  const handleEnable2FA = async () => {
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch('/api/auth/2fa/generate', { credentials: 'include',
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      })
      const data = await res.json()
      if (data.success) {
        setQrCodeUrl(data.qrImageUrl)
        setTwoFactorSecret(data.secret)
        setTwoFactorCode('')
        setShow2FAModal(true)
      } else {
        alert(data.error || 'Không thể khởi tạo 2FA')
      }
    } catch {
      alert('Lỗi kết nối')
    }
  }

  const handleConfirm2FA = async () => {
    if (!twoFactorCode || twoFactorCode.length !== 6) {
      alert('Vui lòng nhập mã 6 số hợp lệ')
      return
    }
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch('/api/auth/2fa/enable', { credentials: 'include',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ token: twoFactorCode }),
      })
      const data = await res.json()
      if (data.success) {
        setShow2FAModal(false)
        setIs2FAEnabled(true)
        setModalTitle('Đã bật bảo mật 2 lớp')
        setModalMessage('Tài khoản của bạn đã được bảo vệ bằng ứng dụng xác thực.')
        setShowModal(true)
      } else {
        alert(data.error || 'Mã không đúng')
      }
    } catch {
      alert('Lỗi kết nối')
    }
  }

  const handleDisable2FA = async () => {
    const code = prompt('Nhập mã Authenticator hiện tại để tắt bảo mật 2 lớp:')
    if (!code) return
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch('/api/auth/2fa/disable', { credentials: 'include',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ token: code }),
      })
      const data = await res.json()
      if (data.success) {
        setIs2FAEnabled(false)
        setModalTitle('Đã tắt bảo mật 2 lớp')
        setModalMessage('Tính năng bảo mật 2 lớp đã được tắt.')
        setShowModal(true)
      } else {
        alert(data.error || 'Mã không đúng')
      }
    } catch {
      alert('Lỗi kết nối')
    }
  }

  const handleChangePassword = async () => {
    if (!oldPassword || !newPassword || !confirmPassword) {
      setPasswordError('Vui lòng nhập đầy đủ thông tin.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Mật khẩu xác nhận không khớp.')
      return
    }
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch('/api/auth/password', { credentials: 'include',
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ oldPassword, newPassword }),
      })
      const data = await res.json()
      if (data.success) {
        setPasswordError('')
        setOldPassword('')
        setNewPassword('')
        setConfirmPassword('')
        setModalTitle('Đổi mật khẩu thành công')
        setModalMessage('Mật khẩu mới đã được lưu an toàn.')
        setShowModal(true)
      } else {
        setPasswordError(data.error || 'Lỗi đổi mật khẩu')
      }
    } catch {
      setPasswordError('Lỗi kết nối máy chủ')
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="academy-page-title text-on-surface">Hồ sơ cá nhân</h1>
        <p className="mt-1 text-[13px] text-on-surface-variant">
          Quản lý thông tin tài khoản, bảo mật 2 lớp và mật khẩu đăng nhập.
        </p>
      </div>

      {/* Clean Underline Tabs */}
      <div className="flex gap-1.5 overflow-x-auto border-b border-outline-variant/80">
        {(
          [
            ['info', 'Thông tin tài khoản', 'person'],
            ['security', 'Bảo mật & Nhật ký', 'shield_lock'],
            ['password', 'Đổi mật khẩu', 'key'],
          ] as const
        ).map(([key, label, icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`shrink-0 inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-[13px] font-semibold transition-colors ${
              activeTab === key
                ? 'border-primary text-primary'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">{icon}</span>
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Main Column */}
        <div className="lg:col-span-8 space-y-5">
          {activeTab === 'info' && (
            <section className="tq-card p-5 sm:p-6 space-y-5">
              <h2 className="text-[15px] font-bold text-on-surface">Thông tin cơ bản</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1.5">
                    Mã học viên
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={user?.studentCode || 'Chưa cấp (tự sinh khi được cấp hoặc mua khóa học)'}
                    className="w-full rounded-xl border border-outline-variant bg-background px-3.5 py-2.5 text-sm font-mono text-on-surface-variant focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1.5" htmlFor="profile-name">
                    Họ tên
                  </label>
                  <input
                    id="profile-name"
                    autoComplete="name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-outline-variant bg-background px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1.5" htmlFor="profile-phone">
                    Số điện thoại
                  </label>
                  <input
                    id="profile-phone"
                    autoComplete="tel"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Nhập số điện thoại"
                    className="w-full rounded-xl border border-outline-variant bg-background px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1.5" htmlFor="profile-email">
                    Email
                  </label>
                  <div className="relative">
                    <input
                      id="profile-email"
                      type="email"
                      value={user?.email || ''}
                      readOnly
                      className="w-full rounded-xl border border-outline-variant bg-background pl-3.5 pr-28 py-2.5 text-sm text-on-surface-variant focus:outline-none"
                    />
                    {user?.isEmailVerified ? (
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        <span className="material-symbols-outlined text-[16px]">check_circle</span>
                        Đã xác thực
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleSendVerificationEmail}
                        disabled={isSendingEmail}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-lg bg-primary-container px-2.5 py-1.5 text-xs font-semibold text-on-primary-container hover:brightness-95 disabled:opacity-50"
                      >
                        {isSendingEmail ? 'Đang gửi…' : 'Xác thực'}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-outline-variant/70">
                <button
                  type="button"
                  onClick={handleUpdateInfo}
                  className="btn-primary h-9 px-5 rounded-xl text-xs font-semibold"
                >
                  Lưu thay đổi
                </button>
              </div>
            </section>
          )}

          {activeTab === 'security' && (
            <>
              <section className="tq-card p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[15px] font-bold text-on-surface">
                      Xác minh 2 bước (Google Authenticator)
                    </h2>
                    <p className="mt-0.5 text-xs text-on-surface-variant">
                      Thêm lớp bảo vệ bằng mã 6 số mỗi khi đăng nhập.
                    </p>
                  </div>
                  {is2FAEnabled ? (
                    <button
                      type="button"
                      onClick={handleDisable2FA}
                      className="rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/30 px-4 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:brightness-95"
                    >
                      Tắt 2FA
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleEnable2FA}
                      className="btn-primary h-9 px-4 rounded-xl text-xs font-semibold"
                    >
                      Bật xác thực 2 bước
                    </button>
                  )}
                </div>

                {is2FAEnabled ? (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    <span className="material-symbols-outlined text-[18px]">verified_user</span>
                    Tài khoản đang được bảo vệ bằng xác thực 2 yếu tố.
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-xl border border-[#f05a28]/25 bg-[#fff0e7] dark:bg-[#f05a28]/15 px-4 py-3 text-xs font-medium text-[#c9471a] dark:text-[#ff9c78]">
                    <span className="material-symbols-outlined text-[18px]">info</span>
                    Tài khoản của bạn chưa bật bảo mật 2 lớp.
                  </div>
                )}
              </section>

              <section className="tq-card overflow-hidden">
                <div className="border-b border-outline-variant/80 px-5 py-3.5">
                  <h2 className="text-[14.5px] font-bold text-on-surface">Nhật ký đăng nhập</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="border-b border-outline-variant/75 bg-background/70 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                      <tr>
                        <th className="px-5 py-2.5">Thời gian</th>
                        <th className="px-4 py-2.5">Thiết bị</th>
                        <th className="px-4 py-2.5">Địa chỉ IP</th>
                        <th className="px-5 py-2.5 text-right">Chi tiết</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/65">
                      {loginLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-background/60 transition-colors">
                          <td className="px-5 py-3 whitespace-nowrap text-on-surface tabular-nums text-xs">
                            {formatDate(log.createdAt)}
                          </td>
                          <td className="px-4 py-3 text-xs text-on-surface-variant max-w-[260px] truncate">
                            {log.device}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap font-mono text-xs text-on-surface-variant">
                            {log.ip}
                          </td>
                          <td className="px-5 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedLog(log)}
                              className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1 text-xs font-semibold text-on-surface hover:border-primary hover:text-primary"
                            >
                              Xem
                            </button>
                          </td>
                        </tr>
                      ))}
                      {loginLogs.length === 0 && (
                        <tr>
                          <td colSpan={4} className="px-5 py-8 text-center text-xs text-on-surface-variant">
                            Chưa có dữ liệu nhật ký đăng nhập.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}

          {activeTab === 'password' && (
            <section className="tq-card p-5 sm:p-6 space-y-4">
              <h2 className="text-[15px] font-bold text-on-surface">Đổi mật khẩu</h2>
              <div className="space-y-4 max-w-md">
                {passwordError && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs font-medium text-rose-600 dark:text-rose-400">
                    {passwordError}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1.5" htmlFor="current-password">
                    Mật khẩu hiện tại
                  </label>
                  <input
                    id="current-password"
                    autoComplete="current-password"
                    type="password"
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    placeholder="Nhập mật khẩu cũ"
                    className="w-full rounded-xl border border-outline-variant bg-background px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1.5" htmlFor="new-password">
                    Mật khẩu mới
                  </label>
                  <input
                    id="new-password"
                    autoComplete="new-password"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Nhập mật khẩu mới"
                    className="w-full rounded-xl border border-outline-variant bg-background px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1.5" htmlFor="confirm-password">
                    Xác nhận mật khẩu mới
                  </label>
                  <input
                    id="confirm-password"
                    autoComplete="new-password"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Nhập lại mật khẩu mới"
                    className="w-full rounded-xl border border-outline-variant bg-background px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={handleChangePassword}
                    className="btn-primary h-9 px-5 rounded-xl text-xs font-semibold"
                  >
                    Cập nhật mật khẩu
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Summary Card */}
        <aside className="lg:col-span-4">
          <div className="tq-card overflow-hidden">
            <div className="flex flex-col items-center bg-primary-container/60 px-5 py-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#086fb5] text-lg font-bold !text-white shadow-sm">
                {initials}
              </div>
              <h2 className="mt-3 text-base font-bold text-on-surface break-words">
                {user?.name || 'Thành viên'}
              </h2>
              <p className="mt-0.5 text-xs text-on-surface-variant truncate max-w-full">
                {user?.email}
              </p>
              <span className={`mt-2.5 inline-flex rounded-md border px-2.5 py-0.5 text-[11px] font-semibold ${roleMeta.badgeClass}`}>
                {roleMeta.label}
              </span>
            </div>
            <dl className="divide-y divide-outline-variant/70 px-5 py-2 text-xs">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-on-surface-variant">Bảo mật 2 lớp</dt>
                <dd className={`font-semibold ${is2FAEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-on-surface-variant'}`}>
                  {is2FAEnabled ? 'Đã bật' : 'Chưa bật'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-on-surface-variant">Ngày tham gia</dt>
                <dd className="font-semibold tabular-nums text-on-surface">
                  {formatDate(user?.createdAt) || '—'}
                </dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>

      <SuccessModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        onContinue={() => setShowModal(false)}
        title={modalTitle}
        message={modalMessage}
      />

      {/* 2FA Setup Modal */}
      {show2FAModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4">
          <div className="bg-surface border border-outline-variant rounded-2xl w-full max-w-md shadow-2xl p-6 relative space-y-4">
            <button
              type="button"
              onClick={() => setShow2FAModal(false)}
              className="absolute top-4 right-4 text-on-surface-variant hover:text-on-surface"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
            <div>
              <h3 className="text-base font-bold text-on-surface">Bật Google Authenticator</h3>
              <p className="mt-1 text-xs text-on-surface-variant">
                Quét mã QR bằng Google Authenticator hoặc Authy rồi nhập mã 6 số để kích hoạt.
              </p>
            </div>
            <div className="flex justify-center bg-white p-4 rounded-xl border border-outline-variant">
              <img src={qrCodeUrl} alt="2FA QR Code" className="w-44 h-44" />
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-outline-variant bg-background px-3 py-2">
              <code className="text-xs font-mono text-primary flex-1 tracking-wider text-center">
                {twoFactorSecret}
              </code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(twoFactorSecret).catch(() => {})
                  alert('Đã sao chép mã thiết lập!')
                }}
                className="text-on-surface-variant hover:text-primary p-1"
                title="Sao chép mã"
              >
                <span className="material-symbols-outlined text-[18px]">content_copy</span>
              </button>
            </div>
            <input
              type="text"
              maxLength={6}
              value={twoFactorCode}
              onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, ''))}
              className="w-full rounded-xl border border-outline-variant bg-background px-4 py-2.5 text-center text-xl tracking-[0.45em] font-mono text-on-surface focus:border-primary focus:outline-none"
              placeholder="000000"
            />
            <button
              type="button"
              onClick={handleConfirm2FA}
              className="btn-primary w-full h-10 rounded-xl text-xs font-semibold"
            >
              Xác nhận &amp; Bật 2FA
            </button>
          </div>
        </div>
      )}

      {/* Email Verification Modal */}
      {showEmailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4">
          <div className="bg-surface border border-outline-variant rounded-2xl w-full max-w-sm shadow-2xl p-6 relative text-center space-y-4">
            <button
              type="button"
              onClick={() => setShowEmailModal(false)}
              className="absolute top-4 right-4 text-on-surface-variant hover:text-on-surface"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-container text-primary">
              <span className="material-symbols-outlined text-2xl">mark_email_read</span>
            </div>
            <div>
              <h3 className="text-base font-bold text-on-surface">Nhập mã xác thực email</h3>
              <p className="mt-1 text-xs text-on-surface-variant">
                Nhập mã 6 số vừa được gửi tới hộp thư của bạn.
              </p>
            </div>
            <input
              type="text"
              maxLength={6}
              value={emailCode}
              onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, ''))}
              className="w-full rounded-xl border border-outline-variant bg-background px-4 py-2.5 text-center text-xl tracking-[0.45em] font-mono text-on-surface focus:border-primary focus:outline-none"
              placeholder="000000"
            />
            <button
              type="button"
              onClick={handleVerifyEmail}
              className="btn-primary w-full h-10 rounded-xl text-xs font-semibold"
            >
              Xác thực Email
            </button>
          </div>
        </div>
      )}

      {/* Login Log Detail Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4">
          <div className="bg-surface border border-outline-variant rounded-2xl w-full max-w-md shadow-2xl p-6 relative space-y-4">
            <button
              type="button"
              onClick={() => setSelectedLog(null)}
              className="absolute top-4 right-4 text-on-surface-variant hover:text-on-surface"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
            <h3 className="text-base font-bold text-on-surface">Chi tiết đăng nhập</h3>
            <dl className="space-y-3 text-xs">
              <div>
                <dt className="text-on-surface-variant">Thời gian</dt>
                <dd className="mt-0.5 font-semibold text-on-surface">{formatDate(selectedLog.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-on-surface-variant">Thiết bị / Trình duyệt</dt>
                <dd className="mt-0.5 font-medium text-on-surface break-all">{selectedLog.device}</dd>
              </div>
              <div>
                <dt className="text-on-surface-variant">Địa chỉ IP</dt>
                <dd className="mt-0.5 font-mono font-semibold text-on-surface">{selectedLog.ip}</dd>
              </div>
            </dl>
            <button
              type="button"
              onClick={() => setSelectedLog(null)}
              className="btn-primary w-full h-9 rounded-xl text-xs font-semibold"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
