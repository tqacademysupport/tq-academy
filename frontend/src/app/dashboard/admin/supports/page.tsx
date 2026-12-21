'use client'

import React, { useCallback, useState } from 'react'
import Swal from 'sweetalert2'
import withReactContent from 'sweetalert2-react-content'
import EmailTemplatePreview from '@/components/EmailTemplatePreview'
import PaginationControls from '@/components/PaginationControls'
import { usePaginatedList } from '@/hooks/usePaginatedList'

const MySwal = withReactContent(Swal)
const PAGE_SIZE = 20

interface Ticket {
  id: string
  name: string
  email: string
  phone: string | null
  subject: string
  message: string
  status: string
  replyMessage: string | null
  createdAt: string
}

const EMAIL_PRESETS = [
  {
    id: 'domain-verify',
    label: 'Xác nhận tên miền Email',
    badge: 'XÁC THỰC HỆ THỐNG',
    subject: '[TQ ACADEMY] Xác nhận kết nối hệ thống Email Học vụ',
    message:
      'Kính gửi Ban Quản trị và Học viên,\n\nHệ thống thư điện tử chính thức của Trung tâm Đào tạo Thực chiến TQ Academy qua tên miền tqacademy.click (no-reply@tqacademy.click) đã được kích hoạt và xác thực thành công.\n\nTừ thời điểm này, toàn bộ mã bảo mật đăng nhập (OTP), thông báo lịch học cố định theo ca, thông báo video ghi hình buổi học và phản hồi học vụ đều được gửi đồng bộ theo chuẩn nhận diện chính thức này.',
  },
  {
    id: 'schedule-notice',
    label: 'Thông báo Lịch khai giảng',
    badge: 'LỊCH HỌC TRỰC TUYẾN',
    subject: '[TQ ACADEMY] Thông báo lịch học & hướng dẫn chuẩn bị trước buổi Live',
    message:
      'Chào học viên,\n\nBan Đào tạo TQ Academy trân trọng thông báo lịch học trực tuyến tuần này đã được cập nhật trên Cổng học viên. Bạn vui lòng đăng nhập trước giờ vào ca 10 phút để kiểm tra đường truyền, tải trước bộ học liệu thực hành và chuẩn bị tài khoản thực chiến để giảng viên sửa bài trực tiếp trên lớp.',
  },
  {
    id: 'recording-ready',
    label: 'Cập nhật Video & Học liệu',
    badge: 'HỌC LIỆU & RECORDING',
    subject: '[TQ ACADEMY] Đã đăng video ghi hình buổi học & tài liệu thực hành mới',
    message:
      'Chào học viên,\n\nGiảng viên phụ trách vừa đăng tải bản ghi hình đầy đủ (Recording 100% thời lượng buổi học) cùng tài liệu hướng dẫn chi tiết lên Cổng học viên.\n\nNếu bạn cần ôn lại các bước thao tác trên lớp hoặc vắng mặt có phép trong ca vừa qua, vui lòng mở mục Video buổi học để xem lại và hoàn thành bài thực hành trước buổi kế tiếp.',
  },
]

const Modal = ({
  isOpen,
  onClose,
  wide = false,
  children,
}: {
  isOpen: boolean
  onClose: () => void
  wide?: boolean
  children: React.ReactNode
}) => {
  if (!isOpen) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/55 backdrop-blur-xs">
      <div
        className={`bg-surface border border-outline-variant rounded-2xl shadow-2xl w-full ${
          wide ? 'max-w-5xl' : 'max-w-3xl'
        } max-h-[92vh] overflow-y-auto relative`}
      >
        <button
          onClick={onClose}
          aria-label="Đóng hộp thoại"
          className="absolute top-3.5 right-3.5 size-9 inline-flex items-center justify-center text-on-surface-variant dark:text-slate-300 hover:bg-surface-container dark:hover:bg-white/10 rounded-full transition-colors"
        >
          <span className="material-symbols-outlined text-[20px]">close</span>
        </button>
        <div className="p-5 sm:p-6">{children}</div>
      </div>
    </div>
  )
}

