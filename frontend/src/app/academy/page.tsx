'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import TopNavbar from '@/components/layout/TopNavbar';
import Footer from '@/components/layout/Footer';
import SurfaceLink from '@/components/SurfaceLink';
import CourseCard from '@/components/store/CourseCard';
import InstructorGrid, { groupByInstructor } from '@/components/store/Instructors';
import { usePublicUiCms } from '@/hooks/usePublicUiCms';
import { useCourses } from '@/hooks/useCourses';
import { useRole } from '@/context/RoleContext';
import { canSelfEnroll, isPaidCourse } from '@/lib/constants';
import { MY_ORDERS_HREF, useMyCourseOrders } from '@/lib/courseOrders';
import { DELIVERY_MODE_OPTIONS, type DeliveryMode } from '@/lib/courseDelivery';
import { publicCourseTitle } from '@/lib/publicCourseTitle';
import { matchesCourseSearch } from '@/lib/searchNormalize';
import { writeQuery } from '@/lib/urlQuery';
import { fetchCachedJson } from '@/lib/clientCache';
import '@/components/store/storefront-v2.css';
import { isLmsPath } from '@/lib/siteSurface';

type SchoolTab = 'classes' | 'schedule' | 'instructors';

function parseScheduleDays(rawDays?: string | null): { startDateLabel: string | null; cleanDays: string } {
  const text = (rawDays || '').trim();
  if (!text) return { startDateLabel: null, cleanDays: 'Theo lịch trung tâm' };
  const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})\s*[,·\-|]?\s*(.*)$/);
  if (isoMatch) {
    const [, , month, day, rest] = isoMatch;
    return {
      startDateLabel: `Khai giảng ${day}/${month}`,
      cleanDays: rest.trim() || `Ngày ${day}/${month}`,
    };
  }
  return { startDateLabel: null, cleanDays: text };
}

function formatScheduleCode(rawName?: string | null): string {
  const cleaned = (rawName || '')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!cleaned) return 'Ca học dự kiến';
  return cleaned
    .replace(/CA TỐI/g, 'Ca Tối')
    .replace(/CA CHIỀU/g, 'Ca Chiều')
    .replace(/CA SÁNG/g, 'Ca Sáng');
}

function isEveningSchedule(name?: string | null, time?: string | null): boolean {
  return /tối|18:|19:|20:|21:/i.test(`${name || ''} ${time || ''}`);
}

