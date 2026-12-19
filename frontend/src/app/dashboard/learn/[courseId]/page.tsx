'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import CourseQaSection from '@/components/courses/CourseQaSection';
import { useParams } from 'next/navigation';
import { apiFetch } from '@/components/schedule/types';

type LessonProgressInfo = {
  status: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
  progress: number;
  startedAt: string | null;
  completedAt: string | null;
};

type LessonItem = {
  id: string;
  courseId: string;
  title: string;
  summary: string;
  videoUrl: string;
  notes: string;
  orderNo: number;
  durationMinutes: number | null;
  status: string;
  progress?: LessonProgressInfo;
};

type LessonsResponse = {
  lessons: LessonItem[];
  summary?: { completedCount: number; totalCount: number; percent: number };
};

type CourseExamItem = {
  id: string;
  title: string;
  durationMinutes: number;
  maxAttempts: number;
  passingScore: number;
  questionCount: number;
  canAttempt?: boolean;
  attempts?: Array<{ id: string; attemptNo: number; score: number | null; passed: boolean | null }>;
};

function toEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${v}`;
    }
    if (parsed.hostname === 'youtu.be') {
      const id = parsed.pathname.replace(/^\//, '');
      if (id) return `https://www.youtube.com/embed/${id}`;
    }
    if (parsed.hostname.includes('drive.google.com') && parsed.pathname.includes('/file/d/')) {
      const match = parsed.pathname.match(/\/file\/d\/([^/]+)/);
      if (match?.[1]) return `https://drive.google.com/file/d/${match[1]}/preview`;
    }
  } catch {}
  return null;
}

