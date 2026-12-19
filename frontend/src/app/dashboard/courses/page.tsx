'use client';

import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useRole } from '@/context/RoleContext';
import { useCourses, type Course, type Schedule } from '@/hooks/useCourses';
import { classTeacherName, deliveryModeLabel } from '@/lib/courseDelivery';
import { canSelfEnroll } from '@/lib/constants';
import { createCourseOrder, MY_ORDERS_HREF, openSchedules, ORDER_SENT_MESSAGE, useMyCourseOrders } from '@/lib/courseOrders';
import { formatVnd } from '@/components/store/CourseCard';

function CourseQuerySync({
  onCourseId,
  onSearchQuery,
}: {
  onCourseId: (courseId: string | null) => void;
  onSearchQuery: (q: string) => void;
}) {
  const searchParams = useSearchParams();
  const courseId = searchParams.get('courseId');
  const q = searchParams.get('q') || '';

  useEffect(() => {
    onCourseId(courseId);
  }, [courseId, onCourseId]);

  useEffect(() => {
    onSearchQuery(q);
  }, [q, onSearchQuery]);

  return null;
}

export default function CoursesStorePage() {
  const {
    courses,
    isLoaded,
    coursesLoading,
    coursesError,
    refreshCourses,
    purchasedCourseIds,
  } = useCourses({ status: 'active' });
  const router = useRouter();
  const { user } = useRole();
  const canEnroll = canSelfEnroll(user?.role);
  const { pendingCourseIds, reload: reloadOrders } = useMyCourseOrders(user);

  const [queryCourseId, setQueryCourseId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedCourseId, setHighlightedCourseId] = useState<string | null>(null);
  const handledQueryCourseRef = useRef<string | null>(null);

  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [confirmEnrollCourse, setConfirmEnrollCourse] = useState<Course | null>(null);
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>('');
  const [enrollNote, setEnrollNote] = useState<string>('');
  const [enrollError, setEnrollError] = useState<string>('');
  const [successEnrollInfo, setSuccessEnrollInfo] = useState<{
    course: Course;
    schedule?: Schedule;
  } | null>(null);

  const [demoState, setDemoState] = useState<'idle' | 'playing' | 'finished'>('idle');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const activeCourses = useMemo(
    () => courses.filter((c) => c.status === 'active'),
    [courses]
  );
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleCourses = useMemo(() => {
    if (!normalizedQuery) return activeCourses;
    return activeCourses.filter((c) =>
      [c.title, c.instructor, c.description, c.tag]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(normalizedQuery))
    );
  }, [activeCourses, normalizedQuery]);
  const combos = useMemo(
    () => visibleCourses.filter((c) => c.type === 'combo'),
    [visibleCourses]
  );
  const singles = useMemo(
    () => visibleCourses.filter((c) => c.type === 'single'),
    [visibleCourses]
  );

  useEffect(() => {
    if (coursesLoading || !isLoaded || !queryCourseId || activeCourses.length === 0) return;
    if (handledQueryCourseRef.current === queryCourseId) return;

    const target = activeCourses.find((c) => c.id === queryCourseId);
    if (!target) return;

    handledQueryCourseRef.current = queryCourseId;
    setHighlightedCourseId(target.id);
    setSelectedCourse(target);
    setDemoState('idle');

    requestAnimationFrame(() => {
      const el = document.getElementById(`course-card-${target.id}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  }, [coursesLoading, isLoaded, queryCourseId, activeCourses]);

  const isCatalogLoading = coursesLoading || !isLoaded;

  const getEffectiveStudents = (course: Course & { realStudentCount?: number }) => {
    return course?.realStudentCount || 0;
  };

  const getYoutubeEmbedUrl = (url: string) => {
    if (!url) return null;
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    return match && match[2].length === 11
      ? `https://www.youtube.com/embed/${match[2]}?start=0&end=15&controls=0&rel=0&disablekb=1`
      : null;
  };

  const handlePlayDemo = () => {
    if (demoState === 'finished') return;
    setDemoState('playing');
    setTimeout(() => {
      setDemoState('finished');
    }, 15000);
  };

  const handleOpenModal = (course: Course) => {
    setSelectedCourse(course);
    setDemoState('idle');
  };

  const handleCloseModal = () => {
    setSelectedCourse(null);
    setDemoState('idle');
  };

  const handleOpenEnroll = (e: React.MouseEvent, course: Course) => {
    e.stopPropagation();
    if (purchasedCourseIds.has(course.id)) {
      router.push('/dashboard/my-courses');
      return;
    }
    if (pendingCourseIds.has(course.id)) {
      router.push(MY_ORDERS_HREF);
      return;
    }
    if (!canEnroll) return;

    setEnrollError('');
    setEnrollNote('');
    setSelectedScheduleId('');
    setConfirmEnrollCourse(course);
  };

  const executeEnroll = async () => {
    if (!canEnroll || isSubmitting || !confirmEnrollCourse) return;
    const course = confirmEnrollCourse;
    setIsSubmitting(true);
    setEnrollError('');
    try {
      const result = await createCourseOrder({ courseId: course.id, scheduleId: selectedScheduleId, note: enrollNote });
      await reloadOrders();
      if (!result.ok) {
        setEnrollError(result.error);
        if (result.code === 'CLASS_FULL') {
          setSelectedScheduleId('');
          await refreshCourses(true);
        }
        return;
      }
      setConfirmEnrollCourse(null);
      setSelectedCourse(null);
      setSuccessEnrollInfo({ course, schedule: course.schedules?.find((s) => s.id === selectedScheduleId) });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Suspense fallback={null}>
        <CourseQuerySync onCourseId={setQueryCourseId} onSearchQuery={setSearchQuery} />
      </Suspense>

      {/* Header */}
      <div className="mb-6 flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div className="min-w-0">
          <h1 className="academy-page-title text-on-surface">{canEnroll ? 'Đặt mua khóa học' : 'Danh mục khóa học'}</h1>
          <p className="text-on-surface-variant font-body-md mt-2">
            {canEnroll ? 'Chọn khóa học và lớp phù hợp, quản trị viên sẽ duyệt cấp quyền.' : 'Chỉ tài khoản học viên mới đặt mua được khóa học.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => router.push('/dashboard/my-courses')}
            className="glass-panel px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-on-surface border border-outline-variant/50 hover:bg-surface-variant transition-colors flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[18px] text-primary">school</span>
            Khóa học của tôi
          </button>
          <button
            type="button"
            onClick={() => router.push('/dashboard/schedule')}
            className="glass-panel px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-on-surface border border-outline-variant/50 hover:bg-surface-variant transition-colors flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[18px] text-primary">calendar_month</span>
            Lịch học Live
          </button>
        </div>
      </div>

      {/* Loading / Error / Empty / Courses Content */}
      {isCatalogLoading ? (
        <div className="space-y-8" aria-busy="true" aria-label="Đang tải danh sách khóa học">
          <div className="glass-card rounded-3xl p-6 lg:p-10 border border-outline-variant/30 animate-pulse">
            <div className="flex flex-col md:flex-row gap-6">
              <div className="flex-1 space-y-4">
                <div className="flex gap-2">
                  <div className="h-6 w-36 rounded-full bg-surface-variant" />
                  <div className="h-6 w-32 rounded-full bg-surface-variant" />
                </div>
                <div className="h-8 w-3/4 rounded-xl bg-surface-variant" />
                <div className="h-4 w-full max-w-xl rounded bg-surface-variant" />
                <div className="h-4 w-2/3 max-w-md rounded bg-surface-variant" />
                <div className="flex gap-3 pt-2">
                  <div className="h-11 w-44 rounded-xl bg-surface-variant" />
                  <div className="h-11 w-40 rounded-xl bg-surface-variant" />
                </div>
              </div>
              <div className="hidden lg:flex w-[320px] shrink-0 flex-col gap-3">
                <div className="h-20 rounded-2xl bg-surface-variant" />
                <div className="h-20 rounded-2xl bg-surface-variant" />
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="glass-card rounded-3xl overflow-hidden border border-outline-variant/30 animate-pulse"
              >
                <div className="h-48 bg-surface-variant" />
                <div className="p-5 space-y-3">
                  <div className="h-5 w-4/5 rounded bg-surface-variant" />
                  <div className="h-3.5 w-1/2 rounded bg-surface-variant" />
                  <div className="flex gap-2 pt-1">
                    <div className="h-6 w-20 rounded-md bg-surface-variant" />
                    <div className="h-6 w-20 rounded-md bg-surface-variant" />
                  </div>
                  <div className="pt-4 border-t border-outline-variant/30 flex items-center justify-between">
                    <div className="h-4 w-24 rounded bg-surface-variant" />
                    <div className="h-9 w-24 rounded-xl bg-surface-variant" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : coursesError && activeCourses.length === 0 ? (
        <div className="glass-card rounded-3xl border border-outline-variant/40 p-10 text-center space-y-3 mb-12">
          <span className="material-symbols-outlined text-4xl text-error">cloud_off</span>
          <h2 className="text-lg font-bold text-on-surface">Không thể tải danh sách khóa học</h2>
          <p className="text-sm text-on-surface-variant max-w-md mx-auto">
            Kết nối tới máy chủ tạm thời bị gián đoạn. Vui lòng thử tải lại để xem các lớp đang mở.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => refreshCourses(true)}
              className="btn-primary px-5 py-2.5 rounded-xl font-semibold text-sm inline-flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-[18px]">refresh</span>
              Thử lại
            </button>
          </div>
        </div>
      ) : activeCourses.length === 0 ? (
        <div className="glass-card rounded-3xl border border-outline-variant/40 p-10 text-center space-y-2 mb-12">
          <span className="material-symbols-outlined text-4xl text-on-surface-variant">school</span>
          <h2 className="text-lg font-bold text-on-surface">Hiện chưa có khóa học đang mở ghi danh</h2>
          <p className="text-sm text-on-surface-variant">
            Ban Đào tạo đang cập nhật lịch khai giảng mới. Bạn vui lòng quay lại sau hoặc liên hệ bộ phận học vụ.
          </p>
        </div>
      ) : (
        <>
      {normalizedQuery && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-outline-variant/40 bg-surface px-4 py-3 text-sm">
          <span className="min-w-0 break-words text-on-surface">
            Kết quả tìm kiếm cho <strong className="font-bold">&ldquo;{searchQuery.trim()}&rdquo;</strong> ({visibleCourses.length} khóa học)
          </span>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              router.replace('/dashboard/courses');
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-outline-variant/50 px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-variant transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
            Xóa từ khóa
          </button>
        </div>
      )}

      {visibleCourses.length === 0 ? (
        <div className="glass-card rounded-3xl border border-outline-variant/40 p-10 text-center space-y-3 mb-12">
          <span className="material-symbols-outlined text-4xl text-on-surface-variant">search_off</span>
          <h2 className="text-lg font-bold text-on-surface">Không tìm thấy khóa học phù hợp</h2>
          <p className="text-sm text-on-surface-variant">
            Thử từ khóa khác hoặc xóa bộ lọc để xem toàn bộ danh sách khóa học đang mở.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              router.replace('/dashboard/courses');
            }}
            className="btn-primary px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
          >
            Xem tất cả khóa học
          </button>
        </div>
      ) : (
        <>
      {/* Hero Banner (Feature Course) */}
      {!normalizedQuery && activeCourses.length > 0 && (
        <div
          id={`course-card-${activeCourses[0].id}`}
          className={`relative glass-card rounded-3xl overflow-hidden mb-12 border shadow-2xl group cursor-pointer transition-all ${
            highlightedCourseId === activeCourses[0].id
              ? 'border-primary ring-2 ring-primary/50'
              : 'border-outline-variant/30'
          }`}
          onClick={() => handleOpenModal(activeCourses[0])}
        >
          <div className="absolute inset-0 bg-gradient-to-r from-surface via-surface/90 to-transparent z-10" />
          <img
            src={activeCourses[0].thumbnail}
            alt=""
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover opacity-50 group-hover:scale-105 transition-transform duration-700 text-transparent"
          />
          <div className="relative z-20 p-4 sm:p-6 lg:p-12 flex flex-col md:flex-row items-center gap-6 md:gap-8">
            <div className="flex-1">
              <div className="flex flex-wrap gap-1.5 sm:gap-3 mb-4 md:mb-6">
                <span className="glass-panel px-2 py-1 md:px-3 md:py-1.5 rounded-full text-[10px] md:text-xs font-medium text-tertiary border border-tertiary/30 flex items-center gap-1 backdrop-blur-md">
                  <span className="material-symbols-outlined text-[14px] md:text-[16px]">verified</span>
                  Người hướng dẫn thực chiến
                </span>
                <span className="glass-panel px-2 py-1 md:px-3 md:py-1.5 rounded-full text-[10px] md:text-xs font-medium text-primary border border-primary/30 flex items-center gap-1 backdrop-blur-md">
                  <span className="material-symbols-outlined text-[14px] md:text-[16px]">person</span>
                  {activeCourses[0].instructor || 'Giảng viên TQ Academy'}
                </span>
              </div>
              <h2 className="text-xl md:text-display-sm lg:text-display-md font-display-lg text-on-surface mb-2 md:mb-4 leading-tight">
                {activeCourses[0].title}
              </h2>
              <p className="text-on-surface-variant text-xs md:text-body-lg max-w-xl mb-6 md:mb-8 leading-relaxed line-clamp-2 md:line-clamp-3">
                {activeCourses[0].description}
              </p>
              <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4 w-full">
                {purchasedCourseIds.has(activeCourses[0].id) ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      router.push('/dashboard/my-courses');
                    }}
                    className="rounded-xl w-full sm:w-auto px-4 sm:px-6 md:px-8 py-2.5 md:py-3.5 font-bold flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white transition-all text-xs md:text-base"
                  >
                    <span className="material-symbols-outlined text-[18px] md:text-[22px]">check_circle</span>
                    Đã nhập học · Vào lớp
                  </button>
                ) : canEnroll && (
                  <button
                    type="button"
                    onClick={(e) => handleOpenEnroll(e, activeCourses[0])}
                    className="btn-primary rounded-xl w-full sm:w-auto px-4 sm:px-6 md:px-8 py-2.5 md:py-3.5 font-bold flex items-center justify-center gap-2 hover:scale-[1.02] transition-all duration-300 shadow-[0_0_20px_rgba(6,182,212,0.3)] text-xs md:text-base"
                  >
                    <span className="material-symbols-outlined text-[18px] md:text-[22px]">how_to_reg</span>
                    {pendingCourseIds.has(activeCourses[0].id) ? 'Đang chờ duyệt' : 'Đặt mua khóa học'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenModal(activeCourses[0]);
                  }}
                  style={{ color: 'var(--color-on-surface)' }}
                  className="glass-panel rounded-xl w-full sm:w-auto px-4 sm:px-6 py-2.5 md:py-3.5 font-semibold hover:bg-surface-variant transition-colors flex items-center justify-center gap-2 border border-outline-variant/50 backdrop-blur-md text-xs md:text-base"
                >
                  <span className="material-symbols-outlined text-[18px] md:text-[22px]">menu_book</span>
                  Xem lộ trình &amp; Demo
                </button>
              </div>
            </div>

            <div className="hidden lg:flex w-full md:w-[320px] shrink-0 flex-col gap-3">
              <div className="glass-panel p-4 rounded-2xl border border-outline-variant/30 flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center text-primary">
                  <span className="material-symbols-outlined">group</span>
                </div>
                <div>
                  <div className="text-xl font-bold text-on-surface">{activeCourses[0].students}+</div>
                  <div className="text-sm text-on-surface-variant">Học viên theo học</div>
                </div>
              </div>
              <div className="glass-panel p-4 rounded-2xl border border-outline-variant/30 flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-tertiary/20 flex items-center justify-center text-tertiary">
                  <span className="material-symbols-outlined">calendar_month</span>
                </div>
                <div>
                  <div className="text-xl font-bold text-on-surface">
                    {activeCourses[0].schedules?.length || 0} ca học Live
                  </div>
                  <div className="text-sm text-on-surface-variant">
                    {activeCourses[0].curriculum?.length || activeCourses[0].lessons || 0} bài giảng thực hành
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Combos Section */}
      {combos.length > 0 && (
        <div className="mb-12">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-headline-sm font-bold text-on-surface flex items-center gap-2">
              <span className="material-symbols-outlined text-tertiary text-3xl">workspace_premium</span>
              Lộ trình Đào tạo Toàn diện
            </h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-2 gap-6">
            {combos.map((combo) => {
              const isEnrolled = purchasedCourseIds.has(combo.id);
              const isHighlighted = highlightedCourseId === combo.id;
              return (
                <div
                  key={combo.id}
                  id={`course-card-${combo.id}`}
                  className={`glass-card rounded-3xl overflow-hidden group border transition-all duration-300 shadow-lg hover:shadow-[0_0_30px_rgba(255,183,132,0.15)] flex flex-col cursor-pointer ${
                    isHighlighted
                      ? 'border-primary ring-2 ring-primary/50'
                      : 'border-outline-variant/30 hover:border-tertiary/50'
                  }`}
                  onClick={() => handleOpenModal(combo)}
                >
                  <div className="relative h-56 bg-surface-container overflow-hidden">
                    <img
                      src={combo.thumbnail}
                      alt={combo.title}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/20 to-transparent" />
                    <div className="absolute top-4 left-4 flex gap-2">
                      <span className={`px-3 py-1 rounded-full text-xs font-bold shadow-lg !bg-white dark:!bg-slate-800 border border-outline-variant/30 ${combo.tagColor}`}>
                        {combo.tag}
                      </span>
                    </div>
                    <div className="absolute bottom-4 left-4 right-4 flex justify-between items-end">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-black/50 px-3 py-1.5 rounded-full backdrop-blur-sm">
                        <span className="material-symbols-outlined text-[15px]">person</span>
                        {combo.instructor || 'Giảng viên TQ Academy'}
                      </span>
                      <div className="flex items-center gap-1 text-amber-400 bg-black/40 px-2 py-1 rounded backdrop-blur-sm">
                        <span className="material-symbols-outlined text-[16px] fill-current" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                        <span className="text-sm font-bold">{combo.rating}</span>
                      </div>
                    </div>
                  </div>
                  <div className="p-4 md:p-6 flex flex-col flex-1 gap-4">
                    <h3 className="text-base md:text-headline-sm font-bold text-on-surface group-hover:text-tertiary transition-colors">
                      {combo.title}
                    </h3>
                    <p className="text-on-surface-variant text-sm line-clamp-2">
                      {combo.description}
                    </p>
                    <div className="flex flex-wrap items-center gap-4 text-sm text-on-surface-variant mt-2 border-t border-outline-variant/30 pt-4">
                      <div className="flex items-center gap-1">
                        <span className="material-symbols-outlined text-[18px]">collections_bookmark</span>
                        <span>{combo.curriculum?.length || 0} chuyên đề</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="material-symbols-outlined text-[18px]">videocam</span>
                        <span>{combo.schedules?.length || 0} ca học</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="material-symbols-outlined text-[18px]">group</span>
                        <span>{getEffectiveStudents(combo)} HV</span>
                      </div>
                    </div>
                    <div className="mt-auto grid grid-cols-2 gap-2 sm:gap-3 pt-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenModal(combo);
                        }}
                        style={{ color: 'var(--color-on-surface)' }}
                        className="glass-panel py-2 md:py-3 rounded-xl font-semibold hover:bg-surface-variant transition-colors border border-outline-variant/50 flex items-center justify-center gap-1 sm:gap-2 text-xs sm:text-sm md:text-base"
                      >
                        <span className="material-symbols-outlined text-[16px] sm:text-[20px]">menu_book</span>
                        Lộ trình
                      </button>
                      {isEnrolled ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            router.push('/dashboard/my-courses');
                          }}
                          className="bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-600 dark:text-emerald-400 py-2 md:py-3 rounded-xl font-bold flex items-center justify-center gap-1 sm:gap-2 text-xs sm:text-sm md:text-base text-center leading-tight border border-emerald-500/30 transition-colors"
                        >
                          <span className="material-symbols-outlined text-[16px] sm:text-[20px]">check_circle</span>
                          Đã nhập học
                        </button>
                      ) : canEnroll && (
                        <button
                          type="button"
                          onClick={(e) => handleOpenEnroll(e, combo)}
                          className="bg-tertiary hover:bg-tertiary/90 text-surface py-2 md:py-3 rounded-xl font-bold flex items-center justify-center gap-1 sm:gap-2 transition-colors text-xs sm:text-sm md:text-base text-center leading-tight"
                        >
                          <span className="material-symbols-outlined text-[16px] sm:text-[20px]">how_to_reg</span>
                          {pendingCourseIds.has(combo.id) ? 'Chờ duyệt' : 'Đặt mua'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Individual Courses Section */}
      {singles.length > 0 && (
      <div className="mb-12">
        <h2 className="text-headline-sm font-bold text-on-surface mb-6 flex items-center gap-2">
          <span className="material-symbols-outlined text-primary text-3xl">play_lesson</span>
          Khóa học Chuyên sâu
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {singles.map((course) => {
            const isEnrolled = purchasedCourseIds.has(course.id);
            const isHighlighted = highlightedCourseId === course.id;
            return (
              <div
                key={course.id}
                id={`course-card-${course.id}`}
                className={`glass-card rounded-3xl overflow-hidden group border transition-all duration-300 shadow-lg hover:shadow-[0_0_30px_rgba(6,182,212,0.1)] flex flex-col cursor-pointer ${
                  isHighlighted
                    ? 'border-primary ring-2 ring-primary/50'
                    : 'border-outline-variant/30 hover:border-primary/50'
                }`}
                onClick={() => handleOpenModal(course)}
              >
                <div className="relative h-48 bg-surface-container overflow-hidden">
                  <img
                    src={course.thumbnail}
                    alt={course.title}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/20 to-transparent" />
                  <div className="absolute top-4 left-4 flex gap-2">
                    <span className={`px-3 py-1 rounded-full text-xs font-bold shadow-lg !bg-white dark:!bg-slate-800 border border-outline-variant/30 ${course.tagColor}`}>
                      {course.tag}
                    </span>
                  </div>
                  {isEnrolled && (
                    <span className="absolute top-4 right-4 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-600 text-white shadow">
                      Đã nhập học
                    </span>
                  )}
                </div>
                <div className="p-4 md:p-5 flex flex-col flex-1 gap-3">
                  <div className="flex justify-between items-start">
                    <h3 className="text-body-lg font-bold text-on-surface line-clamp-2 group-hover:text-primary transition-colors flex-1 pr-2">
                      {course.title}
                    </h3>
                  </div>
                  <p className="text-xs text-on-surface-variant flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px] text-primary">person</span>
                    <span>{course.instructor || 'Giảng viên TQ Academy'}</span>
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant font-medium">
                    <div className="flex items-center gap-1 bg-surface-variant/50 px-2 py-1 rounded-md">
                      <span className="material-symbols-outlined text-[16px]">menu_book</span>
                      <span>{course.curriculum?.length || 0} bài học</span>
                    </div>
                    <div className="flex items-center gap-1 bg-surface-variant/50 px-2 py-1 rounded-md">
                      <span className="material-symbols-outlined text-[16px]">videocam</span>
                      <span>{course.schedules?.length || 0} ca học</span>
                    </div>
                    <div className="flex items-center gap-1 bg-amber-500/10 text-amber-400 px-2 py-1 rounded-md ml-auto">
                      <span className="material-symbols-outlined text-[14px] fill-current" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                      <span>{course.rating}</span>
                    </div>
                  </div>

                  <div className="mt-auto pt-4 border-t border-outline-variant/30 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs text-on-surface-variant">
                      <span className="material-symbols-outlined text-[16px]">group</span>
                      <span>{getEffectiveStudents(course)} học viên</span>
                    </div>
                    {isEnrolled ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          router.push('/dashboard/my-courses');
                        }}
                        className="w-auto px-4 py-2 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-600 dark:text-emerald-400 font-bold flex items-center justify-center gap-1.5 text-sm border border-emerald-500/30 transition-colors"
                      >
                        <span className="material-symbols-outlined text-[18px]">check_circle</span>
                        Đã nhập học
                      </button>
                    ) : canEnroll && (
                      <button
                        type="button"
                        onClick={(e) => handleOpenEnroll(e, course)}
                        className="w-auto px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-background font-bold transition-all flex items-center justify-center gap-1.5 text-sm shadow-[0_0_15px_rgba(6,182,212,0.3)]"
                      >
                        <span className="material-symbols-outlined text-[18px]">how_to_reg</span>
                        {pendingCourseIds.has(course.id) ? 'Chờ duyệt' : 'Đặt mua'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      )}
        </>
      )}
        </>
      )}

      {/* Course Detail Modal */}
      {selectedCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-background/80 backdrop-blur-md" onClick={handleCloseModal}></div>
          <div className="w-full max-w-4xl max-h-[90vh] bg-surface/95 backdrop-blur-2xl relative z-10 rounded-2xl md:rounded-3xl shadow-[0_20px_60px_rgba(0,0,0,0.5)] animate-fade-in border border-outline-variant/50 flex flex-col">
            <button
              type="button"
              onClick={handleCloseModal}
              aria-label="Đóng chi tiết khóa học"
              className="absolute top-4 right-4 md:top-5 md:right-5 w-8 h-8 md:w-10 md:h-10 flex items-center justify-center rounded-full bg-surface border border-outline-variant text-on-surface hover:text-error hover:bg-surface-variant transition-colors z-[100] shadow-lg"
            >
              <span className="material-symbols-outlined text-[18px] md:text-[20px]">close</span>
            </button>

            <div className="flex-1 overflow-y-auto custom-scrollbar rounded-2xl md:rounded-3xl">
              <div className="flex flex-col md:flex-row min-h-full">
                {/* Left side: Video Demo & Academic Info */}
                <div className="md:w-1/2 px-5 py-4 pt-12 md:p-6 lg:p-8 border-b md:border-b-0 md:border-r border-outline-variant/30 bg-surface/50">
                  <span className={`inline-block px-2 py-1 md:px-3 md:py-1 rounded-full text-[10px] md:text-xs font-bold mb-3 md:mb-4 ${selectedCourse.tagColor}`}>
                    {selectedCourse.tag}
                  </span>
                  <h2 className="text-lg md:text-headline-md font-bold text-on-surface mb-3 md:mb-4 leading-tight">
                    {selectedCourse.title}
                  </h2>

                  <div className="flex flex-wrap items-center gap-y-3 gap-x-6 text-sm text-on-surface-variant mb-6 pb-6 border-b border-outline-variant/30">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-secondary/20 flex items-center justify-center text-secondary shrink-0">
                        <span className="material-symbols-outlined text-[20px]">person</span>
                      </div>
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-on-surface-variant font-medium mb-0.5">Giảng viên phụ trách</p>
                        <p className="text-sm font-bold text-on-surface">{selectedCourse.instructor || 'Giảng viên TQ Academy'}</p>
                      </div>
                    </div>

                    <div className="h-8 w-px bg-outline-variant/30 hidden sm:block"></div>

                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-1 text-amber-400">
                        <span className="material-symbols-outlined text-[18px] fill-current" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                        <span className="font-bold">{selectedCourse.rating}</span>
                      </div>
                      <span className="text-outline-variant/50">•</span>
                      <span>{getEffectiveStudents(selectedCourse)} học viên</span>
                      <span className="text-outline-variant/50">•</span>
                      <span>
                        {selectedCourse.type === 'combo'
                          ? `${selectedCourse.curriculum?.length || 0} chuyên đề`
                          : `${selectedCourse.curriculum?.length || 0} bài học`}
                      </span>
                    </div>
                  </div>

                  {/* Video Demo Player */}
                  {selectedCourse.videoDemo ? (
                    <div className="relative rounded-2xl overflow-hidden aspect-video bg-black mb-6 shadow-lg border border-outline/20 group">
                      {demoState === 'idle' && (
                        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center cursor-pointer bg-black/40 hover:bg-black/20 transition-colors" onClick={handlePlayDemo}>
                          <img src={selectedCourse.thumbnail} alt="Thumbnail" className="absolute inset-0 w-full h-full object-cover opacity-50" />
                          <div className="w-12 h-12 md:w-16 md:h-16 rounded-full bg-primary/90 flex items-center justify-center text-white z-10 shadow-[0_0_20px_rgba(6,182,212,0.5)] group-hover:scale-110 transition-transform">
                            <span className="material-symbols-outlined text-3xl md:text-4xl">play_arrow</span>
                          </div>
                          <span className="z-10 mt-2 md:mt-3 font-bold text-white tracking-wider text-xs md:text-sm">XEM DEMO (15 GIÂY)</span>
                        </div>
                      )}

                      {demoState === 'playing' && (() => {
                        const ytUrl = getYoutubeEmbedUrl(selectedCourse.videoDemo);
                        if (ytUrl) {
                          return (
                            <iframe
                              src={`${ytUrl}&autoplay=1`}
                              className="w-full h-full border-0 relative z-10"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            ></iframe>
                          );
                        }
                        return (
                          <video
                            autoPlay
                            controls={false}
                            className="w-full h-full object-cover relative z-10 pointer-events-none"
                          >
                            <source src={selectedCourse.videoDemo} type="video/mp4" />
                            Trình duyệt của bạn không hỗ trợ thẻ video.
                          </video>
                        );
                      })()}

                      {demoState === 'finished' && (
                        <div className="absolute inset-0 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center animate-fade-in z-30">
                          <div className="w-16 h-16 rounded-full bg-primary/20 flex items-center justify-center text-primary mb-4 shadow-[0_0_30px_rgba(6,182,212,0.3)]">
                            <span className="material-symbols-outlined text-4xl">lock</span>
                          </div>
                          <h3 className="text-xl font-bold text-white mb-2">Đã hết thời gian Demo</h3>
                          <p className="text-on-surface-variant text-sm mb-6 max-w-sm">
                            {canEnroll ? 'Bạn đã xem hết 15 giây Demo. Đặt mua khóa học để xem toàn bộ bài giảng và lịch học.' : 'Bạn đã xem hết 15 giây Demo.'}
                          </p>
                          {(canEnroll || purchasedCourseIds.has(selectedCourse.id)) && <button
                            type="button"
                            onClick={(e) => handleOpenEnroll(e, selectedCourse)}
                            className="btn-primary px-6 py-3 rounded-xl font-bold transition-all shadow-lg flex items-center gap-2"
                          >
                            <span className="material-symbols-outlined">how_to_reg</span>
                            {purchasedCourseIds.has(selectedCourse.id) ? 'Vào lớp ngay' : pendingCourseIds.has(selectedCourse.id) ? 'Đang chờ duyệt' : 'Đặt mua khóa học'}
                          </button>}
                        </div>
                      )}

                      <div className="absolute top-2 left-2 px-2 py-1 bg-red-500 text-white text-xs font-bold rounded shadow backdrop-blur-sm animate-pulse pointer-events-none z-40">
                        VIDEO DEMO
                      </div>
                    </div>
                  ) : (
                    <div className="relative rounded-2xl overflow-hidden aspect-video bg-surface-variant/30 mb-6 shadow-lg border border-outline-variant/30 flex flex-col items-center justify-center">
                      <span className="material-symbols-outlined text-4xl text-outline-variant mb-2">videocam_off</span>
                      <span className="text-on-surface-variant font-medium">Khóa học này chưa có Video Demo</span>
                    </div>
                  )}

                  {selectedCourse.description && (
                    <div className="bg-surface-variant/20 border-l-4 border-tertiary p-4 md:p-5 rounded-r-xl md:rounded-r-2xl mb-6 shadow-sm">
                      <p className="text-on-surface text-sm md:font-body-lg leading-relaxed whitespace-pre-line italic">
                        &ldquo;{selectedCourse.description}&rdquo;
                      </p>
                    </div>
                  )}

                  {/* Academic Enrollment Box */}
                  {(canEnroll || purchasedCourseIds.has(selectedCourse.id)) && <div className="bg-primary-container/60 p-4 md:p-6 rounded-2xl border border-primary/20 space-y-4">
                    <div className="flex items-start gap-3">
                      <span className="material-symbols-outlined text-primary text-2xl mt-0.5">school</span>
                      <div>
                        <p className="text-sm font-bold text-on-surface">Đặt mua khóa học</p>
                        <p className="text-xs text-on-surface-variant mt-0.5">
                          {purchasedCourseIds.has(selectedCourse.id)
                            ? 'Bạn đã được cấp quyền học khóa này.'
                            : pendingCourseIds.has(selectedCourse.id)
                            ? 'Đơn của bạn đang chờ quản trị viên duyệt cấp quyền.'
                            : 'Gửi đơn đặt mua, quản trị viên duyệt rồi cấp quyền học cho bạn.'}
                        </p>
                      </div>
                    </div>

                    {purchasedCourseIds.has(selectedCourse.id) ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            handleCloseModal();
                            router.push('/dashboard/my-courses');
                          }}
                          className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-2 text-sm transition-colors"
                        >
                          <span className="material-symbols-outlined text-[20px]">check_circle</span>
                          Đã nhập học · Vào lớp
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleCloseModal();
                            router.push('/dashboard/schedule');
                          }}
                          className="w-full py-3 rounded-xl glass-panel border border-outline-variant/50 text-on-surface font-semibold flex items-center justify-center gap-2 text-sm hover:bg-surface-variant transition-colors"
                        >
                          <span className="material-symbols-outlined text-[20px]">calendar_month</span>
                          Xem lịch học
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => handleOpenEnroll(e, selectedCourse)}
                        className="w-full btn-primary py-3 md:py-4 rounded-xl md:rounded-2xl font-bold flex items-center justify-center gap-2 text-sm md:text-base transition-colors"
                      >
                        <span className="material-symbols-outlined text-[20px] md:text-[22px]">how_to_reg</span>
                        {pendingCourseIds.has(selectedCourse.id) ? 'Đang chờ duyệt · Xem đơn' : 'Đặt mua khóa học'}
                      </button>
                    )}
                  </div>}
                </div>

                {/* Right side: Schedules & Curriculum */}
                <div className="md:w-1/2 p-4 md:p-6 lg:p-8 bg-surface-container-lowest">
                  {selectedCourse.schedules && selectedCourse.schedules.length > 0 && (
                    <div className="mb-6">
                      <h3 className="text-base md:text-lg font-bold text-on-surface mb-3 flex items-center gap-2">
                        <span className="material-symbols-outlined text-primary">calendar_month</span>
                        Ca học trực tuyến hiện mở
                      </h3>
                      <div className="space-y-2">
                        {selectedCourse.schedules.map((sched) => (
                          <div
                            key={sched.id}
                            className="p-3 rounded-xl bg-surface-variant/40 border border-outline-variant/30 flex items-center justify-between gap-3 text-xs sm:text-sm"
                          >
                            <div>
                              <p className="font-bold text-on-surface">{sched.name}</p>
                              <p className="text-on-surface-variant">
                                {sched.days ? `${sched.days} · ` : ''}{sched.time}
                              </p>
                              <p className="text-on-surface-variant">
                                Giảng viên lớp: {classTeacherName(sched, selectedCourse.instructor) || 'Giảng viên TQ Academy'}
                              </p>
                            </div>
                            <span className="px-2.5 py-1 rounded-full bg-primary/15 text-primary text-[11px] font-bold shrink-0">
                              {deliveryModeLabel(selectedCourse.deliveryMode)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <h3 className="text-lg md:text-xl font-bold text-on-surface mb-4 md:mb-6 flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary">menu_book</span>
                    Lộ trình học / Giáo trình
                  </h3>

                  <div className="space-y-6 mt-4">
                    {selectedCourse.curriculum.map((item: string, index: number) => (
                      <div key={index} className="flex gap-4">
                        <div className="relative flex flex-col items-center shrink-0">
                          <div className="z-10 w-8 h-8 rounded-full bg-surface border-[3px] border-primary flex items-center justify-center shadow-lg shadow-primary/20">
                            <span className="text-xs font-bold text-primary">{index + 1}</span>
                          </div>
                          {index !== selectedCourse.curriculum.length - 1 && (
                            <div className="absolute left-1/2 -translate-x-1/2 top-8 bottom-[-24px] w-[2px] bg-primary/40"></div>
                          )}
                        </div>
                        <div className="glass-panel w-full p-4 rounded-xl border border-outline-variant/30 hover:bg-surface-variant/50 hover:border-primary/30 transition-all pb-4">
                          <p className="font-medium text-on-surface text-sm sm:text-base">{item}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-8 p-4 rounded-xl bg-primary/10 border border-primary/20 flex items-start gap-3">
                    <span className="material-symbols-outlined text-primary mt-0.5">verified_user</span>
                    <div>
                      <h4 className="font-bold text-primary text-sm mb-1">Cam kết chất lượng đào tạo</h4>
                      <p className="text-xs text-on-surface-variant">
                        Truy cập giáo trình đầy đủ, tham gia lớp trực tiếp đúng ca học và được giảng viên giải đáp bài tập.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Academic Enrollment Confirmation Modal */}
      {canEnroll && confirmEnrollCourse && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-background/80 backdrop-blur-md"
            onClick={() => !isSubmitting && setConfirmEnrollCourse(null)}
          ></div>
          <div className="glass-panel w-full max-w-lg relative z-10 rounded-3xl shadow-2xl animate-fade-in p-6 md:p-7 border border-outline-variant/50">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-primary/15 flex items-center justify-center text-primary shrink-0">
                  <span className="material-symbols-outlined text-2xl">how_to_reg</span>
                </div>
                <div>
                  <h3 className="text-lg md:text-xl font-bold text-on-surface">Đặt mua khóa học</h3>
                  <p className="text-xs text-on-surface-variant">Quản trị viên duyệt đơn rồi cấp quyền học</p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setConfirmEnrollCourse(null)}
                aria-label="Đóng hộp thoại đặt mua"
                className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-variant transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {/* Course summary */}
            <div className="rounded-2xl bg-surface-variant/30 border border-outline-variant/40 p-4 mb-5 space-y-2">
              <p className="text-base font-bold text-on-surface">{confirmEnrollCourse.title}</p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-on-surface-variant">
                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[15px] text-primary">person</span>
                  Giảng viên: <strong className="text-on-surface">{confirmEnrollCourse.instructor || 'Giảng viên TQ Academy'}</strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[15px] text-primary">menu_book</span>
                  {confirmEnrollCourse.curriculum?.length || confirmEnrollCourse.lessons || 0} bài học
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[15px] text-primary">school</span>
                  Hình thức: {deliveryModeLabel(confirmEnrollCourse.deliveryMode)}
                </span>
                <span>Học phí: <strong className="text-on-surface">{formatVnd(Number(confirmEnrollCourse.salePrice) || 0)}</strong></span>
              </div>
            </div>

            {/* Schedule selector (if course has schedules) */}
            {openSchedules(confirmEnrollCourse).length > 0 && (
              <div className="mb-5 space-y-2.5">
                <label className="block text-sm font-semibold text-on-surface">
                  Chọn lớp (không bắt buộc)
                </label>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  <label className="flex items-center gap-3 p-3 rounded-xl border border-outline-variant/40 cursor-pointer text-sm text-on-surface">
                    <input type="radio" name="enrollSchedule" checked={!selectedScheduleId} onChange={() => setSelectedScheduleId('')} className="accent-primary" />
                    Để học vụ xếp lớp
                  </label>
                  {openSchedules(confirmEnrollCourse).map((sched) => {
                    const checked = selectedScheduleId === sched.id;
                    return (
                      <label
                        key={sched.id}
                        className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-primary/10 border-primary text-on-surface'
                            : 'bg-surface-variant/20 border-outline-variant/40 text-on-surface-variant hover:border-primary/40'
                        }`}
                      >
                        <input
                          type="radio"
                          name="enrollSchedule"
                          value={sched.id}
                          checked={checked}
                          onChange={() => setSelectedScheduleId(sched.id)}
                          className="mt-1 accent-primary"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-on-surface">{sched.name}</p>
                          <p className="text-xs text-on-surface-variant">
                            {sched.days ? `${sched.days} · ` : ''}{sched.time}
                          </p>
                          <p className="text-xs text-on-surface-variant">
                            Giảng viên lớp: {classTeacherName(sched, confirmEnrollCourse.instructor) || 'Giảng viên TQ Academy'}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Optional academic note */}
            <div className="mb-5 space-y-1.5">
              <label htmlFor="enroll-note" className="block text-xs font-semibold text-on-surface-variant">
                Ghi chú học vụ (không bắt buộc)
              </label>
              <textarea
                id="enroll-note"
                rows={2}
                value={enrollNote}
                onChange={(e) => setEnrollNote(e.target.value)}
                disabled={isSubmitting}
                placeholder="Ví dụ: Mục tiêu khóa học hoặc lưu ý khung giờ tham gia..."
                className="w-full bg-surface-variant/30 border border-outline-variant/40 text-on-surface rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-primary/60 placeholder:text-on-surface-variant/50 resize-none"
              />
            </div>

            {enrollError && (
              <div
                role="alert"
                className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 dark:text-red-400 text-xs font-medium flex items-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
                <span>
                  {enrollError}
                </span>
              </div>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setConfirmEnrollCourse(null)}
                className="flex-1 py-3 rounded-xl font-bold text-on-surface hover:bg-surface-variant transition-colors border border-outline-variant/50 disabled:opacity-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={executeEnroll}
                disabled={isSubmitting}
                className="flex-1 py-3 rounded-xl btn-primary font-bold transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {isSubmitting ? 'progress_activity' : 'check_circle'}
                </span>
                {isSubmitting ? 'Đang gửi đơn...' : 'Gửi đơn đặt mua'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success Enrollment Modal */}
      {successEnrollInfo && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-background/80 backdrop-blur-md"
            onClick={() => setSuccessEnrollInfo(null)}
          ></div>
          <div className="glass-panel w-full max-w-md relative z-10 rounded-3xl shadow-2xl animate-fade-in p-7 md:p-8 border border-outline-variant/50 text-center">
            <div className="w-20 h-20 rounded-full bg-green-500/20 flex items-center justify-center text-green-500 mx-auto mb-5 shadow-[0_0_30px_rgba(74,222,128,0.25)]">
              <span className="material-symbols-outlined text-5xl">check_circle</span>
            </div>
            <h3 className="text-2xl font-display-md font-bold text-on-surface mb-2">
              Đã gửi đơn đặt mua
            </h3>
            <p className="text-on-surface-variant text-sm mb-5 leading-relaxed">
              {ORDER_SENT_MESSAGE}
              <br />
              Khóa học: <strong className="text-primary">{successEnrollInfo.course.title}</strong>
            </p>
            <div className="p-4 bg-surface-container rounded-2xl border border-outline-variant/30 mb-6 text-left space-y-1.5">
              <p className="text-sm text-on-surface font-semibold flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-base">info</span>
                Thông tin đơn
              </p>
              <p className="text-xs text-on-surface-variant">
                Giảng viên: <strong className="text-on-surface">{successEnrollInfo.course.instructor || 'Giảng viên TQ Academy'}</strong>
              </p>
              {successEnrollInfo.schedule && (
                <p className="text-xs text-on-surface-variant">
                  Lớp dự kiến: <strong className="text-on-surface">{successEnrollInfo.schedule.name}</strong>
                  {successEnrollInfo.schedule.days ? ` (${successEnrollInfo.schedule.days} · ${successEnrollInfo.schedule.time})` : ` (${successEnrollInfo.schedule.time})`}
                </p>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSuccessEnrollInfo(null);
                  router.push(MY_ORDERS_HREF);
                }}
                className="flex-1 py-3.5 px-4 rounded-xl btn-primary font-bold transition-colors flex items-center justify-center gap-2 text-sm"
              >
                <span className="material-symbols-outlined text-[18px]">play_lesson</span>
                Xem đơn của tôi
              </button>
              <button
                type="button"
                onClick={() => {
                  setSuccessEnrollInfo(null);
                }}
                className="flex-1 py-3.5 px-4 rounded-xl glass-panel border border-outline-variant/50 text-on-surface font-bold hover:bg-surface-variant transition-colors text-sm"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
