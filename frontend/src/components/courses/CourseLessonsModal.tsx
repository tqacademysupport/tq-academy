'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/components/schedule/types';

type LessonRow = {
  id: string;
  title: string;
  summary: string;
  videoUrl: string;
  notes: string;
  orderNo: number;
  durationMinutes: number | null;
  status: 'DRAFT' | 'PUBLISHED';
};

export default function CourseLessonsModal({
  courseId,
  courseTitle,
  onClose,
}: {
  courseId: string;
  courseTitle: string;
  onClose: () => void;
}) {
  const [lessons, setLessons] = useState<LessonRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<'PUBLISHED' | 'DRAFT'>('PUBLISHED');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<{ lessons: LessonRow[] }>(`/api/courses/${encodeURIComponent(courseId)}/lessons`);
      setLessons(data.lessons || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách bài học.');
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError('Vui lòng nhập tiêu đề bài học.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await apiFetch(`/api/admin/courses/${encodeURIComponent(courseId)}/lessons`, {
        method: 'POST',
        body: {
          title: title.trim(),
          videoUrl: videoUrl.trim(),
          durationMinutes: durationMinutes ? Number(durationMinutes) : null,
          notes: notes.trim(),
          status,
        },
      });
      setTitle('');
      setVideoUrl('');
      setDurationMinutes('');
      setNotes('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thêm bài học.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus(row: LessonRow) {
    setBusy(true);
    setError('');
    try {
      await apiFetch(`/api/admin/lessons/${encodeURIComponent(row.id)}`, {
        method: 'PUT',
        body: { status: row.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED' },
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(row: LessonRow) {
    setBusy(true);
    setError('');
    try {
      await apiFetch(`/api/admin/lessons/${encodeURIComponent(row.id)}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa bài học.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-surface rounded-2xl border border-outline-variant w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-outline-variant flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-on-surface">Bài video tự học</h2>
            <p className="text-xs text-on-surface-variant">{courseTitle}</p>
          </div>
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg border border-outline-variant text-xs font-semibold">
            Đóng
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-5">
          {error && (
            <div role="alert" className="p-3 rounded-xl bg-red-50 text-red-700 border border-red-200 text-xs">
              {error}
            </div>
          )}

          <form onSubmit={handleAdd} className="space-y-3 bg-surface-container-low p-4 rounded-xl border border-outline-variant/60">
            <h3 className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">Thêm bài học mới</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Tiêu đề bài học *"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={busy}
                className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface"
              />
              <input
                type="url"
                placeholder="Link video (YouTube, Google Drive, https://...)"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                disabled={busy}
                className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface"
              />
              <input
                type="number"
                min={1}
                max={1440}
                placeholder="Thời lượng (phút)"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                disabled={busy}
                className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface"
              />
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'PUBLISHED' | 'DRAFT')}
                disabled={busy}
                className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface"
              >
                <option value="PUBLISHED">Công bố ngay</option>
                <option value="DRAFT">Lưu nháp</option>
              </select>
            </div>
            <textarea
              rows={2}
              placeholder="Ghi chú / tài liệu kèm theo (tùy chọn)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={busy}
              className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-[#146B34] hover:bg-[#0F5428] text-white text-xs font-bold disabled:opacity-50"
            >
              {busy ? 'Đang lưu...' : '+ Thêm bài video'}
            </button>
          </form>

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
              Danh sách bài hiện có ({lessons.length})
            </h3>
            {loading ? (
              <p className="text-xs text-on-surface-variant">Đang tải...</p>
            ) : lessons.length === 0 ? (
              <p className="text-xs text-on-surface-variant">Chưa có bài học video nào.</p>
            ) : (
              lessons.map((row) => (
                <div key={row.id} className="p-3 rounded-xl border border-outline-variant/60 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-on-surface-variant">#{row.orderNo}</span>
                      <span className="text-sm font-semibold text-on-surface truncate">{row.title}</span>
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        row.status === 'PUBLISHED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {row.status === 'PUBLISHED' ? 'Công bố' : 'Nháp'}
                      </span>
                    </div>
                    {row.videoUrl && <p className="text-xs text-on-surface-variant truncate mt-0.5">{row.videoUrl}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void toggleStatus(row)}
                      className="px-2.5 py-1 rounded-lg border border-outline-variant text-xs font-semibold"
                    >
                      {row.status === 'PUBLISHED' ? 'Ẩn về nháp' : 'Công bố'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDelete(row)}
                      className="px-2.5 py-1 rounded-lg border border-red-200 text-red-600 text-xs font-semibold"
                    >
                      Xóa
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
