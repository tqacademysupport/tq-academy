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
  { value: 'GUEST', label: 'Khách' },
  { value: 'HOC_VIEN', label: 'Học viên' },
  { value: 'INSTRUCTOR', label: 'Giảng viên' },
  { value: 'ADMIN', label: 'Quản trị' },
]

const ROLE_FILTER_TABS = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'HOC_VIEN', label: 'Học viên' },
  { value: 'INSTRUCTOR', label: 'Giảng viên' },
  { value: 'ADMIN', label: 'Quản trị' },
  { value: 'GUEST', label: 'Khách' },
] as const

function getRoleAvatarTone(memberRole?: string) {
  if (memberRole === 'ADMIN') {
    return 'bg-[#EAF3FD] text-[#0A54C2] border-[#C5DFF8] dark:bg-[#132A47] dark:text-[#8EC5FF] dark:border-[#244975]'
  }
  if (memberRole === 'INSTRUCTOR') {
    return 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/50'
  }
  if (memberRole === 'HOC_VIEN') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/50'
  }
  return 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0] dark:bg-white/[0.06] dark:text-slate-300 dark:border-white/10'
}

function getRoleSelectTone(memberRole?: string) {
  if (memberRole === 'ADMIN') {
    return 'border-[#C5DFF8] bg-[#F3F8FF] text-[#0A54C2] dark:border-[#244975] dark:bg-[#132A47]/60 dark:text-[#8EC5FF]'
  }
  if (memberRole === 'INSTRUCTOR') {
    return 'border-indigo-200 bg-indigo-50/70 text-indigo-700 dark:border-indigo-800/60 dark:bg-indigo-950/40 dark:text-indigo-300'
  }
  if (memberRole === 'HOC_VIEN') {
    return 'border-emerald-200 bg-emerald-50/70 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300'
  }
  return 'border-outline-variant bg-surface-container-low text-on-surface'
}

function getMemberInitials(name?: string | null, email?: string | null) {
  const src = (name || email || 'TQ').trim()
  const parts = src.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
  return src.slice(0, 2).toUpperCase()
}

