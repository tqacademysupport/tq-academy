'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Swal from 'sweetalert2';
import { formatVnd } from '@/components/store/CourseCard';

type OpsTab = 'orders' | 'categories' | 'reviews' | 'system';

interface CheckoutOrderItem {
  id: string;
  courseId: string;
  courseTitle: string;
  scheduleName?: string | null;
  deliveryMode: string;
  unitPriceVnd: number;
}

interface CheckoutOrderRow {
  id: string;
  orderCode: number;
  status: string;
  paymentMethod: string;
  subtotalVnd: number;
  discountVnd: number;
  totalVnd: number;
  voucherCode?: string | null;
  note?: string;
  createdAt: string;
  paidAt?: string | null;
  user?: { id: string; name: string; email: string; studentCode?: string | null } | null;
  items: CheckoutOrderItem[];
}

interface RevenueAnalytics {
  summary: {
    totalRevenueVnd: number;
    totalDiscountVnd: number;
    succeededPayments: number;
    totalOrders: number;
    statusCounts: Record<string, number>;
    outboxCounts: Record<string, number>;
  };
  topCourses: Array<{ courseId: string; courseTitle: string; ordersCount: number; revenueVnd: number }>;
  dailyRevenue: Array<{ date: string; revenueVnd: number }>;
}

interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  orderNo: number;
  isActive: boolean;
  courseCount: number;
}

interface AdminReview {
  id: string;
  courseId: string;
  courseTitle: string;
  authorName: string;
  authorEmail: string;
  rating: number;
  comment: string;
  status: 'APPROVED' | 'HIDDEN' | string;
  createdAt: string;
}

interface OutboxRow {
  id: string;
  eventType: string;
  toEmail?: string | null;
  subject: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  lastError?: string | null;
  createdAt: string;
}

interface ActivityLogRow {
  id: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: unknown;
  createdAt: string;
  actor?: { id: string; name: string; email: string; role: string } | null;
}

