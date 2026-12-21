'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import SurfaceLink from '@/components/SurfaceLink'
import { useRole } from '@/context/RoleContext'

interface AdminCertificate {
  id: string
  code: string
  courseId: string
  userId: string
  studentName: string
  courseTitle: string
  instructorName: string
  status: 'ISSUED' | 'REVOKED' | string
  issuedAt: string
  revokedAt: string | null
  verifyUrl: string
}

interface EnrollmentOption {
  id: string
  courseId: string
  userId: string
  course?: { id: string; title: string } | null
  user?: { id: string; name?: string | null; email?: string | null; studentCode?: string | null } | null
}

interface CourseOption {
  id: string
  title: string
}

export default function AdminCertificatesPage() {
  const { user } = useRole()
  const isAdmin = user?.role === 'ADMIN'

  const [items, setItems] = useState<AdminCertificate[]>([])
  const [enrollments, setEnrollments] = useState<EnrollmentOption[]>([])
  const [courses, setCourses] = useState<CourseOption[]>([])

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ISSUED' | 'REVOKED'>('ALL')
  const [courseFilter, setCourseFilter] = useState<string>('ALL')
  const [searchText, setSearchText] = useState('')

  const [selectedEnrollmentKey, setSelectedEnrollmentKey] = useState('')
  const [issuing, setIssuing] = useState(false)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null)
  const [copiedCode, setCopiedCode] = useState<string | null>(null)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadData = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const token = localStorage.getItem('tq_token')
      const headers = { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      const params = new URLSearchParams()
      if (statusFilter !== 'ALL') params.set('status', statusFilter)
      if (courseFilter !== 'ALL') params.set('courseId', courseFilter)

      const [certRes, enrollRes, courseRes] = await Promise.all([
        fetch(`/api/admin/certificates${params.toString() ? `?${params.toString()}` : ''}`, { credentials: 'include',
          headers,
          cache: 'no-store',
        }),
        fetch('/api/enrollments?all=true', { credentials: 'include', headers, cache: 'no-store' }),
        fetch('/api/courses', { credentials: 'include', cache: 'no-store' }),
      ])

      const certData = await certRes.json().catch(() => ({}))
      if (!certRes.ok) throw new Error(certData?.error || 'Không tải được danh sách chứng nhận.')
      setItems(Array.isArray(certData?.items) ? certData.items : [])

      if (enrollRes.ok) {
        const enrollData = await enrollRes.json().catch(() => [])
        const rows = Array.isArray(enrollData)
          ? enrollData
          : Array.isArray(enrollData?.items)
            ? enrollData.items
            : []
        setEnrollments(rows)
      }

      if (courseRes.ok) {
        const courseData = await courseRes.json().catch(() => [])
        const rows = Array.isArray(courseData)
          ? courseData
          : Array.isArray(courseData?.items)
            ? courseData.items
            : []
        setCourses(rows.map((c: any) => ({ id: String(c.id), title: String(c.title || c.id) })))
      }
    } catch (err: any) {
      setError(err?.message || 'Lỗi tải dữ liệu chứng nhận.')
    } finally {
      setLoading(false)
    }
  }, [isAdmin, statusFilter, courseFilter])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const issuedMap = useMemo(() => {
    const map = new Map<string, AdminCertificate>()
    for (const item of items) {
      map.set(`${item.courseId}::${item.userId}`, item)
    }
    return map
  }, [items])

  const filteredItems = useMemo(() => {
    const q = searchText.trim().toLowerCase()
    if (!q) return items
    return items.filter(
      (item) =>
        item.code.toLowerCase().includes(q) ||
        item.studentName.toLowerCase().includes(q) ||
        item.courseTitle.toLowerCase().includes(q) ||
        item.instructorName.toLowerCase().includes(q)
    )
  }, [items, searchText])

  const stats = useMemo(() => {
    const total = items.length
    const issued = items.filter((c) => c.status === 'ISSUED').length
    const revoked = items.filter((c) => c.status === 'REVOKED').length
    return { total, issued, revoked }
  }, [items])

  const handleManualIssue = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedEnrollmentKey) {
      setError('Vui lòng chọn học viên đã ghi danh khóa học để cấp chứng nhận.')
      return
    }
    const [courseId, userId] = selectedEnrollmentKey.split('::')
    if (!courseId || !userId) return

    setIssuing(true)
    setError('')
    setNotice('')
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch('/api/admin/certificates/issue', { credentials: 'include',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ courseId, userId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Không thể cấp chứng nhận.')
      setNotice(`Đã cấp/kích hoạt chứng nhận mã ${data?.certificate?.code || ''} thành công.`)
      setSelectedEnrollmentKey('')
      await loadData()
    } catch (err: any) {
      setError(err?.message || 'Lỗi khi cấp chứng nhận.')
    } finally {
      setIssuing(false)
    }
  }

  const handleStatusChange = async (cert: AdminCertificate, nextStatus: 'ISSUED' | 'REVOKED') => {
    setUpdatingId(cert.id)
    setError('')
    setNotice('')
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/admin/certificates/${encodeURIComponent(cert.id)}`, { credentials: 'include',
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ status: nextStatus }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Không thể cập nhật trạng thái chứng nhận.')
      setConfirmRevokeId(null)
      setNotice(
        nextStatus === 'REVOKED'
          ? `Đã thu hồi chứng nhận ${cert.code}.`
          : `Đã khôi phục hiệu lực chứng nhận ${cert.code}.`
      )
      await loadData()
    } catch (err: any) {
      setError(err?.message || 'Lỗi cập nhật chứng nhận.')
    } finally {
      setUpdatingId(null)
    }
  }

  const handleCopyVerify = async (cert: AdminCertificate) => {
    try {
      await navigator.clipboard.writeText(cert.verifyUrl)
      setCopiedCode(cert.code)
      window.setTimeout(() => setCopiedCode((prev) => (prev === cert.code ? null : prev)), 2500)
    } catch {}
  }

  const formatDate = (iso?: string | null) => {
    if (!iso) return '—'
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date(iso))
  }

  if (!isAdmin) {
    return (
      <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-8 text-center space-y-2">
        <h1 className="text-lg font-bold text-[#1B2124] dark:text-white">Chỉ dành cho Ban Đào tạo</h1>
        <p className="text-sm text-[#4D595E] dark:text-slate-400">
          Tài khoản hiện tại không có quyền quản lý chứng nhận toàn trung tâm.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#1B2124] dark:text-white">
            Quản lý Chứng nhận hoàn thành
          </h1>
          <p className="text-xs sm:text-sm text-[#4D595E] dark:text-slate-400 mt-1">
            Cấp chứng nhận cho học viên đã ghi danh, theo dõi mã xác thực và thu hồi hoặc khôi phục hiệu lực.
          </p>
        </div>
        <SurfaceLink
          surface="storefront"
          href="/verify"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DBE6EB] dark:border-white/15 px-3.5 py-2 text-xs font-semibold text-[#1B2124] dark:text-white hover:bg-[#F4F8FB] dark:hover:bg-white/5 no-underline"
        >
          <span className="material-symbols-outlined text-[16px]">verified</span>
          Trang tra cứu công khai ↗
        </SurfaceLink>
      </div>

      {/* KPI summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-4">
          <p className="text-xs font-medium text-[#77878F]">Tổng chứng nhận</p>
          <p className="text-2xl font-extrabold text-[#1B2124] dark:text-white mt-1">{stats.total}</p>
        </div>
        <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-4">
          <p className="text-xs font-medium text-[#77878F]">Đang hợp lệ</p>
          <p className="text-2xl font-extrabold text-[#146B34] dark:text-emerald-400 mt-1">{stats.issued}</p>
        </div>
        <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-4">
          <p className="text-xs font-medium text-[#77878F]">Đã thu hồi</p>
          <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">{stats.revoked}</p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-200"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {/* Manual Issue Form */}
      <section className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5 space-y-3">
        <h2 className="text-base font-bold text-[#1B2124] dark:text-white">
          Cấp chứng nhận cho học viên
        </h2>
        <form onSubmit={handleManualIssue} className="flex flex-col md:flex-row gap-3">
          <select
            value={selectedEnrollmentKey}
            onChange={(e) => setSelectedEnrollmentKey(e.target.value)}
            className="flex-1 rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-[#FAFCFE] dark:bg-[#0B111A] px-3.5 py-2.5 text-sm text-[#1B2124] dark:text-white"
            aria-label="Chọn học viên và khóa học đã ghi danh"
          >
            <option value="">-- Chọn học viên đã ghi danh khóa học --</option>
            {enrollments.map((enr) => {
              const key = `${enr.courseId}::${enr.userId}`
              const existing = issuedMap.get(key)
              const studentLabel = enr.user?.name || enr.user?.email || enr.userId
              const emailLabel = enr.user?.email ? ` (${enr.user.email})` : ''
              const courseLabel = enr.course?.title || enr.courseId
              const suffix = existing
                ? existing.status === 'ISSUED'
                  ? ` · Đã cấp (${existing.code})`
                  : ` · Đã thu hồi (${existing.code})`
                : ''
              return (
                <option key={enr.id} value={key}>
                  {studentLabel}
                  {emailLabel} — {courseLabel}
                  {suffix}
                </option>
              )
            })}
          </select>
          <button
            type="submit"
            disabled={issuing || !selectedEnrollmentKey}
            className="shrink-0 rounded-xl bg-[#0872b6] hover:bg-[#065d96] disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white"
          >
            {issuing ? 'Đang cấp...' : 'Cấp chứng nhận'}
          </button>
        </form>
        <p className="text-xs text-[#77878F]">
          Nếu học viên đã từng bị thu hồi chứng nhận cho khóa này, thao tác cấp lại sẽ khôi phục hiệu lực trên chính mã chứng nhận cũ và ghi vào nhật ký hoạt động.
        </p>
      </section>

      {/* Filter & List */}
      <section className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Tìm mã chứng nhận, tên học viên, khóa học..."
            className="flex-1 rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-[#FAFCFE] dark:bg-[#0B111A] px-3.5 py-2 text-sm text-[#1B2124] dark:text-white"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ISSUED' | 'REVOKED')}
            className="rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-[#FAFCFE] dark:bg-[#0B111A] px-3 py-2 text-sm text-[#1B2124] dark:text-white"
            aria-label="Lọc trạng thái chứng nhận"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="ISSUED">Đang hợp lệ</option>
            <option value="REVOKED">Đã thu hồi</option>
          </select>
          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-[#FAFCFE] dark:bg-[#0B111A] px-3 py-2 text-sm text-[#1B2124] dark:text-white"
            aria-label="Lọc theo khóa học"
          >
            <option value="ALL">Tất cả khóa học</option>
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.title}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <p className="text-sm text-[#77878F] py-6 text-center">Đang tải danh sách chứng nhận...</p>
        ) : filteredItems.length === 0 ? (
          <p className="text-sm text-[#77878F] py-6 text-center">
            Chưa có chứng nhận nào khớp bộ lọc hiện tại.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#DBE6EB] dark:border-white/10 text-xs uppercase tracking-wider text-[#77878F]">
                  <th className="py-3 pr-4">Mã chứng nhận</th>
                  <th className="py-3 pr-4">Học viên</th>
                  <th className="py-3 pr-4">Khóa học</th>
                  <th className="py-3 pr-4">Ngày cấp</th>
                  <th className="py-3 pr-4">Trạng thái</th>
                  <th className="py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF3F6] dark:divide-white/5">
                {filteredItems.map((cert) => {
                  const isIssued = cert.status === 'ISSUED'
                  const busy = updatingId === cert.id
                  return (
                    <tr key={cert.id} className="align-middle">
                      <td className="py-3.5 pr-4 font-mono text-xs font-bold text-[#0872b6] dark:text-[#7DB1F5] whitespace-nowrap">
                        {cert.code}
                      </td>
                      <td className="py-3.5 pr-4 font-semibold text-[#1B2124] dark:text-white">
                        {cert.studentName}
                      </td>
                      <td className="py-3.5 pr-4">
                        <div className="font-medium text-[#1B2124] dark:text-slate-100">{cert.courseTitle}</div>
                        <div className="text-xs text-[#77878F]">GV: {cert.instructorName}</div>
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-[#4D595E] dark:text-slate-300 whitespace-nowrap">
                        <div>{formatDate(cert.issuedAt)}</div>
                        {cert.revokedAt && (
                          <div className="text-rose-600 dark:text-rose-400">
                            Thu hồi: {formatDate(cert.revokedAt)}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            isIssued
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {isIssued ? 'Hợp lệ' : 'Đã thu hồi'}
                        </span>
                      </td>
                      <td className="py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => void handleCopyVerify(cert)}
                            className="rounded-lg border border-[#DBE6EB] dark:border-white/15 px-2.5 py-1 text-xs font-medium text-[#1B2124] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
                          >
                            {copiedCode === cert.code ? 'Đã chép' : 'Link'}
                          </button>
                          <SurfaceLink
                            surface="storefront"
                            href={`/verify/${encodeURIComponent(cert.code)}`}
                            className="rounded-lg border border-[#DBE6EB] dark:border-white/15 px-2.5 py-1 text-xs font-medium text-[#0872b6] dark:text-[#7DB1F5] hover:bg-slate-50 dark:hover:bg-white/5 no-underline"
                          >
                            Xác thực ↗
                          </SurfaceLink>
                          {isIssued ? (
                            confirmRevokeId === cert.id ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleStatusChange(cert, 'REVOKED')}
                                  className="rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 px-2.5 py-1 text-xs font-bold text-white"
                                >
                                  {busy ? 'Đang xử lý...' : 'Xác nhận thu hồi'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setConfirmRevokeId(null)}
                                  className="rounded-lg border border-[#DBE6EB] dark:border-white/15 px-2 py-1 text-xs text-[#77878F]"
                                >
                                  Hủy
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setConfirmRevokeId(cert.id)}
                                className="rounded-lg border border-rose-300 dark:border-rose-500/40 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              >
                                Thu hồi
                              </button>
                            )
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleStatusChange(cert, 'ISSUED')}
                              className="rounded-lg bg-[#146B34] hover:bg-[#0F5428] disabled:opacity-50 px-2.5 py-1 text-xs font-semibold text-white"
                            >
                              {busy ? 'Đang xử lý...' : 'Khôi phục'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
