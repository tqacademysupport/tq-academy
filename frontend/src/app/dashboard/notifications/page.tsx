'use client'

import { isLearningNotice } from '@/lib/legacyPayments'
import React, { useCallback, useEffect, useState } from 'react'
import { useRole } from '@/context/RoleContext'
import { useCourses } from '@/hooks/useCourses'
import { teachableCourses } from '@/lib/teachableCourses'
import EmailTemplatePreview from '@/components/EmailTemplatePreview'
import { fetchNotifications, invalidateClientCache } from '@/lib/clientCache'

interface EmailLogItem {
  id: string
  toEmail: string
  subject: string
  type: string
  status: 'SENT' | 'FAILED' | 'SKIPPED'
  error?: string | null
  createdAt: string
}

export default function NotificationsPage() {
  const { role, user } = useRole()
  const { courses } = useCourses()
  const isStaff = role === 'ADMIN' || role === 'INSTRUCTOR'

  const [notifications, setNotifications] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [targetCourseId, setTargetCourseId] = useState('ALL')
  const [sendEmail, setSendEmail] = useState(true)
  const [isSending, setIsSending] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [smtpConfigured, setSmtpConfigured] = useState<boolean>(false)
  const [smtpEmailMasked, setSmtpEmailMasked] = useState('')
  const [emailLogs, setEmailLogs] = useState<EmailLogItem[]>([])
  const [showEmailPreview, setShowEmailPreview] = useState<boolean>(false)

  const isInstructor = role === 'INSTRUCTOR'
  const targetCourses = teachableCourses(courses, role, user?.id)
  const effectiveTarget = !isInstructor
    ? targetCourseId
    : targetCourses.some((c) => c.id === targetCourseId)
    ? targetCourseId
    : targetCourses[0]?.id ?? ''

  const loadAll = useCallback(
    async (force = false) => {
      try {
        const token = localStorage.getItem('tq_token')
        const headers = { ...(token ? { Authorization: `Bearer ${token}` } : {}) }

        const [myNotifsRes, logsRes] = await Promise.all([
          fetch('/api/my/notifications?limit=50', { credentials: 'include', headers, cache: 'no-store' }),
          isStaff
            ? fetch('/api/academic/email-logs', { credentials: 'include', headers, cache: 'no-store' })
            : Promise.resolve(null),
        ])

        const adminData = myNotifsRes.ok
          ? (await myNotifsRes.json().catch(() => ({})))?.items
          : await fetchNotifications({ token, force })

        let allNotifs: any[] = []

        if (Array.isArray(adminData)) {
          allNotifs = adminData.filter(isLearningNotice).map((a: any) => ({
            ...a,
            desc: a.title,
            type: a.type || 'ADMIN_INFO',
            isRead: Boolean(a.isRead),
            dateObj: new Date(a.createdAt),
            time: new Intl.DateTimeFormat('vi-VN', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            }).format(new Date(a.createdAt)),
          }))
        }

        if (logsRes && logsRes.ok) {
          const logData = await logsRes.json()
          setSmtpConfigured(Boolean(logData.smtpConfigured))
          setSmtpEmailMasked(logData.smtpEmailMasked || '')
          setEmailLogs(Array.isArray(logData.logs) ? logData.logs : [])
        }

        allNotifs.sort((a, b) => b.dateObj.getTime() - a.dateObj.getTime())
        setNotifications(allNotifs)
      } catch (err) {
        console.error(err)
      } finally {
        setLoading(false)
      }
    },
    [isStaff]
  )

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !content.trim() || !effectiveTarget) return
    const token = localStorage.getItem('tq_token')
    setIsSending(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/academic/send-announcement', { credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          title: title.trim(),
          content: content.trim(),
          courseId: effectiveTarget,
          sendEmail,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Không thể gửi thông báo.' })
        return
      }
      setTitle('')
      setContent('')
      const sum = data.emailSummary
      let mailText = ''
      if (sendEmail && sum) {
        if (sum.sent > 0) mailText = ` Đã gửi Email tới ${sum.sent}/${sum.total} học viên.`
        else if (sum.total === 0) mailText = ' Không có học viên nào trong nhóm nhận email.'
        else if (sum.reason) mailText = ` ${sum.reason}`
      }
      setFeedback({ type: 'success', text: `Đã đăng thông báo học vụ.${mailText}` })
      invalidateClientCache('/api/notifications')
      await loadAll(true)
    } catch {
      setFeedback({ type: 'error', text: 'Lỗi kết nối tới máy chủ.' })
    } finally {
      setIsSending(false)
    }
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length

  return (
    <div className="space-y-5">
      <div>
        <h1 className="academy-page-title text-on-surface">Thông báo học vụ &amp; Email</h1>
        <p className="text-[13px] text-on-surface-variant mt-1">
          {isStaff
            ? 'Gửi thông báo tới học viên trên hệ thống đồng thời báo trực tiếp qua email.'
            : 'Theo dõi thông báo lịch học, bài tập và cập nhật mới từ trung tâm.'}
        </p>
      </div>

      {isStaff && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form onSubmit={handleSendAnnouncement} className="lg:col-span-8 tq-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[14.5px] font-bold text-on-surface">
                Soạn thông báo gửi học viên
              </h2>
              <span
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                  smtpConfigured
                    ? 'bg-primary-container text-on-primary-container'
                    : 'bg-[#fff0e7] text-[#c9471a] dark:bg-[#f05a28]/15 dark:text-[#ff9c78]'
                }`}
              >
                {smtpConfigured
                  ? `Email sẵn sàng (${smtpEmailMasked || 'no-reply@tqacademy.click'})`
                  : 'Chưa cấu hình dịch vụ Email'}
              </span>
            </div>

            {feedback && (
              <div
                className={`p-3 rounded-xl border text-xs font-semibold ${
                  feedback.type === 'success'
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1.5">
                  Tiêu đề thông báo *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: Lịch khai giảng tuần mới & lưu ý chuẩn bị bài"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1.5">
                  Phạm vi gửi
                </label>
                <select
                  value={effectiveTarget}
                  onChange={(e) => setTargetCourseId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                >
                  {!isInstructor && <option value="ALL">Toàn bộ học viên trung tâm</option>}
                  {isInstructor && targetCourses.length === 0 && (
                    <option value="">Bạn chưa được phân công khóa học nào</option>
                  )}
                  {targetCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      Chỉ học viên khóa: {c.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1.5">
                Nội dung thông báo *
              </label>
              <textarea
                rows={3}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Nhập nội dung chi tiết thông báo lịch học, tài liệu hoặc thay đổi giờ học..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                required
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-on-surface cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendEmail}
                    onChange={(e) => setSendEmail(e.target.checked)}
                    className="rounded accent-[#086fb5]"
                  />
                  Đồng thời gửi Email tới học viên
                </label>
                <button
                  type="button"
                  onClick={() => setShowEmailPreview((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {showEmailPreview ? 'visibility_off' : 'visibility'}
                  </span>
                  {showEmailPreview ? 'Ẩn xem trước Email' : 'Xem trước Email'}
                </button>
              </div>
              <button
                type="submit"
                disabled={isSending || !effectiveTarget}
                className="btn-primary h-9 px-4 rounded-xl text-xs font-semibold disabled:opacity-50"
              >
                {isSending ? 'Đang gửi…' : 'Đăng & gửi thông báo'}
              </button>
            </div>

            {showEmailPreview && (
              <div className="pt-2">
                <EmailTemplatePreview
                  compact
                  badge="THÔNG BÁO LỚP HỌC"
                  subject={
                    title.trim()
                      ? `[TQ ACADEMY] ${title.trim()}`
                      : '[TQ ACADEMY] Lịch khai giảng tuần mới & lưu ý chuẩn bị bài'
                  }
                  greeting="Chào học viên TQ Academy,"
                  message={
                    content.trim() ||
                    'Ban Đào tạo gửi tới bạn thông báo học vụ mới. Vui lòng đăng nhập Cổng học viên để xem chi tiết lịch học trực tuyến và học liệu đính kèm.'
                  }
                  calloutTitle="Phạm vi áp dụng"
                  calloutContent={
                    effectiveTarget === 'ALL'
                      ? 'Toàn bộ học viên đang theo học tại TQ Academy'
                      : `Học viên khóa: ${targetCourses.find((c) => c.id === effectiveTarget)?.title || 'chưa chọn'}`
                  }
                  ctaLabel="Mở Cổng Học viên TQ Academy"
                  ctaHref="https://tqacademy.click/dashboard"
                />
              </div>
            )}
          </form>

          {/* Recent Email Logs */}
          <aside className="lg:col-span-4 tq-card p-5 space-y-3">
            <h2 className="text-sm font-bold text-on-surface flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-primary">mail</span>
              Lịch sử gửi Email
            </h2>
            {!smtpConfigured && (
              <p className="text-[11.5px] text-[#c9471a] dark:text-[#ff9c78] bg-[#fff0e7] dark:bg-[#f05a28]/15 border border-[#f05a28]/25 rounded-xl p-3 leading-relaxed">
                Hệ thống gửi Email kích hoạt khi cấu hình <code>RESEND_API_KEY</code> hoặc SMTP máy chủ.
              </p>
            )}
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {emailLogs.length === 0 ? (
                <p className="text-xs text-on-surface-variant py-6 text-center">
                  Chưa có lượt gửi email nào.
                </p>
              ) : (
                emailLogs.slice(0, 12).map((log) => (
                  <div
                    key={log.id}
                    className="p-3 rounded-xl bg-background border border-outline-variant/75 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-on-surface truncate">{log.toEmail}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                          log.status === 'SENT'
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : log.status === 'FAILED'
                            ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                            : 'bg-[#fff0e7] text-[#c9471a]'
                        }`}
                      >
                        {log.status === 'SENT' ? 'Đã gửi' : log.status === 'FAILED' ? 'Lỗi' : 'Bỏ qua'}
                      </span>
                    </div>
                    <div className="text-[11px] text-on-surface-variant truncate">{log.subject}</div>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Notifications Feed */}
      <section className="tq-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/80 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <h2 className="text-[14.5px] font-bold text-on-surface">Bảng tin thông báo</h2>
            {unreadCount > 0 && (
              <span className="rounded-full bg-[#fff0e7] dark:bg-[#f05a28]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#c9471a] dark:text-[#ff9c78] tabular-nums">
                {unreadCount} chưa đọc
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={async () => {
                const token = localStorage.getItem('tq_token')
                const res = await fetch('/api/my/notifications/read-all', { credentials: 'include',
                  method: 'POST',
                  headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
                })
                if (res.ok) {
                  setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })))
                  invalidateClientCache('/api/notifications')
                }
              }}
              className="rounded-lg border border-outline-variant bg-surface px-3 py-1.5 text-xs font-semibold text-primary hover:border-primary transition-colors"
            >
              Đọc tất cả
            </button>
          )}
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-on-surface-variant">Đang tải thông báo…</div>
        ) : notifications.length === 0 ? (
          <div className="py-12 text-center text-xs text-on-surface-variant">
            Chưa có thông báo nào.
          </div>
        ) : (
          <div className="divide-y divide-outline-variant/65">
            {notifications.map((n, i) => (
              <div
                key={n.id || i}
                className={`px-5 py-4 flex items-start gap-3.5 transition-colors ${
                  !n.isRead ? 'bg-primary-container/25' : ''
                }`}
              >
                <div className="w-9 h-9 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[18px]">campaign</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="text-[13.5px] font-semibold text-on-surface flex items-center gap-2">
                      {!n.isRead && (
                        <span
                          className="inline-block h-2 w-2 rounded-full bg-[#f05a28] shrink-0"
                          aria-label="Chưa đọc"
                        />
                      )}
                      <span>{n.desc || n.title}</span>
                    </h3>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-[11px] text-on-surface-variant tabular-nums">
                        {n.time}
                      </span>
                      {!n.isRead && n.id && (
                        <button
                          type="button"
                          onClick={async () => {
                            const token = localStorage.getItem('tq_token')
                            const res = await fetch(
                              `/api/my/notifications/${encodeURIComponent(n.id)}/read`,
                              { credentials: 'include',
                                method: 'POST',
                                headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
                              }
                            )
                            if (res.ok) {
                              setNotifications((prev) =>
                                prev.map((item) =>
                                  item.id === n.id ? { ...item, isRead: true } : item
                                )
                              )
                              invalidateClientCache('/api/notifications')
                            }
                          }}
                          className="text-[11px] font-semibold text-primary hover:underline"
                        >
                          Đã đọc
                        </button>
                      )}
                    </div>
                  </div>
                  {n.content && (
                    <p className="text-xs text-on-surface-variant mt-1 whitespace-pre-line leading-relaxed">
                      {n.content}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
