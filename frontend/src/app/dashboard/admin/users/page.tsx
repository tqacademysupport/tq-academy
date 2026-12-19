'use client'

import React, { useCallback, useState } from 'react'
import Swal from 'sweetalert2';
import withReactContent from 'sweetalert2-react-content';
import { useRole } from '@/context/RoleContext';
import PaginationControls from '@/components/PaginationControls'
import { useDebouncedSearch, usePaginatedList } from '@/hooks/usePaginatedList'
import { invalidateClientCache } from '@/lib/clientCache'
const MySwal = withReactContent(Swal);

const PAGE_SIZE = 20

const ROLES = ['GUEST', 'HOC_VIEN', 'INSTRUCTOR', 'ADMIN', 'TECHNICIAN']

export default function UsersManagementPage() {
  const [page, setPage] = useState(1)
  const [searchQuery, setSearchQuery] = useState('')

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  
  // Form State
  const [formData, setFormData] = useState({ id: '', name: '', email: '', phone: '', password: '', role: 'GUEST' })
  const [errorMsg, setErrorMsg] = useState('')
  const { role } = useRole()
  
  const q = useDebouncedSearch(searchQuery)
  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE), q })
  const filterLegacyUsers = useCallback((items: any[]) => {
    const search = q.toLocaleLowerCase('vi')
    return items.filter(user => [user.name, user.email, user.phone, user.studentCode].some(
      value => String(value ?? '').toLocaleLowerCase('vi').includes(search),
    ))
  }, [q])
  const { result, loading, error, refresh: fetchUsers } = usePaginatedList(
    '/api/admin/users?' + params, page, PAGE_SIZE, filterLegacyUsers, setPage,
  )
  const users = result?.items ?? []

