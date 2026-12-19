'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Swal from 'sweetalert2';
import withReactContent from 'sweetalert2-react-content';
import { useRole } from '@/context/RoleContext'
import { useCourses } from '@/hooks/useCourses'
import PaginationControls from '@/components/PaginationControls'
import CourseOrdersTab from './CourseOrdersTab'
import { useDebouncedSearch, usePaginatedList } from '@/hooks/usePaginatedList'
import { fetchCachedJson, invalidateClientCache } from '@/lib/clientCache'

const MySwal = withReactContent(Swal)
const PAGE_SIZE = 20

export default function AdminEnrollmentsPage() {
  const { role, user, isLoading: isRoleLoading } = useRole()
  const canManage = role === 'ADMIN' || role === 'INSTRUCTOR'
  const router = useRouter()
  const [tab, setTab] = useState<'students' | 'orders'>('students')
  const showOrders = role === 'ADMIN' && tab === 'orders'
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(1)
  const q = useDebouncedSearch(searchQuery)
  const params = new URLSearchParams({ all: 'true', page: String(page), pageSize: String(PAGE_SIZE), q })
  const filterLegacyEnrollments = useCallback((items: any[]) => {
    const search = q.toLocaleLowerCase('vi')
    return items.filter(enrollment => [enrollment.userName, enrollment.userEmail, enrollment.courseTitle].some(
      value => String(value ?? '').toLocaleLowerCase('vi').includes(search),
    ))
  }, [q])
  const { result, loading, error, refresh, setResult } = usePaginatedList(
    canManage ? '/api/enrollments?' + params : null, page, PAGE_SIZE, filterLegacyEnrollments, setPage, user?.id,
  )
  const enrollments = result?.items ?? []
  const { courses: availableCourses } = useCourses()

  // Progress Modal
  const [selectedEnrollment, setSelectedEnrollment] = useState<any>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false)
  const [selectedDetails, setSelectedDetails] = useState<any>(null)

  // Add Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [addEmail, setAddEmail] = useState('')
  const [addCourseId, setAddCourseId] = useState('')
  const [availableUsers, setAvailableUsers] = useState<any[]>([])

  useEffect(() => {
    if (!isRoleLoading && !canManage) router.replace('/dashboard')
  }, [isRoleLoading, canManage, router])

  useEffect(() => {
    if (role !== 'ADMIN' || !isAddModalOpen) return
    const token = localStorage.getItem('tq_token')
    if (!token) return
    let active = true
    fetchCachedJson<any>('/api/admin/users?page=1&pageSize=100', {
      ttlMs: 30_000,
      headers: { Authorization: 'Bearer ' + token },
    })
      .then(data => {
        if (!active) return
        const list = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : []
        setAvailableUsers(list)
      })
      .catch(err => console.error(err))
    return () => { active = false }
  }, [role, isAddModalOpen])

  const handleDelete = async (courseId: string, userId: string) => {
    if (!confirm('Bạn có chắc chắn muốn xóa học viên khỏi khóa học này?')) return
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch(`/api/admin/enrollments/${courseId}/${userId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      })
      if (res.ok) {
        invalidateClientCache('/api/academic/students')
        invalidateClientCache('/api/admin/stats')
        refresh()
      } else {
        const data = await res.json()
        alert(data.error || 'Lỗi khi xóa')
      }
    } catch (err) {
      console.error(err)
    }
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!addEmail || !addCourseId) return alert('Vui lòng nhập email và chọn khóa học')
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch('/api/admin/enrollments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ email: addEmail, courseId: addCourseId })
      })
      if (res.ok) {
        invalidateClientCache('/api/academic/students')
        invalidateClientCache('/api/admin/stats')
        setIsAddModalOpen(false)
        setAddEmail('')
        setAddCourseId('')
        refresh()
        MySwal.fire({ icon: 'success', title: 'Thành công', text: 'Thêm học viên thành công!' })
      } else {
        const data = await res.json()
        MySwal.fire({ icon: 'error', title: 'Thất bại', text: data.error || 'Lỗi khi thêm' })
      }
    } catch (err) {
      console.error(err)
    }
  }

  const handleToggleLesson = async (courseId: string, userId: string, idx: number, currentIndexes: number[]) => {
    try {
      const newIndexes = currentIndexes.includes(idx) ? currentIndexes.filter(i => i !== idx) : [...currentIndexes, idx];
      const token = localStorage.getItem('tq_token');
      const res = await fetch('/api/enrollments/progress', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ courseId, userId, completedIndexes: newIndexes })
      });
      if (res.ok) {
        setResult(prev => prev && {
          ...prev,
          items: prev.items.map(enrollment => enrollment.courseId === courseId && enrollment.userId === userId
            ? { ...enrollment, completedCurriculumIndexes: newIndexes }
            : enrollment),
        });
        if (selectedEnrollment) {
          setSelectedEnrollment({ ...selectedEnrollment, completedCurriculumIndexes: newIndexes });
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const openProgressModal = (enrollment: any) => {
    setSelectedEnrollment(enrollment);
    setIsModalOpen(true);
  };

  if (!canManage) return null

  return (
    <div className="w-full space-y-6 animate-fade-in-up">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="academy-page-title text-on-surface">{showOrders ? 'Đơn đặt mua' : 'Danh sách Học viên'}</h1>
          <p className="text-on-surface-variant text-sm mt-1">{showOrders ? 'Duyệt đơn để cấp quyền học cho học viên.' : 'Quản lý học viên và lịch học đã đăng ký.'}</p>
        </div>
        {!showOrders && <div className="flex gap-3 relative">
          <div className="relative">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant/70 text-lg">search</span>
            <input 
              type="text"
              placeholder="Tìm kiếm học viên, khóa học..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1) }}
              className="pl-10 pr-4 py-2 rounded-xl bg-surface-variant/50 border border-outline-variant/30 text-sm text-on-surface focus:outline-none focus:border-primary w-full sm:w-64 transition-colors"
            />
          </div>
          {role === 'ADMIN' && <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-2 bg-primary hover:bg-primary-hover text-on-primary px-4 py-2 rounded-xl text-sm font-bold transition-all shadow-[0_0_15px_rgba(var(--primary),0.3)] whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[20px]">person_add</span>
            Thêm học viên
          </button>}
        </div>}
      </div>

      {role === 'ADMIN' && (
        <div className="flex gap-2 overflow-x-auto border-b border-outline-variant">
          {([['students', 'Học viên đã ghi danh'], ['orders', 'Đơn đặt mua']] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
              className={`shrink-0 border-b-2 px-3 py-2 text-sm font-bold ${tab === key ? 'border-primary text-primary' : 'border-transparent text-on-surface-variant'}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {showOrders && <CourseOrdersTab onApproved={refresh} />}

      {!showOrders && <div className="bg-surface border border-outline-variant rounded-xl p-3 sm:p-5 w-full overflow-hidden">
        {loading ? (
          <div className="text-center py-20 text-on-surface-variant flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-4xl animate-spin text-cyan-400">progress_activity</span>
            <span>Đang tải dữ liệu...</span>
          </div>
        ) : error ? (
          <p role="alert" className="py-12 text-center">Không thể tải ghi danh. <button onClick={refresh} className="underline">Thử lại</button></p>
        ) : enrollments.length === 0 ? (
          <div className="text-center py-20 text-on-surface-variant flex flex-col items-center gap-3 opacity-70">
            <span className="material-symbols-outlined text-5xl mb-2">inbox</span>
            <span>Chưa có học viên nào đăng ký khóa học hoặc không tìm thấy kết quả.</span>
          </div>
        ) : (
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left min-w-[800px]">
              <thead>
                <tr className="text-on-surface-variant text-xs uppercase tracking-widest border-b border-outline-variant/30">
                  <th className="pb-4 pl-4 pr-4 font-semibold">Học viên</th>
                  <th className="pb-4 pr-4 font-semibold">Khóa học</th>
                  <th className="pb-4 pr-4 font-semibold">Lịch học Live Class</th>
                  <th className="pb-4 pr-4 font-semibold">Tiến độ Video</th>
                  <th className="pb-4 pr-4 font-semibold text-right">Hành động</th>
                </tr>
              </thead>
              <tbody>
                {enrollments.map(enrollment => (
                  <tr key={enrollment.courseId + ':' + enrollment.userId} className="border-b border-outline-variant/30 last:border-0 hover:bg-surface-variant/20">
                    <td className="py-3 pl-4 pr-4">
                      <p className="text-on-surface text-sm font-semibold">{enrollment.userName}</p>
                      <p className="text-on-surface-variant text-xs font-mono mt-0.5">{enrollment.userEmail}</p>
                    </td>
                  <td className="py-3 pr-4">
                    <span className="text-on-surface text-sm font-semibold block line-clamp-2 max-w-xs">
                      {enrollment.courseTitle}
                    </span>
                  </td>
                  <td className="py-3 pr-4">
                    {enrollment.registeredSchedules && enrollment.registeredSchedules.length > 0 ? (
                      <div className="bg-surface-variant/50 p-2.5 rounded-xl border border-outline-variant/30">
                        <p className="text-sm font-bold text-on-surface mb-1">Đã đăng ký {enrollment.registeredSchedules.length} ca</p>
                        <button onClick={() => { setSelectedDetails(enrollment); setIsDetailsModalOpen(true); }} className="text-xs text-primary hover:underline">Xem chi tiết</button>
                      </div>
                    ) : enrollment.registeredSchedule ? (
                      <div className="bg-surface-variant/50 p-2.5 rounded-xl border border-outline-variant/30">
                        <p className="text-sm font-bold text-on-surface mb-1">{enrollment.registeredSchedule.name}</p>
                        <div className="flex flex-col gap-1 text-xs text-on-surface-variant">
                          <span className="flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]">calendar_month</span>
                            {enrollment.registeredSchedule.days || 'Chưa có ngày'}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-orange-500/10 text-orange-400 text-xs font-medium border border-orange-500/20">
                        <span className="material-symbols-outlined text-[14px]">warning</span> Chưa đăng ký ca
                      </span>
                    )}
                  </td>
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-green-400">check_circle</span>
                      <span className="text-sm font-bold text-on-surface whitespace-nowrap">{enrollment.completedCurriculumIndexes?.length || 0} / {enrollment.courseCurriculum?.length || 0} bài</span>
                    </div>
                  </td>
                  <td className="py-3 pr-4 text-right">
                    <button
                      onClick={() => { openProgressModal(enrollment); }}
                      className="bg-primary/20 hover:bg-primary/30 text-primary border border-primary/30 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors shadow-sm mr-2 whitespace-nowrap mb-2 sm:mb-0"
                    >
                      Đánh dấu
                    </button>
                    <button
                      onClick={() => { handleDelete(enrollment.courseId, enrollment.userId); }}
                      className="bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 px-2 py-1.5 rounded-lg text-xs font-bold transition-colors shadow-sm"
                      title="Xóa khỏi khóa học"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                    </button>
                  </td>
                  </tr>
                ))}              </tbody>
            </table>
          </div>
        )}
        {!error && <PaginationControls result={result} onPageChange={setPage} busy={loading} />}
      </div>}

      {/* Add Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-surface border border-outline-variant rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-outline-variant/50 flex justify-between items-center bg-surface-variant/30">
              <h3 className="text-lg font-bold text-on-surface">Thêm Học Viên</h3>
              <button onClick={() => setIsAddModalOpen(false)} className="text-on-surface-variant hover:text-on-surface transition-colors">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            
            <form onSubmit={handleAdd} className="p-6 space-y-4">
              <div className="space-y-1">
                <label className="text-sm font-semibold text-on-surface-variant">Học Viên</label>
                <input 
                  type="text"
                  list="users-list"
                  autoComplete="off"
                  value={addEmail}
                  onChange={(e) => setAddEmail(e.target.value)}
                  className="w-full bg-surface border border-outline-variant/50 rounded-xl px-4 py-2 text-on-surface text-sm focus:outline-none focus:border-primary/50"
                  placeholder="Nhập email hoặc tìm kiếm..."
                  required
                />
                <datalist id="users-list">
                  {availableUsers.map(u => (
                    <option key={u.id} value={u.email}>{u.name} - {u.email}</option>
                  ))}
                </datalist>
              </div>
              <div className="space-y-1">
                <label className="text-sm font-semibold text-on-surface-variant">Khóa Học</label>
                <select
                  value={addCourseId}
                  onChange={(e) => setAddCourseId(e.target.value)}
                  className="w-full bg-surface border border-outline-variant/50 rounded-xl px-4 py-2 text-on-surface text-sm focus:outline-none focus:border-primary/50 [&>option]:bg-surface"
                  required
                >
                  <option value="">-- Chọn khóa học --</option>
                  {availableCourses.map(c => (
                    <option key={c.id} value={c.id}>{c.title}</option>
                  ))}
                </select>
              </div>
              <div className="pt-4 flex justify-end gap-3">
                <button type="button" onClick={() => setIsAddModalOpen(false)} className="px-5 py-2.5 rounded-xl text-sm font-semibold text-on-surface-variant hover:text-on-surface transition-colors">
                  Hủy
                </button>
                <button type="submit" className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-primary hover:bg-primary-hover text-on-primary transition-colors shadow-[0_0_15px_rgba(var(--primary),0.3)]">
                  Thêm vào
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Details Modal */}
      {isDetailsModalOpen && selectedDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-surface border border-outline-variant rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-outline-variant/50 flex justify-between items-center bg-surface-variant/30">
              <div>
                <h3 className="text-lg font-bold text-on-surface">Chi tiết Học viên: {selectedDetails.userName}</h3>
                <p className="text-xs text-on-surface-variant">{selectedDetails.courseTitle}</p>
              </div>
              <button onClick={() => setIsDetailsModalOpen(false)} className="text-on-surface-variant hover:text-on-surface transition-colors">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto space-y-6">
              <div>
                <h4 className="text-sm font-bold text-on-surface uppercase tracking-widest mb-3 border-b border-outline-variant/30 pb-2">Các Ca Học Đã Đăng Ký</h4>
                {selectedDetails.registeredSchedules && selectedDetails.registeredSchedules.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selectedDetails.registeredSchedules.map((sched: any, idx: number) => {
                      const scheduleId = typeof sched === 'string' ? sched : sched?.id;
                      const schedule = selectedDetails.course?.schedules?.find((s: any) => s.id === scheduleId) || (typeof sched === 'object' ? sched : null);
                      return (
                      <div key={idx} className="bg-surface-variant/30 p-3 rounded-xl border border-outline-variant/30">
                        <p className="text-sm font-bold text-on-surface mb-1">{schedule?.name || 'Ca học không xác định'}</p>
                        <div className="flex flex-col gap-1 text-xs text-on-surface-variant">
                          <span className="flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]">calendar_month</span> 
                            {schedule?.days || 'Chưa có ngày'}
                          </span>
                          <span className="flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]">schedule</span> 
                            Thời gian: {schedule?.time || 'N/A'}
                          </span>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                ) : selectedDetails.registeredSchedule ? (
                  <div className="bg-surface-variant/30 p-3 rounded-xl border border-outline-variant/30 inline-block">
                    <p className="text-sm font-bold text-on-surface mb-1">{typeof selectedDetails.registeredSchedule === 'object' ? selectedDetails.registeredSchedule.name : 'Ca học không xác định'}</p>
                    <div className="flex flex-col gap-1 text-xs text-on-surface-variant">
                      <span className="flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">calendar_month</span> 
                        {typeof selectedDetails.registeredSchedule === 'object' ? selectedDetails.registeredSchedule.days : 'Chưa có ngày'}
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">schedule</span> 
                        Thời gian: {typeof selectedDetails.registeredSchedule === 'object' ? selectedDetails.registeredSchedule.time : 'N/A'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-on-surface-variant text-sm italic">Chưa đăng ký ca học nào.</p>
                )}
              </div>

              <div>
                <h4 className="text-sm font-bold text-on-surface uppercase tracking-widest mb-3 border-b border-outline-variant/30 pb-2">Lịch Sử Thao Tác</h4>
                {selectedDetails.history && selectedDetails.history.length > 0 ? (
                  <div className="space-y-3">
                    {selectedDetails.history.map((log: any, idx: number) => (
                      <div key={idx} className="flex gap-3 text-sm bg-surface-container-lowest p-3 rounded-lg border border-outline-variant/20">
                        <span className="material-symbols-outlined text-primary text-[18px] shrink-0 mt-0.5">history</span>
                        <div>
                          <p className="text-on-surface">{log.action}</p>
                          <p className="text-xs text-on-surface-variant mt-1">{new Date(log.timestamp || log.time).toLocaleString('vi-VN')}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-on-surface-variant text-sm italic">Chưa có lịch sử nào.</p>
                )}
              </div>
            </div>
            
            <div className="px-6 py-4 border-t border-outline-variant/50 flex justify-end bg-surface-variant/30">
              <button onClick={() => setIsDetailsModalOpen(false)} className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-surface hover:bg-surface-variant text-on-surface border border-outline-variant/50 transition-colors">
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Progress Modal */}
      {isModalOpen && selectedEnrollment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-surface border border-outline-variant rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-outline-variant/50 flex justify-between items-center bg-surface-variant/30">
              <div>
                <h3 className="text-lg font-bold text-on-surface">Tiến độ: {selectedEnrollment.userName}</h3>
                <p className="text-xs text-on-surface-variant">{selectedEnrollment.courseTitle}</p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="text-on-surface-variant hover:text-on-surface transition-colors">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto">
              {selectedEnrollment.courseCurriculum && selectedEnrollment.courseCurriculum.length > 0 ? (
                <div className="space-y-2">
                  {selectedEnrollment.courseCurriculum.map((lesson: string, idx: number) => {
                    const completed = selectedEnrollment.completedCurriculumIndexes || [];
                    const isCompleted = completed.includes(idx);
                    return (
                      <button 
                        key={idx} 
                        onClick={() => handleToggleLesson(selectedEnrollment.courseId, selectedEnrollment.userId, idx, completed)}
                        className={`w-full flex items-start gap-3 p-3 rounded-xl border text-left transition-all ${isCompleted ? 'bg-green-500/10 border-green-500/30 text-green-400' : 'bg-surface-variant/30 border-outline-variant/30 hover:border-primary/40 text-on-surface'}`}
                      >
                        <span className={`material-symbols-outlined text-[20px] mt-0.5 ${isCompleted ? 'text-green-500' : 'text-outline-variant'}`}>
                          {isCompleted ? 'check_circle' : 'radio_button_unchecked'}
                        </span>
                        <span className={`text-sm ${isCompleted ? 'line-through opacity-70' : 'font-medium'}`}>
                          {lesson}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-center text-on-surface-variant py-8">Khóa học này chưa có lộ trình bài học.</p>
              )}
            </div>
            <div className="px-6 py-4 border-t border-outline-variant/50 flex justify-end bg-surface-variant/30">
              <button onClick={() => setIsModalOpen(false)} className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-surface hover:bg-surface-variant text-on-surface border border-outline-variant/50 transition-colors">
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
