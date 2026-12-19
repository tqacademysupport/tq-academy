'use client';

import { mentionsLegacyPayments } from '@/lib/legacyPayments'
import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchAllItems, parsePageResult, PageResult } from '@/lib/pagination';
import { getClientCache, invalidateClientCache, setClientCache } from '@/lib/clientCache';
import type { VerifiedProgress } from '@/components/schedule/types';
import type { DeliveryMode } from '@/lib/courseDelivery';

export interface Schedule {
  id: string;
  courseId?: string;
  code?: string;
  name: string;
  semester?: string;
  shiftType?: 'SANG' | 'CHIEU' | 'TOI' | 'CUOI_TUAN' | string;
  days: string;
  time: string;
  room?: string;
  meetLink: string;
  instructorName?: string;
  effectiveInstructor?: string;
  teacherId?: string | null;
  maxStudents?: number;
  enrolledCount?: number;
  availableSlots?: number;
  status?: 'OPEN' | 'FULL' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | string;
  note?: string;
}

export interface Enrollment extends VerifiedProgress {
  courseId: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  completedCurriculumIndexes: number[]; // Legacy curriculum checklist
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
  code?: 'PAYMENT_REQUIRED' | 'CLASS_FULL';
}

export interface Course {
  id: string;
  title: string;
  instructor: string;
  instructorId?: string;
  deliveryMode?: DeliveryMode;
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
  realStudentCount?: number; // counted from enrollments by the API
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

const COURSES_CACHE_TTL_MS = 30_000;
const inFlightCourseQueries = new Map<string, Promise<unknown>>();

function buildCourseQueryContext(query: CourseQuery) {
  const { page, pageSize, q, status, sort, order, instructorId } = query;
  const paginated = page !== undefined || pageSize !== undefined;
  const params = new URLSearchParams();
  if (q?.trim()) params.set('q', q.trim());
  if (status && status !== 'all') params.set('status', status);
  if (sort) params.set('sort', sort);
  if (order) params.set('order', order);
  if (instructorId) params.set('instructorId', instructorId);
  if (paginated) {
    params.set('page', String(page ?? 1));
    params.set('pageSize', String(pageSize ?? 20));
  }
  const cacheUrl = params.size ? `/api/courses?${params}` : '/api/courses';
  return { params, paginated, cacheUrl };
}

function parseCoursePayload(payload: unknown, query: CourseQuery): PageResult<Course> {
  const { page, pageSize, q, status, sort, order, instructorId } = query;
  const paginated = page !== undefined || pageSize !== undefined;
  return parsePageResult<Course>(payload, paginated ? page ?? 1 : null, pageSize ?? 20, items => {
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
}

function readCachedCoursePage(query: CourseQuery): PageResult<Course> | null {
  if (typeof window === 'undefined' || query.instructorId === '') return null;
  const token = localStorage.getItem('tq_token');
  const headers = token ? { Authorization: 'Bearer ' + token } : undefined;
  const { cacheUrl } = buildCourseQueryContext(query);
  const cachedPayload = getClientCache<unknown>(cacheUrl, { headers });
  if (cachedPayload === undefined) return null;
  return parseCoursePayload(cachedPayload, query);
}

export function useCourses(query: CourseQuery = {}) {
  const { page, pageSize, q, status, sort, order, instructorId } = query;
  const initialCached = readCachedCoursePage({ page, pageSize, q, status, sort, order, instructorId });

  const [courses, setCourses] = useState<Course[]>(() => initialCached?.items ?? []);
  const [coursePage, setCoursePage] = useState<PageResult<Course>>(
    () => initialCached ?? { items: [], page: 1, pageSize: 20, total: 0, totalPages: 0, legacy: false }
  );
  const [purchasedCourseIds, setPurchasedCourseIds] = useState<Set<string>>(new Set());
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [isLoaded, setIsLoaded] = useState(() => Boolean(initialCached));

  const courseRequest = useRef<AbortController | null>(null);
  const [coursesLoading, setCoursesLoading] = useState(() => !initialCached);
  const [coursesError, setCoursesError] = useState(false);

  const fetchCourses = useCallback(async (fetchOpts: { force?: boolean } = {}) => {
    const force = Boolean(fetchOpts.force);
    courseRequest.current?.abort();
    const controller = new AbortController();
    courseRequest.current = controller;

    const currentQuery: CourseQuery = { page, pageSize, q, status, sort, order, instructorId };
    const token = typeof window !== 'undefined' ? localStorage.getItem('tq_token') : null;
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = 'Bearer ' + token;
    const cacheHeaderOpt = token ? { headers } : undefined;
    const { params, paginated, cacheUrl } = buildCourseQueryContext(currentQuery);

    if (instructorId === '') {
      const emptyResult = parseCoursePayload([], currentQuery);
      if (!controller.signal.aborted) {
        setCourses(emptyResult.items);
        setCoursePage(emptyResult);
        setCoursesError(false);
        setCoursesLoading(false);
      }
      return true;
    }

    if (!force) {
      const cachedPayload = getClientCache<unknown>(cacheUrl, cacheHeaderOpt);
      if (cachedPayload !== undefined) {
        const result = parseCoursePayload(cachedPayload, currentQuery);
        if (!controller.signal.aborted) {
          setCourses(result.items);
          setCoursePage(result);
          setCoursesError(false);
          setCoursesLoading(false);
        }
        return true;
      }
    }

    setCoursesLoading(true);
    setCoursesError(false);

    try {
      const scopeKey = `${token ? `auth:${token.slice(-12)}` : 'guest'}:${cacheUrl}`;
      let payloadPromise = !force ? inFlightCourseQueries.get(scopeKey) : undefined;

      if (!payloadPromise) {
        const requestOptions: RequestInit = {
          cache: force || Boolean(token) ? 'no-store' : 'default',
          headers,
        };
        payloadPromise = (async () => {
          let payload: unknown;
          if (!paginated) {
            payload = await fetchAllItems<Course>('/api/courses', params, requestOptions);
          } else {
            const res = await fetch(cacheUrl, requestOptions);
            if (!res.ok) throw new Error('GET /api/courses: ' + res.status);
            payload = await res.json();
          }
          setClientCache(cacheUrl, payload, COURSES_CACHE_TTL_MS, cacheHeaderOpt);
          return payload;
        })().finally(() => {
          if (inFlightCourseQueries.get(scopeKey) === payloadPromise) {
            inFlightCourseQueries.delete(scopeKey);
          }
        });
        inFlightCourseQueries.set(scopeKey, payloadPromise);
      }

      const payload = await payloadPromise;
      const result = parseCoursePayload(payload, currentQuery);
      if (controller.signal.aborted) return false;
      setCourses(result.items);
      setCoursePage(result);
      setCoursesError(false);
      return true;
    } catch (err) {
      if (controller.signal.aborted) return false;
      console.error('Failed to fetch courses:', err);
      setCoursesError(true);
      return false;
    } finally {
      if (!controller.signal.aborted) setCoursesLoading(false);
    }
  }, [page, pageSize, q, status, sort, order, instructorId]);

  const fetchEnrollments = useCallback(async () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('tq_token') : null;
    if (!token) {
      setEnrollments([]);
      setPurchasedCourseIds(new Set());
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
    }
  }, []);

  const refreshCourses = useCallback(async (force = true) => {
    if (force) {
      invalidateClientCache('/api/courses');
      inFlightCourseQueries.clear();
    }
    await Promise.all([fetchCourses({ force }), fetchEnrollments()]);
    setIsLoaded(true);
  }, [fetchCourses, fetchEnrollments]);

  useEffect(() => {
    let active = true;
    const runInitialLoad = async () => {
      await Promise.all([fetchCourses({ force: false }), fetchEnrollments()]);
      if (active) {
        setIsLoaded(true);
      }
    };
    runInitialLoad();

    const handleLocalSync = () => {
      refreshCourses(true);
    };
    window.addEventListener('tq_local_sync', handleLocalSync);
    return () => {
      active = false;
      courseRequest.current?.abort();
      window.removeEventListener('tq_local_sync', handleLocalSync);
    };
  }, [fetchCourses, fetchEnrollments, refreshCourses]);

  const addCourse = async (course: Course) => {
    const token = localStorage.getItem('tq_token');
    if (!token) return 'Phiên đăng nhập đã hết hạn.';
    try {
      const res = await fetch('/api/admin/courses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(course)
      });
      if (res.ok) {
        invalidateClientCache('/api/courses');
        invalidateClientCache('/api/academic/students');
        inFlightCourseQueries.clear();
        await fetchCourses({ force: true });
        window.dispatchEvent(new Event('tq_local_sync'));
        return null;
      }
      const data = await res.json().catch(() => null);
      return String(data?.error || 'Không lưu được khóa học. Vui lòng thử lại.');
    } catch (err) {
      console.error(err);
      return 'Lỗi kết nối máy chủ khi lưu khóa học.';
    }
  };

  const updateCourse = async (updatedCourse: Course) => {
    const token = localStorage.getItem('tq_token');
    if (!token) return 'Phiên đăng nhập đã hết hạn.';
    try {
      const res = await fetch(`/api/admin/courses/${updatedCourse.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(updatedCourse)
      });
      if (res.ok) {
        invalidateClientCache('/api/courses');
        invalidateClientCache('/api/academic/students');
        inFlightCourseQueries.clear();
        await fetchCourses({ force: true });
        window.dispatchEvent(new Event('tq_local_sync'));
        return null;
      }
      const data = await res.json().catch(() => null);
      return String(data?.error || 'Không lưu được khóa học. Vui lòng thử lại.');
    } catch (err) {
      console.error(err);
      return 'Lỗi kết nối máy chủ khi lưu khóa học.';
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
        invalidateClientCache('/api/courses');
        invalidateClientCache('/api/academic/students');
        inFlightCourseQueries.clear();
        await fetchCourses({ force: true });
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
      if (res.status === 402 || data?.code === 'PAYMENT_REQUIRED') {
        return {
          success: false,
          code: 'PAYMENT_REQUIRED',
          error: 'Khóa học có phí. Vui lòng liên hệ TQ Academy để đăng ký.',
        };
      }
      if (data?.code === 'CLASS_FULL') {
        await refreshCourses();
        return {
          success: false,
          code: 'CLASS_FULL',
          error: 'Lớp học đã đủ học viên. Vui lòng chọn ca khác hoặc liên hệ học vụ.',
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