const handleRoleChange = async (userId: string, newRole: string) => {
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/admin/users/${userId}/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ role: newRole })
      })
      if (res.ok) {
        invalidateClientCache('/api/admin/users')
        invalidateClientCache('/api/admin/stats')
        invalidateClientCache('/api/academic/students')
        fetchUsers()
      } else {
        MySwal.fire({ icon: 'info', title: 'Thông báo', text: 'Có lỗi xảy ra khi cập nhật cấp bậc!' })
      }
    } catch (err) {
      console.error(err)
    }
  }

  const handleDelete = async (userId: string) => {
    const __confirmResult = await MySwal.fire({ title: 'Xác nhận', text: 'Bạn có chắc chắn muốn xóa thành viên này không?', icon: 'warning', showCancelButton: true, confirmButtonText: 'Đồng ý', cancelButtonText: 'Hủy' });
    if (!__confirmResult.isConfirmed) return;
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` },
      })
      if (res.ok) {
        invalidateClientCache('/api/admin/users')
        invalidateClientCache('/api/admin/stats')
        invalidateClientCache('/api/academic/students')
        fetchUsers()
      } else {
        MySwal.fire({ icon: 'info', title: 'Thông báo', text: 'Lỗi khi xóa thành viên.' })
      }
    } catch (err) {
      console.error(err)
    }
  }

  const openCreateModal = () => {
    setIsEditing(false)
    setFormData({ id: '', name: '', email: '', phone: '', password: '', role: 'GUEST' })
    setErrorMsg('')
    setIsModalOpen(true)
  }

  const openEditModal = (user: any) => {
    setIsEditing(true)
    setFormData({ id: user.id, name: user.name, email: user.email, phone: user.phone || '', password: '', role: user.role })
    setErrorMsg('')
    setIsModalOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')
    const token = localStorage.getItem('tq_token')
    
    try {
      const url = isEditing ? `/api/admin/users/${formData.id}` : '/api/admin/users'
      const method = isEditing ? 'PUT' : 'POST'
      
      const payload = { ...formData }
      if (isEditing && !payload.password) delete (payload as any).password // Don't send empty password on edit
      
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify(payload)
      })
      
      const data = await res.json()
      if (res.ok) {
        invalidateClientCache('/api/admin/users')
        invalidateClientCache('/api/admin/stats')
        invalidateClientCache('/api/academic/students')
        setIsModalOpen(false)
        fetchUsers() // Refresh list
      } else {
        setErrorMsg(data.error || 'Đã có lỗi xảy ra')
      }
    } catch (err) {
      setErrorMsg('Lỗi kết nối máy chủ')
    }
  }

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="academy-page-title text-on-surface">Thành viên &amp; Phân quyền</h1>
          <p className="text-on-surface-variant text-sm mt-1">Quản lý tài khoản học viên, mã số học viên và giảng viên.</p>
        </div>
        <div className="flex flex-wrap gap-2.5 items-center">
          <div className="relative w-full sm:w-64">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">search</span>
            <input 
              type="text" 
              placeholder="Tìm tên, email, SĐT, mã HV..." 
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1) }}
              className="w-full h-10 pl-9 pr-4 bg-surface border border-outline-variant rounded-xl text-sm focus:outline-none focus:border-primary text-on-surface placeholder:text-on-surface-variant/70 transition-colors"
            />
          </div>
          <button 
            onClick={openCreateModal}
            className="btn-primary h-10 px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]">person_add</span>
            Thêm thành viên
          </button>
        </div>
      </div>

      <div className="bg-surface border border-outline-variant rounded-2xl p-4 sm:p-5 w-full overflow-hidden">
        {loading ? (
          <div className="text-center py-20 text-on-surface-variant flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-3xl animate-spin text-primary">progress_activity</span>
            <span className="text-sm">Đang tải dữ liệu...</span>
          </div>
        ) : error ? (
          <p role="alert" className="py-12 text-center">Không thể tải thành viên. <button onClick={fetchUsers} className="underline">Thử lại</button></p>
        ) : users.length === 0 ? (
          <div className="text-center py-20 text-on-surface-variant">
            Không tìm thấy thành viên nào.
          </div>
        ) : (
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left min-w-[800px]">
              <thead>
                <tr className="text-on-surface-variant text-xs uppercase tracking-widest border-b border-outline-variant/30">
                  <th className="pb-4 pl-4 pr-4 font-semibold">Thành viên</th>
                  <th className="pb-4 pr-4 font-semibold">Mã học viên</th>
                  <th className="pb-4 pr-4 font-semibold">Số điện thoại</th>
                  <th className="pb-4 pr-4 font-semibold">Vai trò</th>
                  {role !== 'TECHNICIAN' && <th className="pb-4 pr-4 font-semibold text-right">Hành động</th>}
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id} className="border-b border-outline-variant/30 last:border-0 hover:bg-surface-variant/50 transition-colors group">
                    <td className="py-4 pl-4 pr-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-primary-container text-on-primary-container flex items-center justify-center font-bold text-lg border border-outline-variant shrink-0">
                          {user.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-on-surface text-sm font-semibold group-hover:text-primary transition-colors">{user.name}</p>
                          <p className="text-on-surface-variant text-xs font-mono mt-0.5">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 pr-4">
                      {user.studentCode ? (
                        <span className="inline-flex rounded-md bg-[#eaf2ff] px-2 py-0.5 font-mono text-xs font-semibold text-[#086fb5] dark:bg-primary-container dark:text-on-primary-container">
                          {user.studentCode}
                        </span>
                      ) : (
                        <span className="text-on-surface-variant text-xs">—</span>
                      )}
                    </td>
                    <td className="py-4 pr-4">
                      <span className="text-on-surface-variant text-sm font-medium">
                        {user.phone || '—'}
                      </span>
                    </td>
                    <td className="py-4 pr-4">
                      <select 
                        value={user.role}
                        onChange={(e) => handleRoleChange(user.id, e.target.value)}
                        className="bg-background border border-outline-variant text-on-surface text-xs font-semibold tracking-wide rounded-lg px-3 py-2 focus:outline-none focus:border-primary cursor-pointer transition-colors"
                      >
                        {ROLES.map(role => (
                          <option key={role} value={role}>{role}</option>
                        ))}
                      </select>
                    </td>
                    {role !== 'TECHNICIAN' && (
                      <td className="py-4 pr-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button 
                            onClick={() => openEditModal(user)}
                            className="w-8 h-8 rounded-lg bg-primary-container text-on-primary-container flex items-center justify-center hover:brightness-95 transition-all"
                            title="Sửa thông tin"
                          >
                            <span className="material-symbols-outlined text-[16px]">edit</span>
                          </button>
                          <button 
                            onClick={() => handleDelete(user.id)}
                            className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 flex items-center justify-center hover:bg-rose-100 transition-colors disabled:opacity-40"
                            title="Xóa thành viên"
                            disabled={user.email === 'admin@tqmedia.com'}
                          >
                            <span className="material-symbols-outlined text-[16px]">delete</span>
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!error && <PaginationControls result={result} onPageChange={setPage} busy={loading} />}
      </div>

      {/* Modal CRUD */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-surface border border-outline-variant rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-outline-variant/50 flex justify-between items-center bg-surface-variant/30">
              <h3 className="text-lg font-bold text-on-surface">{isEditing ? 'Sửa thông tin thành viên' : 'Thêm thành viên mới'}</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-on-surface-variant hover:text-on-surface transition-colors">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            
            <form onSubmit={handleSave} className="p-6 flex flex-col gap-4 overflow-y-auto">
              {errorMsg && (
                <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm">
                  {errorMsg}
                </div>
              )}
              
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-on-surface-variant ml-1">Họ và tên <span className="text-red-400">*</span></label>
                <input required type="text" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="w-full bg-surface border border-outline-variant/50 rounded-xl px-4 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary transition-colors" />
              </div>
              
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-on-surface-variant ml-1">Email <span className="text-red-400">*</span></label>
                <input required disabled={isEditing && formData.email === 'admin@tqmedia.com'} type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} className="w-full bg-surface border border-outline-variant/50 rounded-xl px-4 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary transition-colors disabled:opacity-50" />
              </div>
              
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-on-surface-variant ml-1">Số điện thoại</label>
                <input type="text" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} className="w-full bg-surface border border-outline-variant/50 rounded-xl px-4 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary transition-colors" />
              </div>
              
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-on-surface-variant ml-1">Mật khẩu {isEditing && <span className="text-on-surface-variant font-normal opacity-70">(Bỏ trống nếu không muốn đổi)</span>}</label>
                <input required={!isEditing} type="password" value={formData.password} onChange={e => setFormData({...formData, password: e.target.value})} className="w-full bg-surface border border-outline-variant/50 rounded-xl px-4 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary transition-colors" />
              </div>

               <div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-on-surface-variant ml-1">Cấp bậc</label>
                  <select value={formData.role} onChange={e => setFormData({...formData, role: e.target.value})} className="w-full bg-surface border border-outline-variant/50 rounded-xl px-4 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary transition-colors">
                    {ROLES.map(role => <option key={role} value={role}>{role}</option>)}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 mt-4 pt-4 border-t border-outline-variant/30">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-5 py-2.5 rounded-xl text-sm font-semibold text-on-surface-variant hover:text-on-surface hover:bg-surface-variant transition-colors">
                  Hủy
                </button>
                <button type="submit" className="btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors">
                  {isEditing ? 'Lưu thay đổi' : 'Tạo mới'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
