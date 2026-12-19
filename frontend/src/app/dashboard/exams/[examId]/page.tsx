'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiFetch } from '@/components/schedule/types';

type ExamOption = { id: string; content: string; orderNo: number };
type ExamQuestionItem = {
  questionId: string;
  orderNo: number;
  points: number;
  prompt: string;
  options: ExamOption[];
};
type AttemptSummary = {
  id: string;
  attemptNo: number;
  status: string;
  score: number | null;
  passed: boolean | null;
  submittedAt: string | null;
};
type ExamDetailResponse = {
  exam: {
    id: string;
    courseId: string;
    courseTitle: string;
    title: string;
    description: string;
    durationMinutes: number;
    maxAttempts: number;
    passingScore: number;
    questions: ExamQuestionItem[];
  };
  attempts: AttemptSummary[];
  canAttempt: boolean;
};
type ReviewItem = {
  questionId: string;
  selectedOptionId: string | null;
  correctOptionId: string | null;
  isCorrect: boolean;
  pointsEarned: number;
  maxPoints: number;
  explanation: string;
};
type SubmitResponse = {
  success: boolean;
  attempt: AttemptSummary;
  maxScore: number;
  review: ReviewItem[];
};

export default function TakeExamPage() {
  const params = useParams();
  const examId = String(params?.examId || '');
  const [data, setData] = useState<ExamDetailResponse | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<SubmitResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!examId) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<ExamDetailResponse>(`/api/academic/exams/${encodeURIComponent(examId)}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải đề thi.');
    } finally {
      setLoading(false);
    }
  }, [examId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    setSubmitting(true);
    setError('');
    try {
      const payload = {
        answers: data.exam.questions.map((q) => ({
          questionId: q.questionId,
          selectedOptionId: answers[q.questionId] || '',
        })),
      };
      const res = await apiFetch<SubmitResponse>(`/api/academic/exams/${encodeURIComponent(examId)}/submit`, {
        method: 'POST',
        body: payload,
      });
      setResult(res);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể nộp bài thi.');
    } finally {
      setSubmitting(false);
    }
  }

  const reviewByQ = new Map((result?.review || []).map((r) => [r.questionId, r]));

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-5">
      <div>
        <Link href="/dashboard/my-courses" className="text-xs font-semibold text-[#146B34] hover:underline">
          ← Quay lại Lớp học của tôi
        </Link>
        <h1 className="text-xl sm:text-2xl font-bold text-on-surface mt-1">
          {data?.exam.title || 'Bài thi thử'}
        </h1>
        {data && (
          <p className="text-xs text-on-surface-variant mt-1">
            {data.exam.courseTitle} · {data.exam.durationMinutes} phút · Tối đa {data.exam.maxAttempts} lượt · Điểm đạt: {data.exam.passingScore}
          </p>
        )}
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-xl bg-red-50 text-red-700 border border-red-200 text-sm">
          {error}
        </div>
      )}

      {result && (
        <div className={`p-4 rounded-xl border ${result.attempt.passed ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
          <div className="font-bold text-base">
            Kết quả lượt #{result.attempt.attemptNo}: {result.attempt.score}/{result.maxScore} điểm — {result.attempt.passed ? 'ĐẠT' : 'CHƯA ĐẠT'}
          </div>
          <p className="text-xs mt-1">Xem chi tiết đáp án đúng và giải thích ở từng câu bên dưới.</p>
        </div>
      )}

      {loading ? (
        <div className="p-8 text-center text-sm text-on-surface-variant bg-surface rounded-xl border border-outline-variant/60">
          Đang tải đề thi...
        </div>
      ) : data ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          {data.exam.questions.map((q) => {
            const rev = reviewByQ.get(q.questionId);
            return (
              <div key={q.questionId} className="bg-surface rounded-xl border border-outline-variant/60 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-sm text-on-surface">
                    Câu {q.orderNo}. {q.prompt}
                  </div>
                  <span className="shrink-0 text-xs text-on-surface-variant">{q.points} điểm</span>
                </div>
                <div className="space-y-2">
                  {q.options.map((opt) => {
                    const checked = answers[q.questionId] === opt.id;
                    const isRight = rev && rev.correctOptionId === opt.id;
                    const isWrongChosen = rev && rev.selectedOptionId === opt.id && !rev.isCorrect;
                    return (
                      <label
                        key={opt.id}
                        className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-sm cursor-pointer transition-colors ${
                          isRight
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                            : isWrongChosen
                              ? 'border-red-400 bg-red-50 text-red-900'
                              : checked
                                ? 'border-[#146B34] bg-[#146B34]/5'
                                : 'border-outline-variant/60 hover:border-[#146B34]/40'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`q-${q.questionId}`}
                          value={opt.id}
                          checked={checked}
                          disabled={submitting || !data.canAttempt}
                          onChange={() => setAnswers((prev) => ({ ...prev, [q.questionId]: opt.id }))}
                        />
                        <span>{opt.content}</span>
                      </label>
                    );
                  })}
                </div>
                {rev?.explanation && (
                  <p className="text-xs text-on-surface-variant bg-surface-container-low p-2.5 rounded-lg">
                    Giải thích: {rev.explanation}
                  </p>
                )}
              </div>
            );
          })}

          <div className="flex items-center justify-between gap-3 pt-2">
            <span className="text-xs text-on-surface-variant">
              Đã làm {data.attempts.length}/{data.exam.maxAttempts} lượt
            </span>
            {data.canAttempt ? (
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-[#146B34] hover:bg-[#0F5428] text-white text-sm font-bold disabled:opacity-50"
              >
                {submitting ? 'Đang chấm bài...' : 'Nộp bài thi'}
              </button>
            ) : (
              <span className="text-xs font-bold text-amber-700">Bạn đã hết lượt làm bài thi này.</span>
            )}
          </div>
        </form>
      ) : null}
    </div>
  );
}
