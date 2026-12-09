'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { useRole } from '@/context/RoleContext'
import { useCourses } from '@/hooks/useCourses'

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
  const { role } = useRole()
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

  const loadAll = useCallback(async () => {
    try {
      const token = localStorage.getItem('tq_token')
      if (!token) return
      const headers = { Authorization: `Bearer ${token}` }

      const [transRes, notifRes, logsRes] = await Promise.all([
        fetch('/api/transactions', { headers, cache: 'no-store' }),
        fetch('/api/notifications', { cache: 'no-store' }),
        isStaff ? fetch('/api/academic/email-logs', { headers, cache: 'no-store' }) : Promise.resolve(null),
      ])

      let allNotifs: any[] = []

      if (transRes.ok) {
        const transData = await transRes.json()
        if (Array.isArray(transData)) {
          allNotifs = [
            ...allNotifs,
            ...transData.map((t: any) => ({
              ...t,
              isSystem: true,
              dateObj: new Date(t.createdAt),
            })),
          ]
        }
      }

      if (notifRes.ok) {
        const adminData = await notifRes.json()
        if (Array.isArray(adminData)) {
          allNotifs = [
            ...allNotifs,
            ...adminData.map((a: any) => ({
              ...a,
              isSystem: false,
              desc: a.title,
              type: a.type || 'ADMIN_INFO',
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
    if (!title.trim() || !content.trim()) return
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
          courseId: targetCourseId,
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
      await loadAll()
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
                {smtpConfigured ? `Gmail sẵn sàng (${smtpEmailMasked})` : 'Chưa cấu hình Gmail SMTP'}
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
                  value={targetCourseId}
                  onChange={(e) => setTargetCourseId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                >
                  <option value="ALL">Toàn bộ học viên trung tâm</option>
                  {courses.map((c) => (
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
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendEmail}
                  onChange={(e) => setSendEmail(e.target.checked)}
                  className="rounded text-emerald-700"
                />
                Đồng thời gửi báo qua Gmail tới các học viên
              </label>
              <button
                type="submit"
                disabled={isSending}
                className="px-5 py-2.5 rounded-xl bg-[#18392A] hover:bg-emerald-900 text-white text-sm font-bold disabled:opacity-50"
              >
                {isSending ? 'Đang gửi...' : 'Đăng & gửi thông báo'}
              </button>
            </div>
          </form>

          {/* Recent Email Logs */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-emerald-700 dark:text-emerald-400">mail</span>
              Lịch sử gửi Gmail gần đây
            </h2>
            {!smtpConfigured && (
              <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl p-3 leading-relaxed">
                Để gửi Gmail thật, điền <code>SMTP_EMAIL</code> và <code>SMTP_PASSWORD</code> (App Password 16 ký tự của Gmail) vào <code>backend/.env</code>.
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
        <h2 className="text-base font-extrabold text-slate-900 dark:text-white mb-4">
          Bảng tin thông báo
        </h2>
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Đang tải thông báo...</div>
        ) : notifications.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">Chưa có thông báo nào.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {notifications.map((n, i) => (
              <div key={i} className="py-4 flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]">
                    {n.isSystem ? 'payments' : 'campaign'}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{n.desc || n.title}</h3>
                    <span className="text-xs text-slate-400 shrink-0">{n.time}</span>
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
