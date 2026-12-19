'use client'

import { useEffect, useState } from 'react'
import Swal from 'sweetalert2'
import { formatVnd } from '@/components/store/CourseCard'
import { useRole } from '@/context/RoleContext'
import { cancelCourseOrder, courseOrderStatus, createPayosOrderLink, fetchPaymentConfig, fetchSepayOrderQr, useMyCourseOrders, type CourseOrder } from '@/lib/courseOrders'

export default function MyCourseOrders() {
  const { user, refreshUser } = useRole()
  const { orders, error, reload } = useMyCourseOrders(user)
  const [busyId, setBusyId] = useState('')
  const [payingId, setPayingId] = useState('')
  const [payosEnabled, setPayosEnabled] = useState(false)
  const [sepayQrEnabled, setSepayQrEnabled] = useState(false)
  const hasOrders = orders.length > 0

  useEffect(() => {
    void fetchPaymentConfig().then((cfg) => {
      setPayosEnabled(cfg.payosEnabled)
      setSepayQrEnabled(cfg.sepayQrEnabled)
    })
  }, [])

  // Danh sách tải sau trang nên tự cuộn tới khi mở bằng liên kết #don-dat-mua.
  useEffect(() => {
    if (hasOrders && window.location.hash === '#don-dat-mua') {
      document.getElementById('don-dat-mua')?.scrollIntoView({ block: 'start' })
    }
  }, [hasOrders])

  const cancel = async (order: CourseOrder) => {
    const answer = await Swal.fire({
      icon: 'question',
      title: 'Hủy đơn đặt mua?',
      text: order.courseTitle,
      showCancelButton: true,
      confirmButtonText: 'Hủy đơn',
      cancelButtonText: 'Giữ lại',
    })
    if (!answer.isConfirmed) return
    setBusyId(order.id)
    const result = await cancelCourseOrder(order.id)
    await reload()
    setBusyId('')
    if (!result.ok) await Swal.fire({ icon: 'error', title: 'Chưa hủy được đơn', text: result.error })
  }

  const payOnline = async (order: CourseOrder) => {
    setPayingId(order.id)
    const result = await createPayosOrderLink(order.id)
    setPayingId('')
    if (result.ok) {
      window.location.href = result.checkoutUrl
      return
    }
    await Swal.fire({ icon: 'error', title: 'Chưa thể mở cổng thanh toán', text: result.error })
  }

  const showSepayQr = async (order: CourseOrder) => {
    setPayingId(order.id)
    const result = await fetchSepayOrderQr(order.id)
    setPayingId('')
    if (!result.ok) {
      await Swal.fire({ icon: 'error', title: 'Chưa thể tạo mã QR SePay', text: result.error })
      return
    }
    const { qr } = result
    await Swal.fire({
      title: 'Quét QR thanh toán tự động (SePay)',
      html: `
        <div style="text-align:center;font-size:13px;line-height:1.6">
          <img src="${qr.qrUrl}" alt="QR SePay" style="width:240px;height:240px;margin:0 auto 12px;border-radius:12px;border:1px solid #e5e7eb" />
          <p><strong>Ngân hàng:</strong> ${qr.bankCode} · <strong>STK:</strong> ${qr.accountNumber}</p>
          ${qr.accountName ? `<p><strong>Chủ TK:</strong> ${qr.accountName}</p>` : ''}
          <p><strong>Số tiền:</strong> ${formatVnd(qr.amount)}</p>
          <p><strong>Nội dung CK:</strong> <code style="padding:2px 6px;background:#f3f4f6;border-radius:6px;font-weight:700">${qr.transferContent}</code></p>
          <p style="margin-top:8px;color:#64748b;font-size:12px">Giữ nguyên nội dung chuyển khoản để hệ thống tự động kích hoạt khóa học sau vài giây.</p>
        </div>
      `,
      confirmButtonText: 'Tôi đã chuyển khoản',
      showCancelButton: true,
      cancelButtonText: 'Đóng',
    }).then(async (r) => {
      if (r.isConfirmed) {
        await reload()
        await refreshUser()
      }
    })
  }

  if (!hasOrders && !error) return null

  return (
    <section id="don-dat-mua" className="scroll-mt-28 rounded-xl border border-outline-variant/60 bg-surface p-4 sm:p-5 space-y-3">
      <h2 className="text-lg font-bold text-on-surface">Đơn đặt mua của tôi</h2>
      {error && (
        <p role="alert" className="text-sm text-on-surface-variant">
          Không tải được đơn đặt mua. <button type="button" onClick={() => void reload()} className="underline">Thử lại</button>
        </p>
      )}
      <ul className="space-y-3">
        {orders.map((order) => {
          const status = courseOrderStatus(order)
          return (
            <li key={order.id} className="rounded-xl border border-outline-variant/60 p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 space-y-1 text-xs text-on-surface-variant">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded px-2 py-0.5 font-bold ${status.className}`}>{status.label}</span>
                  <span>{new Date(order.createdAt).toLocaleDateString('vi-VN')}</span>
                </div>
                <p className="text-sm font-bold text-on-surface">{order.courseTitle}</p>
                <p>
                  Lớp dự kiến: {order.scheduleName || 'Chưa chọn'} · Số tiền: <strong className="text-on-surface">{formatVnd(order.totalNum)}</strong>
                  {order.voucherCode && (order.discountAmount ?? 0) > 0 && (
                    <span className="ml-1.5 text-emerald-700 dark:text-emerald-300 font-semibold">
                      (Mã {order.voucherCode}: -{formatVnd(order.discountAmount ?? 0)})
                    </span>
                  )}
                </p>
                {order.rejectReason && <p className="text-red-700 dark:text-red-300">Lý do: {order.rejectReason}</p>}
                <p className="font-mono break-all">Mã đơn: {order.id}</p>
              </div>
              {order.status === 'pending' && (
                <div className="flex flex-wrap gap-2 shrink-0">
                  {sepayQrEnabled && order.totalNum > 0 && (
                    <button
                      type="button"
                      disabled={payingId === order.id || busyId === order.id}
                      onClick={() => void showSepayQr(order)}
                      className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                    >
                      {payingId === order.id ? 'Đang tạo QR…' : 'Quét QR SePay'}
                    </button>
                  )}
                  {payosEnabled && order.totalNum > 0 && (
                    <button
                      type="button"
                      disabled={payingId === order.id || busyId === order.id}
                      onClick={() => void payOnline(order)}
                      className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-on-primary hover:opacity-90 disabled:opacity-50"
                    >
                      {payingId === order.id ? 'Đang mở payOS…' : 'Thanh toán payOS'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyId === order.id || payingId === order.id}
                    onClick={() => void cancel(order)}
                    className="rounded-xl border border-red-500/40 px-4 py-2 text-xs font-bold text-red-700 dark:text-red-300 hover:bg-red-500/10 disabled:opacity-50"
                  >
                    {busyId === order.id ? 'Đang hủy…' : 'Hủy đơn'}
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
