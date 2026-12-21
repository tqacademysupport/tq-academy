'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ROUTES } from '@/lib/constants'
import { asList, formatDateTimeVi, lmsFetch, LmsApiError } from '@/lib/lmsFetch'
import { ApiErrorBlock, EmptyBlock, SkeletonBlock, btnGhost, btnPrimary, inputCls } from '@/components/ui/StateBlocks'
import Spinner from '@/components/ui/Spinner'
import {
  APPEAL_STATUS_META,
  AUDIT_ACTION_META,
  GRADING_STATUS_META,
  NO_DATA_LABEL,
  STAGE_META,
  formatScoreRatio,
  formatStatNumber,
  normalizeAttemptRubricScores,
  normalizeGradingQueue,
  normalizeRubric,
  type AppealStatus,
  type AssessmentStage,
  type AttemptRubricScoresData,
  type CompetencyExamOption,
  type ExamAppealItem,
  type ExamQueueItem,
  type GradingQueueData,
  type RubricOption,
  type ScoreHistoryItem,
} from './competencyShared'

interface Props {
  courseId: string
  examId: string
  exams: CompetencyExamOption[]
  scoreHistory?: ScoreHistoryItem[]
  onExamMetaUpdated: () => Promise<void> | void
}

const round2 = (n: number) => Math.round(n * 100) / 100

