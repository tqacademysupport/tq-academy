'use client'

import { useCallback, useEffect, useState } from 'react'
import { useCourses } from '@/hooks/useCourses'
import { useRole } from '@/context/RoleContext'

interface ManagedExam {
  id: string
  courseId: string
  title: string
  durationMinutes: number
  maxAttempts: number
  passingScore: number
  status: string
  course?: { id: string; title: string }
  _count?: { questions: number; attempts: number }
}

export default function InstructorExamsPage() {
  const { user, role } = useRole()
  const { courses } = useCourses({ status: 'active' })
  const myCourses = role === 'INSTRUCTOR'
    ? courses.filter((c) => c.instructorId === user?.id)
    : courses

  const [exams, setExams] = useState<ManagedExam[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // New exam form
  const [courseId, setCourseId] = useState('')
  const [title, setTitle] = useState('')
  const [durationMinutes, setDurationMinutes] = useState('20')
  const [maxAttempts, setMaxAttempts] = useState('2')
  const [passingScore, setPassingScore] = useState('5')

  // Add question modal
  const [activeExam, setActiveExam] = useState<ManagedExam | null>(null)
  const [prompt, setPrompt] = useState('')
  const [points, setPoints] = useState('1')
  const [explanation, setExplanation] = useState('')
  const [optTexts, setOptTexts] = useState(['', '', '', ''])
  const [correctIdx, setCorrectIdx] = useState(0)

  const loadExams = useCallback(async () => {
    setLoading(true)
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch('/api/admin/exams', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      const data = await res.json().catch(() => [])
      if (res.ok && Array.isArray(data)) setExams(data)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadExams()
  }, [loadExams])

  useEffect(() => {
    if (!courseId && myCourses.length > 0) setCourseId(myCourses[0].id)
  }, [courseId, myCourses])

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!courseId || !title.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch('/api/admin/exams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          courseId,
          title: title.trim(),
          durationMinutes: Number(durationMinutes || 20),
          maxAttempts: Number(maxAttempts || 1),
          passingScore: Number(passingScore || 5),
          status: 'PUBLISHED',
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Không tạo được đề thi.')
      setTitle('')
      await loadExams()
    } catch (err: any) {
      setError(err?.message || 'Không tạo được đề thi.')
    } finally {
      setBusy(false)
    }
  }

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeExam || !prompt.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      const token = localStorage.getItem('tq_token')
      const options = optTexts
        .map((text, idx) => ({ content: text.trim(), isCorrect: idx === correctIdx }))
        .filter((o) => o.content.length > 0)
      const res = await fetch(`/api/admin/exams/${encodeURIComponent(activeExam.id)}/questions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          prompt: prompt.trim(),
          points: Number(points || 1),
          explanation: explanation.trim() || null,
          options,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Không thêm được câu hỏi.')
      setPrompt('')
      setExplanation('')
      setOptTexts(['', '', '', ''])
      setCorrectIdx(0)
      await loadExams()
    } catch (err: any) {
      setError(err?.message || 'Không thêm được câu hỏi.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6 min-w-0">
      <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5">
        <h1 className="text-xl sm:text-2xl font-bold text-[#1B2124] dark:text-white">Quản lý Đề thi &amp; Câu hỏi trắc nghiệm</h1>
        <p className="text-xs sm:text-sm text-[#4D595E] dark:text-slate-400 mt-1">
          Tạo bài kiểm tra đếm giờ và ngân hàng câu hỏi chấm tự động cho các khóa học bạn phụ trách.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs font-semibold text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      <form onSubmit={handleCreateExam} className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#1B2124] dark:text-white">Tạo đề thi mới</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            required
            className="rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs sm:text-sm text-[#1B2124] dark:text-white"
          >
            {myCourses.map((c) => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </select>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Tên đề thi (VD: Kiểm tra cuối chương 1) *"
            className="rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs sm:text-sm text-[#1B2124] dark:text-white"
          />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-[#77878F] mb-1">Thời gian (phút)</label>
            <input type="number" min="1" max="360" value={durationMinutes} onChange={(e) => setDurationMinutes(e.target.value)} className="w-full rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-1.5 text-xs text-[#1B2124] dark:text-white" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#77878F] mb-1">Số lượt tối đa</label>
            <input type="number" min="1" max="20" value={maxAttempts} onChange={(e) => setMaxAttempts(e.target.value)} className="w-full rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-1.5 text-xs text-[#1B2124] dark:text-white" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#77878F] mb-1">Điểm đạt</label>
            <input type="number" min="0" step="0.5" value={passingScore} onChange={(e) => setPassingScore(e.target.value)} className="w-full rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-1.5 text-xs text-[#1B2124] dark:text-white" />
          </div>
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={busy || !courseId || !title.trim()} className="rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
            + Tạo đề thi
          </button>
        </div>
      </form>

      {loading ? (
        <div className="h-32 rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] animate-pulse" />
      ) : exams.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#111822] p-8 text-center text-xs text-[#77878F]">
          Chưa có đề thi nào.
        </div>
      ) : (
        <div className="space-y-3">
          {exams.map((exam) => (
            <div key={exam.id} className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#3385F0]">{exam.course?.title}</div>
                <h3 className="text-sm sm:text-base font-bold text-[#1B2124] dark:text-white">{exam.title}</h3>
                <p className="text-xs text-[#77878F]">
                  {exam._count?.questions ?? 0} câu hỏi · {exam.durationMinutes} phút · {exam._count?.attempts ?? 0} lượt làm
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveExam(exam)}
                className="rounded-xl bg-[#0872b6] hover:bg-[#065d95] px-4 py-2 text-xs font-bold text-white"
              >
                + Thêm câu hỏi
              </button>
            </div>
          ))}
        </div>
      )}

      {activeExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60" role="dialog" aria-modal="true">
          <div className="fixed inset-0" onClick={() => setActiveExam(null)} aria-hidden="true" />
          <form onSubmit={handleAddQuestion} className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#111822] p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#DBE6EB] dark:border-white/10 pb-3">
              <h2 className="text-sm sm:text-base font-bold text-[#1B2124] dark:text-white">Thêm câu hỏi · {activeExam.title}</h2>
              <button type="button" onClick={() => setActiveExam(null)} className="text-xs text-[#77878F]">Đóng</button>
            </div>
            <textarea
              rows={2}
              required
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Nội dung câu hỏi *"
              className="w-full rounded-xl border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs sm:text-sm text-[#1B2124] dark:text-white"
            />
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#4D595E] dark:text-slate-300">Các lựa chọn (chọn 1 đáp án đúng):</div>
              {optTexts.map((txt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input type="radio" name="correctOpt" checked={correctIdx === idx} onChange={() => setCorrectIdx(idx)} />
                  <input
                    type="text"
                    value={txt}
                    onChange={(e) => setOptTexts((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))}
                    placeholder={`Đáp án ${String.fromCharCode(65 + idx)}`}
                    className="flex-1 rounded-lg border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-1.5 text-xs text-[#1B2124] dark:text-white"
                  />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" min="0.5" step="0.5" value={points} onChange={(e) => setPoints(e.target.value)} placeholder="Điểm" className="rounded-lg border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-1.5 text-xs text-[#1B2124] dark:text-white" />
              <input type="text" value={explanation} onChange={(e) => setExplanation(e.target.value)} placeholder="Giải thích sau khi nộp (tùy chọn)" className="rounded-lg border border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-1.5 text-xs text-[#1B2124] dark:text-white" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setActiveExam(null)} className="rounded-xl border border-[#DBE6EB] dark:border-white/15 px-4 py-2 text-xs font-semibold">Xong</button>
              <button type="submit" disabled={busy} className="rounded-xl bg-[#146B34] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">Lưu câu hỏi</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
