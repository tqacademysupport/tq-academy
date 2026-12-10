'use client';

import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import TopNavbar from '@/components/layout/TopNavbar';
import Footer from '@/components/layout/Footer';
import { FurniroPageBanner, FurniroFeaturesStrip } from '@/components/FurniroSections';
import OptimizedImage from '@/components/OptimizedImage';
import { useCourses, Course } from '@/hooks/useCourses';
import { useRole } from '@/context/RoleContext';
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

function AcademyCourseQuerySync({
  onCourseQuery,
}: {
  onCourseQuery: (courseId: string | null) => void;
}) {
  const searchParams = useSearchParams();
  const courseParam = searchParams.get('course');

  useEffect(() => {
    onCourseQuery(courseParam);
  }, [courseParam, onCourseQuery]);

  return null;
}

export default function AcademyPage() {
  const { courses, purchasedCourseIds, enrollments, isLoaded, coursesLoading, coursesError } = useCourses();
  const { user } = useRole();

  const [activeTab, setActiveTab] = useState<SchoolTab>('classes');
  const [courseFilter, setCourseFilter] = useState<'all' | 'combo' | 'single'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [queryCourseId, setQueryCourseId] = useState<string | null>(null);
  const handledQueryCourseRef = useRef<string | null>(null);
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [posts, setPosts] = useState<BlogPostItem[]>([]);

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

  useEffect(() => {
    if (!queryCourseId || activeCourses.length === 0) return;
    if (handledQueryCourseRef.current === queryCourseId) return;

    const matched =
      activeCourses.find((c) => c.id === queryCourseId) ||
      courses.find((c) => c.id === queryCourseId);
    if (!matched) return;

    handledQueryCourseRef.current = queryCourseId;
    setActiveTab('classes');
    setSelectedCourse(matched);
  }, [queryCourseId, activeCourses, courses]);

  const getEnrollHref = (courseId: string, enrolled: boolean) => {
    if (enrolled) return '/dashboard/my-courses';
    const target = `/dashboard/courses?courseId=${encodeURIComponent(courseId)}`;
    return user ? target : `/login?redirect=${target}`;
  };

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeCourses.filter((course) => {
      if (courseFilter !== 'all' && course.type !== courseFilter) return false;
      if (!q) return true;
      return (
        publicCourseTitle(course.title).toLowerCase().includes(q) ||
        course.instructor.toLowerCase().includes(q) ||
        (course.tag || '').toLowerCase().includes(q)
      );
    });
  }, [activeCourses, courseFilter, searchQuery]);

  const allSchedules = useMemo(() => {
    return activeCourses.flatMap((course) =>
      (course.schedules || []).map((sched) => ({
        ...sched,
        courseId: course.id,
        courseTitle: publicCourseTitle(course.title),
        instructor: course.instructor,
        isEnrolled: purchasedCourseIds.has(course.id),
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
      const count = c.curriculum?.length || c.lessons || 0;
      totalLessons += count;
      completedLessons += enr?.completedCurriculumIndexes?.length || 0;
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
        <AcademyCourseQuerySync onCourseQuery={setQueryCourseId} />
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
              {!isLoaded ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-80 rounded-[10px] bg-surface border border-black/[0.06] dark:border-white/10 animate-pulse" />
                  ))}
                </div>
              ) : filteredCourses.length === 0 ? (
                <div className="rounded-[10px] bg-white dark:bg-[#181614] border border-black/[0.08] dark:border-white/10 p-12 text-center space-y-2">
                  <span className="material-symbols-outlined text-4xl text-[#B0B0B0]">school</span>
                  <h3 className="text-sm font-semibold text-[#1B2124] dark:text-white">Chưa có khóa học phù hợp</h3>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredCourses.map((course) => {
                    const enrolled = purchasedCourseIds.has(course.id);
                    const enr = enrollments.find((e) => e.courseId === course.id);
                    const total = course.curriculum?.length || course.lessons || 0;
                    const done = enr?.completedCurriculumIndexes?.length || 0;
                    const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
                    const scheduleCount = course.schedules?.length || 0;

                    return (
                      <article
                        key={course.id}
                        className="group rounded-2xl bg-white dark:bg-[#131C2B] border border-slate-200/90 dark:border-white/10 overflow-hidden flex flex-col justify-between hover:border-[#102A4C]/35 hover:shadow-[0_14px_30px_-10px_rgba(15,41,66,0.12)] transition-all duration-200"
                      >
                        <div>
                          <div className="relative aspect-[16/10] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            {course.thumbnail ? (
                              <OptimizedImage
                                src={course.thumbnail}
                                alt={publicCourseTitle(course.title)}
                                fill
                                sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
                                className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-slate-100 text-[#102A4C]">
                                <span className="material-symbols-outlined text-4xl">school</span>
                              </div>
                            )}
                            {enrolled && (
                              <span
                                className="absolute top-3 right-3 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-[#19864C] text-white"
                                style={{ color: '#FFFFFF' }}
                              >
                                Đã nhập học
                              </span>
                            )}
                          </div>

                          <div className="p-5 space-y-2 min-w-0">
                            <p className="text-[11.5px] font-semibold text-[#19864C] flex items-center gap-1.5">
                              <span>{course.type === 'combo' ? 'Lộ trình Combo' : 'Lớp Live thực chiến'}</span>
                              <span className="text-slate-300">·</span>
                              <span className="text-slate-500 dark:text-slate-400 font-medium">{total || 12} buổi</span>
                              {scheduleCount > 0 && (
                                <>
                                  <span className="text-slate-300">·</span>
                                  <span className="text-slate-500 dark:text-slate-400 font-medium">{scheduleCount} ca Live</span>
                                </>
                              )}
                            </p>

                            <h3 className="text-[1.05rem] font-bold text-[#0F2942] dark:text-white line-clamp-2 leading-snug">
                              {publicCourseTitle(course.title)}
                            </h3>

                            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                              <span className="truncate">GV. {course.instructor}</span>
                              <span className="inline-flex items-center gap-0.5 shrink-0 text-slate-600 dark:text-slate-300 font-semibold">
                                <span className="material-symbols-outlined text-[14px] text-amber-500" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                                {Number(course.rating || 5).toFixed(1)}
                              </span>
                            </div>

                            {enrolled && (
                              <div className="space-y-1 pt-2">
                                <div className="flex justify-between text-[11px] text-slate-500">
                                  <span>Tiến độ</span>
                                  <span className="font-semibold text-[#19864C]">{pct}%</span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                                  <div className="h-full bg-[#19864C] rounded-full" style={{ width: `${pct}%` }} />
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-[15.5px] font-extrabold text-[#0F2942] dark:text-white tabular-nums">
                              {formatPrice(course.salePrice)}
                            </div>
                            {course.originalPrice > course.salePrice && (
                              <div className="text-[11px] text-slate-400 line-through tabular-nums">
                                {formatPrice(course.originalPrice)}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setSelectedCourse(course)}
                              className="h-8.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.05] text-[#102A4C] dark:text-slate-200 hover:border-[#102A4C] hover:bg-slate-100 transition-colors"
                            >
                              Đề cương
                            </button>
                            <Link
                              href={getEnrollHref(course.id, enrolled)}
                              className="inline-flex items-center h-8.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#102A4C] hover:bg-[#163863] text-white transition-colors no-underline"
                              style={{ color: '#FFFFFF' }}
                            >
                              {enrolled ? 'Vào lớp' : 'Ghi danh'}
                            </Link>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* TAB 2: SCHEDULE */}
          {activeTab === 'schedule' && (
            <div className="rounded-[10px] bg-white dark:bg-[#181614] border border-black/[0.08] dark:border-white/10 overflow-hidden">
              {allSchedules.length === 0 ? (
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
                      <Link
                        href={getEnrollHref(item.courseId, item.isEnrolled)}
                        style={{ color: '#FFFFFF' }}
                        className={`inline-flex items-center justify-center h-8 px-3.5 rounded-[6px] text-xs font-semibold transition-colors no-underline shrink-0 ${
                          item.isEnrolled
                            ? 'bg-[#1A8742] hover:bg-[#146B34] text-white'
                            : 'bg-[#102A4C] hover:bg-[#163863] text-white'
                        }`}
                      >
                        {item.isEnrolled ? 'Vào lớp' : 'Đăng ký'}
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: INSTRUCTORS */}
          {activeTab === 'instructors' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {instructors.length === 0 ? (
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
                          <span className="truncate">{publicCourseTitle(c.title)}</span>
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

      {/* Syllabus Modal */}
      {selectedCourse && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedCourse(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-[10px] bg-white dark:bg-[#181614] border border-black/10 dark:border-white/10 p-6 md:p-7 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="text-[11px] font-bold text-[#19864C] uppercase tracking-wider">
                  Giáo trình môn học
                </span>
                <h3 className="text-xl font-bold text-[#1B2124] dark:text-white mt-1">{publicCourseTitle(selectedCourse.title)}</h3>
                <p className="text-xs text-[#7A7A7A] mt-1">
                  {selectedCourse.instructor} · {selectedCourse.curriculum?.length || selectedCourse.lessons || 0} bài học
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCourse(null)}
                aria-label="Đóng giáo trình"
                className="w-8 h-8 rounded-[6px] hover:bg-black/[0.05] dark:hover:bg-white/10 flex items-center justify-center text-[#555555] dark:text-slate-300"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {selectedCourse.description && (
              <p className="text-sm text-[#555555] dark:text-slate-300 leading-relaxed">{selectedCourse.description}</p>
            )}

            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#898989]">Nội dung chương trình</h4>
              {selectedCourse.curriculum && selectedCourse.curriculum.length > 0 ? (
                <ol className="divide-y divide-black/[0.06] dark:divide-white/10 border-y border-black/[0.06] dark:border-white/10">
                  {selectedCourse.curriculum.map((lesson, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 py-2.5 text-sm text-[#1B2124] dark:text-slate-100"
                    >
                      <span
                        className="w-5 h-5 rounded-md bg-[#102A4C] text-white font-semibold text-[11px] flex items-center justify-center shrink-0 mt-0.5"
                        style={{ color: '#FFFFFF' }}
                      >
                        {idx + 1}
                      </span>
                      <span>{lesson}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-[#7A7A7A]">Giáo trình chi tiết đang được cập nhật.</p>
              )}
            </div>

            <div className="pt-2 flex items-center justify-between gap-3">
              <div className="text-base font-bold text-[#1B2124] dark:text-white tabular-nums">{formatPrice(selectedCourse.salePrice)}</div>
              <Link
                href={getEnrollHref(selectedCourse.id, purchasedCourseIds.has(selectedCourse.id))}
                className="inline-flex items-center h-9 px-5 rounded-lg bg-[#102A4C] hover:bg-[#163863] text-white font-semibold text-xs transition-colors no-underline"
                style={{ color: '#FFFFFF' }}
              >
                {purchasedCourseIds.has(selectedCourse.id) ? 'Vào học ngay' : 'Đi tới đăng ký'}
              </Link>
            </div>
          </div>
        </div>
      )}

      <FurniroFeaturesStrip />
      <Footer />
    </div>
  );
}
