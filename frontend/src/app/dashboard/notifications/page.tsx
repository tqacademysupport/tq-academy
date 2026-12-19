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

  // Staff announcement + Gmail state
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
  // Giảng viên không được gửi toàn trung tâm: mặc định là khóa đầu tiên mình phụ trách.
  const effectiveTarget = !isInstructor
    ? targetCourseId
    : targetCourses.some((c) => c.id === targetCourseId)
      ? targetCourseId
      : targetCourses[0]?.id ?? ''

  const loadAll = useCallback(async (force = false) => {
    try {
      const token = localStorage.getItem('tq_token')
      if (!token) return
      const headers = { Authorization: `Bearer ${token}` }

      const [myNotifsRes, logsRes] = await Promise.all([
        fetch('/api/my/notifications?limit=50', { headers, cache: 'no-store' }),
        isStaff ? fetch('/api/academic/email-logs', { headers, cache: 'no-store' }) : Promise.resolve(null),
      ])

      const adminData = myNotifsRes.ok
        ? (await myNotifsRes.json().catch(() => ({})))?.items
        : await fetchNotifications({ token, force })

      let allNotifs: any[] = []

      if (Array.isArray(adminData)) {
        allNotifs = [
          ...allNotifs,
          ...adminData.filter(isLearningNotice).map((a: any) => ({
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
          })),
        ]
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
  }, [isStaff])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !content.trim() || !effectiveTarget) return
    const token = localStorage.getItem('tq_token')
    if (!token) return
    setIsSending(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/academic/send-announcement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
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
        if (sum.sent > 0) {
          mailText = ` Đã gửi Gmail tới ${sum.sent}/${sum.total} học viên.`
        } else if (sum.total === 0) {
          mailText = ' Không có học viên nào trong nhóm nhận email.'
        } else if (sum.reason) {
          mailText = ` ${sum.reason}`
        }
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
          Thông báo học vụ &amp; Báo Gmail
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          {isStaff
            ? 'Gửi thông báo tới học viên trên hệ thống đồng thời báo trực tiếp qua Gmail và theo dõi lịch sử gửi.'
            : 'Theo dõi thông báo mới từ trung tâm, giảng viên và lịch sử giao dịch học phí.'}
        </p>
      </div>

      {/* Staff Send Announcement + Gmail Status */}
      {isStaff && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSendAnnouncement}
            className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Soạn thông báo gửi học viên
              </h2>
              <span
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${
                  smtpConfigured
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                    : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300'
                }`}
              >
                {smtpConfigured ? `Email học vụ sẵn sàng (${smtpEmailMasked || 'no-reply@tqacademy.click'})` : 'Chưa kết nối dịch vụ gửi Email'}
              </span>
            </div>

            {feedback && (
              <div
                className={`p-3.5 rounded-xl border text-xs font-semibold ${
                  feedback.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 text-emerald-800 dark:text-emerald-200'
                    : 'bg-red-50 dark:bg-red-500/15 border-red-200 text-red-700 dark:text-red-300'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Tiêu đề thông báo *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: Lịch khai giảng tuần mới & lưu ý chuẩn bị bài"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Phạm vi gửi
                </label>
                <select
                  value={effectiveTarget}
                  onChange={(e) => setTargetCourseId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                >
                  {!isInstructor && <option value="ALL">Toàn bộ học viên trung tâm</option>}
                  {isInstructor && targetCourses.length === 0 && (
                    <option value="">Bạn chưa được phân công khóa học nào</option>
                  )}
                  {targetCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      Chỉ học viên lớp: {c.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Nội dung thông báo *
              </label>
              <textarea
                rows={3}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Nhập nội dung chi tiết thông báo lịch học, tài liệu hoặc thay đổi giờ học..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                required
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendEmail}
                    onChange={(e) => setSendEmail(e.target.checked)}
                    className="rounded text-[#102A4C]"
                  />
                  Đồng thời gửi Email tới hộp thư học viên
                </label>
                <button
                  type="button"
                  onClick={() => setShowEmailPreview((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#3385F0] hover:underline"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {showEmailPreview ? 'visibility_off' : 'visibility'}
                  </span>
                  {showEmailPreview ? 'Ẩn xem trước Email' : 'Xem trước giao diện Email'}
                </button>
              </div>
              <button
                type="submit"
                disabled={isSending || !effectiveTarget}
                style={{ color: '#FFFFFF' }}
                className="px-5 py-2.5 rounded-xl bg-[#102A4C] hover:bg-[#183B68] text-white text-sm font-bold disabled:opacity-50"
              >
                {isSending ? 'Đang gửi...' : 'Đăng & gửi thông báo'}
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
                    'Ban Đào tạo gửi tới bạn thông báo học vụ mới. Vui lòng đăng nhập Cổng học viên để xem chi tiết lịch học trực tuyến, học liệu đính kèm và chuẩn bị bài trước giờ lên lớp.'
                  }
                  calloutTitle="Phạm vi áp dụng"
                  calloutContent={
                    effectiveTarget === 'ALL'
                      ? 'Toàn bộ học viên đang theo học tại TQ Academy'
                      : `Học viên lớp: ${targetCourses.find((c) => c.id === effectiveTarget)?.title || 'chưa chọn'}`
                  }
                  ctaLabel="Mở Cổng Học viên TQ Academy"
                  ctaHref="https://tqacademy.click/dashboard"
                />
              </div>
            )}
          </form>

          {/* Recent Email Logs */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-emerald-700 dark:text-emerald-400">mail</span>
              Lịch sử gửi Gmail gần đây
            </h2>
            {!smtpConfigured && (
              <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl p-3 leading-relaxed">
                Hệ thống gửi Email tự động kích hoạt khi máy chủ cấu hình khóa <code>RESEND_API_KEY</code> (<code>no-reply@tqacademy.click</code>) hoặc tài khoản SMTP.
              </p>
            )}
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {emailLogs.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">Chưa có lượt gửi email nào.</p>
              ) : (
                emailLogs.slice(0, 12).map((log) => (
                  <div
                    key={log.id}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800 dark:text-slate-100 truncate">{log.toEmail}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                          log.status === 'SENT'
                            ? 'bg-emerald-100 text-emerald-800'
                            : log.status === 'FAILED'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {log.status === 'SENT' ? 'Đã gửi' : log.status === 'FAILED' ? 'Lỗi' : 'Chưa SMTP'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">{log.subject}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Notifications Feed */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Bảng tin thông báo
            </h2>
            {notifications.some((n) => !n.isRead) && (
              <span className="rounded-full bg-rose-100 dark:bg-rose-950/60 px-2.5 py-0.5 text-xs font-bold text-rose-700 dark:text-rose-300 tabular-nums">
                {notifications.filter((n) => !n.isRead).length} chưa đọc
              </span>
            )}
          </div>
          {notifications.some((n) => !n.isRead) && (
            <button
              type="button"
              onClick={async () => {
                const token = localStorage.getItem('tq_token')
                if (!token) return
                const res = await fetch('/api/my/notifications/read-all', {
                  method: 'POST',
                  headers: { Authorization: `Bearer ${token}` },
                })
                if (res.ok) {
                  setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })))
                  invalidateClientCache('/api/notifications')
                }
              }}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-[#3385F0] hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Đánh dấu tất cả đã đọc
            </button>
          )}
        </div>
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Đang tải thông báo...</div>
        ) : notifications.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">Chưa có thông báo nào.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {notifications.map((n, i) => (
              <div key={n.id || i} className={`py-4 flex items-start gap-4 ${!n.isRead ? 'bg-emerald-50/40 dark:bg-emerald-950/15 -mx-3 px-3 rounded-xl' : ''}`}>
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]">
                    campaign
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      {!n.isRead && <span className="inline-block size-2 rounded-full bg-rose-500 shrink-0" aria-label="Chưa đọc" />}
                      <span>{n.desc || n.title}</span>
                    </h3>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-slate-400">{n.time}</span>
                      {!n.isRead && n.id && (
                        <button
                          type="button"
                          onClick={async () => {
                            const token = localStorage.getItem('tq_token')
                            if (!token) return
                            const res = await fetch(`/api/my/notifications/${encodeURIComponent(n.id)}/read`, {
                              method: 'POST',
                              headers: { Authorization: `Bearer ${token}` },
                            })
                            if (res.ok) {
                              setNotifications((prev) => prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item)))
                              invalidateClientCache('/api/notifications')
                            }
                          }}
                          className="text-[11px] font-semibold text-[#146B34] dark:text-emerald-300 hover:underline"
                        >
                          Đã đọc
                        </button>
                      )}
                    </div>
                  </div>
                  {n.content && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 whitespace-pre-line leading-relaxed">
                      {n.content}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