// Liên kết cũ /academy?course=ID chuyển sang trang chi tiết; ?q= đến từ ô tìm ở header, ?tab= mở đúng tab.
function AcademyQuerySync({
  onSearch,
  onTab,
}: {
  onSearch: (q: string) => void;
  onTab: (tab: SchoolTab) => void;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const courseId = searchParams.get('course');
  const q = searchParams.get('q');
  const tab = searchParams.get('tab');

  useEffect(() => {
    if (courseId) router.replace(`/academy/${encodeURIComponent(courseId)}`);
  }, [courseId, router]);

  useEffect(() => {
    onSearch(q ?? '');
  }, [q, onSearch]);

  useEffect(() => {
    if (tab === 'classes' || tab === 'schedule' || tab === 'instructors') {
      onTab(tab);
    }
  }, [tab, onTab]);

  return null;
}

export default function AcademyPage() {
  const { cms } = usePublicUiCms();
  const {
    courses,
    purchasedCourseIds,
    isLoaded,
    coursesLoading,
    coursesError,
    refreshCourses,
  } = useCourses({ status: 'active' });
  const { user } = useRole();
  const showEnrollmentLink = !user || canSelfEnroll(user.role);
  const { pendingCourseIds } = useMyCourseOrders(user);

  const [activeTab, setActiveTab] = useState<SchoolTab>('classes');
  const [scheduleShift, setScheduleShift] = useState<'all' | 'evening' | 'day'>('all');
  const [courseFilter, setCourseFilter] = useState<'all' | 'combo' | 'single'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [priceFilter, setPriceFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [deliveryFilter, setDeliveryFilter] = useState<'all' | DeliveryMode>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [categories, setCategories] = useState<Array<{ id: string; name: string; slug: string; activeCourseCount: number }>>([]);
  const [sortBy, setSortBy] = useState<'default' | 'price-asc' | 'price-desc' | 'title'>('default');

  const isCatalogLoading = coursesLoading || !isLoaded;

  const handleSearchQuery = useCallback((q: string) => {
    setSearchQuery(q);
    if (q) setActiveTab('classes');
  }, []);

  // Ô nhập và ?q= luôn khớp nhau để F5 ra đúng danh sách.
  const updateSearchQuery = (q: string) => {
    setSearchQuery(q);
    writeQuery({ q: q || null });
  };

  useEffect(() => {
    const loadCategories = async () => {
      try {
        const catsData = await fetchCachedJson<{ items?: Array<{ id: string; name: string; slug: string; activeCourseCount: number }> }>('/api/categories', { ttlMs: 30_000 }).catch(() => ({ items: [] }));
        if (Array.isArray(catsData?.items)) {
          setCategories(catsData.items);
        }
      } catch {
        // Ignore if offline
      }
    };
    loadCategories();
  }, []);

  const activeCourses = useMemo(
    () => courses.filter((c) => c.status === 'active'),
    [courses]
  );

  // Đặt mua ở trang chi tiết để học viên chọn được lớp.
  const getEnrollHref = (courseId: string, enrolled: boolean) => {
    if (enrolled) return '/dashboard/my-courses';
    if (pendingCourseIds.has(courseId)) return MY_ORDERS_HREF;
    return `/academy/${encodeURIComponent(courseId)}`;
  };

  const filteredCourses = useMemo(() => {
    const matched = activeCourses.filter((course) => {
      if (courseFilter !== 'all' && course.type !== courseFilter) return false;
      if (priceFilter !== 'all' && isPaidCourse(course) !== (priceFilter === 'paid')) return false;
      if (deliveryFilter !== 'all' && (course.deliveryMode || 'LIVE') !== deliveryFilter) return false;
      if (categoryFilter !== 'all' && course.categoryId !== categoryFilter) return false;
      return matchesCourseSearch(
        { ...course, title: publicCourseTitle(course.title) },
        searchQuery,
        [categories.find((c) => c.id === course.categoryId)?.name]
      );
    });
    if (sortBy === 'default') return matched;
    return [...matched].sort((a, b) =>
      sortBy === 'title'
        ? publicCourseTitle(a.title).localeCompare(publicCourseTitle(b.title), 'vi')
        : (sortBy === 'price-asc' ? 1 : -1) * (a.salePrice - b.salePrice)
    );
  }, [activeCourses, courseFilter, priceFilter, deliveryFilter, categoryFilter, sortBy, searchQuery, categories]);

  const allSchedules = useMemo(() => {
    return activeCourses.flatMap((course) =>
      (course.schedules || []).map((sched) => ({
        ...sched,
        courseId: course.id,
        courseTitle: publicCourseTitle(course.title),
        instructor: sched.effectiveInstructor || sched.instructorName || course.instructor || 'Giảng viên TQ Academy',
        isEnrolled: purchasedCourseIds.has(course.id),
        isEvening: isEveningSchedule(sched.name, sched.time),
      }))
    );
  }, [activeCourses, purchasedCourseIds]);

  const scheduleShiftCounts = useMemo(() => {
    const evening = allSchedules.filter((s) => s.isEvening).length;
    const day = allSchedules.length - evening;
    return { all: allSchedules.length, evening, day };
  }, [allSchedules]);

  const visibleSchedules = useMemo(() => {
    if (scheduleShift === 'evening') return allSchedules.filter((s) => s.isEvening);
    if (scheduleShift === 'day') return allSchedules.filter((s) => !s.isEvening);
    return allSchedules;
  }, [allSchedules, scheduleShift]);

  const instructors = useMemo(() => groupByInstructor(activeCourses), [activeCourses]);
  const enrolledCount = activeCourses.filter((c) => purchasedCourseIds.has(c.id)).length;
  const loadFailed = coursesError && activeCourses.length === 0;
  const hasFilter = Boolean(searchQuery.trim()) || courseFilter !== 'all' || priceFilter !== 'all' || deliveryFilter !== 'all' || categoryFilter !== 'all';

  const clearFilters = () => {
    updateSearchQuery('');
    setCourseFilter('all');
    setPriceFilter('all');
    setDeliveryFilter('all');
    setCategoryFilter('all');
  };

  const status = (message: string) => (
    <div className="tqs-empty" role="status">{message}</div>
  );
  const failure = (message: string) => (
    <div className="tqs-empty" role="alert">
      {message}
      <div className="tqs-actions">
        <button type="button" className="tqs-btn secondary" onClick={() => refreshCourses(true)}>Thử lại</button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-white tq-sf-scope">
      <Suspense fallback={null}>
        <AcademyQuerySync onSearch={handleSearchQuery} onTab={setActiveTab} />
      </Suspense>
      <TopNavbar />

      <main className="tqs tqs-container flex-1">
        <div className="tqs-section-head">
          <div>
            <span className="tq-sf-pill-eyebrow">Danh mục chương trình</span>
            <h1>{cms.academyBannerTitle || 'Khám phá khóa học'}</h1>
            <p>Chọn lộ trình thực chiến phù hợp và theo dõi các khung lịch khai giảng dự kiến.</p>
          </div>
          {user && enrolledCount > 0 && (
            <SurfaceLink surface="lms" href="/dashboard/my-courses" className="tq-sf-text-link">
              Lớp của tôi ({enrolledCount}) →
            </SurfaceLink>
          )}
        </div>

        <div className="tqs-tabs" role="group" aria-label="Nội dung">
          {[
            { id: 'classes' as SchoolTab, label: 'Khóa học', count: activeCourses.length },
            { id: 'schedule' as SchoolTab, label: 'Lịch khai giảng', count: allSchedules.length },
            { id: 'instructors' as SchoolTab, label: 'Giảng viên', count: instructors.length },
          ].map((tab) => (
            <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} aria-pressed={activeTab === tab.id}>
              {tab.label}
              {tab.count > 0 && ` (${tab.count})`}
            </button>
          ))}
        </div>

        {activeTab === 'classes' && (
          <>
            <div className="tqs-toolbar">
              <form className="tqs-searchbar" role="search" onSubmit={(e) => e.preventDefault()}>
                <input
                  type="search"
                  className="tqs-field"
                  value={searchQuery}
                  maxLength={200}
                  onChange={(e) => updateSearchQuery(e.target.value)}
                  placeholder="Tìm khóa học, giảng viên…"
                  aria-label="Lọc khóa học theo tên hoặc giảng viên"
                />
                <button type="submit" className="tqs-btn green">Tìm kiếm</button>
              </form>
              <div className="tqs-filters">
                <select className="tqs-field" value={courseFilter} onChange={(e) => setCourseFilter(e.target.value as typeof courseFilter)} aria-label="Lọc theo loại khóa">
                  <option value="all">Mọi loại khóa</option>
                  <option value="combo">Lộ trình</option>
                  <option value="single">Môn lẻ</option>
                </select>
                <select className="tqs-field" value={priceFilter} onChange={(e) => setPriceFilter(e.target.value as typeof priceFilter)} aria-label="Lọc theo học phí">
                  <option value="all">Mọi học phí</option>
                  <option value="free">Miễn phí</option>
                  <option value="paid">Có phí</option>
                </select>
                <select className="tqs-field" value={deliveryFilter} onChange={(e) => setDeliveryFilter(e.target.value as typeof deliveryFilter)} aria-label="Lọc theo hình thức học">
                  <option value="all">Mọi hình thức học</option>
                  {DELIVERY_MODE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
                {categories.length > 0 && (
                  <select className="tqs-field" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} aria-label="Lọc theo danh mục">
                    <option value="all">Mọi danh mục</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}{cat.activeCourseCount > 0 ? ` (${cat.activeCourseCount})` : ''}
                      </option>
                    ))}
                  </select>
                )}
                <select className="tqs-field" value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} aria-label="Sắp xếp">
                  <option value="default">Mặc định</option>
                  <option value="price-asc">Giá tăng dần</option>
                  <option value="price-desc">Giá giảm dần</option>
                  <option value="title">Tên A–Z</option>
                </select>
              </div>
            </div>
            {!isCatalogLoading && !loadFailed && (
              <p className="tqs-muted tqs-count" role="status">{filteredCourses.length} khóa học</p>
            )}
            {isCatalogLoading ? (
              <div className="tqs-section">{status('Đang tải khóa học…')}</div>
            ) : loadFailed ? (
              <div className="tqs-section">{failure('Không tải được danh sách khóa học.')}</div>
            ) : filteredCourses.length === 0 ? (
              <div className="tqs-empty">
                Chưa có khóa học phù hợp.
                {hasFilter && (
                  <div className="tqs-actions">
                    <button type="button" className="tqs-btn secondary" onClick={clearFilters}>Xóa bộ lọc tìm kiếm</button>
                  </div>
                )}
              </div>
            ) : (
              <div
                className={
                  filteredCourses.length === 1
                    ? 'tq-sf-course-grid is-solo'
                    : filteredCourses.length === 2
                    ? 'tq-sf-course-grid is-duo'
                    : 'tq-sf-course-grid'
                }
              >
                {filteredCourses.map((course) => (
                  <CourseCard key={course.id} course={course} enrolled={purchasedCourseIds.has(course.id)} pending={pendingCourseIds.has(course.id)} />
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === 'schedule' && (
          isCatalogLoading ? status('Đang tải lịch học…')
            : loadFailed ? failure('Không tải được lịch học trực tuyến.')
            : allSchedules.length === 0 ? status('Chưa có lịch học trực tuyến.')
            : (
              <div className="tq-sf-sched-wrap">
                <div className="tq-sf-sched-bar">
                  <div className="tq-sf-sched-note">
                    <span className="tq-sf-sched-note-ic" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="4" width="18" height="18" rx="3" />
                        <path d="M16 2v4M8 2v4M3 10h18" />
                      </svg>
                    </span>
                    <p>
                      <strong>Lịch khai giảng dự kiến</strong> — Trung tâm xếp lớp và gửi lịch chính thức ngay sau khi bạn hoàn tất đặt mua.
                    </p>
                  </div>

                  {scheduleShiftCounts.evening > 0 && scheduleShiftCounts.day > 0 && (
                    <div className="tq-sf-sched-pills" role="group" aria-label="Lọc theo khung ca học">
                      {([
                        ['all', `Tất cả (${scheduleShiftCounts.all})`],
                        ['evening', `Ca Tối (${scheduleShiftCounts.evening})`],
                        ['day', `Ca Sáng / Chiều (${scheduleShiftCounts.day})`],
                      ] as const).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={scheduleShift === key}
                          onClick={() => setScheduleShift(key)}
                          className={`tq-sf-sched-pill ${scheduleShift === key ? 'is-active' : ''}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="tq-sf-timetable" role="list" aria-label="Danh sách lịch khai giảng dự kiến">
                  {visibleSchedules.map((item) => {
                    const { startDateLabel, cleanDays } = parseScheduleDays(item.days);
                    const codeLabel = formatScheduleCode(item.name);
                    const isFull =
                      item.status === 'FULL' ||
                      (item.availableSlots !== undefined && item.availableSlots <= 0);
                    const slotsLabel =
                      item.availableSlots !== undefined
                        ? isFull
                          ? 'Đã đủ chỗ'
                          : `Còn ${item.availableSlots} chỗ`
                        : 'Đang mở lớp';
                    const isPending = pendingCourseIds.has(item.courseId);
                    const href = item.isEnrolled || showEnrollmentLink
                      ? getEnrollHref(item.courseId, item.isEnrolled)
                      : `/academy/${encodeURIComponent(item.courseId)}`;
                    const ctaLabel = item.isEnrolled
                      ? 'Vào lớp'
                      : isPending
                        ? 'Đang chờ duyệt'
                        : showEnrollmentLink
                          ? 'Xem & đặt mua'
                          : 'Xem khóa học';
                    const ctaTone = item.isEnrolled ? 'is-green' : isPending ? 'is-muted' : '';

                    return (
                      <article key={item.id} role="listitem" className="tq-sf-tt-row is-catalog">
                        <div className="tq-sf-tt-time">
                          <span
                            className={`tq-sf-tt-shift-bar ${item.isEvening ? 'is-evening' : 'is-day'}`}
                            aria-hidden="true"
                          />
                          <div className="tq-sf-tt-time-body">
                            <strong>{item.time || 'Linh hoạt'}</strong>
                            <span>{cleanDays}</span>
                            {startDateLabel && (
                              <span className="tq-sf-tt-start">{startDateLabel}</span>
                            )}
                          </div>
                        </div>

                        <div className="tq-sf-tt-main">
                          <div className="tq-sf-tt-kicker">
                            <span className={`tq-sf-tt-code ${item.isEvening ? '' : 'is-day'}`}>
                              {codeLabel}
                            </span>
                            <span className="tq-sf-tt-meta-text">
                              {item.room || 'Online · Google Meet'}
                            </span>
                            <span className="tq-sf-tt-meta-sep" aria-hidden="true">·</span>
                            <span className="tq-sf-tt-meta-text">GV: {item.instructor}</span>
                          </div>
                          <h3 className="tq-sf-tt-title">
                            <Link href={`/academy/${encodeURIComponent(item.courseId)}`}>
                              {item.courseTitle}
                            </Link>
                          </h3>
                        </div>

                        <div className="tq-sf-tt-right">
                          <span className={`tq-sf-tt-slots ${isFull ? 'is-full' : ''}`}>
                            <span className="tq-sf-slot-dot" aria-hidden="true" />
                            {slotsLabel}
                          </span>
                          {isLmsPath(href) ? (
                            <SurfaceLink surface="lms" href={href} className={`tq-sf-tt-cta ${ctaTone}`}>
                              {ctaLabel} <span aria-hidden="true">→</span>
                            </SurfaceLink>
                          ) : (
                            <Link href={href} className={`tq-sf-tt-cta ${ctaTone}`}>
                              {ctaLabel} <span aria-hidden="true">→</span>
                            </Link>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )
        )}

        {activeTab === 'instructors' && (
          isCatalogLoading ? status('Đang tải giảng viên…')
            : loadFailed ? failure('Không tải được thông tin giảng viên.')
            : instructors.length === 0 ? status('Chưa có thông tin giảng viên.')
            : <InstructorGrid instructors={instructors} />
        )}
      </main>

      <Footer />
    </div>
  );
}
