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
  const [courseFilter, setCourseFilter] = useState<'all' | 'combo' | 'single'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [priceFilter, setPriceFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [deliveryFilter, setDeliveryFilter] = useState<'all' | DeliveryMode>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [categories, setCategories] = useState<Array<{ id: string; name: string; slug: string; activeCourseCount: number }>>([]);
  const [sortBy, setSortBy] = useState<'default' | 'price-asc' | 'price-desc' | 'title'>('default');
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [posts, setPosts] = useState<BlogPostItem[]>([]);

  const isCatalogLoading = coursesLoading || !isLoaded;

  const handleSearchQuery = useCallback((q: string) => {
    setSearchQuery(q);
    if (q) setActiveTab('classes');
  }, []);

  useEffect(() => {
    const loadCampusFeeds = async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('tq_token') : null;
        const [notifsData, postsData, catsData] = await Promise.all([
          fetchNotifications({ token }),
          fetchCachedJson<BlogPostItem[]>('/api/posts', { ttlMs: 30_000 }),
          fetchCachedJson<{ items?: Array<{ id: string; name: string; slug: string; activeCourseCount: number }> }>('/api/categories', { ttlMs: 30_000 }).catch(() => ({ items: [] })),
        ]);
        if (Array.isArray(notifsData)) {
          setNotices(notifsData.filter(isLearningNotice).slice(0, 6));
        }
        if (Array.isArray(postsData)) {
          setPosts(postsData.slice(0, 6));
        }
        if (Array.isArray(catsData?.items)) {
          setCategories(catsData.items);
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

  // Đặt mua ở trang chi tiết để học viên chọn được lớp.
  const getEnrollHref = (courseId: string, enrolled: boolean) => {
    if (enrolled) return '/dashboard/my-courses';
    if (pendingCourseIds.has(courseId)) return MY_ORDERS_HREF;
    return `/academy/${encodeURIComponent(courseId)}`;
  };

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = activeCourses.filter((course) => {
      if (courseFilter !== 'all' && course.type !== courseFilter) return false;
      if (priceFilter !== 'all' && isPaidCourse(course) !== (priceFilter === 'paid')) return false;
      if (deliveryFilter !== 'all' && (course.deliveryMode || 'LIVE') !== deliveryFilter) return false;
      if (categoryFilter !== 'all' && course.categoryId !== categoryFilter) return false;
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
  }, [activeCourses, courseFilter, priceFilter, deliveryFilter, categoryFilter, sortBy, searchQuery]);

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

  const instructors = useMemo(() => groupByInstructor(activeCourses), [activeCourses]);
  const enrolledCount = activeCourses.filter((c) => purchasedCourseIds.has(c.id)).length;
  const loadFailed = coursesError && activeCourses.length === 0;
  const hasFilter = Boolean(searchQuery.trim()) || courseFilter !== 'all' || priceFilter !== 'all' || deliveryFilter !== 'all' || categoryFilter !== 'all';

  const clearFilters = () => {
    setSearchQuery('');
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
    <div className="min-h-screen flex flex-col">
      <Suspense fallback={null}>
        <AcademyQuerySync onSearch={handleSearchQuery} />
      </Suspense>
      <TopNavbar />

      <main className="tqs tqs-container flex-1">
        <div className="tqs-section-head">
          <div>
            <h1>{cms.academyBannerTitle || 'Khám phá khóa học'}</h1>
            <p>Chọn lộ trình phù hợp và xem lịch học đang mở.</p>
          </div>
          {user && enrolledCount > 0 && (
            <SurfaceLink surface="lms" href="/dashboard/my-courses">Lớp của tôi ({enrolledCount}) ↗</SurfaceLink>
          )}
        </div>

        <div className="tqs-tabs" role="group" aria-label="Nội dung">
          {[
            { id: 'classes' as SchoolTab, label: 'Khóa học', count: activeCourses.length },
            { id: 'schedule' as SchoolTab, label: 'Lịch học trực tuyến', count: allSchedules.length },
            { id: 'instructors' as SchoolTab, label: 'Giảng viên', count: instructors.length },
            { id: 'notices' as SchoolTab, label: 'Bảng tin học vụ', count: notices.length + posts.length },
          ].map((tab) => (
            <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} aria-pressed={activeTab === tab.id}>
              {tab.label}
              {tab.count > 0 && ` (${tab.count})`}
            </button>
          ))}
        </div>

        {activeTab === 'classes' && (
          <>
            <form className="tqs-searchbar" role="search" onSubmit={(e) => e.preventDefault()}>
              <input
                type="search"
                className="tqs-field"
                value={searchQuery}
                maxLength={200}
                onChange={(e) => setSearchQuery(e.target.value)}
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
              <div className="tqs-grid">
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
              <ul className="tqs-rows">
                {allSchedules.map((item) => (
                  <li key={item.id} className="tqs-row">
                    <div>
                      <h3><Link href={`/academy/${encodeURIComponent(item.courseId)}`}>{item.courseTitle}</Link></h3>
                      <p>{[item.name, item.days, item.time, item.instructor].filter(Boolean).join(' · ')}</p>
                      {item.availableSlots !== undefined && (
                        <p>{item.status === 'FULL' || item.availableSlots <= 0 ? 'Lớp đã đủ sĩ số' : `Còn ${item.availableSlots} chỗ`}</p>
                      )}
                    </div>
                    {(item.isEnrolled || showEnrollmentLink) && (
                      <Link
                        href={getEnrollHref(item.courseId, item.isEnrolled)}
                        className={`tqs-btn small ${item.isEnrolled ? 'green' : ''}`}
                      >
                        {item.isEnrolled ? 'Vào lớp' : pendingCourseIds.has(item.courseId) ? 'Đang chờ duyệt' : 'Đặt mua'}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )
        )}

        {activeTab === 'instructors' && (
          isCatalogLoading ? status('Đang tải giảng viên…')
            : loadFailed ? failure('Không tải được thông tin giảng viên.')
            : instructors.length === 0 ? status('Chưa có thông tin giảng viên.')
            : <InstructorGrid instructors={instructors} />
        )}

        {activeTab === 'notices' && (
          <div className="tqs-duo" style={{ alignItems: 'start' }}>
            <section>
              <div className="tqs-section-head">
                <h3>Thông báo học vụ</h3>
                <SurfaceLink surface="lms" href="/dashboard/notifications">Xem tất cả</SurfaceLink>
              </div>
              {notices.length === 0 ? status('Chưa có thông báo mới.') : (
                <ul className="tqs-rows">
                  {notices.map((n) => (
                    <li key={n.id} className="tqs-row">
                      <div>
                        <h3>{n.title}</h3>
                        <p>{new Date(n.createdAt).toLocaleDateString('vi-VN')}</p>
                        <p className="line-clamp-2">{n.content}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section>
              <div className="tqs-section-head">
                <h3>Bài viết học thuật</h3>
                <SurfaceLink surface="lms" href="/dashboard/blog">Mở thư viện</SurfaceLink>
              </div>
              {posts.length === 0 ? status('Chưa có bài viết mới.') : (
                <ul className="tqs-rows">
                  {posts.map((p) => (
                    <li key={p.id} className="tqs-row">
                      <div>
                        <h3><SurfaceLink surface="lms" href={`/dashboard/blog/${p.id}`}>{p.title}</SurfaceLink></h3>
                        <p>{[p.category, new Date(p.createdAt).toLocaleDateString('vi-VN')].filter(Boolean).join(' · ')}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
