'use client';

import React, { useState } from 'react';
import Link from 'next/link';

import { useCourses } from '@/hooks/useCourses';
import { useRole } from '@/context/RoleContext';
import Swal from 'sweetalert2';
import withReactContent from 'sweetalert2-react-content';
const MySwal = withReactContent(Swal);

export default function MyCoursesPage() {
  const { courses, purchasedCourseIds, enrollments, isLoaded, updateEnrollmentProgress } = useCourses();
  const { settings } = useRole();
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);
  const [demoState, setDemoState] = useState<'idle' | 'playing' | 'finished'>('idle');

  const getYoutubeEmbedUrl = (url: string) => {
    if (!url) return null;
    // Check YouTube
    const ytRegExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const ytMatch = url.match(ytRegExp);
    if (ytMatch && ytMatch[2].length === 11) {
      return `https://www.youtube.com/embed/${ytMatch[2]}?start=0&end=15&controls=0&rel=0&disablekb=1`;
    }
    // Check Google Drive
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
    }, 15000); // Strictly stop after 15 seconds
  };

  const toggleExpand = (courseId: string) => {
    if (expandedCourseId === courseId) {
      setExpandedCourseId(null);
    } else {
      setExpandedCourseId(courseId);
      setDemoState('idle');
    }
  };

  if (!isLoaded) return <div role="status" className="rounded-2xl border border-outline-variant/30 bg-surface p-8 text-center text-on-surface-variant"><span className="material-symbols-outlined animate-spin mb-3 block text-3xl text-primary" aria-hidden="true">progress_activity</span>Đang tải khóa học của bạn...</div>;

  const myPurchasedCourses = courses.filter(course => purchasedCourseIds.has(course.id));

  const handleOpenMeet = (link: string) => {
    window.open(link, '_blank', 'noopener,noreferrer');
  };

  const handleToggleLesson = async (courseId: string, idx: number) => {
    const enrollment = enrollments.find(e => e.courseId === courseId);
    if (!enrollment) return;
    const current = enrollment.completedCurriculumIndexes || [];
    const newIndexes = current.includes(idx) ? current.filter(i => i !== idx) : [...current, idx];
    await updateEnrollmentProgress(courseId, enrollment.userId, newIndexes);
  };

  return (
    <div className="space-y-8">
      <div className="mb-6">
        <h1 className="academy-page-title text-on-surface">Khóa học của tôi</h1>
        <p className="text-on-surface-variant font-body-md mt-2">
          Theo dõi tiến độ học tập, lộ trình khóa học và thời khóa biểu ca học do trung tâm sắp xếp.
        </p>
      </div>

      {myPurchasedCourses.length === 0 ? (
        <div className="bg-surface p-12 rounded-xl border border-outline-variant/50 flex flex-col items-center justify-center text-center">
          <span className="material-symbols-outlined text-6xl text-outline mb-4">school</span>
          <h2 className="text-xl font-bold text-on-surface mb-2">Bạn chưa sở hữu khóa học nào</h2>
          <p className="text-on-surface-variant mb-6">Hãy đến Cửa hàng để khám phá và đăng ký các khóa học tuyệt vời.</p>
          <button onClick={() => window.location.href = '/dashboard/courses'} className="btn-primary px-6 py-3 rounded-xl font-bold">
            Khám phá Khóa học
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {myPurchasedCourses.map(course => {
            const isExpanded = expandedCourseId === course.id;
            const enrollment = enrollments.find(e => e.courseId === course.id);
            const completedCurriculumIndexes = enrollment?.completedCurriculumIndexes || [];
            const totalLessons = course.curriculum?.length || 0;
            const completedLessons = completedCurriculumIndexes.length;
            const progressPercentage = totalLessons === 0 ? 0 : Math.round((completedLessons / totalLessons) * 100);

            if (!isExpanded) {
              return (
                <div key={course.id} className="bg-surface p-4 rounded-xl border border-outline-variant/50 flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-6 hover:border-primary/50 transition-colors">
                  <div className="w-full sm:w-40 aspect-video rounded-xl overflow-hidden shrink-0">
                    <img src={course.thumbnail} alt={course.title} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 w-full sm:w-auto">
                    <h3 className="text-lg font-bold text-on-surface line-clamp-2">{course.title}</h3>
                    <p className="text-xs text-on-surface-variant mb-2 sm:mb-3">Trainer: {course.instructor}</p>
                    <div className="flex items-center gap-4">
                      <div className="flex-1">
                        <div className="flex justify-between items-end mb-1 text-xs">
                          <span className="font-bold text-on-surface">Tiến độ</span>
                          <span className="text-primary font-bold">{progressPercentage}%</span>
                        </div>
                        <div className="w-full bg-surface-variant/50 rounded-full h-1.5 overflow-hidden border border-outline-variant/20 shadow-inner">
                          <div className="bg-primary h-1.5 rounded-full" style={{ width: `${progressPercentage}%` }}></div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <button 
                    onClick={() => toggleExpand(course.id)}
                    className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-primary/10 text-primary font-bold hover:bg-primary hover:text-on-primary transition-colors whitespace-nowrap mt-2 sm:mt-0 text-center"
                  >
                    Vào Học
                  </button>
                </div>
              );
            }

            return (
              <div key={course.id} className="bg-surface p-6 md:p-8 rounded-xl border border-outline-variant/50 flex flex-col xl:flex-row gap-8 relative">
                <button 
                  onClick={() => setExpandedCourseId(null)}
                  className="absolute top-4 right-4 w-8 h-8 rounded-full bg-surface-variant/50 flex items-center justify-center text-on-surface-variant hover:text-white transition-colors z-50"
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
                            <div className="w-16 h-16 rounded-full bg-primary flex items-center justify-center text-white z-10">
                              <span className="material-symbols-outlined text-4xl">play_arrow</span>
                            </div>
                            <span className="z-10 mt-3 font-bold text-white tracking-wider">XEM DEMO (15 GIÂY)</span>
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
                              ></iframe>
                            );
                          }
                          return (
                            <video 
                              autoPlay
                              controls={false}
                              className="w-full h-full object-cover relative z-10 pointer-events-none"
                            >
                              <source src={course.videoDemo} type="video/mp4" />
                              Trình duyệt của bạn không hỗ trợ thẻ video.
                            </video>
                          );
                        })()}

                        {demoState === 'finished' && (
                          <div className="absolute inset-0 bg-black/90 flex flex-col items-center justify-center p-6 text-center z-30">
                            <div className="w-16 h-16 rounded-full bg-primary/20 flex items-center justify-center text-primary mb-4">
                              <span className="material-symbols-outlined text-4xl">lock</span>
                            </div>
                            <h3 className="text-xl font-bold text-white mb-2">Đã hết thời gian Demo</h3>
                            <p className="text-on-surface-variant text-sm mb-6 max-w-sm">
                              Khóa học này đang trong giai đoạn Live Class. Video trọn bộ sẽ được cập nhật sau khi Live Class kết thúc.
                            </p>
                          </div>
                        )}
                      </>
                    ) : (
                      <img src={course.thumbnail} alt={course.title} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                    )}
                    <div className="absolute top-2 left-2 px-3 py-1 rounded-full text-xs font-bold shadow-lg bg-primary/20 text-primary backdrop-blur-md pointer-events-none z-40">
                      Đã sở hữu
                    </div>
                  </div>
                  
                  <div>
                    <h2 className="text-xl font-bold text-on-surface mb-1">{course.title}</h2>
                    <p className="text-sm text-on-surface-variant mb-4">Người hướng dẫn: <span className="font-semibold text-primary">{course.instructor}</span></p>
                    
                    <div className="space-y-4 mb-4">
                      {/* Progress Bar */}
                      <div>
                        <div className="flex justify-between items-end mb-1">
                          <span className="text-sm font-bold text-on-surface">Tiến độ học tập</span>
                          <span className="text-primary font-bold text-lg leading-none">{progressPercentage}%</span>
                        </div>
                        <div className="w-full bg-surface-variant/50 rounded-full h-2.5 overflow-hidden border border-outline-variant/20 shadow-inner">
                          <div className="bg-primary h-2.5 rounded-full" style={{ width: `${progressPercentage}%` }}></div>
                        </div>
                      </div>

                      {/* Curriculum List */}
                      {totalLessons > 0 && (
                        <div className="bg-surface-variant/20 rounded-xl p-3 border border-outline-variant/30 space-y-2 max-h-40 overflow-y-auto custom-scrollbar">
                          <h4 className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">Lộ trình của bạn</h4>
                          {course.curriculum.map((lesson, idx) => {
                            const isCompleted = completedCurriculumIndexes.includes(idx);
                            return (
                              <div 
                                key={idx} 
                                className="flex items-start gap-2 cursor-pointer hover:bg-surface-variant/30 p-1.5 rounded-lg transition-colors"
                                onClick={() => handleToggleLesson(course.id, idx)}
                              >
                                <span className={`material-symbols-outlined text-[16px] mt-0.5 ${isCompleted ? 'text-green-500' : 'text-outline-variant'}`}>
                                  {isCompleted ? 'check_circle' : 'radio_button_unchecked'}
                                </span>
                                <span className={`text-sm select-none ${isCompleted ? 'text-on-surface-variant line-through opacity-70' : 'text-on-surface font-medium'}`}>
                                  {lesson}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-auto space-y-2">
              <div className="p-3 bg-surface-variant/30 rounded-xl border border-outline-variant/30 text-sm text-on-surface-variant mb-4">
                <p>Khóa học này được tổ chức dưới dạng <strong>Live Class (Google Meet)</strong>.</p>
                <p className="mt-1">Lịch ca học do trung tâm chủ động xếp cố định và hiển thị ở bảng bên cạnh.</p>
              </div>
              <button onClick={() => {
                if (settings?.contact_zalo) {
                  window.open(settings.contact_zalo, '_blank');
                } else {
                  MySwal.fire({ icon: 'info', title: 'Thông báo', text: 'Giảng viên chưa cấu hình số Zalo liên hệ.' });
                }
              }} className="w-full bg-[#0068FF] hover:bg-[#0068FF]/90 text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-colors shadow-md">
                <img src="https://img.icons8.com/color/48/zalo.png" alt="Zalo" className="w-5 h-5 bg-white rounded-full p-0.5" />
                Liên hệ Zalo Người hướng dẫn
              </button>
            </div>
          </div>

          {/* Right: Live Class Schedules (Read-only — assigned by center) */}
          <div className="flex-1 flex flex-col bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/20">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-tertiary/20 flex items-center justify-center text-tertiary">
                  <span className="material-symbols-outlined">video_camera_front</span>
                </div>
                <div>
                  <h3 className="text-lg font-bold text-on-surface">Lịch Ca học (Live Class)</h3>
                  <p className="text-sm text-on-surface-variant">Do trung tâm sắp xếp · Chế độ xem</p>
                </div>
              </div>
              <Link
                href="/dashboard/schedule"
                className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[15px]">calendar_month</span>
                Xem toàn bộ lịch học
              </Link>
            </div>

            {(() => {
              const assignedIds = new Set<string>([
                ...(enrollment?.registeredSchedules || []).map((s: any) => (typeof s === 'string' ? s : s?.id)).filter(Boolean),
                ...(enrollment?.registeredScheduleId ? [enrollment.registeredScheduleId] : []),
              ]);
              const assignedSchedules = (course.schedules || []).filter((s) => assignedIds.has(s.id));

              if (assignedSchedules.length > 0) {
                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {assignedSchedules.map((schedule) => (
                      <div key={schedule.id} className="p-4 rounded-2xl border bg-primary/5 border-primary/40 flex flex-col justify-between gap-3">
                        <div>
                          <div className="flex justify-between items-start gap-2 mb-2">
                            <div className="flex items-center gap-2 min-w-0">
                              {schedule.code && (
                                <span className="rounded bg-surface px-1.5 py-0.5 font-mono text-[11px] font-bold text-on-surface border border-outline-variant">
                                  {schedule.code}
                                </span>
                              )}
                              <h4 className="font-bold text-on-surface text-sm truncate">{schedule.name}</h4>
                            </div>
                            <span className="px-2 py-0.5 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold rounded-full flex items-center gap-1 shrink-0">
                              <span className="material-symbols-outlined text-[12px]">check_circle</span>
                              Đã xếp lịch
                            </span>
                          </div>

                          <div className="space-y-1">
                            <div className="flex items-center gap-2 text-[13px] text-on-surface-variant">
                              <span className="material-symbols-outlined text-[14px]">calendar_month</span>
                              <span className="font-medium">{schedule.days || 'Lịch cố định'}</span>
                            </div>
                            <div className="flex items-center gap-2 text-[13px] text-on-surface-variant">
                              <span className="material-symbols-outlined text-[14px]">schedule</span>
                              <span className="font-medium">Khung giờ: {schedule.time}</span>
                            </div>
                            {schedule.room && (
                              <div className="flex items-center gap-2 text-[13px] text-on-surface-variant">
                                <span className="material-symbols-outlined text-[14px]">meeting_room</span>
                                <span className="font-medium">{schedule.room}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {schedule.meetLink && (
                          <button
                            type="button"
                            onClick={() => handleOpenMeet(schedule.meetLink)}
                            className="w-full py-2 rounded-lg bg-blue-600/90 hover:bg-blue-500 text-white font-medium transition-all flex items-center justify-center gap-1.5 shadow-sm text-[13px]"
                          >
                            <img src="https://img.icons8.com/color/48/google-meet--v1.png" alt="Google Meet" className="w-4 h-4" />
                            Tham gia phòng học
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                );
              }

              return (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-6 rounded-2xl border border-dashed border-outline-variant bg-surface-variant/20 space-y-2">
                  <span className="material-symbols-outlined text-4xl text-outline">event_upcoming</span>
                  <p className="text-sm font-semibold text-on-surface">
                    Trung tâm đang sắp xếp ca học cho bạn ở khóa này
                  </p>
                  <p className="text-xs text-on-surface-variant max-w-md">
                    Ngay khi có lịch học chính thức, hệ thống sẽ gửi thông báo qua email và hiển thị chi tiết phòng học tại đây.
                  </p>
                </div>
              );
            })()}

            <div className="mt-auto pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-outline-variant/20">
              <div className="flex items-start gap-2.5 text-xs text-on-surface-variant">
                <span className="material-symbols-outlined text-tertiary text-[18px] mt-0.5 shrink-0">info</span>
                <p className="leading-relaxed">
                  Lịch học do trung tâm chủ động sắp xếp và thông báo qua email. Học viên không tự đổi ca trên hệ thống.
                </p>
              </div>
              <Link
                href="/contact"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-xs font-semibold text-on-surface hover:border-primary hover:text-primary transition-colors whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-[15px]">support_agent</span>
                Lịch chưa phù hợp? Liên hệ trung tâm xếp lịch mới
              </Link>
            </div>
          </div>
        </div>
        );
      })}
        </div>
      )}
    </div>
  );
}