export default function LearnCoursePage() {
  const params = useParams();
  const courseId = String(params?.courseId || '');
  const [lessons, setLessons] = useState<LessonItem[]>([]);
  const [exams, setExams] = useState<CourseExamItem[]>([]);
  const [summary, setSummary] = useState<{ completedCount: number; totalCount: number; percent: number } | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!courseId) return;
    setLoading(true);
    setError('');
    try {
      const [data, examData] = await Promise.all([
        apiFetch<LessonsResponse>(`/api/courses/${encodeURIComponent(courseId)}/lessons`),
        apiFetch<{ exams: CourseExamItem[] }>(`/api/courses/${encodeURIComponent(courseId)}/exams`).catch(() => ({ exams: [] })),
      ]);
      setLessons(data.lessons || []);
      setExams(examData.exams || []);
      setSummary(data.summary ?? null);
      setActiveId((prev) => (prev && data.lessons.some((l) => l.id === prev) ? prev : data.lessons[0]?.id ?? null));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách bài học.');
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeLesson = lessons.find((l) => l.id === activeId) ?? lessons[0] ?? null;

  async function toggleCompleted(lesson: LessonItem) {
    const nextStatus = lesson.progress?.status === 'COMPLETED' ? 'NOT_STARTED' : 'COMPLETED';
    setBusyId(lesson.id);
    setError('');
    try {
      await apiFetch(`/api/academic/lessons/${encodeURIComponent(lesson.id)}/progress`, {
        method: 'PUT',
        body: { status: nextStatus },
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật tiến độ.');
    } finally {
      setBusyId(null);
    }
  }

  const embedUrl = activeLesson?.videoUrl ? toEmbedUrl(activeLesson.videoUrl) : null;

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/dashboard/my-courses" className="text-xs font-semibold text-[#146B34] hover:underline">
            ← Quay lại Lớp học của tôi
          </Link>
          <h1 className="text-xl sm:text-2xl font-bold text-on-surface mt-1">Bài giảng video tự học</h1>
        </div>
        {summary && (
          <div className="bg-surface border border-outline-variant/60 rounded-xl px-4 py-2.5 min-w-[220px]">
            <div className="flex items-center justify-between text-xs font-semibold text-on-surface-variant mb-1">
              <span>Tiến độ hoàn thành</span>
              <span>{summary.completedCount}/{summary.totalCount} bài ({summary.percent}%)</span>
            </div>
            <div className="h-2 rounded-full bg-surface-container-highest overflow-hidden">
              <div className="h-full bg-[#146B34] transition-all" style={{ width: `${summary.percent}%` }} />
            </div>
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-xl bg-red-50 text-red-700 border border-red-200 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-8 text-center text-sm text-on-surface-variant bg-surface rounded-xl border border-outline-variant/60">
          Đang tải danh sách bài học...
        </div>
      ) : lessons.length === 0 ? (
        <div className="p-8 text-center text-sm text-on-surface-variant bg-surface rounded-xl border border-outline-variant/60">
          Khóa học này chưa có bài video tự học nào được công bố.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-surface rounded-xl border border-outline-variant/60 p-4 sm:p-5 space-y-4">
            {activeLesson && (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                      Bài {activeLesson.orderNo}
                      {activeLesson.durationMinutes ? ` · ${activeLesson.durationMinutes} phút` : ''}
                    </span>
                    <h2 className="text-lg font-bold text-on-surface mt-0.5">{activeLesson.title}</h2>
                    {activeLesson.summary && (
                      <p className="text-sm text-on-surface-variant mt-1">{activeLesson.summary}</p>
                    )}
                  </div>
                  {activeLesson.progress && (
                    <button
                      type="button"
                      disabled={busyId === activeLesson.id}
                      onClick={() => void toggleCompleted(activeLesson)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors disabled:opacity-50 ${
                        activeLesson.progress.status === 'COMPLETED'
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          : 'bg-[#146B34] text-white hover:bg-[#0F5428]'
                      }`}
                    >
                      {busyId === activeLesson.id
                        ? 'Đang lưu...'
                        : activeLesson.progress.status === 'COMPLETED'
                          ? 'Đã hoàn thành ✓'
                          : 'Đánh dấu hoàn thành'}
                    </button>
                  )}
                </div>

                {activeLesson.videoUrl ? (
                  embedUrl ? (
                    <div className="aspect-video w-full rounded-xl overflow-hidden bg-black">
                      <iframe
                        src={embedUrl}
                        title={activeLesson.title}
                        className="w-full h-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/60 flex items-center justify-between gap-3">
                      <span className="text-sm text-on-surface truncate">{activeLesson.videoUrl}</span>
                      <a
                        href={activeLesson.videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 px-3 py-1.5 rounded-lg bg-[#146B34] text-white text-xs font-bold"
                      >
                        Mở video
                      </a>
                    </div>
                  )
                ) : (
                  <div className="p-6 rounded-xl bg-surface-container-low text-center text-xs text-on-surface-variant">
                    Bài học này chưa gắn liên kết video.
                  </div>
                )}

                {activeLesson.notes && (
                  <div className="border-t border-outline-variant/60 pt-4">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-on-surface-variant mb-2">
                      Ghi chú bài học
                    </h3>
                    <div className="text-sm text-on-surface whitespace-pre-wrap">{activeLesson.notes}</div>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="bg-surface rounded-xl border border-outline-variant/60 p-4 space-y-2 h-fit">
            <h3 className="text-sm font-bold text-on-surface mb-2">Danh sách bài học ({lessons.length})</h3>
            {lessons.map((lesson) => {
              const isActive = lesson.id === activeLesson?.id;
              const isDone = lesson.progress?.status === 'COMPLETED';
              return (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => setActiveId(lesson.id)}
                  className={`w-full text-left p-3 rounded-xl border transition-colors ${
                    isActive
                      ? 'border-[#146B34] bg-[#146B34]/5'
                      : 'border-outline-variant/50 hover:border-[#146B34]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-on-surface-variant">Bài {lesson.orderNo}</span>
                    {isDone && (
                      <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                        Xong
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-semibold text-on-surface mt-0.5 line-clamp-2">{lesson.title}</div>
                  {lesson.durationMinutes ? (
                    <div className="text-xs text-on-surface-variant mt-1">{lesson.durationMinutes} phút</div>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {exams.length > 0 && (
        <div className="bg-surface rounded-xl border border-outline-variant/60 p-4 sm:p-5 space-y-3">
          <h2 className="text-base font-bold text-on-surface">Đề thi thử ({exams.length})</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {exams.map((exam) => {
              const latest = exam.attempts?.[0];
              return (
                <div key={exam.id} className="p-3.5 rounded-xl border border-outline-variant/60 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-on-surface truncate">{exam.title}</div>
                    <div className="text-xs text-on-surface-variant mt-0.5">
                      {exam.questionCount} câu · {exam.durationMinutes} phút · {exam.attempts?.length ?? 0}/{exam.maxAttempts} lượt
                    </div>
                    {latest && (
                      <div className={`text-xs font-semibold mt-1 ${latest.passed ? 'text-emerald-700' : 'text-amber-700'}`}>
                        Lần gần nhất: {latest.score} điểm ({latest.passed ? 'Đạt' : 'Chưa đạt'})
                      </div>
                    )}
                  </div>
                  <Link
                    href={`/dashboard/exams/${exam.id}`}
                    className="shrink-0 px-3.5 py-2 rounded-xl bg-[#146B34] hover:bg-[#0F5428] text-white text-xs font-bold"
                  >
                    {exam.canAttempt === false ? 'Xem đề' : 'Làm bài thi'}
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {courseId && <CourseQaSection courseId={courseId} />}
    </div>
  );
}
