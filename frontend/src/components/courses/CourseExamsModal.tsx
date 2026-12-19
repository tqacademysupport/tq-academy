'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/components/schedule/types';

type ExamRow = {
  id: string;
  title: string;
  durationMinutes: number;
  maxAttempts: number;
  passingScore: number;
  status: string;
  questionCount: number;
};

type DraftQuestion = {
  prompt: string;
  explanation: string;
  points: number;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correct: 'A' | 'B' | 'C' | 'D';
};

const emptyQuestion = (): DraftQuestion => ({
  prompt: '',
  explanation: '',
  points: 1,
  optionA: '',
  optionB: '',
  optionC: '',
  optionD: '',
  correct: 'A',
});

export default function CourseExamsModal({
  courseId,
  courseTitle,
  onClose,
}: {
  courseId: string;
  courseTitle: string;
  onClose: () => void;
}) {
  const [exams, setExams] = useState<ExamRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('20');
  const [maxAttempts, setMaxAttempts] = useState('3');
  const [passingScore, setPassingScore] = useState('1');
  const [questions, setQuestions] = useState<DraftQuestion[]>([emptyQuestion()]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<{ exams: ExamRow[] }>(`/api/courses/${encodeURIComponent(courseId)}/exams`);
      setExams(data.exams || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách đề thi.');
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    void load();
  }, [load]);

  function updateQ(index: number, patch: Partial<DraftQuestion>) {
    setQuestions((prev) => prev.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError('Vui lòng nhập tiêu đề đề thi.');
      return;
    }
    const payloadQuestions = questions.map((q) => {
      const opts = [
        { key: 'A', content: q.optionA.trim() },
        { key: 'B', content: q.optionB.trim() },
        { key: 'C', content: q.optionC.trim() },
        { key: 'D', content: q.optionD.trim() },
      ]
        .filter((o) => o.content.length > 0)
        .map((o) => ({ content: o.content, isCorrect: o.key === q.correct }));
      return {
        prompt: q.prompt.trim(),
        explanation: q.explanation.trim(),
        points: Number(q.points) || 1,
        options: opts,
      };
    });

    setBusy(true);
    setError('');
    try {
      await apiFetch(`/api/admin/courses/${encodeURIComponent(courseId)}/exams`, {
        method: 'POST',
        body: {
          title: title.trim(),
          durationMinutes: Number(durationMinutes) || 20,
          maxAttempts: Number(maxAttempts) || 3,
          passingScore: Number(passingScore) || 0,
          status: 'PUBLISHED',
          questions: payloadQuestions,
        },
      });
      setTitle('');
      setQuestions([emptyQuestion()]);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo đề thi.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-surface rounded-2xl border border-outline-variant w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-outline-variant flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-on-surface">Đề thi thử</h2>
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

          <form onSubmit={handleCreate} className="space-y-3 bg-surface-container-low p-4 rounded-xl border border-outline-variant/60">
            <h3 className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">Tạo đề thi mới</h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                placeholder="Tiêu đề đề thi *"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={busy}
                className="sm:col-span-2 rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface"
              />
              <input
                type="number"
                min={1}
                max={300}
                placeholder="Phút"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                disabled={busy}
                className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface"
              />
              <input
                type="number"
                min={1}
                max={20}
                placeholder="Số lượt"
                value={maxAttempts}
                onChange={(e) => setMaxAttempts(e.target.value)}
                disabled={busy}
                className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface"
              />
            </div>

            <div className="space-y-3">
              {questions.map((q, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-surface border border-outline-variant/60 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-on-surface-variant">Câu hỏi #{idx + 1}</span>
                    {questions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-xs text-red-600 font-semibold"
                      >
                        Xóa câu
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder="Nội dung câu hỏi *"
                    value={q.prompt}
                    onChange={(e) => updateQ(idx, { prompt: e.target.value })}
                    disabled={busy}
                    className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-1.5 text-sm text-on-surface"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input type="text" placeholder="Đáp án A *" value={q.optionA} onChange={(e) => updateQ(idx, { optionA: e.target.value })} disabled={busy} className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs text-on-surface" />
                    <input type="text" placeholder="Đáp án B *" value={q.optionB} onChange={(e) => updateQ(idx, { optionB: e.target.value })} disabled={busy} className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs text-on-surface" />
                    <input type="text" placeholder="Đáp án C" value={q.optionC} onChange={(e) => updateQ(idx, { optionC: e.target.value })} disabled={busy} className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs text-on-surface" />
                    <input type="text" placeholder="Đáp án D" value={q.optionD} onChange={(e) => updateQ(idx, { optionD: e.target.value })} disabled={busy} className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs text-on-surface" />
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="text-xs text-on-surface-variant flex items-center gap-1.5">
                      Đáp án đúng:
                      <select
                        value={q.correct}
                        onChange={(e) => updateQ(idx, { correct: e.target.value as DraftQuestion['correct'] })}
                        disabled={busy}
                        className="rounded border border-outline-variant bg-surface px-2 py-1 text-xs text-on-surface"
                      >
                        <option value="A">A</option>
                        <option value="B">B</option>
                        <option value="C">C</option>
                        <option value="D">D</option>
                      </select>
                    </label>
                    <input
                      type="text"
                      placeholder="Giải thích sau khi nộp (tùy chọn)"
                      value={q.explanation}
                      onChange={(e) => updateQ(idx, { explanation: e.target.value })}
                      disabled={busy}
                      className="flex-1 min-w-[200px] rounded-lg border border-outline-variant bg-surface px-2.5 py-1 text-xs text-on-surface"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setQuestions((prev) => [...prev, emptyQuestion()])}
                  className="px-3 py-1.5 rounded-lg border border-outline-variant text-xs font-semibold"
                >
                  + Thêm câu hỏi
                </button>
                <label className="text-xs text-on-surface-variant flex items-center gap-1">
                  Điểm đạt:
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={passingScore}
                    onChange={(e) => setPassingScore(e.target.value)}
                    disabled={busy}
                    className="w-16 rounded border border-outline-variant bg-surface px-2 py-1 text-xs text-on-surface"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-[#146B34] hover:bg-[#0F5428] text-white text-xs font-bold disabled:opacity-50"
              >
                {busy ? 'Đang tạo...' : 'Lưu & Công bố đề thi'}
              </button>
            </div>
          </form>

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
              Danh sách đề thi ({exams.length})
            </h3>
            {loading ? (
              <p className="text-xs text-on-surface-variant">Đang tải...</p>
            ) : exams.length === 0 ? (
              <p className="text-xs text-on-surface-variant">Chưa có đề thi thử nào.</p>
            ) : (
              exams.map((row) => (
                <div key={row.id} className="p-3 rounded-xl border border-outline-variant/60 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-on-surface">{row.title}</div>
                    <div className="text-xs text-on-surface-variant">
                      {row.questionCount} câu · {row.durationMinutes} phút · Tối đa {row.maxAttempts} lượt · Điểm đạt: {row.passingScore}
                    </div>
                  </div>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    {row.status === 'PUBLISHED' ? 'Công bố' : 'Nháp'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
