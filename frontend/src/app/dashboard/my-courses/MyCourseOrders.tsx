'use client'

import { useEffect, useState } from 'react'
import Swal from 'sweetalert2'
import { formatVnd } from '@/components/store/CourseCard'
import { useRole } from '@/context/RoleContext'
import { cancelCourseOrder, courseOrderStatus, useMyCourseOrders, type CourseOrder } from '@/lib/courseOrders'

export default function MyCourseOrders() {
  const { user } = useRole()
  const { orders, error, reload } = useMyCourseOrders(user)
  const [busyId, setBusyId] = useState('')
  const hasOrders = orders.length > 0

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
                  {order.scheduleName ? `Lớp xếp: ${order.scheduleName}` : 'Ca học: Trung tâm sắp xếp'} · Số tiền: <strong className="text-on-surface">{formatVnd(order.totalNum)}</strong>
                </p>
                {order.rejectReason && <p className="text-red-700 dark:text-red-300">Lý do: {order.rejectReason}</p>}
                <p className="font-mono break-all">Mã đơn: {order.id}</p>
              </div>
              {order.status === 'pending' && (
                <button
                  type="button"
                  disabled={busyId === order.id}
                  onClick={() => void cancel(order)}
                  className="shrink-0 rounded-xl border border-red-500/40 px-4 py-2 text-xs font-bold text-red-700 dark:text-red-300 hover:bg-red-500/10 disabled:opacity-50"
                >
                  {busyId === order.id ? 'Đang hủy…' : 'Hủy đơn'}
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
