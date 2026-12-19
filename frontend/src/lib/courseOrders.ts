'use client'

import { useCallback, useEffect, useState } from 'react'
import { invalidateClientCache } from '@/lib/clientCache'
import { canSelfEnroll } from '@/lib/constants'
import type { DeliveryMode } from '@/lib/courseDelivery'

export interface CourseOrder {
  id: string
  courseId: string
  courseTitle: string
  deliveryMode?: DeliveryMode | null
  scheduleId?: string | null
  scheduleName?: string | null
  note?: string | null
  status: 'pending' | 'completed' | 'cancelled'
  unitPrice?: number
  discountAmount?: number
  voucherCode?: string | null
  totalNum: number
  approvedAt?: string | null
  rejectedAt?: string | null
  rejectReason?: string | null
  createdAt: string
}

export const ORDER_SENT_MESSAGE = 'Đã gửi đơn đặt mua. Vui lòng chờ quản trị viên duyệt cấp quyền.'
export const MY_ORDERS_HREF = '/dashboard/my-courses#don-dat-mua'

// Đơn bị từ chối và đơn tự hủy cùng là 'cancelled', phân biệt bằng rejectedAt.
export function courseOrderStatus(order: Pick<CourseOrder, 'status' | 'rejectedAt'>): { label: string; className: string } {
  if (order.status === 'pending') return { label: 'Chờ duyệt', className: 'bg-amber-500/15 text-amber-800 dark:text-amber-300' }
  if (order.status === 'completed') return { label: 'Đã duyệt', className: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300' }
  if (order.rejectedAt) return { label: 'Bị từ chối', className: 'bg-red-500/15 text-red-700 dark:text-red-300' }
  return { label: 'Đã hủy', className: 'bg-slate-500/15 text-slate-600 dark:text-slate-300' }
}

// Lớp còn nhận học viên. Khóa Tự học không chọn lớp.
export function openSchedules<T extends { status?: string; availableSlots?: number }>(
  course: { deliveryMode?: DeliveryMode; schedules?: T[] }
): T[] {
  if (course.deliveryMode === 'SELF_PACED') return []
  return (course.schedules ?? []).filter((s) =>
    !['FULL', 'CANCELLED', 'COMPLETED'].includes(s.status ?? '') &&
    (s.availableSlots === undefined || s.availableSlots > 0))
}

async function orderRequest(url: string, body?: unknown) {
  const token = localStorage.getItem('tq_token')
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  return { res, data }
}

export type CreateOrderResult =
  | { ok: true; order: CourseOrder }
  | { ok: false; code?: 'ORDER_PENDING' | 'ALREADY_ENROLLED' | 'CLASS_FULL' | 'INVALID_VOUCHER'; order?: CourseOrder; error: string }

export async function createCourseOrder(input: { courseId: string; scheduleId?: string; note?: string; voucherCode?: string }): Promise<CreateOrderResult> {
  try {
    const { res, data } = await orderRequest('/api/course-orders', {
      courseId: input.courseId,
      scheduleId: input.scheduleId || undefined,
      note: input.note?.trim() || undefined,
      voucherCode: input.voucherCode?.trim() || undefined,
    })
    if (res.ok && data?.order) {
      invalidateClientCache('/api/notifications')
      return { ok: true, order: data.order }
    }
    if (data?.code === 'CLASS_FULL') {
      invalidateClientCache('/api/courses')
      return { ok: false, code: 'CLASS_FULL', error: 'Lớp học đã đủ sĩ số. Vui lòng chọn lớp khác.' }
    }
    const fallback = res.status === 401
      ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
      : res.status === 403
        ? 'Chỉ tài khoản học viên mới đặt mua được khóa học.'
        : 'Chưa thể gửi đơn đặt mua. Vui lòng thử lại.'
    return {
      ok: false,
      code: data?.code,
      order: data?.order,
      error: res.status !== 401 && typeof data?.error === 'string' && data.error.trim() ? data.error : fallback,
    }
  } catch {
    return { ok: false, error: 'Lỗi kết nối máy chủ. Vui lòng thử lại.' }
  }
}

export async function cancelCourseOrder(id: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const { res, data } = await orderRequest(`/api/course-orders/${encodeURIComponent(id)}/cancel`)
    if (res.ok) return { ok: true }
    return { ok: false, error: data?.error || 'Không thể hủy đơn đặt mua.' }
  } catch {
    return { ok: false, error: 'Lỗi kết nối máy chủ. Vui lòng thử lại.' }
  }
}

