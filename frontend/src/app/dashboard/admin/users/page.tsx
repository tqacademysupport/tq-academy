'use client'

import React, { useCallback, useState } from 'react'
import Swal from 'sweetalert2'
import withReactContent from 'sweetalert2-react-content'
import { useRole } from '@/context/RoleContext'
import { useCourses } from '@/hooks/useCourses'
import PaginationControls from '@/components/PaginationControls'
import { useDebouncedSearch, usePaginatedList } from '@/hooks/usePaginatedList'
import { invalidateClientCache } from '@/lib/clientCache'

const MySwal = withReactContent(Swal)

const PAGE_SIZE = 20

const ROLES = [
  { value: 'GUEST', label: 'Khách (GUEST)' },
  { value: 'HOC_VIEN', label: 'Học viên (HOC_VIEN)' },
  { value: 'INSTRUCTOR', label: 'Giảng viên (INSTRUCTOR)' },
  { value: 'ADMIN', label: 'Quản trị (ADMIN)' },
  { value: 'TECHNICIAN', label: 'Kỹ thuật (TECHNICIAN)' },
]

export default function UsersManagementPage() {
  const [page, setPage] = useState(1)
  const [searchQuery, setSearchQuery] = useState('')

  // Member create/edit modal
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [formData, setFormData] = useState({
    id: '',
    name: '',
    email: '',
    phone: '',
    password: '',
    role: 'GUEST',
  })
  const [errorMsg, setErrorMsg] = useState('')

  // Grant course modal (replaces removed Ghi danh & Duyệt đơn tab cleanly)
  const [grantTarget, setGrantTarget] = useState<any | null>(null)
  const [grantCourseId, setGrantCourseId] = useState('')
  const [grantSaving, setGrantSaving] = useState(false)

  const { role } = useRole()
  const { courses } = useCourses({ status: 'active' })

  const q = useDebouncedSearch(searchQuery)
  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE), q })
  const filterLegacyUsers = useCallback(
    (items: any[]) => {
      const search = q.toLocaleLowerCase('vi')
      return items.filter((u) =>
        [u.name, u.email, u.phone, u.studentCode].some((value) =>
          String(value ?? '')
            .toLocaleLowerCase('vi')
            .includes(search)
        )
      )
    },
    [q]
  )
  const { result, loading, error, refresh: fetchUsers } = usePaginatedList(
    '/api/admin/users?' + params,
    page,
    PAGE_SIZE,
    filterLegacyUsers,
    setPage
  )
  const users = result?.items ?? []

  const handleRoleChange = async (userId: string, newRole: string) => {
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/admin/users/${userId}/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ role: newRole }),
      })
      if (res.ok) {
        invalidateClientCache('/api/admin/users')
        invalidateClientCache('/api/admin/stats')
        invalidateClientCache('/api/academic/students')
        fetchUsers()
      } else {
        MySwal.fire({
          icon: 'info',
          title: 'Thông báo',
          text: 'Có lỗi xảy ra khi cập nhật cấp bậc!',
        })
      }
    } catch (err) {
      console.error(err)
    }
  }

  const handleDelete = async (userId: string) => {
    const confirmResult = await MySwal.fire({
      title: 'Xác nhận',
      text: 'Bạn có chắc chắn muốn xóa thành viên này không?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Đồng ý',
      cancelButtonText: 'Hủy',
    })
    if (!confirmResult.isConfirmed) return
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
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

  const openEditModal = (member: any) => {
    setIsEditing(true)
    setFormData({
      id: member.id,
      name: member.name,
      email: member.email,
      phone: member.phone || '',
      password: '',
      role: member.role,
    })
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
      if (isEditing && !payload.password) delete (payload as any).password

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      })

      const data = await res.json()
      if (res.ok) {
        invalidateClientCache('/api/admin/users')
        invalidateClientCache('/api/admin/stats')
        invalidateClientCache('/api/academic/students')
        setIsModalOpen(false)
        fetchUsers()
      } else {
        setErrorMsg(data.error || 'Đã có lỗi xảy ra')
      }
    } catch {
      setErrorMsg('Lỗi kết nối máy chủ')
    }
  }

  const handleGrantCourse = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!grantTarget || !grantCourseId || grantSaving) return
    setGrantSaving(true)
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch('/api/admin/enrollments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ email: grantTarget.email, courseId: grantCourseId }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        invalidateClientCache('/api/admin/users')
        invalidateClientCache('/api/academic/students')
        invalidateClientCache('/api/admin/stats')
        setGrantTarget(null)
        setGrantCourseId('')
        fetchUsers()
        await MySwal.fire({
          icon: 'success',
          title: 'Đã cấp khóa học',
          text: 'Học viên đã được cấp quyền khóa học. Bạn có thể xếp ca học tại mục Lịch học & Lớp.',
          timer: 2200,
          showConfirmButton: false,
        })
      } else {
        await MySwal.fire({
          icon: 'error',
          title: 'Chưa cấp được khóa học',
          text: data.error || 'Vui lòng thử lại.',
        })
      }
    } catch {
      await MySwal.fire({
        icon: 'error',
        title: 'Lỗi kết nối',
        text: 'Không thể kết nối tới máy chủ.',
      })
    } finally {
      setGrantSaving(false)
    }
  }

  return (
    <div className="w-full space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="academy-page-title text-on-surface">Thành viên &amp; Phân quyền</h1>
          <p className="text-on-surface-variant text-[13px] mt-1">
            Quản lý tài khoản, mã học viên, vai trò và cấp quyền khóa học trực tiếp.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 items-center">
          <div className="relative w-full sm:w-64">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">
              search
            </span>
            <input
              type="text"
              placeholder="Tìm tên, email, SĐT, mã HV..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              className="w-full h-9 pl-9 pr-4 bg-surface border border-outline-variant rounded-xl text-[13px] focus:outline-none focus:border-primary text-on-surface placeholder:text-on-surface-variant/70 transition-colors"
            />
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="btn-primary h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]">person_add</span>
            Thêm thành viên
          </button>
        </div>
      </div>

      <div className="tq-card overflow-hidden">
        {loading ? (
          <div className="text-center py-16 text-on-surface-variant flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-3xl animate-spin text-primary">
              progress_activity
            </span>
            <span className="text-xs">Đang tải danh sách thành viên…</span>
          </div>
        ) : error ? (
          <p role="alert" className="py-12 text-center text-sm text-on-surface-variant">
            Không thể tải thành viên.{' '}
            <button type="button" onClick={fetchUsers} className="font-semibold text-primary underline">
              Thử lại
            </button>
          </p>
        ) : users.length === 0 ? (
          <div className="text-center py-16 text-sm text-on-surface-variant">
            Không tìm thấy thành viên nào.
          </div>
        ) : (
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left min-w-[780px]">
              <thead className="border-b border-outline-variant/80 bg-background/70 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                <tr>
                  <th className="py-3 pl-5 pr-4">Thành viên</th>
                  <th className="py-3 pr-4">Mã học viên</th>
                  <th className="py-3 pr-4">Số điện thoại</th>
                  <th className="py-3 pr-4">Vai trò</th>
                  {role !== 'TECHNICIAN' && <th className="py-3 pr-5 text-right">Thao tác</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/65">
                {users.map((member) => (
                  <tr
                    key={member.id}
                    className="hover:bg-background/60 transition-colors group"
                  >
                    <td className="py-3.5 pl-5 pr-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-primary-container text-on-primary-container flex items-center justify-center font-bold text-sm shrink-0">
                          {(member.name || member.email || 'U').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-on-surface text-[13.5px] font-semibold group-hover:text-primary transition-colors truncate">
                            {member.name}
                          </p>
                          <p className="text-on-surface-variant text-xs font-mono mt-0.5 truncate">
                            {member.email}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 pr-4">
                      {member.studentCode ? (
                        <span className="inline-flex rounded-md bg-primary-container px-2 py-0.5 font-mono text-xs font-semibold text-on-primary-container">
                          {member.studentCode}
                        </span>
                      ) : (
                        <span className="text-on-surface-variant/70 text-xs">—</span>
                      )}
                    </td>
                    <td className="py-3.5 pr-4">
                      <span className="text-on-surface-variant text-[13px] font-medium tabular-nums">
                        {member.phone || '—'}
                      </span>
                    </td>
                    <td className="py-3.5 pr-4">
                      <select
                        value={member.role}
                        onChange={(e) => handleRoleChange(member.id, e.target.value)}
                        aria-label={`Vai trò của ${member.name}`}
                        className="bg-background border border-outline-variant text-on-surface text-xs font-semibold rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-primary cursor-pointer transition-colors"
                      >
                        {ROLES.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    {role !== 'TECHNICIAN' && (
                      <td className="py-3.5 pr-5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {role === 'ADMIN' && (
                            <button
                              type="button"
                              onClick={() => {
                                setGrantTarget(member)
                                setGrantCourseId(courses[0]?.id || '')
                              }}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-outline-variant bg-surface px-2.5 text-xs font-semibold text-on-surface hover:border-primary hover:text-primary transition-colors"
                              title="Cấp khóa học cho học viên này"
                            >
                              <span className="material-symbols-outlined text-[15px]">school</span>
                              <span className="hidden xl:inline">Cấp khóa</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(member)}
                            className="w-8 h-8 rounded-lg bg-primary-container text-on-primary-container flex items-center justify-center hover:brightness-95 transition-all"
                            title="Sửa thông tin"
                          >
                            <span className="material-symbols-outlined text-[16px]">edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(member.id)}
                            className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 flex items-center justify-center hover:bg-rose-100 transition-colors disabled:opacity-40"
                            title="Xóa thành viên"
                            disabled={member.email === 'admin@tqmedia.com'}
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
        {!error && (
          <div className="border-t border-outline-variant/65 px-5 py-3">
            <PaginationControls result={result} onPageChange={setPage} busy={loading} />
          </div>
        )}
      </div>

      {/* Member CRUD Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
          <div className="bg-surface border border-outline-variant rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-outline-variant/80 flex justify-between items-center">
              <h3 className="text-base font-bold text-on-surface">
                {isEditing ? 'Sửa thông tin thành viên' : 'Thêm thành viên mới'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-on-surface-variant hover:text-on-surface transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 flex flex-col gap-4 overflow-y-auto">
              {errorMsg && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/25 rounded-xl text-rose-600 dark:text-rose-400 text-xs font-medium">
                  {errorMsg}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface-variant">
                  Họ và tên <span className="text-rose-500">*</span>
                </label>
                <input
                  required
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full bg-background border border-outline-variant rounded-xl px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface-variant">
                  Email <span className="text-rose-500">*</span>
                </label>
                <input
                  required
                  disabled={isEditing && formData.email === 'admin@tqmedia.com'}
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full bg-background border border-outline-variant rounded-xl px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary disabled:opacity-50"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface-variant">
                  Số điện thoại
                </label>
                <input
                  type="text"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full bg-background border border-outline-variant rounded-xl px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface-variant">
                  Mật khẩu{' '}
                  {isEditing && (
                    <span className="font-normal opacity-75">(Bỏ trống nếu giữ nguyên)</span>
                  )}
                </label>
                <input
                  required={!isEditing}
                  type="password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className="w-full bg-background border border-outline-variant rounded-xl px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface-variant">Vai trò</label>
                <select
                  value={formData.role}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                  className="w-full bg-background border border-outline-variant rounded-xl px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                >
                  {ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-outline-variant/70">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="btn-primary px-4 py-2 rounded-xl text-xs font-semibold"
                >
                  {isEditing ? 'Lưu thay đổi' : 'Tạo mới'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Grant Course Modal */}
      {grantTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
          onClick={() => !grantSaving && setGrantTarget(null)}
        >
          <div
            className="bg-surface border border-outline-variant rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-outline-variant/80 flex justify-between items-center">
              <div>
                <h3 className="text-base font-bold text-on-surface">Cấp khóa học</h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  {grantTarget.name} · {grantTarget.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !grantSaving && setGrantTarget(null)}
                className="text-on-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <form onSubmit={handleGrantCourse} className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface-variant">
                  Chọn khóa học cần cấp <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={grantCourseId}
                  onChange={(e) => setGrantCourseId(e.target.value)}
                  className="w-full bg-background border border-outline-variant rounded-xl px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                >
                  <option value="">-- Chọn khóa học --</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <p className="rounded-xl bg-primary-container/50 border border-primary/20 px-3.5 py-2.5 text-xs text-on-surface-variant leading-relaxed">
                Hệ thống tự cấp quyền học (và sinh mã học viên nếu chưa có). Ca học sẽ được trung tâm sắp xếp tại mục <strong>Lịch học &amp; Lớp</strong>.
              </p>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={grantSaving}
                  onClick={() => setGrantTarget(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-on-surface-variant hover:bg-surface-container"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={grantSaving || !grantCourseId}
                  className="btn-primary px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50"
                >
                  {grantSaving ? 'Đang cấp…' : 'Xác nhận cấp khóa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