export default function UsersManagementPage() {
  const [page, setPage] = useState(1)
  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState<string>('ALL')
  const [copiedCode, setCopiedCode] = useState<string | null>(null)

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

  // Grant / revoke course modal
  const [grantTarget, setGrantTarget] = useState<any | null>(null)
  const [grantCourseId, setGrantCourseId] = useState('')
  const [grantSaving, setGrantSaving] = useState(false)
  const [revokingKey, setRevokingKey] = useState<string | null>(null)
  const [clearingAllEnrollments, setClearingAllEnrollments] = useState(false)

  const { role } = useRole()
  const { courses } = useCourses({ status: 'active' })

  const q = useDebouncedSearch(searchQuery)
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(PAGE_SIZE),
    q,
    ...(roleFilter !== 'ALL' ? { role: roleFilter } : {}),
  })
  const filterLegacyUsers = useCallback(
    (items: any[]) => {
      const search = q.toLocaleLowerCase('vi')
      return items.filter((u) => {
        if (roleFilter !== 'ALL' && u.role !== roleFilter) return false
        return [u.name, u.email, u.phone, u.studentCode].some((value) =>
          String(value ?? '')
            .toLocaleLowerCase('vi')
            .includes(search)
        )
      })
    },
    [q, roleFilter]
  )
  const { result, loading, error, refresh: fetchUsers } = usePaginatedList(
    '/api/admin/users?' + params,
    page,
    PAGE_SIZE,
    filterLegacyUsers,
    setPage
  )
  const users = result?.items ?? []

  const copyStudentCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedCode(code)
      setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 1500)
    } catch {
      // ignore
    }
  }

  const handleRoleChange = async (member: any, newRole: string) => {
    const ownedCount = Array.isArray(member.enrollments) ? member.enrollments.length : 0
    if (newRole === 'GUEST' && (member.role === 'HOC_VIEN' || ownedCount > 0)) {
      const confirm = await MySwal.fire({
        icon: 'warning',
        title: `Chuyển "${member.name || member.email}" về Khách?`,
        text:
          'Thu hồi ngay quyền truy cập khóa học và giải phóng chỗ lớp; toàn bộ lịch sử thanh toán, điểm số, bài nộp và tiến độ học tập vẫn được bảo toàn an toàn.',
        showCancelButton: true,
        confirmButtonText: 'Chuyển về Khách & Thu hồi',
        cancelButtonText: 'Hủy',
        confirmButtonColor: '#dc2626',
      })
      if (!confirm.isConfirmed) return
    }

    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/admin/users/${member.id}/role`, { credentials: 'include',
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ role: newRole }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        invalidateClientCache('/api/admin/users')
        invalidateClientCache('/api/admin/stats')
        invalidateClientCache('/api/academic/students')
        fetchUsers()
        if (newRole === 'GUEST' && (data.revokedEnrollments ?? 0) > 0) {
          await MySwal.fire({
            icon: 'success',
            title: 'Đã chuyển về Khách',
            text: `Đã thu hồi ${data.revokedEnrollments} khóa học và tắt quyền vào LMS.`,
            timer: 2000,
            showConfirmButton: false,
          })
        }
      } else {
        MySwal.fire({
          icon: 'info',
          title: 'Thông báo',
          text: data.error || 'Có lỗi xảy ra khi cập nhật vai trò!',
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
      const res = await fetch(`/api/admin/users/${userId}`, { credentials: 'include',
        method: 'DELETE',
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      })
      if (res.ok) {
        invalidateClientCache('/api/admin/users')
        invalidateClientCache('/api/admin/stats')
        invalidateClientCache('/api/academic/students')
        fetchUsers()
      } else {
        const data = await res.json().catch(() => ({}))
        MySwal.fire({ icon: 'warning', title: 'Không thể xóa thành viên', text: data.error || 'Lỗi khi xóa thành viên.' })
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

      const res = await fetch(url, { credentials: 'include',
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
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
      const res = await fetch('/api/admin/enrollments', { credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ email: grantTarget.email, courseId: grantCourseId }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        invalidateClientCache('/api/admin/users')
        invalidateClientCache('/api/academic/students')
        invalidateClientCache('/api/admin/stats')
        const addedCourse = courses.find((c) => c.id === grantCourseId)
        setGrantTarget((prev: any) =>
          prev
            ? {
                ...prev,
                role: prev.role === 'GUEST' ? 'HOC_VIEN' : prev.role,
                studentCode: data.studentCode || prev.studentCode,
                enrollments: [
                  { courseId: grantCourseId, courseTitle: addedCourse?.title || data.courseTitle || 'Khóa học' },
                  ...(Array.isArray(prev.enrollments) ? prev.enrollments : []),
                ],
              }
            : null
        )
        setGrantCourseId('')
        fetchUsers()
        await MySwal.fire({
          icon: 'success',
          title: 'Đã cấp khóa học',
          text: 'Học viên đã được cấp quyền khóa học. Bạn có thể xếp ca học tại mục Lịch & Lớp học.',
          timer: 2000,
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

  const handleRevokeCourse = async (userId: string, courseId: string, courseTitle: string) => {
    const ok = await MySwal.fire({
      icon: 'warning',
      title: 'Thu hồi quyền học khóa này?',
      text: `Thu hồi quyền học khóa "${courseTitle}" và trả chỗ lớp hiện tại? Toàn bộ lịch sử thanh toán, điểm số, bài nộp, lượt thi và tiến độ vẫn được bảo toàn.`,
      showCancelButton: true,
      confirmButtonText: 'Thu hồi quyền học',
      cancelButtonText: 'Hủy',
      confirmButtonColor: '#dc2626',
    })
    if (!ok.isConfirmed) return
    setRevokingKey(courseId)
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(
        `/api/admin/enrollments/${encodeURIComponent(courseId)}/${encodeURIComponent(userId)}`,
        { credentials: 'include', method: 'DELETE', headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) } }
      )
      if (res.ok) {
        const data = await res.json().catch(() => ({}))
        invalidateClientCache('/api/admin/users')
        invalidateClientCache('/api/academic/students')
        invalidateClientCache('/api/admin/stats')
        setGrantTarget((prev: any) =>
          prev
            ? {
                ...prev,
                role: data.demotedToGuest ? 'GUEST' : prev.role,
                studentCode: data.demotedToGuest ? null : prev.studentCode,
                enrollments: (prev.enrollments || []).filter((e: any) => e.courseId !== courseId),
              }
            : null
        )
        fetchUsers()
      } else {
        const data = await res.json().catch(() => ({}))
        await MySwal.fire({ icon: 'error', title: 'Chưa gỡ được khóa', text: data.error || 'Vui lòng thử lại.' })
      }
    } finally {
      setRevokingKey(null)
    }
  }

  const handleRevokeAllUserCourses = async (member: any) => {
    const ok = await MySwal.fire({
      icon: 'warning',
      title: 'Thu hồi toàn bộ khóa của học viên này?',
      text: `Thu hồi mềm quyền học tất cả khóa của ${member.name || member.email} và chuyển sang Khách. Toàn bộ lịch sử thanh toán, bài nộp, điểm, lượt thi và tiến độ được bảo toàn để khôi phục khi cấp lại.`,
      showCancelButton: true,
      confirmButtonText: 'Thu hồi tất cả',
      cancelButtonText: 'Hủy',
      confirmButtonColor: '#dc2626',
    })
    if (!ok.isConfirmed) return
    setRevokingKey('__all__')
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/admin/enrollments/user/${encodeURIComponent(member.id)}`, { credentials: 'include',
        method: 'DELETE',
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      })
      if (res.ok) {
        const data = await res.json().catch(() => ({}))
        invalidateClientCache('/api/admin/users')
        invalidateClientCache('/api/academic/students')
        invalidateClientCache('/api/admin/stats')
        setGrantTarget((prev: any) =>
          prev
            ? {
                ...prev,
                role: data.demotedToGuest ? 'GUEST' : prev.role,
                studentCode: data.demotedToGuest ? null : prev.studentCode,
                enrollments: [],
              }
            : null
        )
        fetchUsers()
      }
    } finally {
      setRevokingKey(null)
    }
  }

  const handleClearAllEnrollments = async () => {
    const ok = await MySwal.fire({
      icon: 'warning',
      title: 'Thu hồi toàn bộ học viên & ghi danh?',
      text: 'Thao tác này sẽ gỡ toàn bộ khóa học đã ghi danh, xóa xếp lớp và chuyển tất cả Học viên về vai trò Khách (giữ nguyên Quản trị và Giảng viên) để bạn tự cấp lại từ đầu.',
      showCancelButton: true,
      confirmButtonText: 'Xác nhận thu hồi tất cả',
      cancelButtonText: 'Hủy',
      confirmButtonColor: '#dc2626',
    })
    if (!ok.isConfirmed) return
    setClearingAllEnrollments(true)
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch('/api/admin/enrollments/all', { credentials: 'include',
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ confirm: 'CLEAR_ALL_ENROLLMENTS' }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        invalidateClientCache('/api/admin/users')
        invalidateClientCache('/api/academic/students')
        invalidateClientCache('/api/admin/stats')
        fetchUsers()
        await MySwal.fire({
          icon: 'success',
          title: 'Đã thu hồi toàn bộ học viên',
          text: `Đã gỡ ${data.deletedCount ?? 0} lượt ghi danh và chuyển ${data.demotedStudentsCount ?? 0} tài khoản về Khách. Bạn có thể tự cấp khóa lại ngay.`,
          timer: 2600,
          showConfirmButton: false,
        })
      } else {
        await MySwal.fire({ icon: 'error', title: 'Chưa thể thực hiện', text: data.error || 'Vui lòng thử lại.' })
      }
    } finally {
      setClearingAllEnrollments(false)
    }
  }

  const hasStudentsOrEnrollments = users.some(
    (u: any) =>
      (Array.isArray(u.enrollments) && u.enrollments.length > 0) ||
      u.role === 'HOC_VIEN' ||
      u.role === 'USER'
  )

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="academy-page-title text-on-surface">Thành viên &amp; Phân quyền</h1>
          <p className="text-on-surface-variant text-xs mt-1">
            Quản lý tài khoản, mã học viên 6 số và phân quyền truy cập hệ thống.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {role === 'ADMIN' && hasStudentsOrEnrollments && (
            <button
              type="button"
              disabled={clearingAllEnrollments}
              onClick={() => void handleClearAllEnrollments()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/30 px-3.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/60 transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]">person_remove</span>
              {clearingAllEnrollments ? 'Đang thu hồi…' : 'Thu hồi toàn bộ học viên'}
            </button>
          )}
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] px-4 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[17px]">person_add</span>
            Thêm thành viên
          </button>
        </div>
      </div>

      <div className="tq-card overflow-hidden">
        {/* Single clean toolbar: Role pills + Search */}
        <div className="px-4 py-3 border-b border-outline-variant/80 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-surface">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc theo vai trò">
            {ROLE_FILTER_TABS.map((tab) => {
              const active = roleFilter === tab.value
              return (
                <button
                  key={tab.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setRoleFilter(tab.value)
                    setPage(1)
                  }}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#0F2350] text-white dark:bg-[#3B9EFF] dark:text-[#0B1120]'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                  }`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>

          <div className="relative w-full md:w-64">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[17px]">
              search
            </span>
            <input
              type="search"
              placeholder="Tìm tên, email, SĐT, mã HV..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              className="w-full h-9 pl-9 pr-3 bg-surface-container-low border border-outline-variant rounded-xl text-xs focus:outline-none focus:border-primary text-on-surface placeholder:text-on-surface-variant/70 transition-colors"
            />
          </div>
        </div>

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
            Không tìm thấy thành viên nào phù hợp.
          </div>
        ) : (
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left min-w-[760px]">
              <thead className="border-b border-outline-variant/80 bg-surface-container-low/70 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                <tr>
                  <th className="py-3 pl-5 pr-4">Thành viên</th>
                  <th className="py-3 px-4 w-[150px]">Mã học viên</th>
                  <th className="py-3 px-4 w-[150px]">Số điện thoại</th>
                  <th className="py-3 px-4 w-[170px]">Vai trò</th>
                  {role !== 'TECHNICIAN' && <th className="py-3 pl-4 pr-5 w-[180px] text-right">Thao tác</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/60">
                {users.map((member) => {
                  const canGrantCourse = member.role === 'GUEST' || member.role === 'HOC_VIEN'
                  return (
                  <tr
                    key={member.id}
                    className="hover:bg-[#F7FAFE] dark:hover:bg-white/[0.025] transition-colors group"
                  >
                    <td className="py-3.5 pl-5 pr-4">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl border flex items-center justify-center font-bold text-xs shrink-0 ${getRoleAvatarTone(member.role)}`}>
                          {getMemberInitials(member.name, member.email)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-on-surface text-[13.5px] font-semibold leading-snug truncate">
                            {member.name}
                          </p>
                          <p className="text-on-surface-variant text-xs mt-0.5 truncate">
                            {member.email}
                          </p>
                          {Number(member.revokedEnrollmentsCount) > 0 && (
                            <span className="mt-1 inline-flex items-center rounded-md border border-[#E4EAF2] dark:border-white/10 bg-[#F4F8FB] dark:bg-white/[0.05] px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-[#475569] dark:text-slate-300">
                              Đã lưu lịch sử ({member.revokedEnrollmentsCount} khóa)
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      {member.studentCode ? (
                        <button
                          type="button"
                          onClick={() => void copyStudentCode(String(member.studentCode))}
                          title="Bấm để sao chép mã học viên"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4EAF2] dark:border-white/10 bg-[#F4F7FB] dark:bg-white/[0.05] px-2.5 py-1 font-mono text-xs font-bold tracking-wider text-[#0F2350] dark:text-slate-100 hover:border-[#0A54C2]/40 transition-colors tabular-nums"
                        >
                          <span>{member.studentCode}</span>
                          {copiedCode === String(member.studentCode) && (
                            <span className="font-sans text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                              ✓
                            </span>
                          )}
                        </button>
                      ) : (
                        <span className="text-on-surface-variant/50 text-xs">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="text-on-surface-variant text-[13px] font-medium tabular-nums">
                        {member.phone || '—'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <select
                        value={member.role}
                        onChange={(e) => void handleRoleChange(member, e.target.value)}
                        aria-label={`Vai trò của ${member.name}`}
                        className={`min-w-[132px] h-8 border text-xs font-semibold rounded-lg pl-2.5 pr-8 focus:outline-none focus:border-primary cursor-pointer transition-colors ${getRoleSelectTone(member.role)}`}
                      >
                        {ROLES.map((r) => (
                          <option key={r.value} value={r.value} className="bg-surface text-on-surface">
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    {role !== 'TECHNICIAN' && (
                      <td className="py-3.5 pl-4 pr-5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {role === 'ADMIN' && canGrantCourse && (
                            <button
                              type="button"
                              onClick={() => {
                                const owned = new Set((member.enrollments || []).map((e: any) => e.courseId))
                                const nextAvailable = courses.find((c) => !owned.has(c.id))
                                setGrantTarget(member)
                                setGrantCourseId(nextAvailable?.id || '')
                              }}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-outline-variant bg-surface px-2.5 text-xs font-semibold text-on-surface hover:border-[#0A54C2]/40 hover:bg-[#F3F8FF] hover:text-[#0A54C2] transition-colors whitespace-nowrap"
                              title="Cấp khóa học hoặc gỡ khóa đã ghi danh"
                            >
                              <span className="material-symbols-outlined text-[15px]">school</span>
                              <span>Cấp khóa</span>
                              {Array.isArray(member.enrollments) && member.enrollments.length > 0 && (
                                <span className="rounded-full bg-[#EAF3FD] dark:bg-[#1C3860] px-1.5 py-0 text-[10.5px] font-bold text-[#0A54C2] dark:text-[#8EC5FF] tabular-nums">
                                  {member.enrollments.length}
                                </span>
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(member)}
                            className="w-8 h-8 rounded-lg border border-outline-variant/80 bg-surface text-on-surface-variant hover:border-[#0A54C2]/40 hover:bg-[#F3F8FF] hover:text-[#0A54C2] flex items-center justify-center transition-colors"
                            title="Sửa thông tin"
                          >
                            <span className="material-symbols-outlined text-[16px]">edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(member.id)}
                            className="w-8 h-8 rounded-lg border border-transparent bg-rose-50/80 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 flex items-center justify-center hover:bg-rose-100 hover:border-rose-200 transition-colors disabled:opacity-35"
                            title="Xóa thành viên"
                            disabled={member.email === 'admin@tqmedia.com'}
                          >
                            <span className="material-symbols-outlined text-[16px]">delete</span>
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                )})}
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
                {isEditing && formData.role === 'GUEST' && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 leading-relaxed">
                    Lưu về <strong>Khách</strong> sẽ tự động thu hồi toàn bộ khóa học đang ghi danh và quyền vào LMS của tài khoản này.
                  </p>
                )}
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

      {/* Grant / Revoke Course Modal */}
      {grantTarget && (() => {
        const currentEnrollments: Array<{ courseId: string; courseTitle: string }> = Array.isArray(grantTarget.enrollments)
          ? grantTarget.enrollments
          : []
        const ownedIds = new Set(currentEnrollments.map((e) => e.courseId))
        const availableCourses = courses.filter((c) => !ownedIds.has(c.id))
        return (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
          onClick={() => !grantSaving && !revokingKey && setGrantTarget(null)}
        >
          <div
            className="bg-surface border border-outline-variant rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-outline-variant/80 flex justify-between items-center">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-on-surface">Quản lý &amp; Cấp khóa học</h3>
                <p className="text-xs text-on-surface-variant mt-0.5 truncate">
                  {grantTarget.name} · {grantTarget.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !grantSaving && !revokingKey && setGrantTarget(null)}
                className="text-on-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              {/* Enrolled courses list with 1-click revoke */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-on-surface-variant">
                    Khóa đang ghi danh ({currentEnrollments.length})
                  </span>
                  {currentEnrollments.length > 0 && (
                    <button
                      type="button"
                      disabled={Boolean(revokingKey)}
                      onClick={() => void handleRevokeAllUserCourses(grantTarget)}
                      className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline disabled:opacity-40"
                    >
                      {revokingKey === '__all__' ? 'Đang gỡ…' : 'Gỡ tất cả'}
                    </button>
                  )}
                </div>
                {currentEnrollments.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-outline-variant px-3.5 py-2.5 text-xs text-on-surface-variant">
                    Chưa ghi danh khóa học nào.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {currentEnrollments.map((enr) => (
                      <li
                        key={enr.courseId}
                        className="flex items-center justify-between gap-2 rounded-xl border border-outline-variant/80 bg-surface-container-low px-3 py-2 text-xs"
                      >
                        <span className="font-medium text-on-surface truncate">{enr.courseTitle}</span>
                        <button
                          type="button"
                          disabled={Boolean(revokingKey)}
                          onClick={() => void handleRevokeCourse(grantTarget.id, enr.courseId, enr.courseTitle)}
                          className="shrink-0 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/40 px-2 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 disabled:opacity-40"
                        >
                          {revokingKey === enr.courseId ? 'Đang gỡ…' : 'Gỡ'}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Manual grant form (fallback when auto transfer fails) */}
              <form onSubmit={handleGrantCourse} className="space-y-3.5 pt-4 border-t border-outline-variant/70">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-on-surface-variant">
                    Cấp thêm khóa học (dự phòng khi chuyển khoản tự động lỗi)
                  </label>
                  <select
                    required
                    value={grantCourseId}
                    onChange={(e) => setGrantCourseId(e.target.value)}
                    disabled={availableCourses.length === 0}
                    className="w-full bg-background border border-outline-variant rounded-xl px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary disabled:opacity-50"
                  >
                    <option value="">
                      {availableCourses.length === 0 ? 'Đã có đủ tất cả khóa học' : '-- Chọn khóa học cần cấp --'}
                    </option>
                    {availableCourses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="rounded-xl bg-primary-container/50 border border-primary/20 px-3.5 py-2 text-xs text-on-surface-variant leading-relaxed">
                  Tự cấp quyền học và sinh mã học viên 6 số nếu chưa có. Xếp ca học tại mục <strong>Lịch &amp; Lớp học</strong>.
                </p>
                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={grantSaving}
                    onClick={() => setGrantTarget(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-on-surface-variant hover:bg-surface-container"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={grantSaving || !grantCourseId || availableCourses.length === 0}
                    className="rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] px-4 py-2 text-xs font-semibold text-white disabled:opacity-45 transition-colors"
                  >
                    {grantSaving ? 'Đang cấp…' : 'Xác nhận cấp khóa'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
        )
      })()}
    </div>
  )
}
