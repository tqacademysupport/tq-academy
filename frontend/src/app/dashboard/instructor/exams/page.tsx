'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { ROUTES } from '@/lib/constants'
import { readQuery, writeQuery } from '@/lib/urlQuery'
import { useCourses } from '@/hooks/useCourses'
import { useRole } from '@/context/RoleContext'
import { asList, lmsFetch, LmsApiError } from '@/lib/lmsFetch'
import QuestionBankTab from '@/components/assessment/QuestionBankTab'
import ExamGradingTab from '@/components/assessment/ExamGradingTab'
import QuestionBankPickerModal from '@/components/assessment/QuestionBankPickerModal'
import ExamDesignStudioModal from '@/components/assessment/ExamDesignStudioModal'
import {
  ApiErrorBlock, EmptyBlock, SkeletonBlock, btnGhost, btnPrimary, inputCls,
} from '@/components/ui/StateBlocks'

type ExamStatus = 'DRAFT' | 'PUBLISHED' | 'CLOSED' | 'ARCHIVED'

interface ManagedExam {
  id: string
  courseId: string
  title: string
  durationMinutes: number
  maxAttempts: number
  passingScore: number
  status: string
  purpose?: string | null
  scheduleId?: string | null
  shuffleQuestions?: boolean
  shuffleOptions?: boolean
  showExplanation?: string | boolean
  releasePolicy?: string | null
  weight?: number
  availableFrom?: string | null
  availableUntil?: string | null
  variantCount?: number
  publishedVersion?: number
  drawRule?: string | { count?: number; difficulty?: string; categoryId?: string }[] | { count?: number; difficulty?: string; categoryId?: string } | null
  course?: { id: string; title: string }
  _count?: { questions: number; attempts: number }
}

interface ScheduleLite { id: string; code?: string; name: string; course?: { id: string } ; courseId?: string }

type TabKey = 'exams' | 'bank' | 'grading'
const TABS: { key: TabKey; label: string; icon: string }[] = [
  { key: 'exams', label: 'Đề thi & Cấu hình', icon: 'assignment' },
  { key: 'bank', label: 'Ngân hàng câu hỏi', icon: 'database' },
  { key: 'grading', label: 'Chấm thi & Công bố', icon: 'fact_check' },
]

const STATUS_UI: Record<string, { label: string; cls: string }> = {
  DRAFT: { label: 'Nháp', cls: 'bg-amber-100 text-[#B45309] dark:bg-amber-950/40 dark:text-amber-300' },
  PUBLISHED: { label: 'Đã công bố', cls: 'bg-emerald-100 text-[#146B34] dark:bg-emerald-950/40 dark:text-emerald-300' },
  CLOSED: { label: 'Đã đóng', cls: 'bg-rose-100 text-[#DC2626] dark:bg-rose-950/40 dark:text-rose-300' },
  ARCHIVED: { label: 'Lưu trữ', cls: 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300' },
}
const NEXT_STATUS: Record<string, { to: ExamStatus; label: string } | undefined> = {
  DRAFT: { to: 'PUBLISHED', label: 'Công bố đề' },
  PUBLISHED: { to: 'CLOSED', label: 'Đóng đề' },
  CLOSED: { to: 'ARCHIVED', label: 'Lưu trữ' },
}
const PURPOSE_LABEL: Record<string, string> = { PRACTICE: 'Luyện tập', PLACEMENT: 'Xếp trình độ', MIDTERM: 'Giữa kỳ', FINAL: 'Cuối kỳ' }
const RELEASE_LABEL: Record<string, string> = { IMMEDIATE: 'Công bố ngay khi chấm xong', MANUAL: 'Giảng viên công bố thủ công' }
const EXPLANATION_LABEL: Record<string, string> = { AFTER_RELEASE: 'Sau khi công bố điểm', AFTER_SUBMIT: 'Sau khi nộp bài', NEVER: 'Không hiển thị' }

function formatSchedule(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })
}