const ORDER_STATUS_META: Record<string, { label: string; cls: string }> = {
  PAID: { label: 'Đã thanh toán', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
  PENDING: { label: 'Chờ thanh toán', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  NEEDS_REVIEW: { label: 'Cần đối soát', cls: 'bg-orange-500/15 text-orange-700 dark:text-orange-300' },
  CANCELLED: { label: 'Đã hủy', cls: 'bg-slate-500/15 text-slate-600 dark:text-slate-300' },
  FAILED: { label: 'Thất bại', cls: 'bg-red-500/15 text-red-700 dark:text-red-300' },
  EXPIRED: { label: 'Hết hạn', cls: 'bg-slate-500/15 text-slate-600 dark:text-slate-300' },
};

// Số tiền thống kê: 0 hiển thị là "0 ₫", không phải "Miễn phí".
const formatMoney = (value: number) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value || 0);

function AdminOperationsContent() {
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<OpsTab>('orders');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');

  // Orders & revenue
  const [orderFilter, setOrderFilter] = useState(() => (searchParams.get('status') === 'NEEDS_REVIEW' ? 'NEEDS_REVIEW' : 'ALL'));
  const [orders, setOrders] = useState<CheckoutOrderRow[]>([]);
  const [analytics, setAnalytics] = useState<RevenueAnalytics | null>(null);
  const [sepayStatus, setSepayStatus] = useState<{
    enabled: boolean;
    apiEnabled: boolean;
    bankCode: string;
    accountNumber: string;
    accountName: string;
    orderPrefix: string;
    qrTemplate?: string;
    webhookKeyConfigured: boolean;
    webhookKeyHint?: string;
    apiTokenConfigured: boolean;
    apiTokenHint?: string;
    webhookPath: string;
    sampleQrUrl?: string;
  } | null>(null);
  const [sepayFormOpen, setSepayFormOpen] = useState(false);
  const [sepaySaving, setSepaySaving] = useState(false);
  const [sepayCopied, setSepayCopied] = useState(false);
  const [showWebhookKey, setShowWebhookKey] = useState(false);
  const [webhookKeyCopied, setWebhookKeyCopied] = useState(false);
  const [sepayForm, setSepayForm] = useState({
    bankCode: 'MB',
    accountNumber: '',
    accountName: '',
    orderPrefix: 'TQ',
    qrTemplate: 'compact',
    webhookApiKey: '',
    apiToken: '',
  });

  // Categories
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catOrder, setCatOrder] = useState('0');

  // Reviews
  const [reviews, setReviews] = useState<AdminReview[]>([]);

  // System (Outbox & ActivityLog)
  const [outbox, setOutbox] = useState<OutboxRow[]>([]);
  const [logs, setLogs] = useState<ActivityLogRow[]>([]);

  const authHeaders = (): Record<string, string> => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('tq_token') : null;
    return token ? { ...(token ? { Authorization: `Bearer ${token}` } : {}) } : {};
  };

  const loadOrdersAndAnalytics = useCallback(async () => {
    const params = orderFilter !== 'ALL' ? `?status=${encodeURIComponent(orderFilter)}` : '';
    const [ordRes, revRes, sepayRes] = await Promise.all([
      fetch(`/api/admin/checkout/orders${params}`, { credentials: 'include', headers: authHeaders() }),
      fetch('/api/admin/analytics/revenue', { credentials: 'include', headers: authHeaders() }),
      fetch('/api/admin/payments/sepay-status', { credentials: 'include', headers: authHeaders() }),
    ]);
    if (ordRes.ok) {
      const data = await ordRes.json();
      setOrders(Array.isArray(data?.items) ? data.items : []);
    }
    if (revRes.ok) {
      setAnalytics(await revRes.json());
    }
    if (sepayRes.ok) {
      const sData = await sepayRes.json();
      setSepayStatus(sData);
      setSepayForm((prev) => ({
        ...prev,
        bankCode: sData?.bankCode || prev.bankCode || 'MB',
        accountNumber: sData?.accountNumber || '',
        accountName: sData?.accountName || '',
        orderPrefix: sData?.orderPrefix || 'TQ',
        qrTemplate: sData?.qrTemplate ?? 'compact',
      }));
    }
  }, [orderFilter]);

  const loadCategories = useCallback(async () => {
    const res = await fetch('/api/admin/categories', { credentials: 'include', headers: authHeaders() });
    if (res.ok) {
      const data = await res.json();
      setCategories(Array.isArray(data?.items) ? data.items : []);
    }
  }, []);

  const loadReviews = useCallback(async () => {
    const res = await fetch('/api/admin/reviews', { credentials: 'include', headers: authHeaders() });
    if (res.ok) {
      const data = await res.json();
      setReviews(Array.isArray(data?.items) ? data.items : []);
    }
  }, []);

  const loadSystem = useCallback(async () => {
    const [obRes, logRes] = await Promise.all([
      fetch('/api/admin/outbox', { credentials: 'include', headers: authHeaders() }),
      fetch('/api/admin/activity-logs', { credentials: 'include', headers: authHeaders() }),
    ]);
    if (obRes.ok) {
      const data = await obRes.json();
      setOutbox(Array.isArray(data?.items) ? data.items : []);
    }
    if (logRes.ok) {
      const data = await logRes.json();
      setLogs(Array.isArray(data?.items) ? data.items : []);
    }
  }, []);

  const refreshActiveTab = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'orders') await loadOrdersAndAnalytics();
      else if (tab === 'categories') await loadCategories();
      else if (tab === 'reviews') await loadReviews();
      else await loadSystem();
    } finally {
      setLoading(false);
    }
  }, [tab, loadOrdersAndAnalytics, loadCategories, loadReviews, loadSystem]);

  useEffect(() => {
    void refreshActiveTab();
  }, [refreshActiveTab]);

  const saveSepayConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSepaySaving(true);
    try {
      const res = await fetch('/api/admin/payments/sepay-config', { credentials: 'include',
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          bankCode: sepayForm.bankCode.trim(),
          accountNumber: sepayForm.accountNumber.trim(),
          accountName: sepayForm.accountName.trim(),
          orderPrefix: sepayForm.orderPrefix.trim() || 'TQ',
          qrTemplate: sepayForm.qrTemplate,
          ...(sepayForm.webhookApiKey.trim() ? { webhookApiKey: sepayForm.webhookApiKey.trim() } : {}),
          ...(sepayForm.apiToken.trim() ? { apiToken: sepayForm.apiToken.trim() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        await Swal.fire({ icon: 'error', title: 'Chưa lưu được cấu hình SePay', text: data?.error || 'Vui lòng kiểm tra lại.' });
      } else {
        if (data?.status) setSepayStatus(data.status);
        setSepayForm((prev) => ({ ...prev, webhookApiKey: '', apiToken: '' }));
        setShowWebhookKey(false);
        await Swal.fire({
          icon: 'success',
          title: data?.status?.enabled ? 'Đã bật kết nối SePay!' : 'Đã lưu thông tin SePay',
          text: data?.status?.enabled
            ? 'Trang giỏ hàng và thanh toán đã chuyển sang VietQR SePay tự động.'
            : 'Điền đủ Mã ngân hàng, Số tài khoản và Webhook API Key để bật nhận tiền tự động.',
          timer: 2200,
          showConfirmButton: false,
        });
      }
    } finally {
      setSepaySaving(false);
    }
  };

  const sepayWebhookBase = (() => {
    const raw = (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
    if (raw && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(raw)) return raw;
    return 'https://tq-academy-bhx2.vercel.app';
  })();
  const sepayWebhookUrl = `${sepayWebhookBase}${sepayStatus?.webhookPath || '/api/webhooks/sepay'}`;

  const copyTextSafe = async (text: string): Promise<boolean> => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  };

  const copyWebhookUrl = async () => {
    if (await copyTextSafe(sepayWebhookUrl)) {
      setSepayCopied(true);
      setTimeout(() => setSepayCopied(false), 1800);
    }
  };

  const generateWebhookKey = async () => {
    const bytes = new Uint8Array(24);
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i += 1) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    const generated = `tq_sepay_${hex}`;
    setSepayForm((prev) => ({ ...prev, webhookApiKey: generated }));
    setShowWebhookKey(true);
    if (await copyTextSafe(generated)) {
      setWebhookKeyCopied(true);
      setTimeout(() => setWebhookKeyCopied(false), 2500);
    }
  };

  const copyWebhookKey = async () => {
    const key = sepayForm.webhookApiKey.trim();
    if (!key) return;
    if (await copyTextSafe(key)) {
      setWebhookKeyCopied(true);
      setTimeout(() => setWebhookKeyCopied(false), 2000);
    }
  };

  const reconcileOrder = async (order: CheckoutOrderRow, manualConfirm: boolean) => {
    const providerLabel = order.paymentMethod === 'SEPAY' ? 'SePay' : 'payOS';
    const confirm = await Swal.fire({
      icon: 'question',
      title: manualConfirm ? 'Xác nhận đối soát thủ công?' : `Kiểm tra trạng thái từ ${providerLabel}?`,
      text: `Đơn #${order.orderCode} · ${order.user?.name || order.user?.email || 'Học viên'} · ${formatVnd(order.totalVnd)}`,
      showCancelButton: true,
      confirmButtonText: manualConfirm ? 'Xác nhận & cấp quyền' : `Đối soát ${providerLabel}`,
      cancelButtonText: 'Đóng',
    });
    if (!confirm.isConfirmed) return;
    setBusyId(order.id);
    try {
      const res = await fetch(`/api/admin/checkout/orders/${encodeURIComponent(order.id)}/reconcile`, { credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ manualConfirm }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        await Swal.fire({ icon: 'error', title: 'Không thể đối soát', text: data.error || 'Vui lòng thử lại.' });
      } else {
        await Swal.fire({ icon: 'success', title: 'Đã đối soát & cấp quyền học', timer: 1800, showConfirmButton: false });
        await loadOrdersAndAnalytics();
      }
    } finally {
      setBusyId('');
    }
  };

  const createCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setBusyId('new-cat');
    try {
      const res = await fetch('/api/admin/categories', { credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          name: catName.trim(),
          description: catDesc.trim() || undefined,
          orderNo: Number(catOrder) || 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        await Swal.fire({ icon: 'error', title: 'Chưa tạo được danh mục', text: data.error || 'Vui lòng thử lại.' });
      } else {
        setCatName('');
        setCatDesc('');
        setCatOrder('0');
        await loadCategories();
      }
    } finally {
      setBusyId('');
    }
  };

  const toggleCategory = async (cat: AdminCategory) => {
    setBusyId(cat.id);
    try {
      const res = await fetch(`/api/admin/categories/${encodeURIComponent(cat.id)}`, { credentials: 'include',
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ isActive: !cat.isActive }),
      });
      if (res.ok) await loadCategories();
    } finally {
      setBusyId('');
    }
  };

  const deleteCategory = async (cat: AdminCategory) => {
    const ok = await Swal.fire({
      icon: 'warning',
      title: `Xóa danh mục "${cat.name}"?`,
      text: 'Các khóa học thuộc danh mục này vẫn được giữ nguyên.',
      showCancelButton: true,
      confirmButtonText: 'Xóa',
      cancelButtonText: 'Hủy',
    });
    if (!ok.isConfirmed) return;
    setBusyId(cat.id);
    try {
      const res = await fetch(`/api/admin/categories/${encodeURIComponent(cat.id)}`, { credentials: 'include',
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (res.ok) await loadCategories();
    } finally {
      setBusyId('');
    }
  };

  const toggleReviewStatus = async (rev: AdminReview) => {
    const nextStatus = rev.status === 'APPROVED' ? 'HIDDEN' : 'APPROVED';
    setBusyId(rev.id);
    try {
      const res = await fetch(`/api/admin/reviews/${encodeURIComponent(rev.id)}`, { credentials: 'include',
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) await loadReviews();
    } finally {
      setBusyId('');
    }
  };

  const processOutboxNow = async () => {
    setBusyId('process-outbox');
    try {
      const res = await fetch('/api/admin/outbox/process', { credentials: 'include', method: 'POST', headers: authHeaders() });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        await Swal.fire({
          icon: 'success',
          title: 'Đã xử lý hàng đợi gửi thư',
          text: `Đã xử lý ${data.processed ?? 0} mục (thành công: ${data.sent ?? 0}, thất bại: ${data.failed ?? 0}).`,
        });
        await loadSystem();
      }
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="academy-page-title text-on-surface">Đơn hàng, Doanh thu &amp; Vận hành</h1>
          <p className="text-sm text-on-surface-variant mt-1">
            Đối soát đơn thanh toán giỏ hàng, quản lý danh mục khóa học, kiểm duyệt đánh giá và theo dõi nhật ký hệ thống.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshActiveTab()}
          className="self-start sm:self-auto rounded-xl border border-outline-variant bg-surface px-4 py-2 text-xs font-bold text-on-surface hover:border-primary"
        >
          Làm mới
        </button>
      </div>

      <div className="flex gap-2 overflow-x-auto border-b border-outline-variant">
        {([
          ['orders', 'Đơn thanh toán & Doanh thu'],
          ['categories', 'Danh mục khóa học'],
          ['reviews', 'Kiểm duyệt đánh giá'],
          ['system', 'Hàng đợi thư & Nhật ký'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
            className={`shrink-0 border-b-2 px-3 py-2 text-sm font-bold ${
              tab === key ? 'border-primary text-primary' : 'border-transparent text-on-surface-variant'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <p role="status" className="py-12 text-center text-on-surface-variant">Đang tải dữ liệu vận hành…</p>
      ) : tab === 'orders' ? (
        <div className="space-y-5">
          {analytics && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border border-outline-variant bg-surface p-4">
                <p className="text-xs text-on-surface-variant">Tổng doanh thu đã thu</p>
                <p className="mt-1 text-xl font-bold text-[#146B34] dark:text-emerald-300 tabular-nums">
                  {formatMoney(analytics.summary.totalRevenueVnd)}
                </p>
              </div>
              <div className="rounded-xl border border-outline-variant bg-surface p-4">
                <p className="text-xs text-on-surface-variant">Giao dịch thành công</p>
                <p className="mt-1 text-xl font-bold text-on-surface tabular-nums">
                  {analytics.summary.succeededPayments}
                </p>
              </div>
              <div className="rounded-xl border border-outline-variant bg-surface p-4">
                <p className="text-xs text-on-surface-variant">Đơn cần đối soát / chờ</p>
                <p className="mt-1 text-xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                  {(analytics.summary.statusCounts.NEEDS_REVIEW || 0) + (analytics.summary.statusCounts.PENDING || 0)}
                </p>
              </div>
              <div className="rounded-xl border border-outline-variant bg-surface p-4">
                <p className="text-xs text-on-surface-variant">Tổng giảm giá voucher</p>
                <p className="mt-1 text-xl font-bold text-on-surface tabular-nums">
                  {formatMoney(analytics.summary.totalDiscountVnd)}
                </p>
              </div>
            </div>
          )}

          {sepayStatus && (
            <div className="rounded-xl border border-outline-variant bg-surface p-4 space-y-4 text-xs">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-on-surface">Cổng thanh toán SePay (VietQR)</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-bold ${
                        sepayStatus.enabled
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {sepayStatus.enabled ? 'Đã kết nối' : 'Chưa cấu hình'}
                    </span>
                  </div>
                  <p className="text-on-surface-variant">
                    {sepayStatus.enabled
                      ? `Tài khoản nhận: ${sepayStatus.bankCode} · ${sepayStatus.accountNumber}${sepayStatus.accountName ? ` (${sepayStatus.accountName})` : ''} · Tiền tố: ${sepayStatus.orderPrefix}`
                      : 'Nhập Ngân hàng, Số tài khoản và Webhook API Key SePay để kích hoạt QR chuyển khoản tự động ngay.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void copyWebhookUrl()}
                    className="rounded-xl border border-outline-variant bg-surface-container/60 px-3 py-1.5 font-mono text-[11px] font-semibold text-on-surface hover:bg-surface-container"
                    title="Sao chép Webhook URL để dán vào trang quản trị SePay"
                  >
                    {sepayCopied ? 'Đã sao chép Webhook URL' : `Chép Webhook (${sepayStatus.webhookPath})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSepayFormOpen((v) => !v)}
                    className="rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] px-3.5 py-1.5 text-xs font-bold text-white"
                  >
                    {sepayFormOpen ? 'Thu gọn cấu hình' : 'Cấu hình SePay'}
                  </button>
                </div>
              </div>

              {sepayFormOpen && (
                <form onSubmit={saveSepayConfig} className="pt-4 border-t border-outline-variant/60 grid grid-cols-1 lg:grid-cols-[1fr_210px] gap-5 items-start">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="font-bold text-on-surface-variant">Ngân hàng (mã SePay) *</span>
                      <input
                        type="text"
                        list="sepay-bank-list"
                        required
                        value={sepayForm.bankCode}
                        onChange={(e) => setSepayForm((p) => ({ ...p, bankCode: e.target.value }))}
                        placeholder="VD: MB, Vietcombank, ACB, Techcombank..."
                        className="w-full rounded-xl border border-outline-variant bg-surface-container/40 px-3 py-2 text-sm text-on-surface"
                      />
                      <datalist id="sepay-bank-list">
                        <option value="MB" />
                        <option value="Vietcombank" />
                        <option value="ACB" />
                        <option value="Techcombank" />
                        <option value="BIDV" />
                        <option value="VPBank" />
                        <option value="TPBank" />
                        <option value="VietinBank" />
                        <option value="Sacombank" />
                        <option value="OCB" />
                        <option value="VIB" />
                        <option value="MSB" />
                      </datalist>
                    </label>

                    <label className="block space-y-1">
                      <span className="font-bold text-on-surface-variant">Số tài khoản nhận (hoặc VA) *</span>
                      <input
                        type="text"
                        required
                        value={sepayForm.accountNumber}
                        onChange={(e) => setSepayForm((p) => ({ ...p, accountNumber: e.target.value }))}
                        placeholder="Nhập số tài khoản ngân hàng"
                        className="w-full rounded-xl border border-outline-variant bg-surface-container/40 px-3 py-2 text-sm font-mono text-on-surface"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="font-bold text-on-surface-variant">Tên chủ tài khoản</span>
                      <input
                        type="text"
                        value={sepayForm.accountName}
                        onChange={(e) => setSepayForm((p) => ({ ...p, accountName: e.target.value }))}
                        placeholder="VD: LAM TRAN QUAN"
                        className="w-full rounded-xl border border-outline-variant bg-surface-container/40 px-3 py-2 text-sm text-on-surface"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <span className="font-bold text-on-surface-variant">Tiền tố nội dung</span>
                        <input
                          type="text"
                          maxLength={10}
                          value={sepayForm.orderPrefix}
                          onChange={(e) => setSepayForm((p) => ({ ...p, orderPrefix: e.target.value.toUpperCase() }))}
                          placeholder="TQ"
                          className="w-full rounded-xl border border-outline-variant bg-surface-container/40 px-3 py-2 text-sm font-mono uppercase text-on-surface"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold text-on-surface-variant">Mẫu ảnh QR</span>
                        <select
                          value={sepayForm.qrTemplate}
                          onChange={(e) => setSepayForm((p) => ({ ...p, qrTemplate: e.target.value }))}
                          className="w-full rounded-xl border border-outline-variant bg-surface-container/40 px-3 py-2 text-sm text-on-surface"
                        >
                          <option value="compact">Compact (Chuẩn)</option>
                          <option value="qronly">Chỉ mã QR</option>
                          <option value="">Tiêu chuẩn VietQR</option>
                        </select>
                      </label>
                    </div>

                    <div className="space-y-1.5 sm:col-span-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label htmlFor="sepay-webhook-key" className="font-bold text-on-surface-variant">
                          Webhook API Key SePay *{' '}
                          {sepayStatus.webhookKeyConfigured && (
                            <span className="font-normal text-emerald-700 dark:text-emerald-300">
                              (Đã lưu {sepayStatus.webhookKeyHint || '••••'} — để trống nếu giữ nguyên)
                            </span>
                          )}
                        </label>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void generateWebhookKey()}
                            className="rounded-lg bg-[#0A54C2]/10 hover:bg-[#0A54C2]/20 px-2.5 py-1 text-[11px] font-bold text-[#0A54C2] dark:text-blue-300"
                          >
                            Tạo khóa ngẫu nhiên
                          </button>
                          <button
                            type="button"
                            disabled={!sepayForm.webhookApiKey.trim()}
                            onClick={() => void copyWebhookKey()}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors disabled:opacity-40 ${
                              webhookKeyCopied
                                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'border-outline-variant bg-surface hover:bg-surface-container text-on-surface'
                            }`}
                          >
                            {webhookKeyCopied ? 'Đã sao chép khóa' : 'Sao chép khóa'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowWebhookKey((v) => !v)}
                            className="rounded-lg border border-outline-variant bg-surface hover:bg-surface-container px-2.5 py-1 text-[11px] font-semibold text-on-surface-variant"
                          >
                            {showWebhookKey ? 'Ẩn' : 'Hiện'}
                          </button>
                        </div>
                      </div>
                      <input
                        id="sepay-webhook-key"
                        type={showWebhookKey ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={sepayForm.webhookApiKey}
                        onChange={(e) => setSepayForm((p) => ({ ...p, webhookApiKey: e.target.value }))}
                        placeholder={
                          sepayStatus.webhookKeyConfigured
                            ? 'Nhập khóa mới hoặc bấm "Tạo khóa ngẫu nhiên" để thay đổi'
                            : 'Bấm "Tạo khóa ngẫu nhiên" hoặc nhập chuỗi bí mật (8–256 ký tự)'
                        }
                        className="w-full rounded-xl border border-outline-variant bg-surface-container/40 px-3 py-2 text-sm font-mono text-on-surface"
                      />
                      <p className="text-[11px] text-on-surface-variant">
                        Khóa này do bạn tự tạo: bấm <strong>Tạo khóa ngẫu nhiên</strong> (tự động sao chép) → dán vào ô{' '}
                        <strong>API Key</strong> trên SePay → bấm <strong>Lưu cấu hình SePay</strong>.
                      </p>
                    </div>

                    <label className="block space-y-1 sm:col-span-2">
                      <span className="font-bold text-on-surface-variant">
                        SePay API Token (tùy chọn — dùng cho nút “Kiểm SePay”){' '}
                        {sepayStatus.apiTokenConfigured && (
                          <span className="font-normal text-emerald-700 dark:text-emerald-300">
                            (Đã lưu {sepayStatus.apiTokenHint || '••••'})
                          </span>
                        )}
                      </span>
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={sepayForm.apiToken}
                        onChange={(e) => setSepayForm((p) => ({ ...p, apiToken: e.target.value }))}
                        placeholder="Bearer Token trong mục Quản lý API của SePay (không bắt buộc)"
                        className="w-full rounded-xl border border-outline-variant bg-surface-container/40 px-3 py-2 text-sm font-mono text-on-surface"
                      />
                    </label>

                    <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 pt-1">
                      <p className="text-[11px] text-on-surface-variant">
                        Trong SePay → Webhooks: chọn xác thực <strong>API Key</strong>, URL{' '}
                        <code className="font-mono">{sepayWebhookUrl}</code>.
                      </p>
                      <button
                        type="submit"
                        disabled={sepaySaving}
                        className="rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                      >
                        {sepaySaving ? 'Đang lưu…' : 'Lưu cấu hình SePay'}
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-outline-variant/80 bg-white p-3 text-center space-y-2">
                    <p className="text-[11px] font-bold text-slate-700">Xem trước VietQR mẫu</p>
                    {sepayForm.bankCode.trim() && sepayForm.accountNumber.trim() ? (
                      <img
                        src={`https://qr.sepay.vn/img?acc=${encodeURIComponent(sepayForm.accountNumber.trim())}&bank=${encodeURIComponent(sepayForm.bankCode.trim())}&amount=10000&des=${encodeURIComponent(`${(sepayForm.orderPrefix.trim() || 'TQ').toUpperCase()}999999`)}&template=${encodeURIComponent(sepayForm.qrTemplate)}`}
                        alt="Xem trước mã QR SePay"
                        className="w-full h-auto rounded-lg block mx-auto"
                      />
                    ) : (
                      <div className="py-10 text-[11px] text-slate-400">
                        Nhập ngân hàng &amp; số tài khoản để xem trước mã QR
                      </div>
                    )}
                    <p className="text-[10.5px] text-slate-500 font-mono">
                      {(sepayForm.orderPrefix.trim() || 'TQ').toUpperCase()}999999 · 10.000đ
                    </p>
                  </div>
                </form>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {([
              ['ALL', 'Tất cả'],
              ['NEEDS_REVIEW', 'Cần đối soát'],
              ['PENDING', 'Chờ thanh toán'],
              ['PAID', 'Đã thanh toán'],
              ['CANCELLED', 'Đã hủy'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={orderFilter === key}
                onClick={() => setOrderFilter(key)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                  orderFilter === key ? 'border-primary bg-primary/15 text-primary' : 'border-outline-variant text-on-surface-variant'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="rounded-xl border border-outline-variant bg-surface p-4">
            {orders.length === 0 ? (
              <p className="py-10 text-center text-sm text-on-surface-variant">Chưa có đơn thanh toán nào.</p>
            ) : (
              <ul className="space-y-3">
                {orders.map((order) => {
                  const st = ORDER_STATUS_META[order.status] || { label: order.status, cls: 'bg-surface-variant text-on-surface' };
                  return (
                    <li key={order.id} className="rounded-xl border border-outline-variant/60 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1 text-xs text-on-surface-variant min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-on-surface">#{order.orderCode}</span>
                          <span className={`rounded px-2 py-0.5 font-bold ${st.cls}`}>{st.label}</span>
                          <span className="rounded bg-surface-container px-2 py-0.5 font-semibold">{order.paymentMethod}</span>
                          <span>{new Date(order.createdAt).toLocaleString('vi-VN')}</span>
                        </div>
                        <p className="text-sm font-bold text-on-surface">
                          {order.user?.name || 'Học viên'} · <span className="font-normal">{order.user?.email}</span>
                        </p>
                        <ul className="list-disc pl-4 space-y-0.5">
                          {order.items.map((it) => (
                            <li key={it.id}>
                              {it.courseTitle}
                              {it.scheduleName ? ` · Lớp: ${it.scheduleName}` : ''} — {formatVnd(it.unitPriceVnd)}
                            </li>
                          ))}
                        </ul>
                        <p>
                          Tổng thu: <strong className="text-on-surface">{formatVnd(order.totalVnd)}</strong>
                          {order.voucherCode ? ` (Voucher ${order.voucherCode}: -${formatVnd(order.discountVnd)})` : ''}
                        </p>
                        {order.note && <p className="break-words">Ghi chú: {order.note}</p>}
                      </div>
                      {(order.status === 'PENDING' || order.status === 'NEEDS_REVIEW') && (
                        <div className="flex flex-wrap gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={Boolean(busyId)}
                            onClick={() => void reconcileOrder(order, true)}
                            className="rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50"
                          >
                            {busyId === order.id ? 'Đang xử lý…' : 'Đối soát thủ công'}
                          </button>
                          {(order.paymentMethod === 'SEPAY' || order.paymentMethod === 'PAYOS') && (
                            <button
                              type="button"
                              disabled={Boolean(busyId)}
                              onClick={() => void reconcileOrder(order, false)}
                              className="rounded-xl border border-outline-variant px-3.5 py-2 text-xs font-bold text-on-surface disabled:opacity-50"
                            >
                              {order.paymentMethod === 'SEPAY' ? 'Kiểm SePay' : 'Kiểm payOS'}
                            </button>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      ) : tab === 'categories' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form onSubmit={createCategory} className="rounded-xl border border-outline-variant bg-surface p-4 space-y-3 h-fit">
            <h2 className="text-base font-bold text-on-surface">Thêm danh mục khóa học</h2>
            <label className="block space-y-1 text-xs">
              <span className="font-bold text-on-surface-variant">Tên danh mục *</span>
              <input
                type="text"
                required
                maxLength={120}
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="VD: Kỹ thuật Phần mềm"
                className="w-full rounded-xl border border-outline-variant bg-surface-container/40 px-3 py-2 text-sm text-on-surface"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-bold text-on-surface-variant">Mô tả ngắn</span>
              <textarea
                rows={3}
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Nhóm môn học theo chuyên ngành..."
                className="w-full rounded-xl border border-outline-variant bg-surface-container/40 px-3 py-2 text-sm text-on-surface"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-bold text-on-surface-variant">Thứ tự hiển thị</span>
              <input
                type="number"
                value={catOrder}
                onChange={(e) => setCatOrder(e.target.value)}
                className="w-full rounded-xl border border-outline-variant bg-surface-container/40 px-3 py-2 text-sm text-on-surface"
              />
            </label>
            <button
              type="submit"
              disabled={busyId === 'new-cat'}
              className="w-full rounded-xl bg-[#146B34] hover:bg-[#0F5428] py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {busyId === 'new-cat' ? 'Đang tạo…' : 'Tạo danh mục'}
            </button>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-outline-variant bg-surface p-4">
            <h2 className="text-base font-bold text-on-surface mb-3">Danh sách danh mục ({categories.length})</h2>
            {categories.length === 0 ? (
              <p className="py-8 text-center text-sm text-on-surface-variant">Chưa có danh mục khóa học nào.</p>
            ) : (
              <ul className="space-y-2.5">
                {categories.map((cat) => (
                  <li key={cat.id} className="rounded-xl border border-outline-variant/60 p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-sm text-on-surface">{cat.name}</strong>
                        <span className="font-mono text-[11px] text-on-surface-variant">/{cat.slug}</span>
                        <span className={`rounded px-2 py-0.5 text-[11px] font-bold ${cat.isActive ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-slate-500/15 text-slate-600'}`}>
                          {cat.isActive ? 'Đang hiện' : 'Đang ẩn'}
                        </span>
                      </div>
                      {cat.description && <p className="text-xs text-on-surface-variant">{cat.description}</p>}
                      <p className="text-[11px] text-on-surface-variant">Thứ tự: {cat.orderNo} · {cat.courseCount} khóa học</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={Boolean(busyId)}
                        onClick={() => void toggleCategory(cat)}
                        className="rounded-lg border border-outline-variant px-3 py-1.5 text-xs font-bold text-on-surface"
                      >
                        {cat.isActive ? 'Ẩn' : 'Hiện'}
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(busyId)}
                        onClick={() => void deleteCategory(cat)}
                        className="rounded-lg border border-red-500/40 px-3 py-1.5 text-xs font-bold text-red-700 dark:text-red-300"
                      >
                        Xóa
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : tab === 'reviews' ? (
        <div className="rounded-xl border border-outline-variant bg-surface p-4">
          {reviews.length === 0 ? (
            <p className="py-10 text-center text-sm text-on-surface-variant">Chưa có đánh giá khóa học nào.</p>
          ) : (
            <ul className="space-y-3">
              {reviews.map((rev) => (
                <li key={rev.id} className="rounded-xl border border-outline-variant/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 text-xs text-on-surface-variant min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-amber-600 dark:text-amber-400 font-bold">{'★'.repeat(rev.rating)} ({rev.rating}/5)</span>
                      <span className={`rounded px-2 py-0.5 font-bold ${rev.status === 'APPROVED' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-slate-500/15 text-slate-600'}`}>
                        {rev.status === 'APPROVED' ? 'Đang hiển thị' : 'Đã ẩn'}
                      </span>
                      <span>{new Date(rev.createdAt).toLocaleString('vi-VN')}</span>
                    </div>
                    <p className="text-sm font-bold text-on-surface">{rev.courseTitle}</p>
                    <p>{rev.authorName} ({rev.authorEmail})</p>
                    {rev.comment && <p className="text-sm text-on-surface whitespace-pre-wrap">{rev.comment}</p>}
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(busyId)}
                    onClick={() => void toggleReviewStatus(rev)}
                    className="shrink-0 rounded-xl border border-outline-variant px-3.5 py-2 text-xs font-bold text-on-surface hover:border-primary"
                  >
                    {rev.status === 'APPROVED' ? 'Ẩn đánh giá' : 'Hiện lại'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-xl border border-outline-variant bg-surface p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-on-surface">Hàng đợi gửi email ({outbox.length})</h2>
              <button
                type="button"
                disabled={busyId === 'process-outbox'}
                onClick={() => void processOutboxNow()}
                className="rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
              >
                {busyId === 'process-outbox' ? 'Đang gửi…' : 'Chạy hàng đợi ngay'}
              </button>
            </div>
            {outbox.length === 0 ? (
              <p className="py-8 text-center text-xs text-on-surface-variant">Hàng đợi trống.</p>
            ) : (
              <ul className="space-y-2 max-h-[480px] overflow-y-auto">
                {outbox.map((item) => (
                  <li key={item.id} className="rounded-lg border border-outline-variant/60 p-3 text-xs space-y-0.5">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-mono font-bold text-on-surface">{item.eventType}</span>
                      <span className={`rounded px-2 py-0.5 font-bold ${item.status === 'SENT' ? 'bg-emerald-500/15 text-emerald-700' : item.status === 'FAILED' ? 'bg-red-500/15 text-red-700' : 'bg-amber-500/15 text-amber-700'}`}>
                        {item.status} ({item.attempts}/{item.maxAttempts})
                      </span>
                    </div>
                    <p className="text-on-surface font-medium">{item.subject}</p>
                    {item.toEmail && <p className="text-on-surface-variant">Đến: {item.toEmail}</p>}
                    {item.lastError && <p className="text-red-700 dark:text-red-300 break-words">Lỗi: {item.lastError}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-outline-variant bg-surface p-4 space-y-3">
            <h2 className="text-base font-bold text-on-surface">Nhật ký thao tác quản trị ({logs.length})</h2>
            {logs.length === 0 ? (
              <p className="py-8 text-center text-xs text-on-surface-variant">Chưa ghi nhận thao tác quản trị nào.</p>
            ) : (
              <ul className="space-y-2 max-h-[480px] overflow-y-auto">
                {logs.map((log) => (
                  <li key={log.id} className="rounded-lg border border-outline-variant/60 p-3 text-xs space-y-0.5">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-mono font-bold text-primary">{log.action}</span>
                      <span className="text-on-surface-variant">{new Date(log.createdAt).toLocaleString('vi-VN')}</span>
                    </div>
                    <p className="text-on-surface">
                      {log.actor ? `${log.actor.name} (${log.actor.email})` : 'Hệ thống'} · {log.entityType}
                      {log.entityId ? ` #${log.entityId.slice(0, 8)}` : ''}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminOperationsPage() {
  return (
    <Suspense fallback={null}>
      <AdminOperationsContent />
    </Suspense>
  );
}
