'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import TopNavbar from '@/components/layout/TopNavbar';
import Footer from '@/components/layout/Footer';
import { FurniroPageBanner, FurniroFeaturesStrip } from '@/components/FurniroSections';
import CourseCard from '@/components/store/CourseCard';
import { useCourses, Course } from '@/hooks/useCourses';
import { useRole } from '@/context/RoleContext';
import { canSelfEnroll, CONTACT_TO_ENROLL_LABEL, isPaidCourse, ROUTES } from '@/lib/constants';
import { publicCourseTitle } from '@/lib/publicCourseTitle';
import { isLearningNotice } from '@/lib/legacyPayments';
import { fetchCachedJson, fetchNotifications } from '@/lib/clientCache';

type SchoolTab = 'classes' | 'schedule' | 'instructors' | 'notices';

interface NoticeItem {
  id: string;
  title: string;
  content: string;
  type?: string;
  createdAt: string;
}

interface BlogPostItem {
  id: string;
  title: string;
  category: string;
  thumbnail?: string;
  views?: number;
  createdAt: string;
}

// Liên kết cũ /academy?course=ID chuyển sang trang chi tiết; ?q= đến từ ô tìm ở header.
function AcademyQuerySync({ onSearch }: { onSearch: (q: string) => void }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const courseId = searchParams.get('course');
  const q = searchParams.get('q');

  useEffect(() => {
    if (courseId) router.replace(`/academy/${encodeURIComponent(courseId)}`);
  }, [courseId, router]);

  useEffect(() => {
    onSearch(q ?? '');
  }, [q, onSearch]);

  return null;
}

