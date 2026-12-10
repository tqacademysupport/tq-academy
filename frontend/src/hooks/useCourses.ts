'use client';

import { mentionsLegacyPayments } from '@/lib/legacyPayments'
import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchAllItems, parsePageResult, PageResult } from '@/lib/pagination';
import { invalidateClientCache } from '@/lib/clientCache';

export interface Schedule {
  id: string;
  name: string;
  days: string;
  time: string;
  meetLink: string;
}

export interface Enrollment {
  courseId: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  completedCurriculumIndexes: number[]; // Store indexes of completed curriculum items
  registeredSchedule?: Schedule;
  registeredScheduleId?: string;
  registeredSchedules?: Schedule[];
  history?: any[];
}

export interface EnrollCourseResult {
  success: boolean;
  alreadyEnrolled?: boolean;
  enrollment?: Enrollment;
  message?: string;
  error?: string;
}

export interface Course {
  id: string;
  title: string;
  instructor: string;
  instructorId?: string;
  type: 'single' | 'combo';
  tag: string;
  tagColor: string;
  importPrice?: number;
  originalPrice: number;
  salePrice: number;
  status: 'active' | 'inactive';
  thumbnail: string;
  videoDemo?: string;
  description?: string;
  rating: number;
  students: string;
  lessons: number; // or coursesCount for combos
  coursesCount?: number;
  curriculum: string[];
  schedules?: Schedule[];
}

type CourseQuery = {
  page?: number;
  pageSize?: number;
  q?: string;
  instructorId?: string;
  status?: 'all' | 'active' | 'inactive';
  sort?: 'title' | 'salePrice';
  order?: 'asc' | 'desc';
};

