'use client';

import React, { useState, useEffect } from 'react';
import Swal from 'sweetalert2';
import withReactContent from 'sweetalert2-react-content';

const MySwal = withReactContent(Swal);

export default function AdminVouchersPage() {
  const [vouchers, setVouchers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVoucher, setEditingVoucher] = useState<any>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // For specific targeting
  const [courses, setCourses] = useState<any[]>([]);
  const [applicableType, setApplicableType] = useState('ALL');
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());

  const fetchInitialData = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('tq_token');
      
      const [resV, resC] = await Promise.all([
        fetch('/api/admin/vouchers', { credentials: 'include', headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) } }),
        fetch('/api/courses', { credentials: 'include', headers: { ...(localStorage.getItem('tq_token') ? { Authorization: `Bearer ${localStorage.getItem('tq_token')}` } : {}) } })
      ]);
      
      const dataV = await resV.json();
      const dataC = await resC.json();
      
      setVouchers(Array.isArray(dataV) ? dataV : []);
      setCourses(Array.isArray(dataC) ? dataC : []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchInitialData(); }, []);

  const openModal = (voucher: any = null) => {
    setEditingVoucher(voucher);
    
    if (voucher && voucher.applicableTo.startsWith('SPECIFIC:')) {
      setApplicableType('SPECIFIC');
      const ids = voucher.applicableTo.replace('SPECIFIC:', '').split(',');
      setSelectedItems(new Set(ids));
    } else {
      setApplicableType(voucher?.applicableTo || 'ALL');
      setSelectedItems(new Set());
    }
    
    setIsModalOpen(true);
  };
  
  const closeModal = () => {
    setIsModalOpen(false);
    setEditingVoucher(null);
  };

  const handleToggleItem = (id: string) => {
    const next = new Set(selectedItems);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedItems(next);
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    
    const formData = new FormData(e.currentTarget);
    
    let finalApplicableTo = applicableType;
    if (applicableType === 'SPECIFIC') {
      if (selectedItems.size === 0) {
        MySwal.fire({ icon: 'warning', title: 'Cảnh báo', text: 'Vui lòng chọn ít nhất 1 khóa học' });
        setIsSubmitting(false);
        return;
      }
      finalApplicableTo = 'SPECIFIC:' + Array.from(selectedItems).join(',');
    }

    const payload = {
      code: formData.get('code')?.toString().toUpperCase(),
      discountType: formData.get('discountType'),
      discountValue: Number(formData.get('discountValue')),
      minOrderValue: Number(formData.get('minOrderValue')) || 0,
      maxDiscount: formData.get('maxDiscount') ? Number(formData.get('maxDiscount')) : null,
      usageLimit: formData.get('usageLimit') ? Number(formData.get('usageLimit')) : null,
      validFrom: formData.get('validFrom') as string,
      validTo: formData.get('validTo') as string,
      applicableTo: finalApplicableTo,
      isActive: formData.get('isActive') === 'on',
    };

    try {
      const url = editingVoucher 
        ? `/api/admin/vouchers/${editingVoucher.id}` 
        : '/api/admin/vouchers';
      
      const res = await fetch(url, { credentials: 'include',
        method: editingVoucher ? 'PUT' : 'POST',
        headers: { 
          'Content-Type': 'application/json',
          ...(localStorage.getItem('tq_token') ? { Authorization: `Bearer ${localStorage.getItem('tq_token')}` } : {})
        },
        body: JSON.stringify(payload)
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Lỗi hệ thống');

      await fetchInitialData(); // Refresh all
      closeModal();
      MySwal.fire({ icon: 'success', title: 'Thành công', text: 'Đã lưu mã giảm giá!' });
    } catch (err: any) {
      MySwal.fire({ icon: 'error', title: 'Thất bại', text: err.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    const result = await MySwal.fire({
      title: 'Xóa mã giảm giá?',
      text: 'Hành động này không thể hoàn tác!',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Đồng ý',
      cancelButtonText: 'Hủy'
    });

    if (result.isConfirmed) {
      try {
        const res = await fetch(`/api/admin/vouchers/${id}`, { credentials: 'include',
          method: 'DELETE',
          headers: { ...(localStorage.getItem('tq_token') ? { Authorization: `Bearer ${localStorage.getItem('tq_token')}` } : {}) }
        });
        if (!res.ok) throw new Error('Failed');
        fetchInitialData();
        MySwal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Đã xóa', showConfirmButton: false, timer: 1500 });
      } catch (err) {
        MySwal.fire({ icon: 'error', title: 'Lỗi', text: 'Không thể xóa!' });
      }
    }
  };

  const fmtDate = (d: string) => new Date(d).toLocaleString('vi-VN');
  const fmt = (n: number) => n.toLocaleString('vi-VN');

  return (
    <div className="w-full space-y-5">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
        <div>
          <h1 className="academy-page-title text-on-surface">Mã giảm giá (Vouchers)</h1>
          <p className="text-[13px] text-on-surface-variant mt-1">Quản lý các chương trình ưu đãi học phí và mã khuyến mãi.</p>
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          Thêm mã mới
        </button>
      </div>

      <div className="tq-card overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-on-surface-variant">Đang tải mã giảm giá…</div>
        ) : (
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left border-collapse min-w-[860px]">
              <thead>
                <tr className="bg-background/70 border-b border-outline-variant/80 text-on-surface-variant uppercase text-[11px] font-bold tracking-wider">
                  <th className="px-5 py-3 whitespace-nowrap">Mã Code</th>
                  <th className="px-4 py-3 whitespace-nowrap">Mức giảm</th>
                  <th className="px-4 py-3 whitespace-nowrap">Lượt dùng</th>
                  <th className="px-4 py-3 whitespace-nowrap">Phạm vi</th>
                  <th className="px-4 py-3 whitespace-nowrap">Thời hạn</th>
                  <th className="px-4 py-3 whitespace-nowrap">Trạng thái</th>
                  <th className="px-5 py-3 text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/65 text-xs sm:text-sm">
                {vouchers.map((v) => (
                  <tr key={v.id} className="hover:bg-background/60 transition-colors">
                    <td className="px-5 py-3.5 font-mono font-bold text-primary whitespace-nowrap">{v.code}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap font-semibold tabular-nums text-on-surface">
                      {v.discountType === 'PERCENT' ? `${v.discountValue}%` : `${fmt(v.discountValue)}đ`}
                      {v.maxDiscount && <div className="text-[11px] font-normal text-on-surface-variant mt-0.5">Tối đa: {fmt(v.maxDiscount)}đ</div>}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap tabular-nums text-on-surface">
                      {v.usedCount} / {v.usageLimit || '∞'}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold whitespace-nowrap">
                      {v.applicableTo === 'ALL' && <span className="px-2 py-0.5 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 rounded-md">Tất cả</span>}
                      {v.applicableTo === 'COURSES' && <span className="px-2 py-0.5 bg-primary-container text-on-primary-container rounded-md">Khóa học</span>}
                      {v.applicableTo === 'SERVICES' && <span className="px-2 py-0.5 bg-surface-container text-on-surface-variant rounded-md">Dịch vụ cũ</span>}
                      {v.applicableTo.startsWith('SPECIFIC:') && <span className="px-2 py-0.5 bg-[#fff0e7] dark:bg-[#f05a28]/15 text-[#c9471a] dark:text-[#ff9c78] rounded-md">Khóa học cụ thể</span>}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-on-surface-variant whitespace-nowrap tabular-nums">
                      <div>Từ: {fmtDate(v.validFrom)}</div>
                      <div className="mt-0.5">Đến: {fmtDate(v.validTo)}</div>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-xs font-semibold">
                      {!v.isActive ? (
                        <span className="rounded-full bg-rose-500/12 px-2.5 py-0.5 text-rose-700 dark:text-rose-300">Khóa</span>
                      ) : new Date(v.validTo).getTime() < new Date().getTime() ? (
                        <span className="rounded-full bg-[#fff0e7] dark:bg-[#f05a28]/15 px-2.5 py-0.5 text-[#c9471a] dark:text-[#ff9c78]">Hết hạn</span>
                      ) : (
                        <span className="rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-emerald-700 dark:text-emerald-300">Hoạt động</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <button type="button" onClick={() => openModal(v)} className="p-2 hover:bg-primary-container rounded-lg text-on-surface-variant hover:text-primary transition-colors"><span className="material-symbols-outlined text-[18px]">edit</span></button>
                      <button type="button" onClick={() => handleDelete(v.id)} className="p-2 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg text-on-surface-variant hover:text-rose-600 transition-colors"><span className="material-symbols-outlined text-[18px]">delete</span></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-xs">
          <div className="absolute inset-0" onClick={closeModal} />
          <div className="relative bg-surface rounded-2xl w-full max-w-2xl p-6 shadow-2xl border border-outline-variant max-h-[90vh] overflow-y-auto">
            <h2 className="text-base font-bold mb-5 text-on-surface">
              {editingVoucher ? 'Chỉnh sửa mã giảm giá' : 'Tạo mã giảm giá mới'}
            </h2>
            <form id="voucher-form" onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5 text-on-surface-variant">Mã Code (Tự động in hoa)</label>
                <input type="text" name="code" defaultValue={editingVoucher?.code} className="w-full rounded-xl border border-outline-variant bg-background px-3.5 py-2 text-sm uppercase font-mono font-bold text-primary focus:outline-none focus:border-primary" required />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1.5 text-on-surface-variant">Loại giảm giá</label>
                  <select name="discountType" defaultValue={editingVoucher?.discountType || 'FIXED'} className="w-full rounded-xl border border-outline-variant bg-background px-3.5 py-2 text-sm text-on-surface focus:outline-none focus:border-primary">
                    <option value="FIXED">Giảm số tiền cố định (đ)</option>
                    <option value="PERCENT">Giảm theo phần trăm (%)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5 text-on-surface-variant">Mức giảm</label>
                  <input type="number" name="discountValue" defaultValue={editingVoucher?.discountValue} className="w-full rounded-xl border border-outline-variant bg-background px-3.5 py-2 text-sm font-bold text-on-surface focus:outline-none focus:border-primary" required />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1.5 text-on-surface-variant">Đơn tối thiểu (đ)</label>
                  <input type="number" name="minOrderValue" defaultValue={editingVoucher?.minOrderValue} className="w-full rounded-xl border border-outline-variant bg-background px-3.5 py-2 text-sm text-on-surface focus:outline-none focus:border-primary" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5 text-on-surface-variant">Giảm tối đa (đ) (Nếu dùng %)</label>
                  <input type="number" name="maxDiscount" defaultValue={editingVoucher?.maxDiscount} className="w-full rounded-xl border border-outline-variant bg-background px-3.5 py-2 text-sm text-on-surface focus:outline-none focus:border-primary" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1.5 text-on-surface-variant">Từ ngày</label>
                  <input type="datetime-local" name="validFrom" defaultValue={editingVoucher?.validFrom ? new Date(new Date(editingVoucher.validFrom).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0,16) : ''} className="w-full rounded-xl border border-outline-variant bg-background px-3.5 py-2 text-sm text-on-surface focus:outline-none focus:border-primary" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5 text-on-surface-variant">Đến ngày</label>
                  <input type="datetime-local" name="validTo" defaultValue={editingVoucher?.validTo ? new Date(new Date(editingVoucher.validTo).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0,16) : ''} className="w-full rounded-xl border border-outline-variant bg-background px-3.5 py-2 text-sm text-on-surface focus:outline-none focus:border-primary" required />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1.5 text-on-surface-variant">Giới hạn lượt dùng (Trống = Vô hạn)</label>
                  <input type="number" name="usageLimit" defaultValue={editingVoucher?.usageLimit} className="w-full rounded-xl border border-outline-variant bg-background px-3.5 py-2 text-sm text-on-surface focus:outline-none focus:border-primary" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5 text-on-surface-variant">Phạm vi áp dụng</label>
                  <select
                    name="applicableTypeSelect"
                    value={applicableType}
                    onChange={(e) => setApplicableType(e.target.value)}
                    className="w-full rounded-xl border border-outline-variant bg-background px-3.5 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
                  >
                    <option value="ALL">Toàn bộ</option>
                    <option value="COURSES">Chỉ khóa học</option>
                    {applicableType === 'SERVICES' && <option value="SERVICES">Dịch vụ cũ</option>}
                    <option value="SPECIFIC">Chỉ các khóa học được chọn</option>
                  </select>
                </div>
              </div>

              {applicableType === 'SPECIFIC' && (
                <div className="bg-background p-4 rounded-xl border border-outline-variant space-y-2 max-h-[260px] overflow-y-auto">
                  <h3 className="text-xs font-bold text-primary">Chọn khóa học áp dụng</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {courses.map(c => (
                      <label key={c.id} className="flex items-center gap-2 text-xs text-on-surface cursor-pointer p-2 hover:bg-surface-container rounded-lg">
                        <input
                          type="checkbox"
                          checked={selectedItems.has(c.id)}
                          onChange={() => handleToggleItem(c.id)}
                          className="w-4 h-4 rounded accent-[#086fb5]"
                        />
                        <span className="truncate">{c.title}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <label htmlFor="isActive" className="inline-flex items-center gap-2 pt-1 text-xs font-semibold text-on-surface cursor-pointer">
                <input type="checkbox" name="isActive" id="isActive" defaultChecked={editingVoucher ? editingVoucher.isActive : true} className="w-4 h-4 rounded accent-[#086fb5]" />
                Kích hoạt mã giảm giá này
              </label>
            </form>
            <div className="mt-6 flex justify-end gap-2.5 pt-4 border-t border-outline-variant/75">
              <button type="button" onClick={closeModal} className="rounded-xl border border-outline-variant px-4 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container">Hủy</button>
              <button type="submit" form="voucher-form" disabled={isSubmitting} className="btn-primary rounded-xl px-5 py-2 text-xs font-semibold disabled:opacity-50">
                {isSubmitting ? 'Đang lưu…' : 'Lưu lại'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
