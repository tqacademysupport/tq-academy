'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';

import { useCourses, Course, Enrollment } from '@/hooks/useCourses';
import { ROUTES } from '@/lib/constants';
import { DELIVERY_MODE_OPTIONS, deliveryModeLabel, type DeliveryMode } from '@/lib/courseDelivery';
import { useRole } from '@/context/RoleContext';
import Swal from 'sweetalert2';
import withReactContent from 'sweetalert2-react-content';
import PaginationControls from '@/components/PaginationControls';
import CurriculumManagerModal from '@/components/CurriculumManagerModal';
import { useDebouncedSearch } from '@/hooks/usePaginatedList';
import { fetchAllItems, parsePageResult } from '@/lib/pagination';
import { fetchCachedJson } from '@/lib/clientCache';

type ManagedEnrollment = Enrollment & { totalAmount?: number };

const MySwal = withReactContent(Swal);
const PAGE_SIZE = 10;

export default function AdminCoursesPage() {
  const { role, user } = useRole();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [curriculumCourse, setCurriculumCourse] = useState<Course | null>(null);
  const [modalMode, setModalMode] = useState<'add' | 'edit'>('add');
  const [currentCourse, setCurrentCourse] = useState<Partial<Course>>({});
  const [instructors, setInstructors] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [sortBy, setSortBy] = useState<'title' | 'price-asc' | 'price-desc'>('title');
  const [currentPage, setCurrentPage] = useState(1);

  const q = useDebouncedSearch(searchQuery);
  const { courses, coursePage, coursesLoading, coursesError, refreshCourses, updateEnrollmentProgress, addCourse, updateCourse, deleteCourse } = useCourses({
    page: currentPage,
    pageSize: PAGE_SIZE,
    q,
    status: statusFilter,
    sort: sortBy === 'title' ? 'title' : 'salePrice',
    order: sortBy === 'price-desc' ? 'desc' : 'asc',
    instructorId: role === 'INSTRUCTOR' ? user?.id ?? '' : undefined,
  });
  const [enrollments, setEnrollments] = useState<ManagedEnrollment[]>([]);
  const [totalCourses, setTotalCourses] = useState<number>();
  const [enrollmentsLoaded, setEnrollmentsLoaded] = useState(false);
  const managerId = user?.id;

  React.useEffect(() => {
    const lastPage = Math.max(1, coursePage.totalPages);
    if (!coursesLoading && !coursesError && coursePage.page === currentPage && currentPage > lastPage) {
      setCurrentPage(lastPage);
    }
  }, [coursePage, currentPage, coursesLoading, coursesError]);

  React.useEffect(() => {
    setTotalCourses(undefined);
    setEnrollments([]);
    setEnrollmentsLoaded(false);
    if (!managerId || (role !== 'ADMIN' && role !== 'INSTRUCTOR')) return;
    let controller: AbortController | undefined;

    const refreshMetrics = async () => {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      const token = localStorage.getItem('tq_token');
      const options = { cache: 'no-store' as const, headers: { Authorization: 'Bearer ' + token }, signal: request.signal };

      const countCourses = async () => {
        const params = new URLSearchParams({ page: '1', pageSize: '1' });
        if (role === 'INSTRUCTOR') params.set('instructorId', managerId);
        const res = await fetch('/api/courses?' + params, options);
        if (!res.ok) throw new Error('GET /api/courses: ' + res.status);
        return parsePageResult<Course>(await res.json(), 1, 1, items =>
          role === 'INSTRUCTOR' ? items.filter(course => course.instructorId === managerId) : items
        ).total;
      };

      const [courseResult, enrollmentResult] = await Promise.allSettled([
        countCourses(),
        fetchAllItems<ManagedEnrollment>('/api/enrollments', new URLSearchParams({ all: 'true' }), options),
      ]);
      if (request.signal.aborted) return;
      if (courseResult.status === 'fulfilled') setTotalCourses(courseResult.value);
      else console.error(courseResult.reason);
      if (enrollmentResult.status === 'fulfilled') {
        setEnrollments(enrollmentResult.value);
        setEnrollmentsLoaded(true);
      } else console.error(enrollmentResult.reason);
    };

    void refreshMetrics();
    window.addEventListener('tq_local_sync', refreshMetrics);
    return () => {
      controller?.abort();
      window.removeEventListener('tq_local_sync', refreshMetrics);
    };
  }, [role, managerId]);

  // Fetch instructors if admin (server-filtered + cached)
  React.useEffect(() => {
    if (role === 'ADMIN') {
      const token = localStorage.getItem('tq_token');
      if (!token) return;
      let active = true;
      fetchCachedJson<any>('/api/admin/users?role=INSTRUCTOR&page=1&pageSize=100', {
        ttlMs: 30_000,
        headers: { Authorization: `Bearer ${token}` },
      })
        .then(data => {
          if (!active) return;
          const list = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
          setInstructors(list.filter((u: any) => u.role === 'INSTRUCTOR'));
        })
        .catch(console.error);
      return () => { active = false; };
    }
  }, [role]);

  // States for Progress Modal
  const [isProgressModalOpen, setIsProgressModalOpen] = useState(false);
  const [selectedCourseForProgress, setSelectedCourseForProgress] = useState<Course | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

  const toggleSelectAll = () => {
    const pageIds = courses.map(course => course.id);
    const isPageSelected = pageIds.length > 0 && pageIds.every(id => selectedIds.has(id));
    const nextSelectedIds = new Set(selectedIds);
    pageIds.forEach(id => isPageSelected ? nextSelectedIds.delete(id) : nextSelectedIds.add(id));
    setSelectedIds(nextSelectedIds);
  };

  const toggleSelect = (id: string) => {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setSelectedIds(newSet);
  };

  const handleToggleStatus = (id: string) => {
    const course = courses.find(c => c.id === id);
    if (course) {
      const { schedules: _omitSchedules, ...coursePayload } = course;
      void reportSave(updateCourse({ ...coursePayload, status: course.status === 'active' ? 'inactive' : 'active' }));
    }
  };

  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(price);
  };

  const openAddModal = () => {
    setModalMode('add');
    setCurrentCourse({});
    setIsModalOpen(true);
  };

  const openEditModal = (course: Course) => {
    setModalMode('edit');
    setCurrentCourse(course);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
  };

  const openProgressModal = (course: Course) => {
    setSelectedCourseForProgress(course);
    const courseEnrollments = enrollments.filter(e => e.courseId === course.id);
    if (courseEnrollments.length > 0) {
      setSelectedStudentId(courseEnrollments[0].userId);
    } else {
      setSelectedStudentId(null);
    }
    setIsProgressModalOpen(true);
  };

  const closeProgressModal = () => {
    setIsProgressModalOpen(false);
    setSelectedCourseForProgress(null);
    setSelectedStudentId(null);
  };

  const reportSave = async (saving: Promise<string | null>) => {
    const message = await saving;
    if (message) await MySwal.fire({ icon: 'error', title: 'Không lưu được khóa học', text: message });
    return !message;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (modalMode === 'add') {
      const newCourse: Course = {
        id: Math.random().toString(36).substr(2, 9),
        title: currentCourse.title || '',
        instructor: role === 'INSTRUCTOR' ? user?.name || '' : currentCourse.instructor || '',
        instructorId: role === 'INSTRUCTOR' ? user?.id : currentCourse.instructorId,
        type: currentCourse.type || 'single',
        deliveryMode: currentCourse.deliveryMode || 'LIVE',
        tag: currentCourse.tag || 'Mới',
        tagColor: currentCourse.tagColor || 'bg-primary-container/30 text-primary',
        importPrice: Number(currentCourse.importPrice) || 0,
        originalPrice: Number(currentCourse.originalPrice) || 0,
        salePrice: Number(currentCourse.salePrice) || 0,
        status: currentCourse.status || 'active',
        thumbnail: currentCourse.thumbnail || 'https://lh3.googleusercontent.com/d/1vA5WdFzS5j8K7t2WbB3Z6o5J6wHk7V1L',
        videoDemo: currentCourse.videoDemo,
        description: currentCourse.description,
        rating: currentCourse.rating || 5.0,
        students: currentCourse.students || '0',
        lessons: currentCourse.lessons || 0,
        curriculum: currentCourse.curriculum || [],
      };
      if (!(await reportSave(addCourse(newCourse)))) return;
    } else {
      const merged = { ...(courses.find(c => c.id === currentCourse.id)!), ...currentCourse };
      const { schedules: _omitSchedules, ...coursePayload } = merged;
      if (!(await reportSave(updateCourse(coursePayload as Course)))) return;
    }
    closeModal();
  };

  const handleDeleteCourse = async (id: string) => {
    const __confirmResult = await MySwal.fire({ title: 'Xác nhận', text: 'Bạn có chắc chắn muốn xóa khóa học này?', icon: 'warning', showCancelButton: true, confirmButtonText: 'Đồng ý', cancelButtonText: 'Hủy' });
    if (__confirmResult.isConfirmed) {
      deleteCourse(id);
    }
  };

  const totalStudents = new Set(enrollments.map(e => e.userId)).size;
  const totalRevenue = enrollments.reduce((sum, enrollment) => sum + Number(enrollment.totalAmount ?? 0), 0);

  const formatShort = (val: number) => {
    if (val === 0) return '0';
    if (val >= 1000000) return (val / 1000000).toFixed(1).replace('.0', '') + 'M';
    if (val >= 1000) return (val / 1000).toFixed(1).replace('.0', '') + 'K';
    return val.toString();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="academy-page-title text-on-surface">Quản lý Khóa học</h1>
          <p className="text-on-surface-variant text-sm mt-1">Tạo khóa học, hình thức học, học phí và trạng thái mở bán.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          <Link
            href={ROUTES.admin_schedules}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-outline-variant bg-surface px-4 text-sm font-semibold text-on-surface hover:bg-surface-container transition-colors"
          >
            <span className="material-symbols-outlined text-[18px] text-primary">calendar_view_week</span>
            Lịch học &amp; Lớp
          </Link>
          {role === 'ADMIN' && (
            <button
              onClick={openAddModal}
              className="btn-primary inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              Thêm khóa học
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <dl className={`grid gap-3 sm:gap-4 ${role === 'ADMIN' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
        <div className="flex items-center gap-4 rounded-2xl border border-outline-variant bg-surface p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#eaf2ff] text-[#086fb5] dark:bg-[#086fb5]/20 dark:text-[#7dc1ff]">
            <span className="material-symbols-outlined text-[22px]">play_lesson</span>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-medium text-on-surface-variant">{role === 'ADMIN' ? 'Tổng khóa học' : 'Khóa học đang quản lý'}</dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums text-on-surface">{totalCourses ?? '—'}</dd>
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-2xl border border-outline-variant bg-surface p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#eaf2ff] text-[#086fb5] dark:bg-[#086fb5]/20 dark:text-[#7dc1ff]">
            <span className="material-symbols-outlined text-[22px]">groups</span>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-medium text-on-surface-variant">{role === 'ADMIN' ? 'Học viên ghi danh' : 'Số học viên quản lý'}</dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums text-on-surface">{enrollmentsLoaded ? formatShort(totalStudents) : '—'}</dd>
          </div>
        </div>
        {role === 'ADMIN' && (
          <div className="flex items-center gap-4 rounded-2xl border border-outline-variant bg-surface p-5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#fff0e7] text-[#ec6a31] dark:bg-[#f07524]/15 dark:text-[#f07524]">
              <span className="material-symbols-outlined text-[22px]">payments</span>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-medium text-on-surface-variant">Doanh thu khóa học</dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums text-on-surface">{enrollmentsLoaded ? formatShort(totalRevenue) : '—'}</dd>
            </div>
          </div>
        )}
      </dl>

      {/* Table Section */}
      <div className="rounded-2xl border border-outline-variant bg-surface overflow-hidden">
        <div className="p-4 border-b border-outline-variant flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-md">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-lg">search</span>
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => { setSearchQuery(event.target.value); setCurrentPage(1); }}
              placeholder="Tìm theo tên khóa học hoặc giảng viên"
              aria-label="Tìm khóa học"
              className="w-full rounded-xl border border-outline-variant bg-background pl-10 pr-4 py-2 text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <select
              value={statusFilter}
              onChange={(event) => { setStatusFilter(event.target.value as typeof statusFilter); setCurrentPage(1); }}
              aria-label="Lọc theo trạng thái"
              className="rounded-xl border border-outline-variant bg-background px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="active">Đang bán</option>
              <option value="inactive">Tạm ngưng</option>
            </select>
            <select
              value={sortBy}
              onChange={(event) => { setSortBy(event.target.value as typeof sortBy); setCurrentPage(1); }}
              aria-label="Sắp xếp khóa học"
              className="rounded-xl border border-outline-variant bg-background px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="title">Tên A–Z</option>
              <option value="price-asc">Giá tăng dần</option>
              <option value="price-desc">Giá giảm dần</option>
            </select>
          </div>
        </div>
        {coursesError ? (
          <p role="alert" className="py-12 text-center">Không thể tải khóa học. <button onClick={() => void refreshCourses(true)} className="underline">Thử lại</button></p>
        ) : coursesLoading ? (
          <p role="status" className="py-12 text-center">Đang tải khóa học…</p>
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface/60 border-b border-on-surface-variant/20">
                <th className="p-4 w-12 text-center">
                  <input
                    type="checkbox"
                    className="w-4 h-4 rounded border-on-surface-variant/30 bg-surface text-primary focus:ring-primary/50"
                    checked={courses.length > 0 && courses.every(course => selectedIds.has(course.id))}
                    onChange={toggleSelectAll}
                    aria-label="Chọn tất cả khóa học trên trang này"
                  />
                </th>
                <th className="p-4 text-on-surface font-medium text-sm">Ảnh bìa</th>
                <th className="p-4 text-on-surface font-medium text-sm min-w-[200px]">Tên khóa học</th>
                <th className="p-4 text-on-surface font-medium text-sm">Loại</th>
                <th className="p-4 text-on-surface font-medium text-sm">Người hướng dẫn</th>
                <th className="p-4 text-on-surface font-medium text-sm">Giá gốc</th>
                <th className="p-4 text-on-surface font-medium text-sm">Giá bán</th>
                <th className="p-4 text-on-surface font-medium text-sm">Trạng thái</th>
                <th className="p-4 text-on-surface font-medium text-sm text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-on-surface-variant/10">
              {courses.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-10 text-center text-on-surface-variant">
                    Không tìm thấy khóa học phù hợp.
                  </td>
                </tr>
              ) : courses.map((course) => (
                <tr key={course.id} className="hover:bg-on-surface-variant/5 transition-colors">
                  <td className="p-4 text-center">
                    <input
                      type="checkbox"
                      className="w-4 h-4 rounded border-on-surface-variant/30 bg-surface text-primary focus:ring-primary/50"
                      checked={selectedIds.has(course.id)}
                      onChange={() => toggleSelect(course.id)}
                    />
                  </td>
                  <td className="p-4">
                    <div className="relative w-16 h-12 rounded overflow-hidden">
                      <Image
                        src={course.thumbnail}
                        alt={course.title}
                        fill
                        className="object-cover"
                        unoptimized
                      />
                    </div>
                  </td>
                  <td className="p-4 text-on-surface font-medium">{course.title}</td>
                  <td className="p-4">
                    <span className={`px-2 py-1 rounded-md text-xs font-medium ${course.type === 'combo' ? 'bg-tertiary/20 text-tertiary' : 'bg-primary/20 text-primary'}`}>
                      {course.type === 'combo' ? 'Combo' : 'Khóa lẻ'}
                    </span>
                    <span className="block mt-1 text-xs text-on-surface-variant whitespace-nowrap">{deliveryModeLabel(course.deliveryMode)}</span>
                  </td>
                  <td className="p-4 text-on-surface-variant">{course.instructor}</td>
                  <td className="p-4 text-on-surface-variant line-through text-sm">{formatPrice(course.originalPrice)}</td>
                  <td className="p-4 text-secondary font-medium">{formatPrice(course.salePrice)}</td>
                  <td className="p-4">
                    <button
                      onClick={() => { if (role === 'ADMIN') handleToggleStatus(course.id) }}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                        course.status === 'active' ? 'bg-primary' : 'bg-on-surface-variant/30'
                      } ${role !== 'ADMIN' ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
                      disabled={role !== 'ADMIN'}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-background transition-transform ${
                          course.status === 'active' ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                    <span className="ml-2 text-sm text-on-surface-variant">
                      {course.status === 'active' ? 'Đang bán' : 'Tạm ngưng'}
                    </span>
                  </td>
                  <td className="p-4">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCurriculumCourse(course)}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition-colors"
                        title="Quản lý Chương & Bài giảng video"
                      >
                        <span className="material-symbols-outlined text-[15px]">play_lesson</span>
                        <span>Bài giảng</span>
                      </button>
                      <Link
                        href={`/dashboard/instructor/schedule?courseId=${encodeURIComponent(course.id)}&tab=timetable`}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-primary/30 bg-primary-container/50 px-2.5 py-1 text-xs font-semibold text-on-primary-container hover:bg-primary-container transition-colors"
                        title="Mở Thời khóa biểu & xếp lịch cho khóa này"
                      >
                        <span className="material-symbols-outlined text-[15px]">calendar_add_on</span>
                        <span>Xếp lịch</span>
                        <span className="rounded-full bg-surface/80 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-primary">
                          {course.schedules?.length || 0}
                        </span>
                      </Link>
                      {role === 'ADMIN' && (
                        <>
                          <button
                            onClick={() => openEditModal(course)}
                            className="p-1 text-on-surface-variant hover:text-primary transition-colors"
                            title="Sửa"
                          >
                            <span className="material-symbols-outlined text-xl">edit</span>
                          </button>
                          <button
                            onClick={() => handleDeleteCourse(course.id)}
                            className="p-1 text-on-surface-variant hover:text-error transition-colors"
                            title="Xóa"
                          >
                            <span className="material-symbols-outlined text-xl">delete</span>
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
        {!coursesError && <PaginationControls result={coursePage} onPageChange={setCurrentPage} busy={coursesLoading} />}
      </div>

      {/* Curriculum Manager Modal */}
      {curriculumCourse && (
        <CurriculumManagerModal
          courseId={curriculumCourse.id}
          courseTitle={curriculumCourse.title}
          onClose={() => setCurriculumCourse(null)}
        />
      )}

      {/* Modal Overlay */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-2xl bg-surface border border-on-surface-variant/20 rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-on-surface-variant/20 flex items-center justify-between">
              <h2 className="text-xl font-headline-md text-on-surface">
                {modalMode === 'add' ? 'Thêm Khóa học Mới' : 'Cập nhật Khóa học'}
              </h2>
              <button
                onClick={closeModal}
                className="text-on-surface-variant hover:text-on-surface transition-colors"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto custom-scrollbar flex-1">
              <form id="course-form" onSubmit={handleSave} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1 md:col-span-2">
                    <label className="text-sm text-on-surface-variant font-medium">Tên khóa học</label>
                    <input
                      type="text"
                      required
                      className="input-glass w-full px-4 py-2 bg-background/50 border border-on-surface-variant/20 rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      value={currentCourse.title || ''}
                      onChange={(e) => setCurrentCourse({ ...currentCourse, title: e.target.value })}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-sm text-on-surface-variant font-medium">Người hướng dẫn</label>
                    <select
                      required
                      className="input-glass w-full px-4 py-2 bg-background/50 border border-on-surface-variant/20 rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-50"
                      value={role === 'INSTRUCTOR' ? user?.id : (currentCourse.instructorId || '')}
                      disabled={role === 'INSTRUCTOR'}
                      onChange={(e) => {
                        const selectedId = e.target.value;
                        const selectedInst = instructors.find(i => i.id === selectedId);
                        setCurrentCourse({ 
                          ...currentCourse, 
                          instructorId: selectedId, 
                          instructor: selectedInst ? selectedInst.name : '' 
                        });
                      }}
                    >
                      {role === 'INSTRUCTOR' ? (
                         <option value={user?.id || ''}>{user?.name} ({user?.email})</option>
                      ) : (
                         <>
                           <option value="" disabled>-- Chọn Người hướng dẫn --</option>
                           {instructors.map(inst => (
                             <option key={inst.id} value={inst.id}>{inst.name} ({inst.email})</option>
                           ))}
                         </>
                      )}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-sm text-on-surface-variant font-medium">Loại khóa học</label>
                    <select
                      className="input-glass w-full px-4 py-2 bg-background/50 border border-on-surface-variant/20 rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      value={currentCourse.type || 'single'}
                      onChange={(e) => setCurrentCourse({ ...currentCourse, type: e.target.value as 'single' | 'combo' })}
                    >
                      <option value="single">Khóa lẻ</option>
                      <option value="combo">Combo</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="course-delivery-mode" className="text-sm text-on-surface-variant font-medium">Hình thức học</label>
                    <select
                      id="course-delivery-mode"
                      className="input-glass w-full px-4 py-2 bg-background/50 border border-on-surface-variant/20 rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      value={currentCourse.deliveryMode || 'LIVE'}
                      onChange={(e) => setCurrentCourse({ ...currentCourse, deliveryMode: e.target.value as DeliveryMode })}
                    >
                      {DELIVERY_MODE_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-sm text-on-surface-variant font-medium">Trạng thái</label>
                    <select
                      className="input-glass w-full px-4 py-2 bg-background/50 border border-on-surface-variant/20 rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      value={currentCourse.status || 'active'}
                      onChange={(e) => setCurrentCourse({ ...currentCourse, status: e.target.value as 'active' | 'inactive' })}
                    >
                      <option value="active">Đang bán</option>
                      <option value="inactive">Tạm ngưng</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-sm text-on-surface-variant font-medium">Nhãn nổi bật (Badge)</label>
                    <input
                      type="text"
                      className="input-glass w-full px-4 py-2 bg-background/50 border border-on-surface-variant/20 rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      value={currentCourse.tag || ''}
                      placeholder="VD: HOT DEAL, Best Seller, Mới"
                      onChange={(e) => setCurrentCourse({ ...currentCourse, tag: e.target.value })}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-sm text-on-surface-variant font-medium">Màu sắc Nhãn (Classes Tailwind)</label>
                    <select
                      className="input-glass w-full px-4 py-2 bg-background/50 border border-on-surface-variant/20 rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary font-mono text-sm"
                      value={currentCourse.tagColor || 'bg-primary-container/30 text-primary'}
                      onChange={(e) => setCurrentCourse({ ...currentCourse, tagColor: e.target.value })}
                    >
                      <option value="bg-primary-container/30 text-primary">Mặc định (Xanh ngọc)</option>
                      <option value="bg-error/20 text-error animate-pulse font-bold">HOT (Đỏ nhấp nháy)</option>
                      <option value="bg-tertiary/20 text-tertiary font-bold">Premium (Vàng)</option>
                      <option value="bg-secondary/20 text-secondary">Basic (Cam)</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-sm text-on-surface-variant font-medium">Giá nhập (Cost)</label>
                    <input
                      type="number"
                      className="input-glass w-full px-4 py-2 bg-background/50 border border-on-surface-variant/20 rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-50"
                      value={currentCourse.importPrice || ''}
                      disabled={role === 'INSTRUCTOR'}
                      onChange={(e) => setCurrentCourse({ ...currentCourse, importPrice: Number(e.target.value) })}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-sm text-on-surface-variant font-medium">Giá gốc (VNĐ)</label>
                    <input
                      type="number"
                      required
                      className="input-glass w-full px-4 py-2 bg-background/50 border border-on-surface-variant/20 rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-50"
                      value={currentCourse.originalPrice || ''}
                      disabled={role === 'INSTRUCTOR'}
                      onChange={(e) => setCurrentCourse({ ...currentCourse, originalPrice: Number(e.target.value) })}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-sm text-on-surface-variant font-medium">Giá bán (VNĐ)</label>
                    <input
                      type="number"
                      required
                      className="input-glass w-full px-4 py-2 bg-background/50 border border-on-surface-variant/20 rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-50"
                      value={currentCourse.salePrice || ''}
                      disabled={role === 'INSTRUCTOR'}
                      onChange={(e) => setCurrentCourse({ ...currentCourse, salePrice: Number(e.target.value) })}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-sm text-on-surface-variant font-medium">Điểm đánh giá (VD: 5.0)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="1"
                      max="5"
                      className="input-glass w-full px-4 py-2 bg-background/50 border border-on-surface-variant/20 rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      value={currentCourse.rating || ''}
                      onChange={(e) => setCurrentCourse({ ...currentCourse, rating: Number(e.target.value) })}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-sm text-on-surface-variant font-medium">Số Học viên ảo (VD: 1200+)</label>
                    <input
                      type="text"
                      className="input-glass w-full px-4 py-2 bg-background/50 border border-on-surface-variant/20 rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      value={currentCourse.students || ''}
                      onChange={(e) => setCurrentCourse({ ...currentCourse, students: e.target.value })}
                    />
                  </div>

                  <div className="space-y-1 md:col-span-2">
                    <label className="text-sm text-on-surface-variant font-medium">Link Ảnh bìa</label>
                    <input
                      type="url"
                      className="input-glass w-full px-4 py-2 bg-background/50 border border-on-surface-variant/20 rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      value={currentCourse.thumbnail || ''}
                      onChange={(e) => setCurrentCourse({ ...currentCourse, thumbnail: e.target.value })}
                    />
                  </div>

                  <div className="space-y-1 md:col-span-2">
                    <label className="text-sm text-on-surface-variant font-medium">Link Video giới thiệu</label>
                    <input
                      type="url"
                      className="input-glass w-full px-4 py-2 bg-background/50 border border-on-surface-variant/20 rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      value={currentCourse.videoDemo || ''}
                      onChange={(e) => setCurrentCourse({ ...currentCourse, videoDemo: e.target.value })}
                    />
                  </div>

                  <div className="space-y-1 md:col-span-2">
                    <label className="text-sm text-on-surface-variant font-medium">Mô tả chi tiết</label>
                    <textarea
                      rows={4}
                      className="input-glass w-full px-4 py-2 bg-background/50 border border-on-surface-variant/20 rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary resize-none"
                      value={currentCourse.description || ''}
                      onChange={(e) => setCurrentCourse({ ...currentCourse, description: e.target.value })}
                    />
                  </div>

                  <div className="space-y-1 md:col-span-2">
                    <label className="text-sm text-on-surface-variant font-medium">Lộ trình học (Mỗi bài học 1 dòng)</label>
                    <textarea
                      rows={5}
                      className="input-glass w-full px-4 py-2 bg-background/50 border border-on-surface-variant/20 rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary resize-none"
                      value={(currentCourse.curriculum || []).join('\n')}
                      onChange={(e) => setCurrentCourse({ ...currentCourse, curriculum: e.target.value.split('\n').filter(Boolean) })}
                      placeholder="Ngày 1: Tư duy Marketing&#10;Ngày 2: Thực hành Facebook Ads"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-on-surface-variant/20">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-container-low p-4">
                    <div className="flex items-start gap-2.5">
                      <div className="w-9 h-9 rounded-lg bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[20px]">calendar_view_week</span>
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-on-surface">
                            Lịch học &amp; Thời khóa biểu
                          </h3>
                          {modalMode === 'edit' && (
                            <span className="rounded-full bg-primary-container px-2 py-0.5 text-xs font-semibold text-on-primary-container tabular-nums">
                              {currentCourse.schedules?.length || 0} ca hiện có
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-on-surface-variant mt-0.5">
                          {modalMode === 'edit'
                            ? 'Thêm buổi học nhanh, lặp lịch hằng tuần và điều phối lớp học phần tại màn hình Xếp lịch. Lưu khóa học sẽ giữ nguyên toàn bộ ca hiện có.'
                            : 'Sau khi tạo khóa học, mở màn hình Xếp lịch & Thời khóa biểu để tạo lớp và thêm buổi học nhanh.'}
                        </p>
                      </div>
                    </div>

                    {modalMode === 'edit' && currentCourse.id ? (
                      <Link
                        href={`/dashboard/instructor/schedule?courseId=${encodeURIComponent(currentCourse.id)}&tab=timetable`}
                        onClick={closeModal}
                        className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary hover:opacity-90 transition-opacity shrink-0"
                      >
                        <span className="material-symbols-outlined text-[16px]">calendar_add_on</span>
                        Quản lý lịch học →
                      </Link>
                    ) : (
                      <Link
                        href="/dashboard/instructor/schedule?tab=timetable"
                        onClick={closeModal}
                        className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors shrink-0"
                      >
                        <span className="material-symbols-outlined text-[16px]">calendar_add_on</span>
                        Quản lý lịch học →
                      </Link>
                    )}
                  </div>
                </div>
              </form>
            </div>
            
            <div className="p-6 border-t border-on-surface-variant/20 flex justify-end gap-3 bg-surface/50">
              <button
                type="button"
                onClick={closeModal}
                className="px-4 py-2 rounded-lg border border-on-surface-variant/30 text-on-surface hover:bg-on-surface-variant/10 transition-colors font-medium"
              >
                Hủy
              </button>
              <button
                type="submit"
                form="course-form"
                className="btn-primary px-4 py-2 rounded-lg bg-primary text-background font-medium hover:bg-primary/90 transition-colors"
              >
                {modalMode === 'add' ? 'Thêm mới' : 'Lưu thay đổi'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Progress Modal */}
      {isProgressModalOpen && selectedCourseForProgress && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-4xl bg-surface border border-on-surface-variant/20 rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-on-surface-variant/20 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-headline-md text-on-surface">Tiến độ Học viên</h2>
                <p className="text-sm text-on-surface-variant mt-1">Khóa học: <span className="font-semibold text-primary">{selectedCourseForProgress.title}</span></p>
              </div>
              <button onClick={closeProgressModal} className="text-on-surface-variant hover:text-on-surface transition-colors">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            
            <div className="flex flex-col md:flex-row flex-1 overflow-hidden">
              {/* Left Column: Student List */}
              <div className="w-full md:w-1/3 border-b md:border-b-0 md:border-r border-on-surface-variant/20 bg-surface-variant/10 overflow-y-auto custom-scrollbar">
                <div className="p-4 border-b border-on-surface-variant/10">
                  <h3 className="font-bold text-on-surface text-sm uppercase tracking-wider">Danh sách Học viên</h3>
                </div>
                
                {(() => {
                  const courseEnrollments = enrollments.filter(e => e.courseId === selectedCourseForProgress.id);
                  if (courseEnrollments.length === 0) {
                    return <div className="p-6 text-center text-sm text-on-surface-variant italic">Chưa có học viên nào đăng ký khóa này.</div>;
                  }

                  const totalLessons = selectedCourseForProgress.curriculum?.length || 0;

                  return (
                    <div className="divide-y divide-on-surface-variant/10">
                      {courseEnrollments.map(enrollment => {
                        const isSelected = selectedStudentId === enrollment.userId;
                        const completedLessons = enrollment.completedCurriculumIndexes?.length || 0;
                        const progressPercentage = totalLessons === 0 ? 0 : Math.round((completedLessons / totalLessons) * 100);

                        return (
                          <button
                            key={enrollment.userId}
                            onClick={() => setSelectedStudentId(enrollment.userId)}
                            className={`w-full text-left p-4 hover:bg-surface-variant/30 transition-colors flex items-center justify-between gap-3 ${isSelected ? 'bg-primary/10 border-l-4 border-primary' : 'border-l-4 border-transparent'}`}
                          >
                            <div className="flex items-center gap-3 overflow-hidden">
                              <div className="w-8 h-8 rounded-full bg-secondary/20 flex items-center justify-center text-secondary shrink-0 font-bold text-xs">
                                {(enrollment.userName || 'U').charAt(0).toUpperCase()}
                              </div>
                              <div className="truncate">
                                <p className={`text-sm font-medium truncate ${isSelected ? 'text-primary' : 'text-on-surface'}`}>{enrollment.userName || enrollment.userId}</p>
                                <p className="text-xs text-on-surface-variant mt-0.5">{completedLessons}/{totalLessons} bài học</p>
                              </div>
                            </div>
                            <div className="text-xs font-bold text-tertiary">{progressPercentage}%</div>
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              {/* Right Column: Checklist */}
              <div className="w-full md:w-2/3 p-6 overflow-y-auto custom-scrollbar bg-surface/30">
                {selectedStudentId ? (
                  <div>
                    <h4 className="font-bold text-on-surface mb-4 flex items-center gap-2">
                      <span className="material-symbols-outlined text-tertiary">task_alt</span> Lộ trình học thuật
                    </h4>
                    {(!selectedCourseForProgress.curriculum || selectedCourseForProgress.curriculum.length === 0) ? (
                      <p className="text-sm text-on-surface-variant italic">Chưa có lộ trình nào được cấu hình cho khóa này.</p>
                    ) : (
                      <div className="space-y-2">
                        {selectedCourseForProgress.curriculum.map((item, index) => {
                          const enrollment = enrollments.find(e => e.courseId === selectedCourseForProgress.id && e.userId === selectedStudentId);
                          const completedCurriculumIndexes = enrollment?.completedCurriculumIndexes || [];
                          const isCompleted = completedCurriculumIndexes.includes(index);

                          const handleToggleCompletion = () => {
                            let newCompleted = [...completedCurriculumIndexes];
                            if (isCompleted) {
                              newCompleted = newCompleted.filter(i => i !== index);
                            } else {
                              newCompleted.push(index);
                            }
                            updateEnrollmentProgress(selectedCourseForProgress.id, selectedStudentId, newCompleted);
                          };

                          return (
                            <label key={index} className="flex items-center gap-3 p-3 rounded-xl border border-outline-variant/30 hover:bg-surface-variant/20 cursor-pointer transition-colors">
                              <input 
                                type="checkbox" 
                                checked={isCompleted}
                                onChange={handleToggleCompletion}
                                className="w-5 h-5 rounded border-on-surface-variant/30 bg-surface text-primary focus:ring-primary/50"
                              />
                              <span className={`text-sm ${isCompleted ? 'line-through text-on-surface-variant opacity-70' : 'text-on-surface font-medium'}`}>
                                {item}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center opacity-50">
                    <span className="material-symbols-outlined text-5xl mb-3">person_search</span>
                    <p>Vui lòng chọn một học viên bên trái để xem tiến độ.</p>
                  </div>
                )}
              </div>
            </div>
            
            <div className="p-6 border-t border-on-surface-variant/20 flex justify-end bg-surface/50">
              <button onClick={closeProgressModal} className="btn-primary px-6 py-2 rounded-lg bg-primary text-background font-medium hover:bg-primary/90 transition-colors">
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
