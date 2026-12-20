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
import MyCourseOrders from './MyCourseOrders';
import Swal from 'sweetalert2';
import withReactContent from 'sweetalert2-react-content';
const MySwal = withReactContent(Swal);

function CourseProgress({ progress }: { progress?: VerifiedProgress }) {
  const { verifiedSessionsCount, totalProgressSessions, progressPercent } = progress ?? {};
  const hasProgress = verifiedSessionsCount != null && totalProgressSessions != null && progressPercent != null;
  const label = hasProgress
    ? `${verifiedSessionsCount}/${totalProgressSessions} buổi đã hoàn thành · ${progressPercent}%`
    : 'Đang cập nhật tiến độ';

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-bold text-[#146B34] dark:text-emerald-300 tabular-nums">{label}</p>
      <div
        role="progressbar"
        aria-label="Tiến độ học tập"
        aria-valuenow={hasProgress ? progressPercent : undefined}
        aria-valuetext={label}
        className="h-1.5 overflow-hidden rounded-full bg-surface-variant/50"
      >
        <div className="h-full rounded-full bg-[#146B34]" style={{ width: `${progressPercent ?? 0}%` }} />
      </div>
      <p className="text-xs text-on-surface-variant">Tiến độ do giảng viên cập nhật</p>
    </div>
  );
}