function toLocalInput(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function parseFirstDrawRule(raw: ManagedExam['drawRule']): { count?: number; difficulty?: string } {
  if (!raw) return {}
  let val: unknown = raw
  if (typeof raw === 'string') {
    try { val = JSON.parse(raw) } catch { return {} }
  }
  if (Array.isArray(val) && val[0] && typeof val[0] === 'object') return val[0] as { count?: number; difficulty?: string }
  if (val && typeof val === 'object') return val as { count?: number; difficulty?: string }
  return {}
}

export default function InstructorExamsPage() {
  const { user, role } = useRole()
  const { courses } = useCourses({ status: 'active' })
  const myCourses = role === 'INSTRUCTOR' ? courses.filter((c) => c.instructorId === user?.id) : courses

  const [tab, setTab] = useState<TabKey>('exams')
  const [exams, setExams] = useState<ManagedExam[]>([])
  const [schedules, setSchedules] = useState<ScheduleLite[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<{ status?: number; message: string } | null>(null)
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const [formExam, setFormExam] = useState<ManagedExam | 'new' | null>(null)
  const [previewExam, setPreviewExam] = useState<ManagedExam | null>(null)
  const [activeExam, setActiveExam] = useState<ManagedExam | null>(null)
  const [pickerExam, setPickerExam] = useState<ManagedExam | null>(null)
  const [studioExam, setStudioExam] = useState<ManagedExam | null>(null)

  const loadExams = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setExams(asList<ManagedExam>(await lmsFetch('/api/admin/exams')))
    } catch (err) {
      const e = err as LmsApiError
      setError({ status: e.status, message: e.message || 'Không tải được danh sách đề thi.' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const qTab = readQuery('tab')
    if (qTab === 'exams' || qTab === 'bank' || qTab === 'grading') {
      setTab(qTab)
    }
    if (readQuery('action') === 'new') {
      setTab('exams')
      setFormExam('new')
    }
  }, [])

  useEffect(() => { void loadExams() }, [loadExams])
  useEffect(() => {
    if (exams.length === 0) return
    const qStudio = readQuery('studio')
    if (qStudio) {
      const matched = exams.find((ex) => ex.id === qStudio)
      if (matched) {
        setTab('exams')
        setStudioExam((prev) => prev || matched)
      }
    }
  }, [exams])
  useEffect(() => {
    lmsFetch('/api/admin/schedules').then((p) => setSchedules(asList<ScheduleLite>(p))).catch(() => setSchedules([]))
  }, [])

  const changeStatus = async (exam: ManagedExam, to: ExamStatus) => {
    setActionError(''); setNotice('')
    if (to === 'PUBLISHED' && !window.confirm('Công bố đề? Nội dung đề sẽ được đóng băng để sửa ngân hàng sau này không làm lệch đề đã thi.')) return
    setBusyId(exam.id)
    try {
      await lmsFetch(`/api/admin/exams/${encodeURIComponent(exam.id)}/status`, { method: 'PATCH', json: { status: to } })
      setNotice(`Đã chuyển "${exam.title}" sang ${STATUS_UI[to].label}.`)
      await loadExams()
    } catch (err) {
      const e = err as LmsApiError
      setActionError(
        e.code === 'INSUFFICIENT_QUESTIONS'
          ? 'Ngân hàng không đủ câu hỏi theo quy tắc rút. Hãy bổ sung câu hỏi hoặc giảm số câu cần rút rồi thử lại.'
          : e.message || 'Không đổi được trạng thái.',
      )
    } finally { setBusyId(null) }
  }

  const drawQuestions = async (exam: ManagedExam) => {
    setActionError(''); setNotice('')
    setBusyId(exam.id)
    try {
      await lmsFetch(`/api/admin/exams/${encodeURIComponent(exam.id)}/draw-questions`, { method: 'POST', json: {} })
      setNotice(`Đã rút câu hỏi ngẫu nhiên cho "${exam.title}".`)
      await loadExams()
    } catch (err) {
      const e = err as LmsApiError
      setActionError(
        e.code === 'INSUFFICIENT_QUESTIONS'
          ? 'Ngân hàng không đủ câu hỏi (INSUFFICIENT_QUESTIONS). Hãy bổ sung câu hỏi ở tab Ngân hàng câu hỏi.'
          : e.message || 'Không rút được câu hỏi.',
      )
    } finally { setBusyId(null) }
  }

  return (
    <div className="space-y-5 min-w-0">
      <div className="tq-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="academy-page-title text-on-surface">Đề thi &amp; Ngân hàng câu hỏi</h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
            Soạn đề, quản lý ngân hàng câu hỏi, chấm thi và công bố kết quả cho các khóa học bạn phụ trách.
          </p>
        </div>
        <Link
          href={ROUTES.competency}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 self-start sm:self-center rounded-xl border border-[#0A54C2]/30 bg-[#EAF2FF] px-3.5 text-xs font-bold text-[#0A54C2] transition-colors hover:bg-[#DCEBFE] dark:border-[#8EC5FF]/30 dark:bg-[#132A47] dark:text-[#8EC5FF]"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">analytics</span>
          Năng lực &amp; Khảo thí
        </Link>
      </div>

      <div role="tablist" aria-label="Đề thi và ngân hàng câu hỏi" className="flex gap-1 overflow-x-auto border-b border-[#E4EAF2] dark:border-white/10">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => {
              setTab(t.key)
              writeQuery({ tab: t.key })
            }}
            className={`shrink-0 inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs sm:text-sm font-bold ${
              tab === t.key ? 'border-[#0A54C2] text-[#0A54C2] dark:text-sky-300' : 'border-transparent text-[#5f6b7e] dark:text-slate-400 hover:text-[#1B2124] dark:hover:text-white'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'bank' && <QuestionBankTab courses={myCourses.map((c) => ({ id: c.id, title: c.title }))} />}
      {tab === 'grading' && <ExamGradingTab exams={exams} />}

      {tab === 'exams' && (
        <section className="space-y-4" aria-label="Đề thi và cấu hình">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-on-surface-variant tabular-nums">{exams.length} đề thi</p>
            <button type="button" className={btnPrimary} onClick={() => setFormExam('new')}>+ Tạo đề thi</button>
          </div>

          {notice && <div role="status" className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 text-xs font-semibold text-[#146B34] dark:text-emerald-200">{notice}</div>}
          {actionError && <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs font-semibold text-rose-800 dark:text-rose-200">{actionError}</div>}

          {loading ? (
            <SkeletonBlock rows={3} className="h-24" />
          ) : error ? (
            <ApiErrorBlock error={error} onRetry={() => void loadExams()} />
          ) : exams.length === 0 ? (
            <EmptyBlock icon="assignment_add" title="Chưa có đề thi nào (0)" hint="Tạo đề đầu tiên rồi thêm câu hỏi thủ công hoặc rút ngẫu nhiên từ ngân hàng." action={<button type="button" className={btnPrimary} onClick={() => setFormExam('new')}>+ Tạo đề thi</button>} />
          ) : (
            <ul className="space-y-3">
              {exams.map((exam) => {
                const st = STATUS_UI[exam.status] ?? { label: exam.status, cls: 'bg-slate-200 text-slate-700' }
                const next = NEXT_STATUS[exam.status]
                const busy = busyId === exam.id
                return (
                  <li key={exam.id} className="tq-card p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-primary">{exam.course?.title}</div>
                        <h3 className="text-sm sm:text-base font-bold text-on-surface dark:text-white break-words">{exam.title}</h3>
                        <p className="text-xs text-on-surface-variant tabular-nums">
                          {exam._count?.questions ?? 0} câu hỏi · {exam.durationMinutes} phút · {exam._count?.attempts ?? 0} lượt làm · tối đa {exam.maxAttempts} lượt
                          {exam.purpose ? ` · ${PURPOSE_LABEL[exam.purpose] || exam.purpose}` : ''}
                        </p>
                        <p className="text-[11px] text-on-surface-variant">
                          {RELEASE_LABEL[exam.releasePolicy || 'MANUAL'] || exam.releasePolicy}
                          {exam.shuffleQuestions ? ' · Xáo câu' : ''}{exam.shuffleOptions ? ' · Xáo đáp án' : ''}{exam.showExplanation && exam.showExplanation !== 'NEVER' ? ' · Hiện giải thích' : ''}
                        </p>
                        <p className="text-[11px] font-semibold text-[#17325C] dark:text-[#8EC5FF] tabular-nums break-words">
                          Trọng số ×{exam.weight ?? 1}
                          {(exam.variantCount ?? 1) > 1 ? ` · ${exam.variantCount} mã đề` : ''}
                          {(exam.publishedVersion ?? 0) > 0 ? ` · Phiên bản v${exam.publishedVersion} · Đã đóng băng` : ''}
                          {exam.availableFrom ? ` · Mở ${formatSchedule(exam.availableFrom)}` : ''}
                          {exam.availableUntil ? ` · Đóng ${formatSchedule(exam.availableUntil)}` : ''}
                        </p>
                      </div>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${st.cls}`}>{st.label}</span>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1 border-t border-outline-variant">
                      <button type="button" className={btnGhost} onClick={() => setPreviewExam(exam)}>Xem trước như học viên</button>
                      <button type="button" className={btnGhost} onClick={() => setStudioExam(exam)}>Thiết kế đề (Studio)</button>
                      {exam.status === 'DRAFT' && (
                        <>
                          <button type="button" className={btnGhost} onClick={() => setFormExam(exam)}>Cấu hình</button>
                          <button type="button" className={btnGhost} onClick={() => setActiveExam(exam)}>+ Thêm câu hỏi</button>
                          <button type="button" className={btnGhost} onClick={() => setPickerExam(exam)}>Dựng đề (Quản lý câu hỏi)</button>
                          <button type="button" className={btnGhost} disabled={busy} onClick={() => void drawQuestions(exam)}>Rút câu ngẫu nhiên</button>
                        </>
                      )}
                      {next && (
                        <button type="button" disabled={busy} onClick={() => void changeStatus(exam, next.to)} className={btnPrimary}>
                          {busy ? 'Đang xử lý...' : next.label}
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}

      {formExam && (
        <ExamFormModal
          exam={formExam === 'new' ? null : formExam}
          courses={myCourses.map((c) => ({ id: c.id, title: c.title }))}
          schedules={schedules}
          onClose={() => setFormExam(null)}
          onSaved={async () => { setFormExam(null); setNotice('Đã lưu cấu hình đề thi.'); await loadExams() }}
        />
      )}
      {studioExam && (
        <ExamDesignStudioModal
          exam={studioExam}
          onClose={() => setStudioExam(null)}
          onChanged={loadExams}
        />
      )}
      {previewExam && <PreviewModal exam={previewExam} onClose={() => setPreviewExam(null)} />}
      {pickerExam && (
        <QuestionBankPickerModal
          exam={pickerExam}
          onClose={() => setPickerExam(null)}
          onSaved={async () => { setNotice(`Đã lưu câu hỏi từ ngân hàng vào "${pickerExam.title}".`); await loadExams() }}
        />
      )}
      {activeExam && <AddQuestionModal exam={activeExam} onClose={() => setActiveExam(null)} onAdded={loadExams} />}
    </div>
  )
}

function ExamFormModal({
  exam, courses, schedules, onClose, onSaved,
}: {
  exam: ManagedExam | null
  courses: { id: string; title: string }[]
  schedules: ScheduleLite[]
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [courseId, setCourseId] = useState(exam?.courseId || courses[0]?.id || '')
  const [title, setTitle] = useState(exam?.title || '')
  const [purpose, setPurpose] = useState(exam?.purpose || 'PRACTICE')
  const [scheduleId, setScheduleId] = useState(exam?.scheduleId || '')
  const [durationMinutes, setDurationMinutes] = useState(String(exam?.durationMinutes ?? 20))
  const [maxAttempts, setMaxAttempts] = useState(String(exam?.maxAttempts ?? 1))
  const [passingScore, setPassingScore] = useState(String(exam?.passingScore ?? 5))
  const [weight, setWeight] = useState(String(exam?.weight ?? 1))
  const [availableFrom, setAvailableFrom] = useState(toLocalInput(exam?.availableFrom))
  const [availableUntil, setAvailableUntil] = useState(toLocalInput(exam?.availableUntil))
  const firstRule = parseFirstDrawRule(exam?.drawRule)
  const [shuffleQuestions, setShuffleQuestions] = useState(exam?.shuffleQuestions ?? false)
  const [shuffleOptions, setShuffleOptions] = useState(exam?.shuffleOptions ?? false)
  const [showExplanation, setShowExplanation] = useState<string>(
    typeof exam?.showExplanation === 'string'
      ? exam.showExplanation
      : exam?.showExplanation === false
        ? 'NEVER'
        : 'AFTER_RELEASE',
  )
  const [releasePolicy, setReleasePolicy] = useState(exam?.releasePolicy || 'MANUAL')
  const [drawCount, setDrawCount] = useState(String(firstRule.count ?? ''))
  const [drawDifficulty, setDrawDifficulty] = useState(firstRule.difficulty || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const classOptions = schedules.filter((s) => !courseId || (s.course?.id || s.courseId) === courseId)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    if (!courseId || !title.trim()) return setError('Hãy chọn khóa học và nhập tên đề.')
    if (availableFrom && availableUntil && new Date(availableUntil) <= new Date(availableFrom)) return setError('Thời gian đóng đề phải sau thời gian mở đề.')
    if (Number(weight) < 0 || Number.isNaN(Number(weight))) return setError('Trọng số không hợp lệ.')
    setSaving(true)
    setError('')
    try {
      const body = {
        courseId,
        title: title.trim(),
        purpose,
        scheduleId: scheduleId || null,
        durationMinutes: Number(durationMinutes) || 20,
        maxAttempts: Number(maxAttempts) || 1,
        passingScore: Number(passingScore) || 0,
        weight: weight === '' ? 1 : Number(weight),
        availableFrom: availableFrom ? new Date(availableFrom).toISOString() : null,
        availableUntil: availableUntil ? new Date(availableUntil).toISOString() : null,
        shuffleQuestions,
        shuffleOptions,
        showExplanation,
        releasePolicy,
        drawRule: Number(drawCount) > 0 ? [{ count: Number(drawCount), ...(drawDifficulty ? { difficulty: drawDifficulty } : {}) }] : [],
        ...(exam ? {} : { status: 'DRAFT' }),
      }
      if (exam) await lmsFetch(`/api/admin/exams/${encodeURIComponent(exam.id)}`, { method: 'PUT', json: body })
      else await lmsFetch('/api/admin/exams', { method: 'POST', json: body })
      await onSaved()
    } catch (err) {
      setError((err as LmsApiError).message || 'Không lưu được đề thi.')
    } finally { setSaving(false) }
  }

  const lbl = 'block text-xs font-semibold text-[#1B2124] dark:text-slate-200'
  const chk = 'flex items-center gap-2 text-xs font-semibold text-[#1B2124] dark:text-slate-200'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4" role="dialog" aria-modal="true" aria-label="Cấu hình đề thi">
      <div className="fixed inset-0" onClick={() => !saving && onClose()} aria-hidden="true" />
      <form onSubmit={save} className="relative z-10 w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#111822] p-5 space-y-3 shadow-2xl">
        <h2 className="text-base font-bold text-[#1B2124] dark:text-white">{exam ? 'Cấu hình đề thi' : 'Tạo đề thi mới'}</h2>
        {error && <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-semibold text-rose-800 dark:text-rose-200">{error}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className={lbl}>Khóa học *
            <select className={`${inputCls} mt-1`} value={courseId} onChange={(e) => { setCourseId(e.target.value); setScheduleId('') }} required>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
          <label className={lbl}>Tên đề thi *
            <input className={`${inputCls} mt-1`} value={title} onChange={(e) => setTitle(e.target.value)} required />
          </label>
          <label className={lbl}>Mục đích
            <select className={`${inputCls} mt-1`} value={purpose} onChange={(e) => setPurpose(e.target.value)}>
              {Object.entries(PURPOSE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className={lbl}>Áp dụng cho lớp
            <select className={`${inputCls} mt-1`} value={scheduleId} onChange={(e) => setScheduleId(e.target.value)}>
              <option value="">Toàn khóa học</option>
              {classOptions.map((s) => <option key={s.id} value={s.id}>{(s.code ? `[${s.code}] ` : '') + s.name}</option>)}
            </select>
          </label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className={lbl}>Thời gian (phút)
            <input type="number" min="1" max="360" className={`${inputCls} mt-1 tabular-nums`} value={durationMinutes} onChange={(e) => setDurationMinutes(e.target.value)} />
          </label>
          <label className={lbl}>Số lượt tối đa
            <input type="number" min="1" max="20" className={`${inputCls} mt-1 tabular-nums`} value={maxAttempts} onChange={(e) => setMaxAttempts(e.target.value)} />
          </label>
          <label className={lbl}>Điểm đạt
            <input type="number" min="0" step="0.5" className={`${inputCls} mt-1 tabular-nums`} value={passingScore} onChange={(e) => setPassingScore(e.target.value)} />
          </label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className={lbl}>Trọng số
            <input type="number" min="0" step="0.1" className={`${inputCls} mt-1 tabular-nums`} value={weight} onChange={(e) => setWeight(e.target.value)} />
          </label>
          <label className={lbl}>Thời gian mở đề
            <input type="datetime-local" className={`${inputCls} mt-1`} value={availableFrom} onChange={(e) => setAvailableFrom(e.target.value)} />
          </label>
          <label className={lbl}>Thời gian đóng đề
            <input type="datetime-local" className={`${inputCls} mt-1`} value={availableUntil} onChange={(e) => setAvailableUntil(e.target.value)} />
          </label>
        </div>
        <fieldset className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <legend className="sr-only">Tùy chọn xáo trộn</legend>
          <label className={chk}><input type="checkbox" checked={shuffleQuestions} onChange={(e) => setShuffleQuestions(e.target.checked)} /> Xáo thứ tự câu</label>
          <label className={chk}><input type="checkbox" checked={shuffleOptions} onChange={(e) => setShuffleOptions(e.target.checked)} /> Xáo thứ tự đáp án</label>
        </fieldset>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className={lbl}>Hiển thị lời giải thích
            <select className={`${inputCls} mt-1`} value={showExplanation} onChange={(e) => setShowExplanation(e.target.value)}>
              {Object.entries(EXPLANATION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className={lbl}>Chính sách công bố kết quả
            <select className={`${inputCls} mt-1`} value={releasePolicy} onChange={(e) => setReleasePolicy(e.target.value)}>
              {Object.entries(RELEASE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        </div>
        <div className="rounded-xl border border-[#E4EAF2] dark:border-white/10 p-3 space-y-2">
          <p className="text-xs font-bold text-[#1B2124] dark:text-white">Quy tắc rút câu ngẫu nhiên (tùy chọn)</p>
          <div className="grid grid-cols-2 gap-3">
            <label className={lbl}>Số câu cần rút
              <input type="number" min="0" className={`${inputCls} mt-1 tabular-nums`} value={drawCount} onChange={(e) => setDrawCount(e.target.value)} placeholder="0 = không rút" />
            </label>
            <label className={lbl}>Độ khó
              <select className={`${inputCls} mt-1`} value={drawDifficulty} onChange={(e) => setDrawDifficulty(e.target.value)}>
                <option value="">Mọi độ khó</option>
                <option value="EASY">Dễ</option><option value="MEDIUM">Trung bình</option><option value="HARD">Khó</option>
              </select>
            </label>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t border-[#E4EAF2] dark:border-white/10">
          <button type="button" className={btnGhost} onClick={onClose}>Hủy</button>
          <button type="submit" disabled={saving} className={btnPrimary}>{saving ? 'Đang lưu...' : 'Lưu đề thi'}</button>
        </div>
      </form>
    </div>
  )
}

interface PreviewQuestion {
  id?: string
  questionId?: string
  prompt: string
  questionType?: string
  type?: string
  points: number
  options?: { id?: string; content: string }[]
}

function PreviewModal({ exam, onClose }: { exam: ManagedExam; onClose: () => void }) {
  const [questions, setQuestions] = useState<PreviewQuestion[] | null>(null)
  const [error, setError] = useState<{ status?: number; message: string } | null>(null)

  useEffect(() => {
    lmsFetch<any>(`/api/admin/exams/${encodeURIComponent(exam.id)}/preview`)
      .then((p) => setQuestions(p?.questions ?? p?.exam?.questions ?? asList(p)))
      .catch((err) => setError({ status: (err as LmsApiError).status, message: (err as LmsApiError).message }))
  }, [exam.id])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4" role="dialog" aria-modal="true" aria-label="Xem trước đề thi">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#111822] p-5 space-y-3 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#E4EAF2] dark:border-white/10 pb-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0A54C2] dark:text-[#8EC5FF]">Xem trước như học viên</p>
            <h2 className="text-base font-bold text-[#1B2124] dark:text-white">{exam.title}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4EAF2] dark:border-white/15">
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
        {error ? (
          <ApiErrorBlock error={error} />
        ) : !questions ? (
          <SkeletonBlock rows={3} className="h-20" />
        ) : questions.length === 0 ? (
          <EmptyBlock icon="quiz" title="Đề chưa có câu hỏi (0)" hint="Thêm câu hỏi thủ công hoặc rút ngẫu nhiên từ ngân hàng." />
        ) : (
          questions.map((q, i) => (
            <div key={q.id || q.questionId || i} className="rounded-xl border border-[#E4EAF2] dark:border-white/10 p-3.5 space-y-2">
              <p className="text-sm font-bold text-[#1B2124] dark:text-white break-words">Câu {i + 1}. {q.prompt} <span className="text-xs font-semibold text-[#5f6b7e] tabular-nums">({q.points}đ)</span></p>
              {q.options && q.options.length > 0 ? (
                <ul className="space-y-1.5">
                  {q.options.map((o, oi) => (
                    <li key={o.id || oi} className="rounded-lg border border-[#E4EAF2] dark:border-white/10 px-3 py-2 text-xs text-[#1B2124] dark:text-slate-200">
                      <span className="font-mono font-bold opacity-70 mr-2">{String.fromCharCode(65 + oi)}.</span>{o.content}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="rounded-lg border border-dashed border-[#E4EAF2] dark:border-white/15 px-3 py-4 text-xs italic text-[#77878F]">
                  {(q.questionType || q.type) === 'ESSAY' || (q.questionType || q.type) === 'PRACTICAL' ? 'Học viên nhập bài làm tự luận tại đây.' : 'Học viên nhập câu trả lời ngắn tại đây.'}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  )
}

function AddQuestionModal({ exam, onClose, onAdded }: { exam: ManagedExam; onClose: () => void; onAdded: () => Promise<void> }) {
  const [prompt, setPrompt] = useState('')
  const [points, setPoints] = useState('1')
  const [explanation, setExplanation] = useState('')
  const [optTexts, setOptTexts] = useState(['', '', '', ''])
  const [correctIdx, setCorrectIdx] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!prompt.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      const options = optTexts.map((t, i) => ({ content: t.trim(), isCorrect: i === correctIdx })).filter((o) => o.content)
      await lmsFetch(`/api/admin/exams/${encodeURIComponent(exam.id)}/questions`, {
        method: 'POST',
        json: { prompt: prompt.trim(), points: Number(points || 1), explanation: explanation.trim() || null, options },
      })
      setPrompt(''); setExplanation(''); setOptTexts(['', '', '', '']); setCorrectIdx(0)
      await onAdded()
    } catch (err) {
      setError((err as LmsApiError).message || 'Không thêm được câu hỏi.')
    } finally { setBusy(false) }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60" role="dialog" aria-modal="true" aria-label="Thêm câu hỏi vào đề">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <form onSubmit={submit} className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-outline-variant bg-surface p-5 space-y-3 shadow-2xl">
        <div className="flex items-center justify-between border-b border-outline-variant pb-3">
          <h2 className="text-sm sm:text-base font-bold text-on-surface dark:text-white">Thêm câu hỏi · {exam.title}</h2>
          <button type="button" onClick={onClose} className="text-xs text-on-surface-variant">Đóng</button>
        </div>
        <p className="text-[11px] text-on-surface-variant">Câu trắc nghiệm 1 đáp án. Muốn dùng nhiều dạng câu hỏi hơn, hãy soạn ở tab Ngân hàng câu hỏi rồi rút vào đề.</p>
        {error && <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-semibold text-rose-800 dark:text-rose-200">{error}</div>}
        <textarea rows={2} required value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Nội dung câu hỏi *" className={inputCls} />
        <div className="space-y-2">
          <div className="text-xs font-semibold text-on-surface-variant dark:text-slate-300">Các lựa chọn (chọn 1 đáp án đúng):</div>
          {optTexts.map((txt, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input type="radio" name="correctOpt" checked={correctIdx === idx} onChange={() => setCorrectIdx(idx)} aria-label={`Đáp án ${String.fromCharCode(65 + idx)} đúng`} />
              <input type="text" value={txt} onChange={(e) => setOptTexts((p) => p.map((v, i) => (i === idx ? e.target.value : v)))} placeholder={`Đáp án ${String.fromCharCode(65 + idx)}`} className={inputCls} />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input type="number" min="0.5" step="0.5" value={points} onChange={(e) => setPoints(e.target.value)} placeholder="Điểm" className={`${inputCls} tabular-nums`} />
          <input type="text" value={explanation} onChange={(e) => setExplanation(e.target.value)} placeholder="Giải thích (tùy chọn)" className={inputCls} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={btnGhost}>Xong</button>
          <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Đang lưu...' : 'Lưu câu hỏi'}</button>
        </div>
      </form>
    </div>
  )
}