export default function GradingAppealQueuePanel({
  courseId,
  examId,
  exams,
  scoreHistory: overviewScoreHistory = [],
  onExamMetaUpdated,
}: Props) {
  const [queueData, setQueueData] = useState<GradingQueueData | null>(null)
  const [rubrics, setRubrics] = useState<RubricOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<{ status?: number; message: string } | null>(null)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')

  // Filters
  const [appealFilter, setAppealFilter] = useState<'ALL' | 'OPEN' | 'RESOLVED'>('ALL')
  const [examFilter, setExamFilter] = useState<'ALL' | 'PENDING_MANUAL' | 'READY'>('ALL')

  // Active appeal editor
  const [openAppealId, setOpenAppealId] = useState<string | null>(null)
  // Active rubric grader attempt
  const [openAttemptId, setOpenAttemptId] = useState<string | null>(null)

  // Exam assessment-meta editor
  const selectedExam = useMemo(
    () => exams.find((e) => e.id === examId) || exams[0] || null,
    [exams, examId],
  )
  const [metaRubricId, setMetaRubricId] = useState('')
  const [metaStage, setMetaStage] = useState<AssessmentStage>('REGULAR')
  const [savingMeta, setSavingMeta] = useState(false)

  useEffect(() => {
    setMetaRubricId(selectedExam?.rubricId || '')
    setMetaStage(selectedExam?.assessmentStage || 'REGULAR')
  }, [selectedExam?.id, selectedExam?.rubricId, selectedExam?.assessmentStage])

  const loadQueue = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams({ type: 'ALL' })
      if (courseId) qs.set('courseId', courseId)
      if (examId) qs.set('examId', examId)
      const raw = await lmsFetch<any>(`/api/admin/grading-queue?${qs.toString()}`)
      setQueueData(normalizeGradingQueue(raw))
    } catch (err) {
      const e = err as LmsApiError
      setError({ status: e.status, message: e.message || 'Không tải được hàng chờ chấm & phúc khảo.' })
    } finally {
      setLoading(false)
    }
  }, [courseId, examId])

  const loadRubrics = useCallback(async () => {
    try {
      const qs = courseId ? `?courseId=${encodeURIComponent(courseId)}` : ''
      const raw = await lmsFetch<any>(`/api/admin/rubrics${qs}`)
      const list = asList<any>(raw).map(normalizeRubric).filter((r) => !r.isArchived)
      setRubrics(list)
    } catch {
      setRubrics([])
    }
  }, [courseId])

  useEffect(() => {
    void loadQueue()
  }, [loadQueue])

  useEffect(() => {
    void loadRubrics()
  }, [loadRubrics])

  const saveExamMeta = async () => {
    if (!selectedExam || savingMeta) return
    setSavingMeta(true)
    setActionError('')
    setNotice('')
    try {
      await lmsFetch(`/api/admin/exams/${encodeURIComponent(selectedExam.id)}/assessment-meta`, {
        method: 'PATCH',
        json: {
          rubricId: metaRubricId || null,
          assessmentStage: metaStage,
        },
      })
      setNotice(`Đã cập nhật cấu hình Rubric & giai đoạn (${STAGE_META[metaStage].shortLabel}) cho "${selectedExam.title}".`)
      await Promise.all([loadQueue(), Promise.resolve(onExamMetaUpdated())])
    } catch (err) {
      setActionError((err as LmsApiError).message || 'Không cập nhật được cấu hình Rubric/giai đoạn đề thi.')
    } finally {
      setSavingMeta(false)
    }
  }

  const visibleAppeals = useMemo(() => {
    const list = queueData?.appeals ?? []
    if (appealFilter === 'OPEN') return list.filter((a) => a.status === 'PENDING' || a.status === 'IN_REVIEW')
    if (appealFilter === 'RESOLVED') return list.filter((a) => a.status === 'RESOLVED' || a.status === 'REJECTED')
    return list
  }, [queueData?.appeals, appealFilter])

  const visibleExamQueue = useMemo(() => {
    const list = queueData?.examQueue ?? []
    if (examFilter === 'PENDING_MANUAL') return list.filter((e) => e.gradingStatus === 'PENDING_MANUAL')
    if (examFilter === 'READY') return list.filter((e) => e.gradingStatus === 'AUTO_GRADED' || e.gradingStatus === 'GRADED')
    return list
  }, [queueData?.examQueue, examFilter])

  const effectiveScoreHistory = useMemo(
    () => (queueData?.scoreHistory && queueData.scoreHistory.length > 0 ? queueData.scoreHistory : overviewScoreHistory),
    [queueData?.scoreHistory, overviewScoreHistory],
  )

  return (
    <div className="min-w-0 space-y-5">
      {notice && (
        <div role="status" className="rounded-xl border border-[#0E7A5F]/30 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-[#0E7A5F] dark:border-emerald-500/30 dark:bg-emerald-950/35 dark:text-[#6EE7A0]">
          {notice}
        </div>
      )}
      {actionError && (
        <div role="alert" className="rounded-xl border border-[#BE123C]/30 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-[#BE123C] dark:border-rose-500/30 dark:bg-rose-950/35 dark:text-rose-200">
          {actionError}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 animate-pulse rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)]" />
            ))}
          </div>
          <SkeletonBlock rows={3} className="h-24" />
        </div>
      ) : error ? (
        <ApiErrorBlock error={error} onRetry={() => void loadQueue()} />
      ) : !queueData ? (
        <EmptyBlock icon="fact_check" title="Chưa có dữ liệu hàng chờ" hint="Chọn khóa học hoặc đề thi ở thanh điều khiển phía trên." />
      ) : (
        <>
          {/* 4 Queue KPI Cards */}
          <section aria-label="Tổng quan hàng chờ chấm và phúc khảo" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="tq-kpi min-w-0 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">Chờ chấm tự luận</p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-amber-300">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">edit_note</span>
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#D97706] dark:text-amber-300">
                {queueData.summary.pendingManualExams}
              </p>
              <p className="mt-1 text-[11px] text-[var(--lms-ink-muted)]">Lượt thi có câu tự luận / thực hành</p>
            </div>

            <div className="tq-kpi min-w-0 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">Sẵn sàng công bố</p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EAF2FF] text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">publish</span>
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#0A54C2] dark:text-[#8EC5FF]">
                {queueData.summary.readyToReleaseExams}
              </p>
              <p className="mt-1 text-[11px] text-[var(--lms-ink-muted)]">Đã chấm xong, chờ công bố cho HV</p>
            </div>

            <div className="tq-kpi min-w-0 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">Phúc khảo đang mở</p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-[#BE123C] dark:bg-rose-500/15 dark:text-rose-300">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">rate_review</span>
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#BE123C] dark:text-rose-300">
                {queueData.summary.openAppeals}
              </p>
              <p className="mt-1 text-[11px] text-[var(--lms-ink-muted)]">Chờ xử lý &amp; đang xem xét</p>
            </div>

            <div className="tq-kpi min-w-0 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">Bài tập chờ chấm</p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EAF2FF] text-[#086FB5] dark:bg-[#132A47] dark:text-[#7DC1FF]">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">assignment_late</span>
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--lms-ink)]">
                {queueData.summary.pendingAssignments}
              </p>
              <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[var(--lms-ink-muted)]">
                <span>Bài tập lớp học</span>
                <Link href={ROUTES.instructor_grading} className="font-bold text-[#0A54C2] hover:underline dark:text-[#8EC5FF]">
                  Mở sổ điểm
                </Link>
              </div>
            </div>
          </section>

          {/* Exam Assessment Meta Config (Attach Rubric & PRE_TEST / POST_TEST) */}
          {selectedExam && (
            <section aria-label="Gắn Rubric và giai đoạn đánh giá cho đề thi" className="tq-card min-w-0 p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="tq-section-title">Cấu hình Rubric &amp; Giai đoạn đánh giá</h2>
                  <p className="text-xs text-[var(--lms-ink-muted)] break-words">
                    Đề đang chọn: <span className="font-semibold text-[var(--lms-ink)]">{selectedExam.title}</span> — gắn Rubric chấm tự luận và phân loại Pre-test / Post-test.
                  </p>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STAGE_META[selectedExam.assessmentStage].cls}`}>
                  {STAGE_META[selectedExam.assessmentStage].shortLabel}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end">
                <div className="min-w-0">
                  <label htmlFor="meta-rubric-select" className="mb-1 block text-xs font-semibold text-[var(--lms-ink)]">
                    Rubric chấm tự luận mặc định
                  </label>
                  <select
                    id="meta-rubric-select"
                    value={metaRubricId}
                    onChange={(e) => setMetaRubricId(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">Chưa gắn Rubric</option>
                    {rubrics.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title} ({r.criteria.length} tiêu chí)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="min-w-0">
                  <label htmlFor="meta-stage-select" className="mb-1 block text-xs font-semibold text-[var(--lms-ink)]">
                    Giai đoạn đánh giá (Trước / Sau)
                  </label>
                  <select
                    id="meta-stage-select"
                    value={metaStage}
                    onChange={(e) => setMetaStage(e.target.value as AssessmentStage)}
                    className={inputCls}
                  >
                    <option value="REGULAR">Đề định kỳ / thường (REGULAR)</option>
                    <option value="PRE_TEST">Pre-test — Đánh giá đầu vào</option>
                    <option value="POST_TEST">Post-test — Đánh giá đầu ra</option>
                  </select>
                </div>

                <button
                  type="button"
                  disabled={savingMeta}
                  onClick={() => void saveExamMeta()}
                  className={`${btnPrimary} inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap`}
                >
                  {savingMeta && <Spinner size={14} />}
                  Lưu cấu hình đề
                </button>
              </div>
            </section>
          )}

          {/* Section 1: Appeals Queue */}
          <section aria-label="Danh sách yêu cầu phúc khảo" className="tq-card min-w-0 space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="tq-section-title">Yêu cầu phúc khảo ({queueData.appeals.length})</h2>
                <p className="text-xs text-[var(--lms-ink-muted)]">
                  Tiếp nhận, xem xét và điều chỉnh điểm minh bạch có lưu vết lịch sử.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc phúc khảo">
                {([
                  ['ALL', 'Tất cả'],
                  ['OPEN', 'Đang mở'],
                  ['RESOLVED', 'Đã xử lý'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={appealFilter === key}
                    onClick={() => setAppealFilter(key)}
                    className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                      appealFilter === key
                        ? 'border-[#0A54C2] bg-[#0A54C2] !text-white'
                        : 'border-[var(--lms-border)] bg-[var(--lms-surface)] text-[var(--lms-ink-muted)] hover:border-[var(--lms-border-strong)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {visibleAppeals.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--lms-border-strong)] bg-[var(--lms-surface-subtle)]/40 p-6 text-center text-xs text-[var(--lms-ink-muted)]">
                Không có yêu cầu phúc khảo nào trong nhóm lọc hiện tại.
              </div>
            ) : (
              <ul className="space-y-3">
                {visibleAppeals.map((appeal) => {
                  const st = APPEAL_STATUS_META[appeal.status]
                  const isOpen = openAppealId === appeal.id
                  const isActionable = appeal.status === 'PENDING' || appeal.status === 'IN_REVIEW'
                  const effectiveScoreHistory = useMemo(
    () => (queueData?.scoreHistory && queueData.scoreHistory.length > 0 ? queueData.scoreHistory : overviewScoreHistory),
    [queueData?.scoreHistory, overviewScoreHistory],
  )

  return (
                    <li
                      key={appeal.id}
                      className="min-w-0 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-3.5 sm:p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[var(--lms-ink)]">{appeal.studentName}</span>
                            {appeal.studentCode && (
                              <span className="tq-badge font-mono">{appeal.studentCode}</span>
                            )}
                            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${st.cls}`}>
                              {st.label}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-[#0A54C2] dark:text-[#8EC5FF] break-words">
                            {appeal.examTitle}
                            {appeal.attemptNo ? ` · Lượt ${appeal.attemptNo}` : ''}
                            {appeal.courseTitle ? ` · ${appeal.courseTitle}` : ''}
                          </p>
                          <p className="text-xs text-[var(--lms-ink-muted)] tabular-nums">
                            Điểm cũ:{' '}
                            <strong className="text-[var(--lms-ink)]">
                              {formatScoreRatio(appeal.previousScore, appeal.totalPoints)}
                            </strong>
                            {appeal.revisedScore !== null && (
                              <>
                                {' → '}Điểm mới:{' '}
                                <strong className="text-[#0E7A5F] dark:text-[#6EE7A0]">
                                  {formatScoreRatio(appeal.revisedScore, appeal.totalPoints)}
                                </strong>
                              </>
                            )}
                            {appeal.createdAt && ` · Gửi lúc ${formatDateTimeVi(appeal.createdAt)}`}
                          </p>
                        </div>

                        {isActionable && (
                          <button
                            type="button"
                            onClick={() => setOpenAppealId(isOpen ? null : appeal.id)}
                            aria-expanded={isOpen}
                            className={isOpen ? btnGhost : btnPrimary}
                          >
                            {isOpen ? 'Thu gọn' : 'Xử lý phúc khảo'}
                          </button>
                        )}
                      </div>

                      <div className="rounded-lg bg-[var(--lms-surface-subtle)] px-3 py-2 text-xs text-[var(--lms-ink)] break-words">
                        <span className="font-bold text-[var(--lms-ink-muted)]">Lý do học viên: </span>
                        {appeal.reason || NO_DATA_LABEL}
                      </div>

                      {appeal.resolutionNote && (
                        <div className="rounded-lg border border-[var(--lms-border)] bg-[var(--lms-surface)] px-3 py-2 text-xs text-[var(--lms-ink)] break-words">
                          <span className="font-bold text-[#0E7A5F] dark:text-[#6EE7A0]">Phản hồi giảng viên: </span>
                          {appeal.resolutionNote}
                          {appeal.resolvedByName && (
                            <span className="ml-1 text-[11px] text-[var(--lms-ink-muted)]">
                              — {appeal.resolvedByName} ({formatDateTimeVi(appeal.resolvedAt)})
                            </span>
                          )}
                        </div>
                      )}

                      {isOpen && isActionable && (
                        <AppealResolutionForm
                          appeal={appeal}
                          onDone={async (msg) => {
                            setOpenAppealId(null)
                            setNotice(msg)
                            await Promise.all([loadQueue(), Promise.resolve(onExamMetaUpdated())])
                          }}
                        />
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          {/* Section 2: Exam Grading Queue + Inline Rubric Exam Grader */}
          <section aria-label="Lượt thi chờ chấm và công bố" className="tq-card min-w-0 space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="tq-section-title">Lượt thi chờ chấm &amp; công bố ({queueData.examQueue.length})</h2>
                <p className="text-xs text-[var(--lms-ink-muted)]">
                  Chấm câu tự luận trực tiếp theo tiêu chí Rubric và công bố kết quả ngay trong hàng chờ.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc lượt thi">
                {([
                  ['ALL', 'Tất cả'],
                  ['PENDING_MANUAL', 'Chờ chấm tự luận'],
                  ['READY', 'Sẵn sàng công bố'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={examFilter === key}
                    onClick={() => setExamFilter(key)}
                    className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                      examFilter === key
                        ? 'border-[#0A54C2] bg-[#0A54C2] !text-white'
                        : 'border-[var(--lms-border)] bg-[var(--lms-surface)] text-[var(--lms-ink-muted)] hover:border-[var(--lms-border-strong)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {visibleExamQueue.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--lms-border-strong)] bg-[var(--lms-surface-subtle)]/40 p-6 text-center text-xs text-[var(--lms-ink-muted)]">
                Không có lượt thi nào cần xử lý trong bộ lọc hiện tại.
              </div>
            ) : (
              <ul className="space-y-2.5">
                {visibleExamQueue.map((item) => {
                  const st = GRADING_STATUS_META[item.gradingStatus] ?? {
                    label: item.gradingStatus,
                    cls: 'bg-[var(--lms-surface-subtle)] text-[var(--lms-ink-muted)]',
                  }
                  const expanded = openAttemptId === item.attemptId
                  const effectiveScoreHistory = useMemo(
    () => (queueData?.scoreHistory && queueData.scoreHistory.length > 0 ? queueData.scoreHistory : overviewScoreHistory),
    [queueData?.scoreHistory, overviewScoreHistory],
  )

  return (
                    <li
                      key={item.attemptId}
                      className="min-w-0 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface)] overflow-hidden"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-[var(--lms-ink)]">{item.studentName}</p>
                            {item.studentCode && <span className="tq-badge font-mono">{item.studentCode}</span>}
                            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${st.cls}`}>
                              {st.label}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-[#0A54C2] dark:text-[#8EC5FF] break-words">
                            {item.examTitle} · Lượt {item.attemptNo}
                            {item.rubricTitle ? ` · Rubric: ${item.rubricTitle}` : ''}
                          </p>
                          <p className="text-[11px] text-[var(--lms-ink-muted)] tabular-nums">
                            Điểm hiện tại: <strong className="text-[var(--lms-ink)]">{formatScoreRatio(item.score, item.totalPoints)}</strong>
                            {' · '}Nộp: {formatDateTimeVi(item.submittedAt)}
                            {item.manualQuestionCount > 0 && (
                              <> · Tự luận: {item.gradedManualCount}/{item.manualQuestionCount} câu đã chấm</>
                            )}
                          </p>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setOpenAttemptId(expanded ? null : item.attemptId)}
                            aria-expanded={expanded}
                            className={expanded ? btnGhost : btnPrimary}
                          >
                            {expanded ? 'Đóng khung chấm' : 'Chấm Rubric / Công bố'}
                          </button>
                        </div>
                      </div>

                      {expanded && (
                        <RubricExamGrader
                          item={item}
                          rubrics={rubrics}
                          onChanged={async (msg) => {
                            setNotice(msg)
                            await Promise.all([loadQueue(), Promise.resolve(onExamMetaUpdated())])
                          }}
                        />
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          {/* Section 3: Score Adjustment History (Audit Log) */}
          <section aria-label="Lịch sử điều chỉnh điểm" className="tq-card min-w-0 overflow-hidden">
            <div className="border-b border-[var(--lms-border)] px-4 py-3.5 sm:px-5">
              <h2 className="tq-section-title">Lịch sử điều chỉnh điểm ({effectiveScoreHistory.length})</h2>
              <p className="text-xs text-[var(--lms-ink-muted)]">
                Nhật ký audit đầy đủ các thao tác chấm Rubric, phúc khảo và công bố điểm.
              </p>
            </div>

            {effectiveScoreHistory.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--lms-ink-muted)]">
                Chưa có lịch sử điều chỉnh điểm nào được ghi nhận.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-xs">
                  <thead className="border-b border-[var(--lms-border)] bg-[var(--lms-surface-subtle)] text-[var(--lms-ink-muted)]">
                    <tr>
                      <th className="px-4 py-2.5 font-bold">Học viên</th>
                      <th className="px-3 py-2.5 font-bold">Đề thi</th>
                      <th className="px-3 py-2.5 font-bold">Thao tác</th>
                      <th className="px-3 py-2.5 font-bold">Điểm cũ → Mới</th>
                      <th className="px-3 py-2.5 font-bold">Người chấm</th>
                      <th className="px-3 py-2.5 font-bold">Lý do</th>
                      <th className="px-4 py-2.5 font-bold text-right">Thời gian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--lms-border)]">
                    {effectiveScoreHistory.map((h) => {
                      const act = AUDIT_ACTION_META[h.action] ?? {
                        label: h.action || 'Điều chỉnh',
                        cls: 'bg-[var(--lms-surface-subtle)] text-[var(--lms-ink-muted)]',
                      }
                      const effectiveScoreHistory = useMemo(
    () => (queueData?.scoreHistory && queueData.scoreHistory.length > 0 ? queueData.scoreHistory : overviewScoreHistory),
    [queueData?.scoreHistory, overviewScoreHistory],
  )

  return (
                        <tr key={h.id} className="hover:bg-[var(--lms-surface-subtle)]/40">
                          <td className="px-4 py-2.5 font-semibold text-[var(--lms-ink)]">
                            {h.studentName || NO_DATA_LABEL}
                            {h.studentCode && (
                              <span className="block font-mono text-[10.5px] font-normal text-[var(--lms-ink-muted)]">
                                {h.studentCode}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-[var(--lms-ink)] max-w-[200px] truncate" title={h.examTitle || ''}>
                            {h.examTitle || NO_DATA_LABEL}
                          </td>
                          <td className="px-3 py-2.5">
                            <span className={`inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-bold ${act.cls}`}>
                              {act.label}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 font-bold tabular-nums text-[var(--lms-ink)] whitespace-nowrap">
                            {h.previousScore !== null ? formatStatNumber(h.previousScore) : '—'} →{' '}
                            <span className="text-[#0A54C2] dark:text-[#8EC5FF]">
                              {h.newScore !== null ? formatStatNumber(h.newScore) : '—'}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-[var(--lms-ink-muted)]">{h.actorName || NO_DATA_LABEL}</td>
                          <td className="px-3 py-2.5 text-[var(--lms-ink)] max-w-[240px] break-words">
                            {h.reason || '—'}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-[var(--lms-ink-muted)] whitespace-nowrap">
                            {formatDateTimeVi(h.createdAt)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}

function AppealResolutionForm({
  appeal,
  onDone,
}: {
  appeal: ExamAppealItem
  onDone: (message: string) => Promise<void>
}) {
  const [revisedScore, setRevisedScore] = useState(
    appeal.previousScore !== null ? String(appeal.previousScore) : '',
  )
  const [resolutionNote, setResolutionNote] = useState(appeal.resolutionNote || '')
  const [submitting, setSubmitting] = useState<AppealStatus | null>(null)
  const [error, setError] = useState('')

  const submitStatus = async (status: 'IN_REVIEW' | 'RESOLVED' | 'REJECTED') => {
    setError('')
    if (status === 'RESOLVED') {
      const scoreNum = Number(revisedScore)
      if (revisedScore.trim() === '' || !Number.isFinite(scoreNum) || scoreNum < 0) {
        return setError('Vui lòng nhập điểm mới hợp lệ khi chấp nhận phúc khảo.')
      }
      if (appeal.totalPoints !== null && scoreNum > appeal.totalPoints) {
        return setError(`Điểm mới không được vượt quá tổng điểm đề (${appeal.totalPoints}).`)
      }
      if (resolutionNote.trim().length < 3) {
        return setError('Bắt buộc nhập lý do điều chỉnh điểm (tối thiểu 3 ký tự) để lưu lịch sử minh bạch.')
      }
    }
    if (status === 'REJECTED' && resolutionNote.trim().length < 3) {
      return setError('Vui lòng nhập lý do phản hồi (tối thiểu 3 ký tự) khi từ chối phúc khảo.')
    }

    setSubmitting(status)
    try {
      await lmsFetch(`/api/admin/exam-appeals/${encodeURIComponent(appeal.id)}`, {
        method: 'PATCH',
        json: {
          status,
          ...(status === 'RESOLVED' ? { revisedScore: Number(revisedScore) } : {}),
          ...(resolutionNote.trim() ? { resolutionNote: resolutionNote.trim() } : {}),
        },
      })
      const label =
        status === 'IN_REVIEW'
          ? 'Đã chuyển phúc khảo sang trạng thái Đang xem xét.'
          : status === 'RESOLVED'
            ? `Đã chấp nhận phúc khảo và cập nhật điểm mới (${revisedScore}).`
            : 'Đã từ chối yêu cầu phúc khảo và gửi phản hồi cho học viên.'
      await onDone(label)
    } catch (err) {
      setError((err as LmsApiError).message || 'Không thể cập nhật trạng thái phúc khảo.')
    } finally {
      setSubmitting(null)
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-[#0A54C2]/25 bg-[var(--lms-surface-subtle)]/60 p-3.5">
      {error && (
        <div role="alert" className="rounded-lg border border-[#BE123C]/30 bg-rose-50 px-3 py-2 text-xs font-semibold text-[#BE123C] dark:bg-rose-950/35 dark:text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[160px_minmax(0,1fr)]">
        <label className="block text-xs font-semibold text-[var(--lms-ink)]">
          Điểm sau điều chỉnh {appeal.totalPoints ? `(tối đa ${appeal.totalPoints})` : ''}
          <input
            type="number"
            min={0}
            max={appeal.totalPoints ?? undefined}
            step="0.25"
            value={revisedScore}
            onChange={(e) => setRevisedScore(e.target.value)}
            className={`${inputCls} mt-1 tabular-nums`}
            placeholder="VD: 8.5"
          />
        </label>
        <label className="block text-xs font-semibold text-[var(--lms-ink)]">
          Lý do / Phản hồi cho học viên *
          <input
            type="text"
            value={resolutionNote}
            onChange={(e) => setResolutionNote(e.target.value)}
            className={`${inputCls} mt-1`}
            placeholder="Ghi rõ căn cứ chấm lại hoặc lý do giữ nguyên điểm..."
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {appeal.status !== 'IN_REVIEW' && (
          <button
            type="button"
            disabled={submitting !== null}
            onClick={() => void submitStatus('IN_REVIEW')}
            className={`${btnGhost} inline-flex items-center gap-1.5`}
          >
            {submitting === 'IN_REVIEW' && <Spinner size={13} />}
            Đang xem xét
          </button>
        )}
        <button
          type="button"
          disabled={submitting !== null}
          onClick={() => void submitStatus('RESOLVED')}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E7A5F] px-3.5 py-2 text-xs font-bold !text-white transition-colors hover:bg-[#0B614C] disabled:opacity-50"
        >
          {submitting === 'RESOLVED' && <Spinner size={13} />}
          Chấp nhận &amp; điều chỉnh điểm
        </button>
        <button
          type="button"
          disabled={submitting !== null}
          onClick={() => void submitStatus('REJECTED')}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#BE123C] px-3.5 py-2 text-xs font-bold !text-white transition-colors hover:bg-[#9F1239] disabled:opacity-50"
        >
          {submitting === 'REJECTED' && <Spinner size={13} />}
          Từ chối
        </button>
      </div>
    </div>
  )
}

function RubricExamGrader({
  item,
  rubrics,
  onChanged,
}: {
  item: ExamQueueItem
  rubrics: RubricOption[]
  onChanged: (msg: string) => Promise<void>
}) {
  const [selectedRubricId, setSelectedRubricId] = useState(item.rubricId || rubrics[0]?.id || '')
  const [data, setData] = useState<AttemptRubricScoresData | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [questionId, setQuestionId] = useState('')

  const [critPoints, setCritPoints] = useState<Record<string, string>>({})
  const [critComments, setCritComments] = useState<Record<string, string>>({})
  const [feedback, setFeedback] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState<'save' | 'release' | null>(null)
  const [saveError, setSaveError] = useState('')

  const loadRubricScores = useCallback(async (rId: string) => {
    setLoading(true)
    setLoadError('')
    try {
      const qs = rId ? `?rubricId=${encodeURIComponent(rId)}` : ''
      const raw = await lmsFetch<any>(`/api/admin/exam-attempts/${encodeURIComponent(item.attemptId)}/rubric-scores${qs}`)
      const normalized = normalizeAttemptRubricScores(raw)
      setData(normalized)
      if (!rId && normalized.rubric?.id) setSelectedRubricId(normalized.rubric.id)
      const manualFirst = normalized.questions.find(
        (q) => q.questionType === 'ESSAY' || q.questionType === 'PRACTICAL' || q.questionType === 'SHORT_ANSWER',
      )
      setQuestionId((prev) =>
        prev && normalized.questions.some((q) => q.questionId === prev)
          ? prev
          : manualFirst?.questionId || normalized.questions[0]?.questionId || '',
      )
    } catch (err) {
      setLoadError((err as LmsApiError).message || 'Không tải được phiếu chấm Rubric cho lượt thi này.')
    } finally {
      setLoading(false)
    }
  }, [item.attemptId])

  useEffect(() => {
    void loadRubricScores(selectedRubricId)
  }, [loadRubricScores, selectedRubricId])

  const activeRubric = useMemo(() => {
    if (selectedRubricId) {
      const matched = rubrics.find((r) => r.id === selectedRubricId)
      if (matched) return matched
    }
    return data?.rubric || null
  }, [selectedRubricId, rubrics, data?.rubric])

  const activeQuestion = useMemo(
    () => data?.questions.find((q) => q.questionId === questionId) || data?.questions[0] || null,
    [data?.questions, questionId],
  )

  // Hydrate inputs when question changes
  useEffect(() => {
    if (!activeQuestion) return
    const p: Record<string, string> = {}
    const c: Record<string, string> = {}
    for (const sc of activeQuestion.scores) {
      p[sc.criterionId] = String(sc.points)
      if (sc.comment) c[sc.criterionId] = sc.comment
    }
    setCritPoints(p)
    setCritComments(c)
    setFeedback(activeQuestion.manualFeedback || '')
    setSaveError('')
  }, [activeQuestion?.questionId, activeQuestion?.scores.length]) // eslint-disable-line react-hooks/exhaustive-deps

  const criteria = activeRubric?.criteria ?? []
  const earnedTotal = round2(criteria.reduce((s, c) => s + (Number(critPoints[c.id]) || 0), 0))
  const maxRubricTotal = round2(criteria.reduce((s, c) => s + c.maxPoints, 0))

  const saveRubricGrade = async () => {
    if (!activeRubric || !activeQuestion || busy) return
    setSaveError('')
    const scoresPayload: { criterionId: string; points: number; comment?: string }[] = []
    for (const c of criteria) {
      const rawVal = critPoints[c.id]
      if (rawVal === undefined || rawVal === '') {
        return setSaveError(`Vui lòng nhập điểm cho tiêu chí "${c.title}".`)
      }
      const num = Number(rawVal)
      if (!Number.isFinite(num) || num < 0 || num > c.maxPoints) {
        return setSaveError(`Điểm tiêu chí "${c.title}" phải trong khoảng 0 – ${c.maxPoints}.`)
      }
      scoresPayload.push({
        criterionId: c.id,
        points: num,
        ...(critComments[c.id]?.trim() ? { comment: critComments[c.id].trim() } : {}),
      })
    }

    setBusy('save')
    try {
      await lmsFetch(`/api/admin/exam-attempts/${encodeURIComponent(item.attemptId)}/rubric-grade`, {
        method: 'PUT',
        json: {
          rubricId: activeRubric.id,
          questionId: activeQuestion.questionId,
          scores: scoresPayload,
          ...(feedback.trim() ? { feedback: feedback.trim() } : {}),
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        },
      })
      setReason('')
      await loadRubricScores(activeRubric.id)
      await onChanged(`Đã lưu điểm Rubric cho ${item.studentName} (${earnedTotal}/${maxRubricTotal}).`)
    } catch (err) {
      setSaveError((err as LmsApiError).message || 'Không lưu được điểm Rubric.')
    } finally {
      setBusy(null)
    }
  }

  const releaseAttempt = async () => {
    if (busy) return
    if (!window.confirm(`Công bố điểm lượt thi của ${item.studentName}? Học viên sẽ nhìn thấy kết quả ngay.`)) return
    setBusy('release')
    setSaveError('')
    try {
      await lmsFetch(`/api/admin/exam-attempts/${encodeURIComponent(item.attemptId)}/release`, {
        method: 'POST',
        json: reason.trim() ? { reason: reason.trim() } : {},
      })
      await onChanged(`Đã công bố kết quả cho ${item.studentName}.`)
    } catch (err) {
      setSaveError((err as LmsApiError).message || 'Không công bố được kết quả lượt thi.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="border-t border-[var(--lms-border)] bg-[var(--lms-surface-subtle)]/45 p-4 space-y-3.5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <label className="mb-1 block text-xs font-semibold text-[var(--lms-ink)]">
            Chọn Rubric chấm tự luận
          </label>
          <select
            value={selectedRubricId}
            onChange={(e) => setSelectedRubricId(e.target.value)}
            className={inputCls}
          >
            <option value="">Chọn Rubric từ thư viện...</option>
            {rubrics.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title} ({r.criteria.length} tiêu chí)
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0">
          <label className="mb-1 block text-xs font-semibold text-[var(--lms-ink)]">
            Câu hỏi trong bài làm
          </label>
          <select
            value={activeQuestion?.questionId || ''}
            onChange={(e) => setQuestionId(e.target.value)}
            disabled={!data || data.questions.length === 0}
            className={inputCls}
          >
            {!data || data.questions.length === 0 ? (
              <option value="">Không có câu hỏi nào</option>
            ) : (
              data.questions.map((q, idx) => (
                <option key={q.questionId} value={q.questionId}>
                  Câu {idx + 1} ({q.points}đ) — {q.prompt.slice(0, 60)}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-3 text-xs text-[var(--lms-ink-muted)]">
          <Spinner size={15} />
          Đang tải chi tiết bài làm &amp; tiêu chí Rubric...
        </div>
      ) : loadError ? (
        <div role="alert" className="rounded-lg border border-[#BE123C]/30 bg-rose-50 px-3 py-2 text-xs font-semibold text-[#BE123C] dark:bg-rose-950/35 dark:text-rose-200">
          {loadError}
        </div>
      ) : !activeQuestion ? (
        <p className="text-xs text-[var(--lms-ink-muted)]">Lượt thi chưa có câu trả lời để chấm.</p>
      ) : (
        <>
          <div className="rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-3 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-bold text-[var(--lms-ink)] break-words">{activeQuestion.prompt}</p>
              <span className="shrink-0 tq-badge">{activeQuestion.points}đ</span>
            </div>
            <div className="rounded-lg bg-[var(--lms-surface-subtle)] p-2.5 text-xs whitespace-pre-wrap break-words text-[var(--lms-ink)]">
              {activeQuestion.textAnswer || <span className="italic text-[var(--lms-ink-muted)]">Học viên để trống câu trả lời văn bản.</span>}
            </div>
            {activeQuestion.rubricGuide && (
              <p className="text-[11px] text-[#0A54C2] dark:text-[#8EC5FF]">
                <strong>Gợi ý chấm:</strong> {activeQuestion.rubricGuide}
              </p>
            )}
          </div>

          {!activeRubric || criteria.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--lms-border-strong)] bg-[var(--lms-surface)] p-4 text-xs text-[var(--lms-ink-muted)]">
              Hãy chọn một Rubric ở ô phía trên (hoặc tạo Rubric mới trong mục{' '}
              <Link href={ROUTES.instructor_grading} className="font-bold text-[#0A54C2] hover:underline dark:text-[#8EC5FF]">
                Thư viện Rubric
              </Link>
              ) để chấm theo từng tiêu chí.
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[var(--lms-ink)]">Tiêu chí Rubric: {activeRubric.title}</p>
                <span className="rounded-full bg-[#EAF2FF] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]">
                  Tổng tiêu chí: {earnedTotal}/{maxRubricTotal}
                </span>
              </div>

              {criteria.map((c) => (
                <div key={c.id} className="rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-3 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[var(--lms-ink)]">{c.title}</p>
                      {c.description && <p className="text-[11px] text-[var(--lms-ink-muted)]">{c.description}</p>}
                    </div>
                    <label className="flex shrink-0 items-center gap-1.5 text-xs font-semibold tabular-nums text-[var(--lms-ink-muted)]">
                      <input
                        type="number"
                        min={0}
                        max={c.maxPoints}
                        step="0.25"
                        value={critPoints[c.id] ?? ''}
                        onChange={(e) => setCritPoints((prev) => ({ ...prev, [c.id]: e.target.value }))}
                        aria-label={`Điểm ${c.title}`}
                        className={`${inputCls} w-20 tabular-nums`}
                      />
                      <span>/ {c.maxPoints}</span>
                    </label>
                  </div>

                  {c.levels.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {c.levels.map((lv, li) => {
                        const selected = critPoints[c.id] !== undefined && critPoints[c.id] !== '' && Number(critPoints[c.id]) === lv.points
                        return (
                          <button
                            key={`${lv.label}-${li}`}
                            type="button"
                            onClick={() => setCritPoints((prev) => ({ ...prev, [c.id]: String(Math.min(lv.points, c.maxPoints)) }))}
                            title={lv.description}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold tabular-nums transition-colors ${
                              selected
                                ? 'border-[#0A54C2] bg-[#0A54C2] !text-white'
                                : 'border-[var(--lms-border)] bg-[var(--lms-surface-subtle)] text-[var(--lms-ink)] hover:border-[#0A54C2]/50'
                            }`}
                          >
                            {lv.label} · {lv.points}đ
                          </button>
                        )
                      })}
                    </div>
                  )}

                  <input
                    type="text"
                    value={critComments[c.id] ?? ''}
                    onChange={(e) => setCritComments((prev) => ({ ...prev, [c.id]: e.target.value }))}
                    placeholder="Nhận xét cho tiêu chí này (tùy chọn)"
                    className={inputCls}
                  />
                </div>
              ))}

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[var(--lms-ink)]">
                  Nhận xét chung câu trả lời
                  <input
                    type="text"
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="Góp ý ngắn gửi học viên..."
                    className={`${inputCls} mt-1`}
                  />
                </label>
                <label className="block text-xs font-semibold text-[var(--lms-ink)]">
                  Lý do điều chỉnh (nếu chấm lại)
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="VD: Chấm lại theo Rubric chuẩn..."
                    className={`${inputCls} mt-1`}
                  />
                </label>
              </div>
            </div>
          )}

          {saveError && (
            <div role="alert" className="rounded-lg border border-[#BE123C]/30 bg-rose-50 px-3 py-2 text-xs font-semibold text-[#BE123C] dark:bg-rose-950/35 dark:text-rose-200">
              {saveError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={busy !== null || !activeRubric || criteria.length === 0}
              onClick={() => void saveRubricGrade()}
              className={`${btnPrimary} inline-flex items-center gap-1.5`}
            >
              {busy === 'save' && <Spinner size={13} />}
              Lưu điểm Rubric
            </button>
            {item.gradingStatus !== 'RELEASED' && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void releaseAttempt()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E7A5F] px-4 py-2 text-xs font-bold !text-white transition-colors hover:bg-[#0B614C] disabled:opacity-50"
              >
                {busy === 'release' && <Spinner size={13} />}
                Công bố kết quả
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