export default function MyCoursesPage() {
  const { courses, purchasedCourseIds, enrollments, isLoaded } = useCourses();
  const { user, settings } = useRole();
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);
  const [demoState, setDemoState] = useState<'idle' | 'playing' | 'finished'>('idle');
  const [studentCode, setStudentCode] = useState<string | null>(null);
  const [myClasses, setMyClasses] = useState<StudentMyClassItem[]>([]);
  const [reviewTarget, setReviewTarget] = useState<{ id: string; title: string } | null>(null);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [reviewSaving, setReviewSaving] = useState<boolean>(false);

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setReviewSaving(true);
    try {
      const token = localStorage.getItem('tq_token');
      const res = await fetch(`/api/courses/${encodeURIComponent(reviewTarget.id)}/reviews`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ rating: reviewRating, comment: reviewComment.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        await MySwal.fire({ icon: 'error', title: 'Chưa gửi được đánh giá', text: data.error || 'Vui lòng thử lại.' });
      } else {
        setReviewTarget(null);
        setReviewComment('');
        setReviewRating(5);
        await MySwal.fire({ icon: 'success', title: 'Cảm ơn bạn đã đánh giá khóa học!', timer: 1800, showConfirmButton: false });
      }
    } catch {
      await MySwal.fire({ icon: 'error', title: 'Lỗi kết nối', text: 'Không thể gửi đánh giá lúc này.' });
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

  const effectiveStudentCode = studentCode || user?.studentCode || 'Đang cấp mã';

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
        <div className="h-20 rounded-xl bg-surface-container/60 animate-pulse" />
        <div className="h-36 rounded-xl bg-surface-container/50 animate-pulse" />
        <div className="h-36 rounded-xl bg-surface-container/50 animate-pulse" />
      </div>
    );
  }

  const myPurchasedCourses = courses.filter(course => purchasedCourseIds.has(course.id));

  const handleOpenMeet = (link: string) => {
    window.open(link, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-[#1B2124] dark:text-white">
              Lớp học của tôi
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#BBE4D5] dark:border-emerald-700/40 bg-[#E6F5F0] dark:bg-emerald-950/60 px-3 py-0.5 font-mono text-xs font-bold text-[#146B34] dark:text-emerald-300">
              Mã học viên: {effectiveStudentCode}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#4D595E] dark:text-slate-400 mt-1">
            Thông tin mã lớp, ngày khai giảng, khung giờ học và lộ trình của các khóa bạn đang theo học.
          </p>
        </div>
        <p className="text-xs text-[#4D595E] dark:text-slate-400 max-w-sm leading-relaxed sm:text-right">
          Giờ học chưa phù hợp? Vui lòng liên hệ <strong>giảng viên</strong> hoặc <strong>bộ phận học vụ</strong> để được hỗ trợ chuyển lớp.
        </p>
      </div>

      <MyCourseOrders />

      {myPurchasedCourses.length === 0 ? (
        <div className="bg-surface p-12 rounded-xl border border-outline-variant/50 flex flex-col items-center justify-center text-center">
          <span className="material-symbols-outlined text-6xl text-outline mb-4">school</span>
          <h2 className="text-xl font-bold text-on-surface mb-2">Bạn chưa ghi danh lớp học nào</h2>
          <p className="text-on-surface-variant mb-6 text-sm">
            Khám phá chương trình đào tạo và đặt mua khóa học phù hợp. Khóa học hiện ở đây sau khi được duyệt.
          </p>
          <SurfaceLink
            surface="storefront"
            href="/academy"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-6 py-2.5 text-sm font-bold text-white no-underline"
          >
            Khám phá Khóa học
          </SurfaceLink>
        </div>
      ) : (
        <div className="space-y-5">
          {myPurchasedCourses.map(course => {
            const isExpanded = expandedCourseId === course.id;
            const enrollment = enrollments.find(e => e.courseId === course.id);
            const assignedIds = new Set<string>([
              ...(enrollment?.registeredSchedules || []).map((s: any) => (typeof s === 'string' ? s : s?.id)).filter(Boolean),
              ...(enrollment?.registeredScheduleId ? [enrollment.registeredScheduleId] : []),
            ]);
            const assignedSchedules = (course.schedules || []).filter((s) => assignedIds.has(s.id));
            const primarySchedule = assignedSchedules.find((item) => item.id === enrollment?.registeredScheduleId)
              ?? assignedSchedules[0];
            const classes = myClassByCourseId.get(course.id) ?? [];
            const classInfo = classes.find((item) => item.scheduleId && item.scheduleId === enrollment?.registeredScheduleId)
              ?? classes.find((item) => item.scheduleId && assignedIds.has(item.scheduleId))
              ?? (assignedIds.size === 0 ? classes[0] : undefined);
            const progress = classInfo?.progressPercent != null ? classInfo : enrollment;
            const curriculum: unknown[] = Array.isArray(course.curriculum) ? course.curriculum : [];
            const roadmap = Array.from(
              { length: progress?.totalProgressSessions || curriculum.length },
              (_, index) => {
                const lesson = curriculum[index];
                const title = typeof lesson === 'object' && lesson !== null && 'title' in lesson ? lesson.title : lesson;
                return (typeof title === 'string' && title.trim()) || `Buổi ${index + 1}`;
              },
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
            const classTimeDisplay = [classDays, classTime].filter(Boolean).join(' · ') || 'Đang cập nhật lịch';
            const classMeetLink = classInfo?.meetLink || primarySchedule?.meetLink || '';
            const classTeacher = classInfo?.instructor || classTeacherName(primarySchedule, course.instructor);

            if (!isExpanded) {
              return (
                <div
                  key={course.id}
                  className="bg-surface p-4 sm:p-5 rounded-xl border border-outline-variant/60 flex flex-col gap-4 hover:border-[#146B34]/50 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-5">
                    <div className="w-full sm:w-40 aspect-video rounded-xl overflow-hidden shrink-0">
                      <img src={course.thumbnail} alt={course.title} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 w-full min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded border border-[#BBE4D5] dark:border-emerald-700/40 bg-[#E6F5F0] dark:bg-emerald-950/60 px-2 py-0.5 font-mono text-[11px] font-bold text-[#146B34] dark:text-emerald-300">
                          {classCode ? `Mã lớp: ${classCode}` : 'Đang chờ xếp lớp'}
                        </span>
                        <span className="rounded bg-surface-container px-2 py-0.5 font-mono text-[11px] font-semibold text-on-surface-variant">
                          Mã HV: {effectiveStudentCode}
                        </span>
                      </div>

                      <h3 className="text-base sm:text-lg font-bold text-on-surface line-clamp-2">{course.title}</h3>
                      <p className="text-xs text-on-surface-variant">Giảng viên: {classTeacher} · {deliveryModeLabel(course.deliveryMode)}</p>

                      {/* Key Class Details Strip */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                        <div className="rounded-lg border border-outline-variant/60 bg-surface-container/35 px-3 py-1.5 flex items-center gap-2">
                          <span className="material-symbols-outlined text-[15px] text-[#146B34] dark:text-emerald-300">
                            event
                          </span>
                          <span>
                            Khai giảng:{' '}
                            <strong className="text-on-surface tabular-nums">
                              {classStartDate ? formatDateVi(classStartDate) : 'Chưa cập nhật'}
                            </strong>
                          </span>
                        </div>
                        <div className="rounded-lg border border-outline-variant/60 bg-surface-container/35 px-3 py-1.5 flex items-center gap-2">
                          <span className="material-symbols-outlined text-[15px] text-[#146B34] dark:text-emerald-300">
                            schedule
                          </span>
                          <span className="truncate">
                            Khung giờ: <strong className="text-on-surface">{classTimeDisplay}</strong>
                          </span>
                        </div>
                      </div>

                      <CourseProgress progress={progress} />
                    </div>

                    <div className="flex sm:flex-col gap-2 w-full sm:w-auto shrink-0">
                      <Link
                        href={`/dashboard/learn/${encodeURIComponent(course.id)}`}
                        className="flex-1 sm:w-32 px-4 py-2 rounded-xl bg-[#0872b6] hover:bg-[#065d95] text-white text-xs sm:text-sm font-bold transition-colors text-center no-underline"
                      >
                        Vào học bài
                      </Link>
                      <button
                        type="button"
                        onClick={() => toggleExpand(course.id)}
                        className="flex-1 sm:w-32 px-4 py-2 rounded-xl bg-[#146B34] hover:bg-[#0F5428] text-white text-xs sm:text-sm font-bold transition-colors text-center"
                      >
                        Chi tiết lớp
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewTarget({ id: course.id, title: course.title });
                          setReviewRating(5);
                          setReviewComment('');
                        }}
                        className="flex-1 sm:w-32 px-4 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-bold hover:brightness-95 transition-colors text-center"
                      >
                        ★ Đánh giá
                      </button>
                      {classMeetLink && (
                        <button
                          type="button"
                          onClick={() => handleOpenMeet(classMeetLink)}
                          className="flex-1 sm:w-32 px-4 py-2 rounded-xl border border-[#146B34]/35 bg-[#E6F5F0] dark:bg-emerald-950/40 text-[#146B34] dark:text-emerald-300 text-xs font-bold hover:brightness-95 transition-colors text-center"
                        >
                          Vào Meet
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div key={course.id} className="bg-surface p-6 md:p-8 rounded-xl border border-outline-variant/60 flex flex-col xl:flex-row gap-8 relative">
                <button
                  type="button"
                  onClick={() => setExpandedCourseId(null)}
                  aria-label="Thu gọn"
                  className="absolute top-4 right-4 w-8 h-8 rounded-full bg-surface-variant/50 flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors z-50"
                >
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>

                {/* Left: Course Info */}
                <div className="w-full xl:w-1/3 flex flex-col gap-4 pt-4">
                  <div className="relative aspect-video rounded-2xl overflow-hidden border border-outline-variant/20 shadow-md bg-black group">
                    {course.videoDemo ? (
                      <>
                        {demoState === 'idle' && (
                          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center cursor-pointer bg-black/40 hover:bg-black/20 transition-colors" onClick={handlePlayDemo}>
                            <img src={course.thumbnail} alt="Thumbnail" loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover opacity-50" />
                            <div className="w-16 h-16 rounded-full bg-[#146B34] flex items-center justify-center text-white z-10">
                              <span className="material-symbols-outlined text-4xl">play_arrow</span>
                            </div>
                            <span className="z-10 mt-3 font-bold text-white tracking-wider text-xs">XEM DEMO (15 GIÂY)</span>
                          </div>
                        )}

                        {demoState === 'playing' && (() => {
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
                            <video autoPlay controls={false} className="w-full h-full object-cover relative z-10 pointer-events-none">
                              <source src={course.videoDemo} type="video/mp4" />
                            </video>
                          );
                        })()}

                        {demoState === 'finished' && (
                          <div className="absolute inset-0 bg-black/90 flex flex-col items-center justify-center p-6 text-center z-30">
                            <h3 className="text-base font-bold text-white mb-2">Đã hết thời gian Demo</h3>
                            <p className="text-slate-300 text-xs max-w-sm">
                              Khóa học này được tổ chức trực tiếp qua Google Meet và lưu trữ video sau mỗi buổi học.
                            </p>
                          </div>
                        )}
                      </>
                    ) : (
                      <img src={course.thumbnail} alt={course.title} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                    )}
                  </div>

                  <div className="space-y-3">
                    <h2 className="text-xl font-bold text-on-surface">{course.title}</h2>
                    <p className="text-sm text-on-surface-variant">
                      Giảng viên: <span className="font-semibold text-[#146B34] dark:text-emerald-300">{classTeacher}</span> · {deliveryModeLabel(course.deliveryMode)}
                    </p>

                    <CourseProgress progress={progress} />

                    {roadmap.length > 0 && (
                      <div className="bg-surface-variant/20 rounded-xl p-3 border border-outline-variant/30 space-y-1.5 max-h-48 overflow-y-auto custom-scrollbar">
                        <h4 className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1">Lộ trình của bạn</h4>
                        {roadmap.map((lesson, idx) => {
                          const isVerified = verifiedIndexes.has(idx);
                          return (
                            <div
                              key={idx}
                              className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 border-b border-outline-variant/30 p-1.5 last:border-b-0"
                            >
                              <span className="text-xs font-medium text-on-surface sm:text-sm">{lesson}</span>
                              <span className={`inline-flex items-center gap-1 text-xs ${isVerified ? 'text-emerald-700 dark:text-emerald-300' : 'text-on-surface-variant'}`}>
                                <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
                                  {isVerified ? 'check_circle' : 'pending'}
                                </span>
                                {isVerified ? 'Đã xác nhận' : 'Chưa xác nhận'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (settings?.contact_zalo) {
                        window.open(settings.contact_zalo, '_blank');
                      } else {
                        MySwal.fire({ icon: 'info', title: 'Liên hệ học vụ', text: 'Vui lòng nhắn giảng viên hoặc bộ phận học vụ qua trang Liên hệ để được hỗ trợ.' });
                      }
                    }}
                    className="w-full bg-[#0068FF] hover:bg-[#0068FF]/90 text-white py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors shadow-sm"
                  >
                    <span className="material-symbols-outlined text-[18px]">support_agent</span>
                    Liên hệ Zalo Giảng viên / Học vụ
                  </button>
                </div>

                {/* Right: Class Identity & Schedule Info */}
                <div className="flex-1 flex flex-col bg-surface-container-lowest p-5 sm:p-6 rounded-2xl border border-outline-variant/40 space-y-5">
                  <div>
                    <h3 className="text-lg font-bold text-on-surface">Thông tin lớp học phần của bạn</h3>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      Lịch học do trung tâm sắp xếp cố định theo lớp.
                    </p>
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
                    <div className="rounded-xl border border-outline-variant bg-surface p-3.5">
                      <dt className="text-[11px] font-semibold text-on-surface-variant">Mã học viên</dt>
                      <dd className="mt-1 font-mono text-sm font-bold text-[#146B34] dark:text-emerald-300">
                        {effectiveStudentCode}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-outline-variant bg-surface p-3.5">
                      <dt className="text-[11px] font-semibold text-on-surface-variant">Mã lớp</dt>
                      <dd className="mt-1 font-mono text-sm font-bold text-on-surface">
                        {classCode || 'Đang chờ xếp lớp'}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-outline-variant bg-surface p-3.5">
                      <dt className="text-[11px] font-semibold text-on-surface-variant">Ngày khai giảng</dt>
                      <dd className="mt-1 font-bold tabular-nums text-on-surface">
                        {classStartDate ? formatDateVi(classStartDate) : 'Chưa cập nhật'}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-outline-variant bg-surface p-3.5">
                      <dt className="text-[11px] font-semibold text-on-surface-variant">Khung giờ học</dt>
                      <dd className="mt-1 font-bold text-on-surface">
                        {classTimeDisplay}
                      </dd>
                    </div>
                  </dl>

                  {classMeetLink && (
                    <div>
                      <button
                        type="button"
                        onClick={() => handleOpenMeet(classMeetLink)}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-5 py-2.5 text-sm font-bold text-white transition-colors"
                      >
                        <span className="material-symbols-outlined text-[18px]">videocam</span>
                        Tham gia phòng học Google Meet
                      </button>
                    </div>
                  )}

                  {/* Concise guidance for unsuitable schedule */}
                  <div className="mt-auto pt-4 border-t border-outline-variant/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2 text-xs text-on-surface-variant">
                      <span className="material-symbols-outlined text-[#146B34] dark:text-emerald-300 text-[18px] mt-0.5 shrink-0">info</span>
                      <p className="leading-relaxed">
                        Nếu khung giờ học hiện tại chưa phù hợp, vui lòng liên hệ <strong>giảng viên</strong> hoặc <strong>bộ phận học vụ</strong> kèm mã học viên <strong>{effectiveStudentCode}</strong> để được hỗ trợ chuyển lớp.
                      </p>
                    </div>
                    <Link
                      href="/contact"
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-xs font-semibold text-on-surface hover:border-[#146B34] hover:text-[#146B34] transition-colors whitespace-nowrap shrink-0"
                    >
                      Liên hệ học vụ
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => !reviewSaving && setReviewTarget(null)}
        >
          <form
            onSubmit={submitReview}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-outline-variant bg-surface p-5 space-y-4"
          >
            <div>
              <h2 className="text-lg font-bold text-on-surface">Đánh giá khóa học</h2>
              <p className="text-xs text-on-surface-variant mt-0.5 line-clamp-2">{reviewTarget.title}</p>
            </div>
            <div>
              <span className="block text-xs font-bold text-on-surface-variant mb-1.5">Mức độ hài lòng</span>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    aria-label={`${star} sao`}
                    className={`rounded-lg border px-3 py-1.5 text-sm font-bold transition-colors ${
                      star <= reviewRating
                        ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                        : 'border-outline-variant text-on-surface-variant'
                    }`}
                  >
                    ★ {star}
                  </button>
                ))}
              </div>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-on-surface-variant">Nhận xét (không bắt buộc)</span>
              <textarea
                rows={4}
                maxLength={1000}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Chia sẻ trải nghiệm học tập, giảng viên và tài liệu..."
                className="w-full rounded-xl border border-outline-variant bg-surface-container/40 p-3 text-sm text-on-surface focus:outline-none focus:border-[#146B34]"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={reviewSaving}
                onClick={() => setReviewTarget(null)}
                className="rounded-xl border border-outline-variant px-4 py-2 text-xs font-bold text-on-surface"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={reviewSaving}
                className="rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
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
