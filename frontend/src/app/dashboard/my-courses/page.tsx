'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

import { useCourses } from '@/hooks/useCourses';
import { useRole } from '@/context/RoleContext';
import { classTeacherName, deliveryModeLabel } from '@/lib/courseDelivery';
import {
  StudentMyClassItem,
  StudentTimetableResponse,
  VerifiedProgress,
  apiFetch,
  formatDateVi,
} from '@/components/schedule/types';
import SurfaceLink from '@/components/SurfaceLink';
import { ROUTES } from '@/lib/constants';
import MyCourseOrders from './MyCourseOrders';
import Swal from 'sweetalert2';
import withReactContent from 'sweetalert2-react-content';

const MySwal = withReactContent(Swal);

function normalizeTitle(raw?: string | null): string {
  if (!raw) return 'Khóa học';
  return raw
    .replace(/\s+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .trim();
}

function normalizeTeacherName(raw?: string | null): string {
  const cleaned = (raw || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Giảng viên TQ Academy';
  const lettersOnly = cleaned.replace(/[^A-Za-zÀ-ỹ]/g, '');
  if (lettersOnly.length >= 4 && cleaned === cleaned.toLocaleUpperCase('vi')) {
    return cleaned
      .toLocaleLowerCase('vi')
      .split(' ')
      .map((w) => (w ? w[0].toLocaleUpperCase('vi') + w.slice(1) : ''))
      .join(' ');
  }
  return cleaned;
}

function CourseProgress({ progress }: { progress?: VerifiedProgress }) {
  const { verifiedSessionsCount, totalProgressSessions, progressPercent } = progress ?? {};
  const hasProgress =
    verifiedSessionsCount != null &&
    totalProgressSessions != null &&
    progressPercent != null;
  const pct = hasProgress ? Math.max(0, Math.min(100, progressPercent)) : 0;
  const sessionsLabel = hasProgress
    ? `${verifiedSessionsCount}/${totalProgressSessions} buổi đã hoàn thành`
    : 'Đang cập nhật tiến độ';

  return (
    <div className="space-y-1.5 pt-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-[#475569] dark:text-slate-300 tabular-nums">
          {sessionsLabel}
        </span>
        {hasProgress && (
          <span
            className={`font-bold tabular-nums ${
              pct >= 100
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-[#0A54C2] dark:text-[#7DC1FF]'
            }`}
          >
            {pct}%
          </span>
        )}
      </div>
      <div
        role="progressbar"
        aria-label="Tiến độ học tập"
        aria-valuenow={hasProgress ? pct : undefined}
        aria-valuetext={hasProgress ? `${sessionsLabel} (${pct}%)` : sessionsLabel}
        className="h-2 w-full overflow-hidden rounded-full bg-[#E8EFF7] dark:bg-white/10"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${
            pct >= 100 ? 'bg-[#146B34]' : 'bg-[#0A54C2]'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-[11px] text-[#78889A] dark:text-slate-400">
        Tiến độ do giảng viên xác nhận sau mỗi buổi học
      </p>
    </div>
  );
}

export default function MyCoursesPage() {
  const { courses, purchasedCourseIds, enrollments, isLoaded } = useCourses();
  const { user, settings } = useRole();
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);
  const [demoState, setDemoState] = useState<'idle' | 'playing' | 'finished'>('idle');
  const [studentCode, setStudentCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [myClasses, setMyClasses] = useState<StudentMyClassItem[]>([]);
  const [reviewTarget, setReviewTarget] = useState<{ id: string; title: string } | null>(null);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [reviewSaving, setReviewSaving] = useState<boolean>(false);
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, boolean>>({});

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setReviewSaving(true);
    try {
      const token = localStorage.getItem('tq_token');
      const res = await fetch(`/api/courses/${encodeURIComponent(reviewTarget.id)}/reviews`, { credentials: 'include',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { ...(token ? { Authorization: `Bearer ${token}` } : {}) } : {}),
        },
        body: JSON.stringify({ rating: reviewRating, comment: reviewComment.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        await MySwal.fire({
          icon: 'error',
          title: 'Chưa gửi được đánh giá',
          text: data.error || 'Vui lòng thử lại.',
        });
      } else {
        setReviewTarget(null);
        setReviewComment('');
        setReviewRating(5);
        await MySwal.fire({
          icon: 'success',
          title: 'Cảm ơn bạn đã đánh giá khóa học!',
          timer: 1800,
          showConfirmButton: false,
        });
      }
    } catch {
      await MySwal.fire({
        icon: 'error',
        title: 'Lỗi kết nối',
        text: 'Không thể gửi đánh giá lúc này.',
      });
    } finally {
      setReviewSaving(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    apiFetch<StudentTimetableResponse>('/api/academic/my-timetable')
      .then((res) => {
        if (cancelled) return;
        if (res?.studentCode) setStudentCode(res.studentCode);
        if (Array.isArray(res?.myClasses)) setMyClasses(res.myClasses);
      })
      .catch(() => {
        // Fallback smoothly to useCourses enrollment data
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const myClassByCourseId = useMemo(() => {
    const map = new Map<string, StudentMyClassItem[]>();
    for (const item of myClasses) {
      if (!item.courseId) continue;
      const classes = map.get(item.courseId) ?? [];
      classes.push(item);
      map.set(item.courseId, classes);
    }
    return map;
  }, [myClasses]);

  const effectiveStudentCode = studentCode || user?.studentCode || null;

  const copyStudentCode = async () => {
    if (!effectiveStudentCode) return;
    try {
      await navigator.clipboard.writeText(effectiveStudentCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1500);
    } catch {
      // ignore
    }
  };

  const getYoutubeEmbedUrl = (url: string) => {
    if (!url) return null;
    const ytRegExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const ytMatch = url.match(ytRegExp);
    if (ytMatch && ytMatch[2].length === 11) {
      return `https://www.youtube.com/embed/${ytMatch[2]}?start=0&end=15&controls=0&rel=0&disablekb=1`;
    }
    const driveRegExp = /drive\.google\.com\/file\/d\/([^/]+)/;
    const driveMatch = url.match(driveRegExp);
    if (driveMatch && driveMatch[1]) {
      return `https://drive.google.com/file/d/${driveMatch[1]}/preview`;
    }
    return null;
  };

  const handlePlayDemo = () => {
    if (demoState === 'finished') return;
    setDemoState('playing');
    setTimeout(() => {
      setDemoState('finished');
    }, 15000);
  };

  const toggleExpand = (courseId: string) => {
    if (expandedCourseId === courseId) {
      setExpandedCourseId(null);
    } else {
      setExpandedCourseId(courseId);
      setDemoState('idle');
    }
  };

  if (!isLoaded) {
    return (
      <div className="space-y-4">
        <div className="h-14 w-72 rounded-xl bg-surface-container/70 animate-pulse" />
        <div className="h-44 rounded-2xl bg-surface border border-outline-variant/60 animate-pulse" />
        <div className="h-44 rounded-2xl bg-surface border border-outline-variant/60 animate-pulse" />
      </div>
    );
  }

  const myPurchasedCourses = courses.filter((course) => purchasedCourseIds.has(course.id));

  const handleOpenMeet = (link: string) => {
    window.open(link, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-5">
      {/* Clean Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="academy-page-title text-on-surface">Lớp học của tôi</h1>
            {effectiveStudentCode && (
              <button
                type="button"
                onClick={() => void copyStudentCode()}
                title="Bấm để sao chép mã học viên"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE6F2] dark:border-white/10 bg-white dark:bg-[#172130] px-2.5 py-1 font-mono text-xs font-bold text-[#0F2350] dark:text-slate-100 hover:border-[#0A54C2]/40 transition-colors tabular-nums"
              >
                <span className="font-sans text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                  Mã HV
                </span>
                <span>{effectiveStudentCode}</span>
                {copiedCode && (
                  <span className="font-sans text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                    ✓
                  </span>
                )}
              </button>
            )}
          </div>
          <p className="text-xs sm:text-[13px] text-on-surface-variant">
            Theo dõi lớp học phần, khung giờ học trực tuyến và tiến độ hoàn thành khóa học của bạn.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href={ROUTES.schedule}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DCE6F2] dark:border-white/10 bg-white dark:bg-[#172130] px-3.5 text-xs font-semibold text-[#0F2350] dark:text-slate-200 hover:border-[#0A54C2]/40 hover:text-[#0A54C2] transition-colors no-underline"
          >
            <span
              className="material-symbols-outlined text-[16px]"
              style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}
            >
              calendar_month
            </span>
            Xem lịch học &amp; báo vướng lịch
          </Link>
        </div>
      </div>

      <MyCourseOrders />

      {myPurchasedCourses.length === 0 ? (
        <div className="tq-card p-12 flex flex-col items-center justify-center text-center">
          <div className="size-14 rounded-2xl bg-[#EAF3FD] dark:bg-[#143560] text-[#0A54C2] dark:text-[#7DC1FF] flex items-center justify-center mb-4">
            <span
              className="material-symbols-outlined text-[28px]"
              style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}
            >
              school
            </span>
          </div>
          <h2 className="text-lg font-bold text-on-surface mb-1.5">
            Bạn chưa ghi danh lớp học nào
          </h2>
          <p className="text-on-surface-variant mb-6 text-sm max-w-md">
            Khám phá chương trình đào tạo và đăng ký khóa học phù hợp. Khóa học sẽ tự động hiển thị tại đây ngay khi kích hoạt.
          </p>
          <SurfaceLink
            surface="storefront"
            href="/academy"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] px-5 py-2.5 text-sm font-semibold text-white no-underline transition-colors"
          >
            Khám phá khóa học
          </SurfaceLink>
        </div>
      ) : (
        <div className="space-y-4">
          {myPurchasedCourses.map((course, courseIndex) => {
            const isExpanded = expandedCourseId === course.id;
            const enrollment = enrollments.find((e) => e.courseId === course.id);
            const assignedIds = new Set<string>([
              ...(enrollment?.registeredSchedules || [])
                .map((s: any) => (typeof s === 'string' ? s : s?.id))
                .filter(Boolean),
              ...(enrollment?.registeredScheduleId ? [enrollment.registeredScheduleId] : []),
            ]);
            const assignedSchedules = (course.schedules || []).filter((s) =>
              assignedIds.has(s.id)
            );
            const primarySchedule =
              assignedSchedules.find((item) => item.id === enrollment?.registeredScheduleId) ??
              assignedSchedules[0];
            const classes = myClassByCourseId.get(course.id) ?? [];
            const classInfo =
              classes.find(
                (item) => item.scheduleId && item.scheduleId === enrollment?.registeredScheduleId
              ) ??
              classes.find((item) => item.scheduleId && assignedIds.has(item.scheduleId)) ??
              (assignedIds.size === 0 ? classes[0] : undefined);
            const progress = classInfo?.progressPercent != null ? classInfo : enrollment;
            const curriculum: unknown[] = Array.isArray(course.curriculum) ? course.curriculum : [];
            const roadmap = Array.from(
              { length: progress?.totalProgressSessions || curriculum.length },
              (_, index) => {
                const lesson = curriculum[index];
                const title =
                  typeof lesson === 'object' && lesson !== null && 'title' in lesson
                    ? lesson.title
                    : lesson;
                return (typeof title === 'string' && title.trim()) || `Buổi ${index + 1}`;
              }
            );
            const verifiedIndexes = new Set(progress?.verifiedCurriculumIndexes);
            for (const completion of progress?.verifiedCompletions ?? []) {
              if (completion.curriculumIndex != null) {
                verifiedIndexes.add(completion.curriculumIndex);
              } else if (completion.sessionNumber != null && completion.sessionNumber > 0) {
                verifiedIndexes.add(completion.sessionNumber - 1);
              }
            }

            const classCode = classInfo?.scheduleCode || primarySchedule?.code || null;
            const classStartDate = classInfo?.startDate || (primarySchedule as any)?.startDate || null;
            const classDays = classInfo?.days || primarySchedule?.days || '';
            const classTime = classInfo?.time || primarySchedule?.time || '';
            const classTimeDisplay = [classDays, classTime].filter(Boolean).join(' · ');
            const classMeetLink = classInfo?.meetLink || primarySchedule?.meetLink || '';
            const classTeacher = normalizeTeacherName(
              classInfo?.instructor || classTeacherName(primarySchedule, course.instructor)
            );
            const displayTitle = normalizeTitle(course.title);
            const isSelfPaced = course.deliveryMode === 'SELF_PACED';
            const thumbOk = Boolean(course.thumbnail) && !failedThumbIds[course.id];

            if (!isExpanded) {
              return (
                <article
                  key={course.id}
                  className="tq-card p-4 sm:p-5 hover:border-[#BFD7F5] dark:hover:border-sky-500/35 transition-colors"
                >
                  <div className="flex flex-col lg:flex-row gap-4 sm:gap-5 items-stretch">
                    {/* Left: Fixed-Aspect Thumbnail Container (never collapses while image loads) */}
                    <Link
                      href={`/dashboard/learn/${encodeURIComponent(course.id)}`}
                      className="relative block w-full sm:w-60 lg:w-64 aspect-[16/10] shrink-0 rounded-xl overflow-hidden bg-[#EEF3F9] dark:bg-white/[0.05] border border-[#E4EAF2] dark:border-white/10 group self-start"
                    >
                      {thumbOk ? (
                        <img
                          src={course.thumbnail}
                          alt={displayTitle}
                          loading={courseIndex < 3 ? 'eager' : 'lazy'}
                          decoding="async"
                          onError={() =>
                            setFailedThumbIds((prev) => ({ ...prev, [course.id]: true }))
                          }
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-[#78889A]">
                          <span
                            className="material-symbols-outlined text-[32px]"
                            style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}
                          >
                            menu_book
                          </span>
                          <span className="text-[11px] font-medium">TQ Academy</span>
                        </div>
                      )}
                    </Link>

                    {/* Center: Clean Course Info, Metadata & Progress */}
                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                      <div className="space-y-2">
                        {/* Kicker pills */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {classCode ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#EAF3FD] dark:bg-[#143560] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0A54C2] dark:text-[#8EC5FF]">
                              {classCode}
                            </span>
                          ) : !isSelfPaced ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-700/40 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                              Chờ xếp lớp
                            </span>
                          ) : null}
                          <span className="inline-flex items-center rounded-md bg-[#F1F5F9] dark:bg-white/[0.07] px-2 py-0.5 text-[11px] font-medium text-[#475569] dark:text-slate-300">
                            {deliveryModeLabel(course.deliveryMode)}
                          </span>
                        </div>

                        {/* Title */}
                        <Link
                          href={`/dashboard/learn/${encodeURIComponent(course.id)}`}
                          className="block text-base sm:text-[17px] font-bold text-[#0F2350] dark:text-white hover:text-[#0A54C2] dark:hover:text-[#7DC1FF] transition-colors leading-snug line-clamp-2 no-underline"
                        >
                          {displayTitle}
                        </Link>

                        {/* Clean inline metadata strip */}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#475569] dark:text-slate-300 pt-0.5">
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <span
                              className="material-symbols-outlined text-[15px] text-[#78889A] shrink-0"
                              style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}
                            >
                              person
                            </span>
                            <span className="truncate">
                              GV: <strong className="font-semibold text-[#0F2350] dark:text-slate-100">{classTeacher}</strong>
                            </span>
                          </span>

                          {classTimeDisplay && (
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <span
                                className="material-symbols-outlined text-[15px] text-[#78889A] shrink-0"
                                style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}
                              >
                                schedule
                              </span>
                              <span className="truncate font-medium text-[#0F2350] dark:text-slate-100">
                                {classTimeDisplay}
                              </span>
                            </span>
                          )}

                          {classStartDate && (
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <span
                                className="material-symbols-outlined text-[15px] text-[#78889A] shrink-0"
                                style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}
                              >
                                event
                              </span>
                              <span className="tabular-nums">
                                Khai giảng: <strong className="font-semibold text-[#0F2350] dark:text-slate-100">{formatDateVi(classStartDate)}</strong>
                              </span>
                            </span>
                          )}
                        </div>
                      </div>

                      <CourseProgress progress={progress} />
                    </div>

                    {/* Right: Calm, Disciplined Action Column */}
                    <div className="flex flex-col justify-center gap-2 lg:w-44 shrink-0 lg:border-l lg:border-[#EDF2F7] dark:lg:border-white/10 lg:pl-5 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#EDF2F7] dark:border-white/10">
                      <Link
                        href={`/dashboard/learn/${encodeURIComponent(course.id)}`}
                        className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] px-4 text-xs sm:text-[13px] font-semibold text-white transition-colors no-underline shadow-xs"
                      >
                        <span
                          className="material-symbols-outlined text-[17px]"
                          style={{ fontVariationSettings: "'FILL' 1, 'wght' 400" }}
                        >
                          play_arrow
                        </span>
                        Vào học bài
                      </Link>

                      {classMeetLink && (
                        <button
                          type="button"
                          onClick={() => handleOpenMeet(classMeetLink)}
                          className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[#C5DFF8] dark:border-[#244975] bg-[#F3F8FF] dark:bg-[#132A47]/60 px-3.5 text-xs font-semibold text-[#0A54C2] dark:text-[#8EC5FF] hover:bg-[#EAF3FD] dark:hover:bg-[#19355B] transition-colors"
                        >
                          <span
                            className="material-symbols-outlined text-[16px]"
                            style={{ fontVariationSettings: "'FILL' 0, 'wght' 350" }}
                          >
                            videocam
                          </span>
                          Vào phòng Meet
                        </button>
                      )}

                      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => toggleExpand(course.id)}
                          className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#E2EAF2] dark:border-white/10 bg-white dark:bg-white/[0.03] px-2 text-[11.5px] font-medium text-[#475569] dark:text-slate-300 hover:border-[#BFD7F5] hover:text-[#0A54C2] hover:bg-[#F7FAFE] dark:hover:bg-white/[0.06] transition-colors"
                        >
                          <span
                            className="material-symbols-outlined text-[15px]"
                            style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}
                          >
                            info
                          </span>
                          Chi tiết
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReviewTarget({ id: course.id, title: displayTitle });
                            setReviewRating(5);
                            setReviewComment('');
                          }}
                          className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#E2EAF2] dark:border-white/10 bg-white dark:bg-white/[0.03] px-2 text-[11.5px] font-medium text-[#475569] dark:text-slate-300 hover:border-amber-300 hover:text-amber-700 hover:bg-amber-50/60 dark:hover:bg-amber-950/30 dark:hover:text-amber-300 transition-colors"
                        >
                          <span
                            className="material-symbols-outlined text-[15px] text-amber-500"
                            style={{ fontVariationSettings: "'FILL' 1, 'wght' 400" }}
                          >
                            star
                          </span>
                          Đánh giá
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            }

            return (
              <div
                key={course.id}
                className="tq-card p-5 sm:p-6 flex flex-col xl:flex-row gap-6 relative"
              >
                <button
                  type="button"
                  onClick={() => setExpandedCourseId(null)}
                  aria-label="Thu gọn chi tiết lớp"
                  className="absolute top-4 right-4 size-8 rounded-lg border border-[#E2EAF2] dark:border-white/10 bg-white dark:bg-white/[0.05] flex items-center justify-center text-[#64748B] hover:text-[#0F2350] dark:hover:text-white transition-colors z-30"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>

                {/* Left: Course Info & Roadmap */}
                <div className="w-full xl:w-5/12 flex flex-col gap-4">
                  <div className="relative aspect-[16/10] rounded-xl overflow-hidden border border-[#E4EAF2] dark:border-white/10 bg-[#0F172A]">
                    {course.videoDemo ? (
                      <>
                        {demoState === 'idle' && (
                          <div
                            className="absolute inset-0 z-20 flex flex-col items-center justify-center cursor-pointer bg-slate-950/45 hover:bg-slate-950/30 transition-colors"
                            onClick={handlePlayDemo}
                          >
                            {thumbOk && (
                              <img
                                src={course.thumbnail}
                                alt={displayTitle}
                                className="absolute inset-0 w-full h-full object-cover opacity-55"
                              />
                            )}
                            <div className="size-14 rounded-full bg-[#0A54C2] flex items-center justify-center text-white z-10 shadow-lg">
                              <span className="material-symbols-outlined text-3xl">play_arrow</span>
                            </div>
                            <span className="z-10 mt-2.5 font-semibold text-white tracking-wide text-xs">
                              Xem giới thiệu (15 giây)
                            </span>
                          </div>
                        )}

                        {demoState === 'playing' &&
                          (() => {
                            const ytUrl = getYoutubeEmbedUrl(course.videoDemo);
                            if (ytUrl) {
                              return (
                                <iframe
                                  src={`${ytUrl}&autoplay=1`}
                                  className="w-full h-full border-0 relative z-10"
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                  allowFullScreen
                                />
                              );
                            }
                            return (
                              <video
                                autoPlay
                                controls={false}
                                className="w-full h-full object-cover relative z-10 pointer-events-none"
                              >
                                <source src={course.videoDemo} type="video/mp4" />
                              </video>
                            );
                          })()}

                        {demoState === 'finished' && (
                          <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center z-30">
                            <h3 className="text-sm font-bold text-white mb-1.5">
                              Đã hết đoạn xem thử
                            </h3>
                            <p className="text-slate-300 text-xs max-w-xs leading-relaxed">
                              Bạn có thể vào học bài hoặc xem lại video ghi hình các buổi học trong lớp.
                            </p>
                          </div>
                        )}
                      </>
                    ) : thumbOk ? (
                      <img
                        src={course.thumbnail}
                        alt={displayTitle}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <span className="material-symbols-outlined text-4xl">menu_book</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <div>
                      <h2 className="text-lg font-bold text-on-surface leading-snug">
                        {displayTitle}
                      </h2>
                      <p className="text-xs text-on-surface-variant mt-1">
                        Giảng viên:{' '}
                        <span className="font-semibold text-on-surface">{classTeacher}</span> ·{' '}
                        {deliveryModeLabel(course.deliveryMode)}
                      </p>
                    </div>

                    <CourseProgress progress={progress} />

                    {roadmap.length > 0 && (
                      <div className="rounded-xl p-3.5 bg-[#F8FAFC] dark:bg-white/[0.03] border border-[#E4EAF2] dark:border-white/10 space-y-1 max-h-52 overflow-y-auto">
                        <h4 className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 uppercase tracking-wider mb-2">
                          Lộ trình buổi học ({roadmap.length})
                        </h4>
                        {roadmap.map((lesson, idx) => {
                          const isVerified = verifiedIndexes.has(idx);
                          return (
                            <div
                              key={idx}
                              className="flex items-center justify-between gap-2.5 border-b border-[#EBF0F6] dark:border-white/5 py-1.5 last:border-b-0"
                            >
                              <span className="text-xs font-medium text-on-surface truncate">
                                {lesson}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-medium shrink-0 ${
                                  isVerified
                                    ? 'text-emerald-700 dark:text-emerald-300'
                                    : 'text-[#8392A5] dark:text-slate-500'
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  className="material-symbols-outlined text-[15px]"
                                  style={{ fontVariationSettings: isVerified ? "'FILL' 1" : "'FILL' 0, 'wght' 300" }}
                                >
                                  {isVerified ? 'check_circle' : 'radio_button_unchecked'}
                                </span>
                                {isVerified ? 'Hoàn thành' : 'Chưa học'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Class Identity & Schedule Info */}
                <div className="flex-1 flex flex-col justify-between gap-5 xl:pr-6">
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-base font-bold text-on-surface">
                        Thông tin lớp học phần
                      </h3>
                      <p className="text-xs text-on-surface-variant mt-0.5">
                        Lịch học do trung tâm sắp xếp cố định theo lớp.
                      </p>
                    </div>

                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
                      {effectiveStudentCode && (
                        <div className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#F8FAFC] dark:bg-white/[0.03] p-3.5">
                          <dt className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                            Mã học viên
                          </dt>
                          <dd className="mt-1 font-mono text-sm font-bold text-[#0A54C2] dark:text-[#8EC5FF] tabular-nums">
                            {effectiveStudentCode}
                          </dd>
                        </div>
                      )}
                      <div className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#F8FAFC] dark:bg-white/[0.03] p-3.5">
                        <dt className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                          Mã lớp
                        </dt>
                        <dd className="mt-1 font-mono text-sm font-bold text-on-surface">
                          {classCode || (isSelfPaced ? 'Tự học theo lộ trình' : 'Đang chờ xếp lớp')}
                        </dd>
                      </div>
                      {classStartDate && (
                        <div className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#F8FAFC] dark:bg-white/[0.03] p-3.5">
                          <dt className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                            Ngày khai giảng
                          </dt>
                          <dd className="mt-1 font-semibold tabular-nums text-on-surface">
                            {formatDateVi(classStartDate)}
                          </dd>
                        </div>
                      )}
                      <div className="rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#F8FAFC] dark:bg-white/[0.03] p-3.5">
                        <dt className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                          Khung giờ học
                        </dt>
                        <dd className="mt-1 font-semibold text-on-surface">
                          {classTimeDisplay || (isSelfPaced ? 'Chủ động 24/7' : 'Trung tâm đang sắp xếp')}
                        </dd>
                      </div>
                    </dl>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <Link
                        href={`/dashboard/learn/${encodeURIComponent(course.id)}`}
                        className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] px-5 text-xs sm:text-sm font-semibold text-white transition-colors no-underline"
                      >
                        <span className="material-symbols-outlined text-[18px]">play_arrow</span>
                        Vào học bài
                      </Link>
                      {classMeetLink && (
                        <button
                          type="button"
                          onClick={() => handleOpenMeet(classMeetLink)}
                          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#C5DFF8] dark:border-[#244975] bg-[#F3F8FF] dark:bg-[#132A47]/60 px-4 text-xs sm:text-sm font-semibold text-[#0A54C2] dark:text-[#8EC5FF] hover:bg-[#EAF3FD] transition-colors"
                        >
                          <span className="material-symbols-outlined text-[18px]">videocam</span>
                          Tham gia Google Meet
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (settings?.contact_zalo) {
                            window.open(settings.contact_zalo, '_blank');
                          } else {
                            MySwal.fire({
                              icon: 'info',
                              title: 'Liên hệ học vụ',
                              text: 'Vui lòng gửi phản hồi lịch học hoặc nhắn bộ phận học vụ qua trang Hỗ trợ.',
                            });
                          }
                        }}
                        className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#DCE6F2] dark:border-white/10 bg-white dark:bg-white/[0.04] px-4 text-xs font-semibold text-[#475569] dark:text-slate-200 hover:border-[#0A54C2]/40 hover:text-[#0A54C2] transition-colors"
                      >
                        <span className="material-symbols-outlined text-[17px]">support_agent</span>
                        Nhắn Zalo học vụ
                      </button>
                    </div>
                  </div>

                  {/* Schedule conflict guidance (TQ Academy 2.0) */}
                  <div className="pt-4 border-t border-[#EBF0F6] dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2 text-xs text-on-surface-variant">
                      <span
                        className="material-symbols-outlined text-[#0A54C2] dark:text-[#7DC1FF] text-[17px] mt-0.5 shrink-0"
                        style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}
                      >
                        info
                      </span>
                      <p className="leading-relaxed">
                        Khung giờ chưa phù hợp? Gửi yêu cầu <strong>Báo lịch không phù hợp</strong> trong trang Lịch học để học vụ hỗ trợ chuyển lớp.
                      </p>
                    </div>
                    <Link
                      href={ROUTES.schedule}
                      className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[#DCE6F2] dark:border-white/10 bg-white dark:bg-white/[0.04] px-3 text-xs font-semibold text-[#0F2350] dark:text-slate-200 hover:border-[#0A54C2] hover:text-[#0A54C2] transition-colors whitespace-nowrap shrink-0 no-underline"
                    >
                      Báo lịch không phù hợp
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {reviewTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Đánh giá khóa học ${reviewTarget.title}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4"
          onClick={() => !reviewSaving && setReviewTarget(null)}
        >
          <form
            onSubmit={submitReview}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-outline-variant bg-surface p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-on-surface">Đánh giá khóa học</h2>
                <p className="text-xs text-on-surface-variant mt-0.5 line-clamp-2">
                  {reviewTarget.title}
                </p>
              </div>
              <button
                type="button"
                disabled={reviewSaving}
                onClick={() => setReviewTarget(null)}
                className="text-on-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div>
              <span className="block text-xs font-semibold text-on-surface-variant mb-2">
                Mức độ hài lòng
              </span>
              <div className="grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    aria-label={`${star} sao`}
                    className={`h-10 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                      star <= reviewRating
                        ? 'border-amber-400 bg-amber-50 text-amber-700 dark:border-amber-500/50 dark:bg-amber-950/40 dark:text-amber-300'
                        : 'border-outline-variant bg-surface-container-low text-on-surface-variant hover:border-amber-300'
                    }`}
                  >
                    <span
                      className="material-symbols-outlined text-[15px]"
                      style={{ fontVariationSettings: star <= reviewRating ? "'FILL' 1" : "'FILL' 0" }}
                    >
                      star
                    </span>
                    {star}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-on-surface-variant">
                Nhận xét (không bắt buộc)
              </span>
              <textarea
                rows={4}
                maxLength={1000}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Chia sẻ trải nghiệm học tập, giảng viên và tài liệu..."
                className="w-full rounded-xl border border-outline-variant bg-background p-3 text-sm text-on-surface focus:outline-none focus:border-primary"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant/70">
              <button
                type="button"
                disabled={reviewSaving}
                onClick={() => setReviewTarget(null)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-on-surface-variant hover:bg-surface-container"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={reviewSaving}
                className="rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors"
              >
                {reviewSaving ? 'Đang gửi…' : 'Gửi đánh giá'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