export interface PaymentConfig {
  payosEnabled: boolean
  sepayQrEnabled: boolean
}

export interface SepayQrInfo {
  orderId: string
  paymentCode: number
  bankCode: string
  accountNumber: string
  accountName: string
  amount: number
  transferContent: string
  qrUrl: string
}

export async function fetchPaymentConfig(): Promise<PaymentConfig> {
  try {
    const res = await fetch('/api/payments/config', { cache: 'no-store' })
    if (!res.ok) return { payosEnabled: false, sepayQrEnabled: false }
    const data = await res.json().catch(() => null)
    return {
      payosEnabled: Boolean(data?.enabled),
      sepayQrEnabled: Boolean(data?.sepay?.qrEnabled),
    }
  } catch {
    return { payosEnabled: false, sepayQrEnabled: false }
  }
}

export async function fetchPayosEnabled(): Promise<boolean> {
  return (await fetchPaymentConfig()).payosEnabled
}

export async function fetchSepayOrderQr(id: string): Promise<{ ok: true; qr: SepayQrInfo } | { ok: false; error: string }> {
  try {
    const token = localStorage.getItem('tq_token')
    const res = await fetch(`/api/course-orders/${encodeURIComponent(id)}/sepay-qr`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok && typeof data?.qrUrl === 'string' && data.qrUrl) {
      return { ok: true, qr: data as SepayQrInfo }
    }
    return { ok: false, error: data?.error || 'Chưa thể tạo mã QR thanh toán SePay.' }
  } catch {
    return { ok: false, error: 'Lỗi kết nối máy chủ. Vui lòng thử lại.' }
  }
}

export async function createPayosOrderLink(id: string): Promise<{ ok: true; checkoutUrl: string } | { ok: false; error: string }> {
  try {
    const { res, data } = await orderRequest(`/api/course-orders/${encodeURIComponent(id)}/payos-link`)
    if (res.ok && typeof data?.checkoutUrl === 'string' && data.checkoutUrl) {
      return { ok: true, checkoutUrl: data.checkoutUrl }
    }
    return { ok: false, error: data?.error || 'Chưa thể khởi tạo link thanh toán payOS.' }
  } catch {
    return { ok: false, error: 'Lỗi kết nối máy chủ. Vui lòng thử lại.' }
  }
}

// Đơn của chính học viên đang đăng nhập; vai trò khác không gọi API.
export function useMyCourseOrders(user?: { id: string; role?: string | null } | null) {
  const userId = user && canSelfEnroll(user.role) ? user.id : null
  const [state, setState] = useState<{ userId: string; orders: CourseOrder[]; error: boolean } | null>(null)

  const reload = useCallback(async () => {
    if (!userId) return
    try {
      const res = await fetch('/api/course-orders/mine', {
        headers: { Authorization: `Bearer ${localStorage.getItem('tq_token')}` },
        cache: 'no-store',
      })
      if (!res.ok) throw new Error(`GET /api/course-orders/mine ${res.status}`)
      const data = await res.json()
      setState({ userId, orders: Array.isArray(data) ? data : [], error: false })
    } catch (err) {
      console.error(err)
      setState((prev) => ({ userId, orders: prev?.userId === userId ? prev.orders : [], error: true }))
    }
  }, [userId])

  useEffect(() => {
    void reload()
  }, [reload])

  const current = state && state.userId === userId ? state : null
  const orders = current?.orders ?? []
  return {
    orders,
    pendingCourseIds: new Set(orders.filter((o) => o.status === 'pending').map((o) => o.courseId)),
    loading: Boolean(userId) && !current,
    error: Boolean(current?.error),
    reload,
  }
}