export function useCourses(query: CourseQuery = {}) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [coursePage, setCoursePage] = useState<PageResult<Course>>({ items: [], page: 1, pageSize: 20, total: 0, totalPages: 0, legacy: false });
  const [purchasedCourseIds, setPurchasedCourseIds] = useState<Set<string>>(new Set());
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);


  const courseRequest = useRef<AbortController | null>(null);
  const [coursesLoading, setCoursesLoading] = useState(true);
  const [coursesError, setCoursesError] = useState(false);
  const { page, pageSize, q, status, sort, order, instructorId } = query;

  const fetchCourses = useCallback(async () => {
    courseRequest.current?.abort();
    const controller = new AbortController();
    courseRequest.current = controller;
    setCoursesLoading(true);
    setCoursesError(false);

    try {
      const token = localStorage.getItem('tq_token');
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = 'Bearer ' + token;

      const params = new URLSearchParams();
      if (q?.trim()) params.set('q', q.trim());
      if (status && status !== 'all') params.set('status', status);
      if (sort) params.set('sort', sort);
      if (order) params.set('order', order);
      if (instructorId) params.set('instructorId', instructorId);

      const paginated = page !== undefined || pageSize !== undefined;
      const options = { cache: 'no-store' as const, headers, signal: controller.signal };
      let payload: unknown;
      if (instructorId === '') {
        payload = [];
      } else if (!paginated) {
        payload = await fetchAllItems<Course>('/api/courses', params, options);
      } else {
        params.set('page', String(page ?? 1));
        params.set('pageSize', String(pageSize ?? 20));
        const res = await fetch('/api/courses?' + params, options);
        if (!res.ok) throw new Error('GET /api/courses: ' + res.status);
        payload = await res.json();
      }

      const result = parsePageResult<Course>(payload, paginated ? page ?? 1 : null, pageSize ?? 20, items => {
        const search = q?.trim().toLocaleLowerCase('vi');
        const direction = order === 'desc' ? -1 : 1;
        return items.filter(course => (
          (instructorId === undefined || course.instructorId === instructorId) &&
          (!status || status === 'all' || course.status === status) &&
          (!search || [course.title, course.instructor, course.description].some(value => value?.toLocaleLowerCase('vi').includes(search)))
        )).sort((a, b) => direction * (sort === 'salePrice'
          ? a.salePrice - b.salePrice
          : a.title.localeCompare(b.title, 'vi')));
      });
      if (controller.signal.aborted) return;
      setCourses(result.items);
      setCoursePage(result);
    } catch (err) {
      if (controller.signal.aborted) return;
      console.error('Failed to fetch courses:', err);
      setCoursesError(true);
    } finally {
      if (!controller.signal.aborted) setCoursesLoading(false);
    }
  }, [page, pageSize, q, status, sort, order, instructorId]);

  const fetchEnrollments = useCallback(async () => {
    const token = localStorage.getItem('tq_token');
    if (!token) {
      setIsLoaded(true);
      return;
    }
    try {
      const res = await fetch('/api/enrollments', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store'
      });
      if (res.ok) {
        const data = await res.json();
        setEnrollments(data);
        setPurchasedCourseIds(new Set(data.map((e: any) => e.courseId)));
      }
    } catch (err) {
      console.error('Failed to fetch enrollments:', err);
    } finally {
      setIsLoaded(true);
    }
  }, []);

  const refreshCourses = useCallback(async () => {
    await Promise.all([fetchCourses(), fetchEnrollments()]);
  }, [fetchCourses, fetchEnrollments]);

  useEffect(() => {
    refreshCourses().then(() => setIsLoaded(true));

    const handleLocalSync = () => {
      refreshCourses();
    };
    window.addEventListener('tq_local_sync', handleLocalSync);
    return () => {
      courseRequest.current?.abort();
      window.removeEventListener('tq_local_sync', handleLocalSync);
    };
  }, [refreshCourses]);

  const addCourse = async (course: Course) => {
    const token = localStorage.getItem('tq_token');
    if (!token) return;
    try {
      const res = await fetch('/api/admin/courses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(course)
      });
      if (res.ok) {
        invalidateClientCache('/api/academic/students');
        await fetchCourses();
        window.dispatchEvent(new Event('tq_local_sync'));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const updateCourse = async (updatedCourse: Course) => {
    const token = localStorage.getItem('tq_token');
    if (!token) return;
    try {
      const res = await fetch(`/api/admin/courses/${updatedCourse.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(updatedCourse)
      });
      if (res.ok) {
        invalidateClientCache('/api/academic/students');
        await fetchCourses();
        window.dispatchEvent(new Event('tq_local_sync'));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const deleteCourse = async (id: string) => {
    const token = localStorage.getItem('tq_token');
    if (!token) return;
    try {
      const res = await fetch(`/api/admin/courses/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        invalidateClientCache('/api/academic/students');
        await fetchCourses();
        window.dispatchEvent(new Event('tq_local_sync'));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const enrollCourse = async (
    courseId: string,
    scheduleId?: string,
    note?: string
  ): Promise<EnrollCourseResult> => {
    const token = localStorage.getItem('tq_token');
    if (!token) {
      return {
        success: false,
        error: 'Bạn cần đăng nhập để ghi danh khóa học.',
      };
    }
    try {
      const payload: { courseId: string; scheduleId?: string; note?: string } = { courseId };
      if (scheduleId) payload.scheduleId = scheduleId;
      if (note?.trim()) payload.note = note.trim();

      const res = await fetch('/api/enrollments/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        setPurchasedCourseIds((prev) => {
          const next = new Set(prev);
          next.add(courseId);
          return next;
        });
        if (data.enrollment) {
          setEnrollments((prev) => {
            const exists = prev.some((e) => e.courseId === courseId);
            return exists
              ? prev.map((e) => (e.courseId === courseId ? { ...e, ...data.enrollment } : e))
              : [...prev, data.enrollment];
          });
        }
        invalidateClientCache('/api/academic/students');
        invalidateClientCache('/api/academic/my-schedule');
        invalidateClientCache('/api/notifications');
        await refreshCourses();
        window.dispatchEvent(new Event('tq_local_sync'));
        return {
          success: true,
          alreadyEnrolled: Boolean(data.alreadyEnrolled),
          enrollment: data.enrollment,
          message:
            typeof data.message === 'string' && data.message.trim()
              ? data.message
              : 'Ghi danh lớp học thành công!',
        };
      }
      const errorMessage =
        typeof data?.error === 'string' && data.error.trim() && !mentionsLegacyPayments(data.error)
          ? data.error
          : 'Chưa thể ghi danh khóa học. Vui lòng liên hệ bộ phận học vụ để được hỗ trợ.';
      return {
        success: false,
        error: errorMessage,
      };
    } catch (err) {
      console.error('Failed to enroll course:', err);
      return {
        success: false,
        error: 'Lỗi kết nối máy chủ. Vui lòng thử lại sau.',
      };
    }
  };

  const updateEnrollmentProgress = async (courseId: string, userId: string, completedIndexes: number[]) => {
    const token = localStorage.getItem('tq_token');
    if (!token) return;
    try {
      const res = await fetch('/api/enrollments/progress', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ courseId, userId, completedIndexes })
      });
      if (res.ok) {
        await fetchEnrollments();
        window.dispatchEvent(new Event('tq_local_sync'));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const registerSchedule = async (courseId: string, scheduleIds: string[]) => {
    const token = localStorage.getItem('tq_token');
    if (!token) return;
    try {
      const res = await fetch('/api/enrollments/schedule', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ courseId, scheduleIds })
      });
      if (res.ok) {
        invalidateClientCache('/api/academic/students');
        invalidateClientCache('/api/academic/my-schedule');
        await fetchEnrollments();
        window.dispatchEvent(new Event('tq_local_sync'));
        return true;
      }
    } catch (err) {
      console.error(err);
    }
    return false;
  };

  const getEnrollment = (courseId: string, userId: string) => {
    return enrollments.find(e => e.courseId === courseId && e.userId === userId);
  };

  return {
    courses,
    coursePage,
    coursesLoading,
    coursesError,
    refreshCourses,
    purchasedCourseIds,
    enrollments,
    isLoaded,
    addCourse,
    updateCourse,
    deleteCourse,
    enrollCourse,
    updateEnrollmentProgress,
    registerSchedule,
    getEnrollment
  };
}
