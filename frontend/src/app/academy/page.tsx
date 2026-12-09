'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import TopNavbar from '@/components/layout/TopNavbar';
import Footer from '@/components/layout/Footer';
import { useCourses, Course } from '@/hooks/useCourses';
import { useRole } from '@/context/RoleContext';
import { isLearningNotice } from '@/lib/legacyPayments';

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

export default function AcademyPage() {
  const { courses, purchasedCourseIds, enrollments, isLoaded } = useCourses();
  const { user } = useRole();

  const [activeTab, setActiveTab] = useState<SchoolTab>('classes');
  const [courseFilter, setCourseFilter] = useState<'all' | 'combo' | 'single'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [posts, setPosts] = useState<BlogPostItem[]>([]);

  useEffect(() => {
    const loadCampusFeeds = async () => {
      try {
        const [notifRes, postsRes] = await Promise.all([
          fetch('/api/notifications', { cache: 'no-store' }),
          fetch('/api/posts', { cache: 'no-store' }),
        ]);
        if (notifRes.ok) {
          const data = await notifRes.json();
          if (Array.isArray(data)) setNotices(data.filter(isLearningNotice).slice(0, 6));
        }
        if (postsRes.ok) {
          const data = await postsRes.json();
          if (Array.isArray(data)) setPosts(data.slice(0, 6));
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

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeCourses.filter((course) => {
      if (courseFilter !== 'all' && course.type !== courseFilter) return false;
      if (!q) return true;
      return (
        course.title.toLowerCase().includes(q) ||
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
        courseTitle: course.title,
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
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col">
      <TopNavbar />

      <main className="flex-1 pt-24 pb-16 px-5 md:px-8 max-w-[1240px] w-full mx-auto space-y-8">
        {/* Oxford Navy Campus Banner */}
        <section className="rounded-2xl bg-[#18392A] text-white border border-green-950 p-6 md:p-9">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
            <div className="max-w-2xl space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-300 text-xs font-semibold">
                <span className="material-symbols-outlined text-[15px]">school</span>
                Chương trình đào tạo TQ Academy
              </div>
              <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight leading-tight">
                Khóa học và lịch học
              </h1>
              <p className="text-slate-300 text-sm md:text-base leading-relaxed">
                Tìm hiểu nội dung từng khóa, chọn lịch học phù hợp và theo dõi thông báo mới nhất từ trung tâm.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <Link
                  href="/dashboard/my-courses"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">local_library</span>
                  Xem lớp học của tôi
                </Link>
                <Link
                  href="/dashboard/courses"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-sm font-semibold transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">how_to_reg</span>
                  Đăng ký khóa học
                </Link>
              </div>
            </div>

            {/* Right Student / Summary Card */}
            <div className="w-full lg:w-[340px] rounded-xl bg-slate-900/90 border border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {user ? 'Tiến độ của bạn' : 'Thông tin đào tạo'}
                </span>
                <span className="material-symbols-outlined text-blue-400 text-[20px]">badge</span>
              </div>

              {user ? (
                <>
                  <div>
                    <div className="text-base font-bold text-white truncate">{user.name || user.email}</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Đang theo học {studentSummary.enrolledCount} lớp
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-medium">
                      <span className="text-slate-400">Hoàn thành giáo trình</span>
                      <span className="text-blue-400 font-bold">{studentSummary.progressPercent}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-500 transition-all"
                        style={{ width: `${studentSummary.progressPercent}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {studentSummary.completedLessons}/{studentSummary.totalLessons} bài học
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Đăng nhập để xem lớp đã đăng ký, lưu tiến độ và tham gia buổi học trực tuyến.
                  </p>
                  <Link
                    href="/login"
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]">login</span>
                    Đăng nhập tài khoản
                  </Link>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-800 text-center">
                <div>
                  <div className="text-lg font-extrabold text-white">{activeCourses.length}</div>
                  <div className="text-[11px] text-slate-400">Lớp học</div>
                </div>
                <div>
                  <div className="text-lg font-extrabold text-white">{allSchedules.length}</div>
                  <div className="text-[11px] text-slate-400">Ca học</div>
                </div>
                <div>
                  <div className="text-lg font-extrabold text-white">{totalCurriculumLessons}</div>
                  <div className="text-[11px] text-slate-400">Bài giảng</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Campus Navigation Tabs */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'classes' as SchoolTab, label: 'Khóa học & Lộ trình', icon: 'menu_book', count: activeCourses.length },
                { id: 'schedule' as SchoolTab, label: 'Lịch học trực tuyến', icon: 'calendar_month', count: allSchedules.length },
                { id: 'instructors' as SchoolTab, label: 'Giảng viên', icon: 'groups', count: instructors.length },
                { id: 'notices' as SchoolTab, label: 'Bảng tin học vụ', icon: 'campaign', count: notices.length + posts.length },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                    activeTab === tab.id
                      ? 'bg-slate-900 text-white dark:bg-blue-600 shadow-sm'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">{tab.icon}</span>
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 text-[11px] rounded font-bold ${
                      activeTab === tab.id
                        ? 'bg-white/15 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            {activeTab === 'classes' && (
              <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                <div className="relative flex-1 md:w-64">
                  <span className="material-symbols-outlined text-[18px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2">
                    search
                  </span>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm môn học, giảng viên..."
                    className="w-full pl-9 pr-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div className="flex rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-1">
                  {[
                    { id: 'all' as const, label: 'Tất cả' },
                    { id: 'combo' as const, label: 'Lộ trình' },
                    { id: 'single' as const, label: 'Môn lẻ' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setCourseFilter(f.id)}
                      className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                        courseFilter === f.id
                          ? 'bg-slate-900 dark:bg-blue-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* TAB 1: CLASSES */}
          {activeTab === 'classes' && (
            <>
              {!isLoaded ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
                  ))}
                </div>
              ) : filteredCourses.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 text-center space-y-2">
                  <span className="material-symbols-outlined text-4xl text-slate-400">school</span>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Chưa có lớp học phù hợp</h3>
                  <p className="text-sm text-slate-500">Thử đổi từ khóa tìm kiếm hoặc bộ lọc bên trên.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredCourses.map((course) => {
                    const enrolled = purchasedCourseIds.has(course.id);
                    const enr = enrollments.find((e) => e.courseId === course.id);
                    const total = course.curriculum?.length || course.lessons || 0;
                    const done = enr?.completedCurriculumIndexes?.length || 0;
                    const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;

                    return (
                      <div
                        key={course.id}
                        className="group rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between hover:border-blue-500/50 hover:shadow-lg transition-all"
                      >
                        <div>
                          <div className="relative aspect-[16/9] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            {course.thumbnail ? (
                              <img
                                src={course.thumbnail}
                                alt={course.title}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-slate-900 text-blue-400">
                                <span className="material-symbols-outlined text-5xl">school</span>
                              </div>
                            )}
                            <div className="absolute top-3 left-3 flex gap-1.5">
                              <span className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-slate-900/85 text-white backdrop-blur-sm">
                                {course.type === 'combo' ? 'Lộ trình Combo' : 'Môn học'}
                              </span>
                            </div>
                            {enrolled && (
                              <span className="absolute top-3 right-3 px-2.5 py-1 rounded-md text-[11px] font-bold bg-emerald-600 text-white">
                                Đã nhập học
                              </span>
                            )}
                          </div>

                          <div className="p-5 space-y-3">
                            <h3 className="text-base font-extrabold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                              {course.title}
                            </h3>
                            <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                              <span className="inline-flex items-center gap-1 font-medium">
                                <span className="material-symbols-outlined text-[15px] text-blue-600 dark:text-blue-400">person</span>
                                {course.instructor}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <span className="material-symbols-outlined text-[15px] text-amber-500">star</span>
                                {Number(course.rating || 5).toFixed(1)}
                              </span>
                            </div>
                            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800">
                                <span className="material-symbols-outlined text-[14px]">play_lesson</span>
                                {total} bài học
                              </span>
                              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800">
                                <span className="material-symbols-outlined text-[14px]">videocam</span>
                                {course.schedules?.length || 0} ca học
                              </span>
                            </div>

                            {enrolled && (
                              <div className="space-y-1 pt-1">
                                <div className="flex justify-between text-[11px] text-slate-500">
                                  <span>Tiến độ lớp</span>
                                  <span className="font-bold text-emerald-600 dark:text-emerald-400">{pct}%</span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                  <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${pct}%` }} />
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="px-5 py-4 bg-slate-50/70 dark:bg-slate-900/80 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
                          <div>
                            <div className="text-base font-extrabold text-slate-900 dark:text-white">
                              {formatPrice(course.salePrice)}
                            </div>
                            {course.originalPrice > course.salePrice && (
                              <div className="text-[11px] text-slate-400 line-through">
                                {formatPrice(course.originalPrice)}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => setSelectedCourse(course)}
                              className="px-3 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            >
                              Giáo trình
                            </button>
                            <Link
                              href={enrolled ? '/dashboard/my-courses' : '/dashboard/courses'}
                              className="px-3.5 py-2 rounded-lg text-xs font-bold bg-slate-900 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors"
                            >
                              {enrolled ? 'Vào lớp' : 'Đăng ký'}
                            </Link>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* TAB 2: SCHEDULE */}
          {activeTab === 'schedule' && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
              {allSchedules.length === 0 ? (
                <div className="p-12 text-center space-y-2">
                  <span className="material-symbols-outlined text-4xl text-slate-400">event_busy</span>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Chưa có lịch học trực tuyến</h3>
                  <p className="text-sm text-slate-500">Lịch mới sẽ hiển thị tại đây sau khi được giảng viên cập nhật.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {allSchedules.map((item) => (
                    <div
                      key={item.id}
                      className="p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300">
                            {item.name}
                          </span>
                          {item.days && <span className="text-xs text-slate-500">{item.days}</span>}
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">{item.time}</span>
                        </div>
                        <h4 className="text-base font-bold text-slate-900 dark:text-white">{item.courseTitle}</h4>
                        <p className="text-xs text-slate-500">Giảng viên: {item.instructor}</p>
                      </div>
                      <Link
                        href={item.isEnrolled ? '/dashboard/my-courses' : '/dashboard/courses'}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
                          item.isEnrolled
                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                            : 'bg-slate-900 hover:bg-blue-700 dark:bg-blue-600 text-white'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[16px]">
                          {item.isEnrolled ? 'videocam' : 'how_to_reg'}
                        </span>
                        {item.isEnrolled ? 'Chọn ca / Vào lớp' : 'Đăng ký khóa học'}
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: INSTRUCTORS */}
          {activeTab === 'instructors' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {instructors.length === 0 ? (
                <div className="col-span-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 text-center">
                  <p className="text-sm text-slate-500">Chưa có thông tin giảng viên.</p>
                </div>
              ) : (
                instructors.map((inst) => (
                  <div
                    key={inst.name}
                    className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-sm"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-slate-900 dark:bg-blue-600 text-white font-extrabold text-lg flex items-center justify-center shrink-0">
                        {inst.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <h3 className="text-base font-extrabold text-slate-900 dark:text-white">{inst.name}</h3>
                        <p className="text-xs text-slate-500">
                          Phụ trách {inst.courses.length} lớp · {inst.totalLessons} bài giảng
                        </p>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      {inst.courses.slice(0, 3).map((c) => (
                        <div
                          key={c.id}
                          className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2 bg-slate-50 dark:bg-slate-800/60 rounded-lg px-3 py-2"
                        >
                          <span className="material-symbols-outlined text-[14px] text-blue-600 dark:text-blue-400">book</span>
                          <span className="truncate">{c.title}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 4: NOTICES & ARTICLES */}
          {activeTab === 'notices' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <span className="material-symbols-outlined text-blue-600 dark:text-blue-400">campaign</span>
                    Thông báo học vụ
                  </h3>
                  <Link href="/dashboard/notifications" className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline">
                    Xem tất cả
                  </Link>
                </div>
                {notices.length === 0 ? (
                  <p className="text-sm text-slate-500">Chưa có thông báo mới.</p>
                ) : (
                  <div className="space-y-3">
                    {notices.map((n) => (
                      <div key={n.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white">{n.title}</h4>
                          <span className="text-[11px] text-slate-500 shrink-0">
                            {new Date(n.createdAt).toLocaleDateString('vi-VN')}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{n.content}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <span className="material-symbols-outlined text-indigo-600 dark:text-indigo-400">article</span>
                    Bài viết học thuật
                  </h3>
                  <Link href="/dashboard/blog" className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline">
                    Mở thư viện
                  </Link>
                </div>
                {posts.length === 0 ? (
                  <p className="text-sm text-slate-500">Chưa có bài viết mới.</p>
                ) : (
                  <div className="space-y-3">
                    {posts.map((p) => (
                      <Link
                        key={p.id}
                        href={`/dashboard/blog/${p.id}`}
                        className="block p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 hover:border-blue-500/50 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-blue-700 dark:text-blue-400">{p.category}</span>
                          <span className="text-[11px] text-slate-500">
                            {new Date(p.createdAt).toLocaleDateString('vi-VN')}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-1 line-clamp-2">{p.title}</h4>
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
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedCourse(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 md:p-8 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="text-xs font-bold text-blue-700 dark:text-blue-400 uppercase tracking-wider">
                  Giáo trình môn học
                </span>
                <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{selectedCourse.title}</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Giảng viên: {selectedCourse.instructor} · {selectedCourse.curriculum?.length || selectedCourse.lessons || 0} bài học
                </p>
              </div>
              <button
                onClick={() => setSelectedCourse(null)}
                className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {selectedCourse.description && (
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{selectedCourse.description}</p>
            )}

            <div className="space-y-2">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">Nội dung chương trình</h4>
              {selectedCourse.curriculum && selectedCourse.curriculum.length > 0 ? (
                <ol className="space-y-2">
                  {selectedCourse.curriculum.map((lesson, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 text-sm text-slate-800 dark:text-slate-200"
                    >
                      <span className="w-6 h-6 rounded-md bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-bold text-xs flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span>{lesson}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-slate-500">Giáo trình chi tiết đang được cập nhật.</p>
              )}
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="text-lg font-extrabold text-slate-900 dark:text-white">{formatPrice(selectedCourse.salePrice)}</div>
              <Link
                href={purchasedCourseIds.has(selectedCourse.id) ? '/dashboard/my-courses' : '/dashboard/courses'}
                className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-blue-700 dark:bg-blue-600 text-white font-bold text-sm transition-colors"
              >
                {purchasedCourseIds.has(selectedCourse.id) ? 'Vào học ngay' : 'Đi tới đăng ký'}
              </Link>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