export default function SupportsPage() {
  const [page, setPage] = useState(1)
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(PAGE_SIZE),
    limit: String(PAGE_SIZE),
  })
  const identityTickets = useCallback((items: Ticket[]) => items, [])
  const {
    result: ticketPage,
    loading,
    error: ticketsError,
    refresh: fetchTickets,
  } = usePaginatedList<Ticket>(
    '/api/admin/support-tickets?' + params,
    page,
    PAGE_SIZE,
    identityTickets,
    setPage
  )
  const tickets = ticketPage?.items ?? []

  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null)
  const [replyText, setReplyText] = useState('')
  const [showReplyPreview, setShowReplyPreview] = useState(true)
  const [isReplying, setIsReplying] = useState(false)

  const [isComposingEmail, setIsComposingEmail] = useState(false)
  const [selectedBadge, setSelectedBadge] = useState('THÔNG BÁO HỌC VỤ')
  const [newEmailData, setNewEmailData] = useState({
    to: '',
    subject: EMAIL_PRESETS[0].subject,
    message: EMAIL_PRESETS[0].message,
  })
  const [isSendingEmail, setIsSendingEmail] = useState(false)

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedTicket) return

    setIsReplying(true)
    try {
      const res = await fetch(`/api/admin/support-tickets/${selectedTicket.id}/reply`, { credentials: 'include',
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(localStorage.getItem('tq_token') ? { Authorization: `Bearer ${localStorage.getItem('tq_token')}` } : {}),
        },
        body: JSON.stringify({ replyMessage: replyText }),
      })

      if (res.ok) {
        MySwal.fire({
          icon: 'success',
          title: 'Đã gửi phản hồi qua Email',
          timer: 1600,
          showConfirmButton: false,
        })
        setSelectedTicket(null)
        setReplyText('')
        fetchTickets()
      } else {
        const data = await res.json()
        MySwal.fire({ icon: 'error', title: 'Lỗi', text: data.error || 'Có lỗi xảy ra' })
      }
    } catch {
      MySwal.fire({ icon: 'error', title: 'Lỗi', text: 'Không thể kết nối đến máy chủ' })
    } finally {
      setIsReplying(false)
    }
  }

  const handleSendNewEmail = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSendingEmail(true)
    try {
      const res = await fetch('/api/admin/send-email', { credentials: 'include',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(localStorage.getItem('tq_token') ? { Authorization: `Bearer ${localStorage.getItem('tq_token')}` } : {}),
        },
        body: JSON.stringify({
          email: newEmailData.to.trim(),
          subject: newEmailData.subject.trim(),
          message: newEmailData.message.trim(),
          badge: selectedBadge,
        }),
      })

      const data = await res.json()
      if (res.ok) {
        MySwal.fire({
          icon: 'success',
          title: 'Đã gửi Email Học vụ!',
          text: `Thư đã được gửi tới ${newEmailData.to} theo mẫu chuẩn TQ Academy.`,
          timer: 2200,
          showConfirmButton: false,
        })
        setIsComposingEmail(false)
      } else {
        MySwal.fire({ icon: 'error', title: 'Lỗi', text: data.error || 'Có lỗi xảy ra' })
      }
    } catch {
      MySwal.fire({ icon: 'error', title: 'Lỗi', text: 'Không thể kết nối đến máy chủ' })
    } finally {
      setIsSendingEmail(false)
    }
  }

  const handleDelete = async (id: string) => {
    const result = await MySwal.fire({
      title: 'Xoá yêu cầu liên hệ này?',
      text: 'Thao tác này không thể hoàn tác.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Xoá',
      cancelButtonText: 'Huỷ',
    })

    if (result.isConfirmed) {
      try {
        const res = await fetch(`/api/admin/support-tickets/${id}`, { credentials: 'include',
          method: 'DELETE',
          headers: { ...(localStorage.getItem('tq_token') ? { Authorization: `Bearer ${localStorage.getItem('tq_token')}` } : {}) },
        })
        if (res.ok) {
          fetchTickets()
          MySwal.fire('Đã xoá', '', 'success')
        }
      } catch (err) {
        console.error(err)
      }
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eaf2ff] dark:bg-primary-container px-2.5 py-0.5 text-[11px] font-semibold text-[#086fb5] dark:text-on-primary-container">
            <span className="material-symbols-outlined text-[14px]">verified</span>
            no-reply@tqacademy.click
          </span>
          <h1 className="academy-page-title text-on-surface">
            Hỗ trợ &amp; Gửi Email Học vụ
          </h1>
          <p className="text-sm text-on-surface-variant">
            Tiếp nhận câu hỏi từ trang Liên hệ, phản hồi học viên và gửi email theo khung nhận diện chuẩn của TQ Academy.
          </p>
        </div>

        <button
          onClick={() => setIsComposingEmail(true)}
          className="btn-primary inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]">forward_to_inbox</span>
          Soạn &amp; gửi Email
        </button>
      </div>

      {/* Tickets Table */}
      <div className="tq-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-background/70 text-on-surface-variant text-[11px] font-bold uppercase tracking-wider border-b border-outline-variant/80">
                <th className="px-5 py-3">Người gửi</th>
                <th className="px-4 py-3">Điện thoại</th>
                <th className="px-4 py-3">Chủ đề</th>
                <th className="px-4 py-3">Thời gian</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-5 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/70 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-on-surface-variant">
                    Đang tải danh sách yêu cầu...
                  </td>
                </tr>
              ) : ticketsError ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-rose-600 dark:text-rose-400">
                    Không thể tải danh sách yêu cầu hỗ trợ.{' '}
                    <button onClick={fetchTickets} className="underline font-semibold">
                      Thử lại
                    </button>
                  </td>
                </tr>
              ) : tickets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-on-surface-variant dark:text-slate-400">
                    Chưa có yêu cầu hỗ trợ mới. Bạn có thể bấm <strong>Soạn &amp; Kiểm tra Email</strong> để gửi thư học vụ.
                  </td>
                </tr>
              ) : (
                tickets.map((ticket) => (
                  <tr
                    key={ticket.id}
                    className="hover:bg-[#F7FAFC] dark:hover:bg-white/[0.03] transition-colors"
                  >
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-on-surface dark:text-white">{ticket.name}</div>
                      <div className="text-xs text-on-surface-variant dark:text-slate-400">{ticket.email}</div>
                    </td>
                    <td className="px-4 py-3.5 text-on-surface dark:text-slate-200">
                      {ticket.phone || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-on-surface dark:text-slate-200 font-medium">
                      {ticket.subject}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-on-surface-variant dark:text-slate-400">
                      {new Date(ticket.createdAt).toLocaleString('vi-VN')}
                    </td>
                    <td className="px-4 py-3.5">
                      {ticket.status === 'resolved' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-primary text-xs rounded-full font-semibold">
                          Đã phản hồi
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs rounded-full font-semibold">
                          Chờ xử lý
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedTicket(ticket)}
                        className="px-3 py-1.5 bg-primary-container text-on-primary-container rounded-lg text-xs font-semibold hover:bg-[#086fb5] hover:!text-white transition-colors mr-1.5"
                      >
                        {ticket.status === 'resolved' ? 'Xem chi tiết' : 'Đọc & Phản hồi'}
                      </button>
                      <button
                        onClick={() => handleDelete(ticket.id)}
                        aria-label="Xóa yêu cầu"
                        className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg transition-colors align-middle"
                      >
                        <span className="material-symbols-outlined text-[18px] block">delete</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {!ticketsError && (
          <div className="border-t border-outline-variant dark:border-white/10">
            <PaginationControls result={ticketPage} onPageChange={setPage} busy={loading} />
          </div>
        )}
      </div>

      {/* Ticket Detail & Reply Modal */}
      <Modal isOpen={!!selectedTicket} onClose={() => setSelectedTicket(null)} wide>
        {selectedTicket && (
          <div className="space-y-4">
            <div className="border-b border-outline-variant dark:border-white/10 pb-3">
              <h2 className="text-lg font-bold text-on-surface dark:text-white">
                Chi tiết yêu cầu hỗ trợ
              </h2>
              <p className="text-xs text-on-surface-variant dark:text-slate-400">
                Phản hồi sẽ được đóng gói tự động trong khung Email chuẩn của TQ Academy và gửi tới {selectedTicket.email}.
              </p>
            </div>

            <div className="rounded-xl bg-[#F7FAFC] dark:bg-[#16202C] p-4 border border-outline-variant dark:border-white/10 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <div className="text-on-surface-variant dark:text-slate-400">Người gửi</div>
                  <div className="font-bold text-on-surface dark:text-white mt-0.5">
                    {selectedTicket.name}
                  </div>
                </div>
                <div>
                  <div className="text-on-surface-variant dark:text-slate-400">Email</div>
                  <div className="font-bold text-on-surface dark:text-white mt-0.5 break-all">
                    {selectedTicket.email}
                  </div>
                </div>
                <div>
                  <div className="text-on-surface-variant dark:text-slate-400">Điện thoại</div>
                  <div className="font-bold text-on-surface dark:text-white mt-0.5">
                    {selectedTicket.phone || 'Không cung cấp'}
                  </div>
                </div>
                <div>
                  <div className="text-on-surface-variant dark:text-slate-400">Chủ đề</div>
                  <div className="font-bold text-on-surface dark:text-white mt-0.5">
                    {selectedTicket.subject}
                  </div>
                </div>
              </div>
              <div className="rounded-lg bg-white dark:bg-[#111822] p-3 text-xs sm:text-sm text-on-surface dark:text-slate-200 border border-outline-variant dark:border-white/10 whitespace-pre-wrap">
                {selectedTicket.message}
              </div>
            </div>

            {selectedTicket.status === 'resolved' ? (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 p-4 border border-emerald-200 dark:border-emerald-500/25 space-y-1.5">
                <div className="flex items-center gap-1.5 text-emerald-700 dark:text-primary text-xs font-bold">
                  <span className="material-symbols-outlined text-[17px]">check_circle</span>
                  Nội dung đã phản hồi qua Email
                </div>
                <div className="text-sm text-on-surface dark:text-slate-200 whitespace-pre-wrap">
                  {selectedTicket.replyMessage}
                </div>
              </div>
            ) : (
              <form onSubmit={handleReply} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-on-surface dark:text-white">
                      Nội dung phản hồi tới học viên *
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowReplyPreview((v) => !v)}
                      className="text-xs font-semibold text-primary lg:hidden"
                    >
                      {showReplyPreview ? 'Ẩn xem trước' : 'Xem trước Email'}
                    </button>
                  </div>
                  <textarea
                    required
                    rows={8}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Nhập hướng dẫn hoặc giải đáp chi tiết cho học viên..."
                    className="w-full rounded-xl border border-outline-variant dark:border-white/15 bg-[#F7FAFC] dark:bg-[#16202C] px-3.5 py-3 text-sm text-on-surface dark:text-white focus:border-primary focus:outline-none"
                  />
                  <div className="flex justify-end gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setSelectedTicket(null)}
                      className="px-4 py-2 rounded-lg text-xs font-semibold text-on-surface-variant dark:text-slate-300 hover:bg-surface-container dark:hover:bg-white/10"
                    >
                      Đóng
                    </button>
                    <button
                      type="submit"
                      disabled={isReplying}
                      style={{ color: '#FFFFFF' }}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-primary hover:bg-primary/90 text-xs font-semibold text-white disabled:opacity-60"
                    >
                      {isReplying ? 'Đang gửi...' : 'Gửi Email phản hồi'}
                      {!isReplying && <span className="material-symbols-outlined text-[16px]">send</span>}
                    </button>
                  </div>
                </div>

                {showReplyPreview && (
                  <div className="lg:col-span-7">
                    <EmailTemplatePreview
                      compact
                      badge="PHẢN HỒI HỖ TRỢ"
                      recipientEmail={selectedTicket.email}
                      subject={`[TQ ACADEMY] Phản hồi yêu cầu: ${selectedTicket.subject}`}
                      greeting={`Xin chào ${selectedTicket.name},`}
                      message={
                        replyText.trim() ||
                        'Cảm ơn bạn đã gửi câu hỏi tới Ban Đào tạo TQ Academy. Dưới đây là nội dung phản hồi chi tiết từ bộ phận học vụ...'
                      }
                      calloutTitle="Yêu cầu ban đầu của bạn"
                      calloutContent={selectedTicket.message}
                      ctaLabel="Mở trang Khóa học & Lịch học"
                      ctaHref="https://tqacademy.click/academy"
                    />
                  </div>
                )}
              </form>
            )}
          </div>
        )}
      </Modal>

      {/* Direct Email Composer + Live Institutional Preview Modal */}
      <Modal isOpen={isComposingEmail} onClose={() => setIsComposingEmail(false)} wide>
        <div className="space-y-4">
          <div className="border-b border-outline-variant dark:border-white/10 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-on-surface dark:text-white flex items-center gap-2">
                <span className="material-symbols-outlined text-on-surface dark:text-[#7DB1F5] text-[22px]">
                  mark_email_read
                </span>
                Soạn Email Học vụ &amp; Xem trước Trực tiếp
              </h2>
              <p className="text-xs text-on-surface-variant dark:text-slate-400">
                Chọn mẫu soạn nhanh bên dưới hoặc tùy chỉnh nội dung — thư gửi tới Gmail sẽ hiển thị đúng theo khung bên phải.
              </p>
            </div>
          </div>

          {/* Preset Quick Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-on-surface-variant dark:text-slate-400 mr-1">
              Mẫu soạn nhanh:
            </span>
            {EMAIL_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setSelectedBadge(preset.badge)
                  setNewEmailData((prev) => ({
                    ...prev,
                    subject: preset.subject,
                    message: preset.message,
                  }))
                }}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  newEmailData.subject === preset.subject
                    ? 'border-[#086fb5] bg-[#eaf2ff] dark:bg-[#086fb5]/20 text-[#086fb5] dark:text-[#7dc1ff]'
                    : 'border-outline-variant dark:border-white/15 bg-[#f7f9fc] dark:bg-[#16202C] text-on-surface-variant dark:text-slate-300 hover:border-[#086fb5]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSendNewEmail} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Column: Inputs */}
            <div className="lg:col-span-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-on-surface dark:text-white mb-1.5">
                  Email người nhận *
                </label>
                <input
                  type="email"
                  required
                  value={newEmailData.to}
                  onChange={(e) => setNewEmailData({ ...newEmailData, to: e.target.value })}
                  placeholder="Ví dụ: hocvien@gmail.com"
                  className="w-full h-11 rounded-xl border border-outline-variant dark:border-white/15 bg-[#F7FAFC] dark:bg-[#16202C] px-3.5 text-sm text-on-surface dark:text-white focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-on-surface dark:text-white mb-1.5">
                  Nhãn phân loại góc phải
                </label>
                <select
                  value={selectedBadge}
                  onChange={(e) => setSelectedBadge(e.target.value)}
                  className="w-full h-11 rounded-xl border border-outline-variant dark:border-white/15 bg-[#F7FAFC] dark:bg-[#16202C] px-3.5 text-sm text-on-surface dark:text-white focus:border-primary focus:outline-none"
                >
                  <option value="THÔNG BÁO HỌC VỤ">THÔNG BÁO HỌC VỤ</option>
                  <option value="XÁC THỰC HỆ THỐNG">XÁC THỰC HỆ THỐNG</option>
                  <option value="LỊCH HỌC TRỰC TUYẾN">LỊCH HỌC TRỰC TUYẾN</option>
                  <option value="HỌC LIỆU & RECORDING">HỌC LIỆU &amp; RECORDING</option>
                  <option value="HỖ TRỢ HỌC VIÊN">HỖ TRỢ HỌC VIÊN</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-on-surface dark:text-white mb-1.5">
                  Tiêu đề Email (Subject) *
                </label>
                <input
                  type="text"
                  required
                  value={newEmailData.subject}
                  onChange={(e) => setNewEmailData({ ...newEmailData, subject: e.target.value })}
                  placeholder="Nhập tiêu đề email..."
                  className="w-full h-11 rounded-xl border border-outline-variant dark:border-white/15 bg-[#F7FAFC] dark:bg-[#16202C] px-3.5 text-sm text-on-surface dark:text-white focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-on-surface dark:text-white mb-1.5">
                  Nội dung thư *
                </label>
                <textarea
                  required
                  rows={7}
                  value={newEmailData.message}
                  onChange={(e) => setNewEmailData({ ...newEmailData, message: e.target.value })}
                  placeholder="Nhập nội dung thư (xuống 2 dòng để tách đoạn rõ ràng)..."
                  className="w-full rounded-xl border border-outline-variant dark:border-white/15 bg-[#F7FAFC] dark:bg-[#16202C] px-3.5 py-3 text-sm text-on-surface dark:text-white focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsComposingEmail(false)}
                  className="px-4 py-2.5 rounded-lg text-xs font-semibold text-on-surface-variant dark:text-slate-300 hover:bg-surface-container dark:hover:bg-white/10"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSendingEmail}
                  style={{ color: '#FFFFFF' }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary hover:bg-primary/90 text-xs sm:text-sm font-semibold text-white transition-colors disabled:opacity-60"
                >
                  {isSendingEmail ? 'Đang gửi...' : 'Gửi Email Ngay'}
                  {!isSendingEmail && <span className="material-symbols-outlined text-[17px]">send</span>}
                </button>
              </div>
            </div>

            {/* Right Column: Live Gmail Preview */}
            <div className="lg:col-span-7">
              <EmailTemplatePreview
                compact
                badge={selectedBadge}
                recipientEmail={newEmailData.to || 'hocvien@gmail.com'}
                subject={newEmailData.subject}
                message={newEmailData.message}
                ctaLabel="Truy cập Cổng Học viên TQ Academy"
                ctaHref="https://tqacademy.click"
              />
            </div>
          </form>
        </div>
      </Modal>
    </div>
  )
}