export default function AcademyPage() {
  const router = useRouter();
  const {
    courses,
    purchasedCourseIds,
    enrollments,
    isLoaded,
    coursesLoading,
    coursesError,
    refreshCourses,
  } = useCourses({ status: 'active' });
  const { user } = useRole();
  const showEnrollmentLink = !user || canSelfEnroll(user.role);

  const [activeTab, setActiveTab] = useState<SchoolTab>('classes');
  const [courseFilter, setCourseFilter] = useState<'all' | 'combo' | 'single'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [priceFilter, setPriceFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [sortBy, setSortBy] = useState<'default' | 'price-asc' | 'price-desc' | 'title'>('default');
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [posts, setPosts] = useState<BlogPostItem[]>([]);

  const isCatalogLoading = coursesLoading || !isLoaded;

  const handleSearchQuery = useCallback((q: string) => {
    setSearchQuery(q);
    if (q) setActiveTab('classes');
  }, []);
  const handleOpenCourse = useCallback(
    (course: Course) => router.push(`/academy/${encodeURIComponent(course.id)}`),
    [router]
  );

  useEffect(() => {
    const loadCampusFeeds = async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('tq_token') : null;
        const [notifsData, postsData] = await Promise.all([
          fetchNotifications({ token }),
          fetchCachedJson<BlogPostItem[]>('/api/posts', { ttlMs: 30_000 }),
        ]);
        if (Array.isArray(notifsData)) {
          setNotices(notifsData.filter(isLearningNotice).slice(0, 6));
        }
        if (Array.isArray(postsData)) {
          setPosts(postsData.slice(0, 6));
        }
      } catch {
        // Ignore if offline
      }
    };
    loadCampusFeeds();
  }, []);

  const activeCourses = useMemo(
    () => courses.filter((c) => c.status === 'active'),
    [courses]
  );

  const getEnrollHref = (courseId: string, enrolled: boolean, paid: boolean) => {
    if (enrolled) return '/dashboard/my-courses';
    if (paid) return ROUTES.contact;
    const target = `/dashboard/courses?courseId=${encodeURIComponent(courseId)}`;
    return user ? target : `/login?redirect=${encodeURIComponent(target)}`;
  };

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = activeCourses.filter((course) => {
      if (courseFilter !== 'all' && course.type !== courseFilter) return false;
      if (priceFilter !== 'all' && isPaidCourse(course) !== (priceFilter === 'paid')) return false;
      if (!q) return true;
      return (
        publicCourseTitle(course.title).toLowerCase().includes(q) ||
        course.instructor.toLowerCase().includes(q) ||
        (course.tag || '').toLowerCase().includes(q)
      );
    });
    if (sortBy === 'default') return matched;
    return [...matched].sort((a, b) =>
      sortBy === 'title'
        ? publicCourseTitle(a.title).localeCompare(publicCourseTitle(b.title), 'vi')
        : (sortBy === 'price-asc' ? 1 : -1) * (a.salePrice - b.salePrice)
    );
  }, [activeCourses, courseFilter, priceFilter, sortBy, searchQuery]);

  const allSchedules = useMemo(() => {
    return activeCourses.flatMap((course) =>
      (course.schedules || []).map((sched) => ({
        ...sched,
        courseId: course.id,
        courseTitle: publicCourseTitle(course.title),
        instructor: course.instructor,
        isEnrolled: purchasedCourseIds.has(course.id),
        isPaid: isPaidCourse(course),
      }))
    );
  }, [activeCourses, purchasedCourseIds]);

  const instructors = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        courses: Course[];
        totalLessons: number;
        avgRating: number;
      }
    >();

    for (const c of activeCourses) {
      const key = (c.instructor || 'Giảng viên TQ').trim();
      const current = map.get(key) || {
        name: key,
        courses: [],
        totalLessons: 0,
        avgRating: 0,
      };
      current.courses.push(c);
      current.totalLessons += c.curriculum?.length || c.lessons || 0;
      map.set(key, current);
    }

    return Array.from(map.values()).map((inst) => ({
      ...inst,
      avgRating:
        inst.courses.reduce((sum, c) => sum + (Number(c.rating) || 5), 0) /
        Math.max(1, inst.courses.length),
    }));
  }, [activeCourses]);

  const studentSummary = useMemo(() => {
    const enrolledCourses = activeCourses.filter((c) => purchasedCourseIds.has(c.id));
    let totalLessons = 0;
    let completedLessons = 0;

    for (const c of enrolledCourses) {
      const enr = enrollments.find((e) => e.courseId === c.id);
      totalLessons += enr?.totalProgressSessions ?? 0;
      completedLessons += enr?.verifiedSessionsCount ?? 0;
    }

    const progressPercent =
      totalLessons > 0 ? Math.min(100, Math.round((completedLessons / totalLessons) * 100)) : 0;

    return {
      enrolledCount: enrolledCourses.length,
      completedLessons,
      totalLessons,
      progressPercent,
    };
  }, [activeCourses, purchasedCourseIds, enrollments]);

  const totalCurriculumLessons = useMemo(
    () => activeCourses.reduce((acc, c) => acc + (c.curriculum?.length || c.lessons || 0), 0),
    [activeCourses]
  );

  const formatPrice = (price: number) =>
    new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(price || 0);

  return (
    <div className="furniro-public min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B111B]">
      <Suspense fallback={null}>
        <AcademyQuerySync onSearch={handleSearchQuery} />
      </Suspense>
      <TopNavbar />

      <FurniroPageBanner
        title="Khóa Học & Lịch Học"
        bannerKey="academyBannerTitle"
        crumbs={[
          { label: 'Trang chủ', href: '/' },
          { label: 'Khóa học' },
        ]}
      />

      <main className="flex-1 py-8 lg:py-10 furniro-container space-y-6">
        {/* Unified Architectural Filter & Search Bar */}
        <div className="rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#131C2B] p-2.5 sm:px-3.5 sm:py-3 shadow-[0_2px_12px_rgba(15,41,66,0.03)] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto pb-1 xl:pb-0">
            {[
              { id: 'classes' as SchoolTab, label: 'Khóa học', count: activeCourses.length },
              { id: 'schedule' as SchoolTab, label: 'Lịch học trực tuyến', count: allSchedules.length },
              { id: 'instructors' as SchoolTab, label: 'Giảng viên', count: instructors.length },
              { id: 'notices' as SchoolTab, label: 'Bảng tin học vụ', count: notices.length + posts.length },
            ].map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-pressed={active}
                  style={active ? { color: '#FFFFFF' } : undefined}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-all whitespace-nowrap ${
                    active
                      ? 'bg-[#102A4C] text-white font-semibold shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-[#102A4C] dark:hover:text-white font-medium'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.count > 0 && (
                    <span className={`text-[11px] ${active ? 'text-white/80' : 'text-slate-400'}`}>
                      ({tab.count})
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            {activeTab === 'classes' && (
              <>
                <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0D1522] p-0.5 h-9">
                  {[
                    { id: 'all' as const, label: 'Tất cả' },
                    { id: 'combo' as const, label: 'Lộ trình' },
                    { id: 'single' as const, label: 'Môn lẻ' },
                  ].map((f) => {
                    const active = courseFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setCourseFilter(f.id)}
                        aria-pressed={active}
                        style={active ? { color: '#FFFFFF' } : undefined}
                        className={`h-full px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#19864C] text-white font-semibold'
                            : 'text-slate-600 dark:text-slate-300 hover:text-[#102A4C] dark:hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>

                <select
                  value={priceFilter}
                  onChange={(e) => setPriceFilter(e.target.value as typeof priceFilter)}
                  aria-label="Lọc theo học phí"
                  className="h-9 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0D1522] pl-2 pr-8 text-xs"
                >
                  <option value="all">Mọi học phí</option>
                  <option value="free">Miễn phí</option>
                  <option value="paid">Có phí</option>
                </select>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  aria-label="Sắp xếp"
                  className="h-9 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0D1522] pl-2 pr-8 text-xs"
                >
                  <option value="default">Mặc định</option>
                  <option value="price-asc">Giá tăng dần</option>
                  <option value="price-desc">Giá giảm dần</option>
                  <option value="title">Tên A–Z</option>
                </select>

                <div className="relative flex-1 sm:flex-none sm:w-52">
                  <span className="material-symbols-outlined text-[16px] text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                    search
                  </span>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm khóa học..."
                    aria-label="Tìm khóa học hoặc giảng viên"
                    className="h-9 w-full pl-8 pr-3 rounded-lg bg-slate-50 dark:bg-[#0D1522] border border-slate-200 dark:border-white/15 text-xs text-[#0F2942] dark:text-slate-100 placeholder:text-slate-400 focus:border-[#102A4C] focus:bg-white focus:outline-none"
                  />
                </div>
              </>
            )}

            {user && studentSummary.enrolledCount > 0 && (
              <Link
                href="/dashboard/my-courses"
                className="h-9 px-3 rounded-lg border border-[#19864C]/50 text-[#19864C] hover:bg-[#19864C] hover:text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors no-underline whitespace-nowrap"
              >
                Lớp của tôi ({studentSummary.enrolledCount})
              </Link>
            )}
          </div>
        </div>

        <section className="space-y-6">
          {/* TAB 1: CLASSES */}
          {activeTab === 'classes' && (
            <>
              {isCatalogLoading ? (
                <div
                  className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
                  aria-busy="true"
                  aria-label="Đang tải danh sách khóa học"
                >
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="rounded-2xl bg-white dark:bg-[#131C2B] border border-slate-200/90 dark:border-white/10 overflow-hidden animate-pulse"
                    >
                      <div className="aspect-[16/10] bg-slate-200/80 dark:bg-white/10" />
                      <div className="p-5 space-y-3">
                        <div className="h-3.5 w-40 rounded bg-slate-200/80 dark:bg-white/10" />
                        <div className="h-5 w-4/5 rounded bg-slate-200/80 dark:bg-white/10" />
                        <div className="h-3.5 w-1/2 rounded bg-slate-200/80 dark:bg-white/10" />
                      </div>
                      <div className="px-5 py-3.5 border-t border-slate-100 dark:border-white/10 flex items-center justify-between">
                        <div className="h-5 w-24 rounded bg-slate-200/80 dark:bg-white/10" />
                        <div className="flex gap-2">
                          <div className="h-8 w-20 rounded-lg bg-slate-200/80 dark:bg-white/10" />
                          <div className="h-8 w-20 rounded-lg bg-slate-200/80 dark:bg-white/10" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : coursesError && activeCourses.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#131C2B] border border-slate-200/90 dark:border-white/10 p-10 text-center space-y-3">
                  <span className="material-symbols-outlined text-4xl text-rose-500">cloud_off</span>
                  <h3 className="text-base font-bold text-[#0F2942] dark:text-white">
                    Không thể tải danh sách khóa học
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Kết nối tới máy chủ tạm thời bị gián đoạn. Vui lòng thử tải lại.
                  </p>
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => refreshCourses(true)}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#102A4C] hover:bg-[#163863] text-white text-xs font-semibold transition-colors"
                      style={{ color: '#FFFFFF' }}
                    >
                      <span className="material-symbols-outlined text-[16px]">refresh</span>
                      Thử lại
                    </button>
                  </div>
                </div>
              ) : filteredCourses.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#131C2B] border border-slate-200/90 dark:border-white/10 p-12 text-center space-y-2.5">
                  <span className="material-symbols-outlined text-4xl text-[#B0B0B0]">school</span>
                  <h3 className="text-sm font-semibold text-[#1B2124] dark:text-white">
                    Chưa có khóa học phù hợp
                  </h3>
                  {(searchQuery.trim() || courseFilter !== 'all' || priceFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setCourseFilter('all');
                        setPriceFilter('all');
                      }}
                      className="mt-1 inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold text-[#102A4C] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10"
                    >
                      Xóa bộ lọc tìm kiếm
                    </button>
                  )}
                </div>
              ) : (
                <div className="tqs tqs-grid">
                  {filteredCourses.map((course) => (
                    <CourseCard key={course.id} course={course} enrolled={purchasedCourseIds.has(course.id)} />
                  ))}
                </div>
              )}
            </>
          )}

          {/* TAB 2: SCHEDULE */}
          {activeTab === 'schedule' && (
            <div className="rounded-2xl bg-white dark:bg-[#131C2B] border border-slate-200/90 dark:border-white/10 overflow-hidden">
              {isCatalogLoading ? (
                <div
                  className="divide-y divide-slate-100 dark:divide-white/10 animate-pulse"
                  aria-busy="true"
                  aria-label="Đang tải lịch học trực tuyến"
                >
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-2 flex-1">
                        <div className="h-3.5 w-48 rounded bg-slate-200/80 dark:bg-white/10" />
                        <div className="h-4.5 w-72 max-w-full rounded bg-slate-200/80 dark:bg-white/10" />
                        <div className="h-3 w-36 rounded bg-slate-200/80 dark:bg-white/10" />
                      </div>
                      <div className="h-8 w-24 rounded-lg bg-slate-200/80 dark:bg-white/10 shrink-0" />
                    </div>
                  ))}
                </div>
              ) : coursesError && activeCourses.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <span className="material-symbols-outlined text-4xl text-rose-500">cloud_off</span>
                  <h3 className="text-base font-bold text-[#0F2942] dark:text-white">
                    Không thể tải lịch học trực tuyến
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    Vui lòng kiểm tra kết nối và thử tải lại.
                  </p>
                  <button
                    type="button"
                    onClick={() => refreshCourses(true)}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#102A4C] hover:bg-[#163863] text-white text-xs font-semibold transition-colors"
                    style={{ color: '#FFFFFF' }}
                  >
                    <span className="material-symbols-outlined text-[16px]">refresh</span>
                    Thử lại
                  </button>
                </div>
              ) : allSchedules.length === 0 ? (
                <div className="p-12 text-center space-y-2">
                  <span className="material-symbols-outlined text-4xl text-[#B0B0B0]">event_busy</span>
                  <h3 className="text-sm font-semibold text-[#1B2124] dark:text-white">Chưa có lịch học trực tuyến</h3>
                </div>
              ) : (
                <div className="divide-y divide-black/[0.06] dark:divide-white/10">
                  {allSchedules.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-3 hover:bg-black/[0.015] dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-[#19864C]">{item.name}</span>
                          {item.days && <span className="text-[#7A7A7A]">{item.days}</span>}
                          <span className="font-medium text-[#1B2124] dark:text-white">{item.time}</span>
                        </div>
                        <h4 className="text-[15px] font-semibold text-[#1B2124] dark:text-white">{item.courseTitle}</h4>
                        <p className="text-xs text-[#7A7A7A]">{item.instructor}</p>
                      </div>
                      {(item.isEnrolled || showEnrollmentLink) && <Link
                        href={getEnrollHref(item.courseId, item.isEnrolled, item.isPaid)}
                        style={{ color: '#FFFFFF' }}
                        className={`inline-flex items-center justify-center h-8 px-3.5 rounded-[6px] text-xs font-semibold transition-colors no-underline shrink-0 ${
                          item.isEnrolled
                            ? 'bg-[#1A8742] hover:bg-[#146B34] text-white'
                            : 'bg-[#102A4C] hover:bg-[#163863] text-white'
                        }`}
                      >
                        {item.isEnrolled ? 'Vào lớp' : item.isPaid ? CONTACT_TO_ENROLL_LABEL : 'Đăng ký'}
                      </Link>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: INSTRUCTORS */}
          {activeTab === 'instructors' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {isCatalogLoading ? (
                <>
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="rounded-2xl bg-white dark:bg-[#131C2B] border border-slate-200/90 dark:border-white/10 p-5 space-y-4 animate-pulse"
                      aria-busy="true"
                      aria-label="Đang tải danh sách giảng viên"
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="w-11 h-11 rounded-lg bg-slate-200/80 dark:bg-white/10 shrink-0" />
                        <div className="space-y-2 flex-1">
                          <div className="h-4 w-32 rounded bg-slate-200/80 dark:bg-white/10" />
                          <div className="h-3 w-24 rounded bg-slate-200/80 dark:bg-white/10" />
                        </div>
                      </div>
                      <div className="space-y-2 pt-1">
                        <div className="h-3.5 w-full rounded bg-slate-200/80 dark:bg-white/10" />
                        <div className="h-3.5 w-3/4 rounded bg-slate-200/80 dark:bg-white/10" />
                      </div>
                    </div>
                  ))}
                </>
              ) : coursesError && activeCourses.length === 0 ? (
                <div className="col-span-full rounded-2xl bg-white dark:bg-[#131C2B] border border-slate-200/90 dark:border-white/10 p-10 text-center space-y-3">
                  <span className="material-symbols-outlined text-4xl text-rose-500">cloud_off</span>
                  <h3 className="text-base font-bold text-[#0F2942] dark:text-white">
                    Không thể tải thông tin giảng viên
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    Vui lòng kiểm tra kết nối và thử tải lại.
                  </p>
                  <button
                    type="button"
                    onClick={() => refreshCourses(true)}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#102A4C] hover:bg-[#163863] text-white text-xs font-semibold transition-colors"
                    style={{ color: '#FFFFFF' }}
                  >
                    <span className="material-symbols-outlined text-[16px]">refresh</span>
                    Thử lại
                  </button>
                </div>
              ) : instructors.length === 0 ? (
                <div className="col-span-full rounded-[10px] bg-white dark:bg-[#181614] border border-black/[0.08] dark:border-white/10 p-12 text-center">
                  <p className="text-sm text-[#7A7A7A]">Chưa có thông tin giảng viên.</p>
                </div>
              ) : (
                instructors.map((inst) => (
                  <div
                    key={inst.name}
                    className="rounded-[10px] bg-white dark:bg-[#181614] border border-black/[0.08] dark:border-white/10 p-5 space-y-4"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-[8px] bg-[#102A4C] font-bold text-base flex items-center justify-center shrink-0 text-white" style={{ color: '#FFFFFF' }}>
                        {inst.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-[15px] font-semibold text-[#1B2124] dark:text-white truncate">{inst.name}</h3>
                        <p className="text-xs text-[#7A7A7A]">
                          {inst.courses.length} khóa · {inst.totalLessons} bài giảng
                        </p>
                      </div>
                    </div>
                    <ul className="space-y-1.5 ps-0 list-none mb-0">
                      {inst.courses.slice(0, 3).map((c) => (
                        <li
                          key={c.id}
                          className="text-xs text-[#555555] dark:text-slate-300 flex items-center gap-2 py-1 border-t border-black/[0.05] dark:border-white/5 truncate"
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenCourse(c)}
                            className="truncate text-left hover:text-[#19864C] transition-colors"
                          >
                            {publicCourseTitle(c.title)}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 4: NOTICES & ARTICLES */}
          {activeTab === 'notices' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="rounded-[10px] bg-white dark:bg-[#181614] border border-black/[0.08] dark:border-white/10 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#1B2124] dark:text-white">Thông báo học vụ</h3>
                  <Link href="/dashboard/notifications" className="text-xs font-semibold text-[#19864C] hover:underline no-underline">
                    Xem tất cả
                  </Link>
                </div>
                {notices.length === 0 ? (
                  <p className="text-xs text-[#7A7A7A]">Chưa có thông báo mới.</p>
                ) : (
                  <div className="divide-y divide-black/[0.06] dark:divide-white/10">
                    {notices.map((n) => (
                      <div key={n.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-sm font-semibold text-[#1B2124] dark:text-white">{n.title}</h4>
                          <span className="text-[11px] text-[#9F9F9F] shrink-0">
                            {new Date(n.createdAt).toLocaleDateString('vi-VN')}
                          </span>
                        </div>
                        <p className="text-xs text-[#7A7A7A] line-clamp-2">{n.content}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-[10px] bg-white dark:bg-[#181614] border border-black/[0.08] dark:border-white/10 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#1B2124] dark:text-white">Bài viết học thuật</h3>
                  <Link href="/dashboard/blog" className="text-xs font-semibold text-[#19864C] hover:underline no-underline">
                    Mở thư viện
                  </Link>
                </div>
                {posts.length === 0 ? (
                  <p className="text-xs text-[#7A7A7A]">Chưa có bài viết mới.</p>
                ) : (
                  <div className="divide-y divide-black/[0.06] dark:divide-white/10">
                    {posts.map((p) => (
                      <Link
                        key={p.id}
                        href={`/dashboard/blog/${p.id}`}
                        className="block py-3 first:pt-0 last:pb-0 hover:text-[#19864C] transition-colors no-underline"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-[#19864C]">{p.category}</span>
                          <span className="text-[#9F9F9F]">
                            {new Date(p.createdAt).toLocaleDateString('vi-VN')}
                          </span>
                        </div>
                        <h4 className="text-sm font-semibold text-[#1B2124] dark:text-white mt-1 line-clamp-2">{p.title}</h4>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </main>

      <FurniroFeaturesStrip />
      <Footer />
    </div>
  );
}
