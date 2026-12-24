'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { ROUTES } from '@/lib/constants'
import { formatDateTimeVi, lmsFetch, LmsApiError } from '@/lib/lmsFetch'
import { ApiErrorBlock, EmptyBlock, SkeletonBlock, btnGhost, btnPrimary, inputCls } from '@/components/ui/StateBlocks'
import Spinner from '@/components/ui/Spinner'
import {
  APPEAL_STATUS_META,
  COMPETENCY_LEVEL_META,
  NO_DATA_LABEL,
  STAGE_META,
  formatDeltaPercent,
  formatPercentOrEmpty,
  formatScoreRatio,
  normalizeStudentCompetency,
  type CompetencyLevel,
  type StudentCompetencyData,
  type StudentExamHistoryItem,
} from './competencyShared'

export default function CompetencyStudentView() {
  const [selectedCourseId, setSelectedCourseId] = useState('')
  const [data, setData] = useState<StudentCompetencyData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<{ status?: number; message: string } | null>(null)
  const [notice, setNotice] = useState('')
  const [appealTarget, setAppealTarget] = useState<StudentExamHistoryItem | null>(null)

  const load = useCallback(async (courseIdParam?: string) => {
    setLoading(true)
    setError(null)
    try {
      const qs = courseIdParam ? `?courseId=${encodeURIComponent(courseIdParam)}` : ''
      const [compRaw, appealsRaw, myExamsRaw] = await Promise.all([
        lmsFetch<any>(`/api/my/competency${qs}`),
        lmsFetch<any>('/api/my/exam-appeals').catch(() => null),
        lmsFetch<any>('/api/my/exams').catch(() => null),
      ])
      const normalized = normalizeStudentCompetency(compRaw, appealsRaw, myExamsRaw)
      setData(normalized)
      setSelectedCourseId(courseIdParam || normalized.selectedCourseId || normalized.courses[0]?.id || '')
    } catch (err) {
      const e = err as LmsApiError
      setError({ status: e.status, message: e.message || 'Không tải được Hồ sơ năng lực cá nhân.' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const handleCourseChange = (nextCourseId: string) => {
    setSelectedCourseId(nextCourseId)
    void load(nextCourseId)
  }

  const pp = data?.prePostComparison
  const deltaUi = formatDeltaPercent(pp?.deltaPercent)

  return (
    <div className="min-w-0 space-y-5">
      {/* Header + Course Selector */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="academy-page-title text-[var(--lms-ink)]">Hồ sơ năng lực cá nhân</h1>
            <Link
              href={ROUTES.practice}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--lms-border)] bg-[var(--lms-surface)] px-2.5 text-xs font-semibold text-[var(--lms-ink-muted)] transition-colors hover:border-[#0A54C2]/40 hover:text-[#0A54C2] dark:hover:text-[#8EC5FF]"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">school</span>
              Luyện tập cá nhân
            </Link>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-[var(--lms-ink-muted)]">
            Theo dõi mức độ thành thạo từng chủ đề, tiến bộ Trước / Sau và gửi yêu cầu phúc khảo cho bài thi đã công bố.
          </p>
        </div>

        {data && data.courses.length > 0 && (
          <div className="w-full shrink-0 sm:w-72">
            <label htmlFor="student-competency-course" className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[var(--lms-ink-muted)]">
              Khóa học
            </label>
            <select
              id="student-competency-course"
              value={selectedCourseId}
              onChange={(e) => handleCourseChange(e.target.value)}
              className={inputCls}
            >
              {data.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {notice && (
        <div role="status" className="rounded-xl border border-[#0E7A5F]/30 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-[#0E7A5F] dark:border-emerald-500/30 dark:bg-emerald-950/35 dark:text-[#6EE7A0]">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 animate-pulse rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)]" />
            ))}
          </div>
          <SkeletonBlock rows={2} className="h-44" />
        </div>
      ) : error ? (
        <ApiErrorBlock error={error} onRetry={() => void load(selectedCourseId || undefined)} />
      ) : !data || data.courses.length === 0 ? (
        <EmptyBlock
          icon="analytics"
          title="Chưa có dữ liệu hồ sơ năng lực"
          hint="Khi bạn ghi danh khóa học và hoàn thành bài kiểm tra chính thức, hồ sơ năng lực sẽ tự động cập nhật."
          action={
            <Link
              href={ROUTES.my_courses}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0A54C2] px-4 text-xs font-bold !text-white hover:bg-[#0844A0]"
            >
              Xem lớp học của tôi
            </Link>
          }
        />
      ) : (
        <>
          {/* 4 Real KPI Cards */}
          <section aria-label="Chỉ số năng lực cá nhân" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="tq-kpi min-w-0 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">Độ chính xác năng lực</p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EAF2FF] text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">target</span>
                </span>
              </div>
              <p
                className={`mt-2 font-bold tabular-nums ${
                  data.summary.competencyAccuracyPercent === null
                    ? 'text-sm text-[var(--lms-ink-muted)]'
                    : 'text-2xl text-[#0A54C2] dark:text-[#8EC5FF]'
                }`}
              >
                {formatPercentOrEmpty(data.summary.competencyAccuracyPercent)}
              </p>
              <p className="mt-1 text-[11px] text-[var(--lms-ink-muted)]">Tổng hợp các chủ đề đã kiểm tra</p>
            </div>

            <div className="tq-kpi min-w-0 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">Bài thi đã công bố</p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-[#6EE7A0]">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">fact_check</span>
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--lms-ink)]">
                {data.summary.releasedExamCount}
              </p>
              <p className="mt-1 text-[11px] text-[var(--lms-ink-muted)]">Lượt thi đã có kết quả chính thức</p>
            </div>

            <div className="tq-kpi min-w-0 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">Chủ đề thành thạo</p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-[#6EE7A0]">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">workspace_premium</span>
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#0E7A5F] dark:text-[#6EE7A0]">
                {data.summary.masteredTopicCount}
                <span className="text-sm font-semibold text-[var(--lms-ink-muted)]">
                  /{data.summary.totalTopicCount}
                </span>
              </p>
              <p className="mt-1 text-[11px] text-[var(--lms-ink-muted)]">Đạt mức Thành thạo (≥ 80%)</p>
            </div>

            <div className="tq-kpi min-w-0 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">Phúc khảo đang xử lý</p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-amber-300">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">rate_review</span>
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#D97706] dark:text-amber-300">
                {data.summary.activeAppealCount}
              </p>
              <p className="mt-1 text-[11px] text-[var(--lms-ink-muted)]">Chờ xử lý / đang xem xét</p>
            </div>
          </section>

          {/* Main 2-column layout: Competency Profile + Personal Pre/Post */}
          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
            {/* Horizontal Proficiency Bars */}
            <section aria-label="Thành thạo theo chủ đề" className="tq-card min-w-0 space-y-4 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="tq-section-title">Thành thạo theo chủ đề / chương</h2>
                  <p className="text-xs text-[var(--lms-ink-muted)]">
                    Thanh tiến độ phản ánh tỷ lệ trả lời đúng thực tế của bạn theo từng nhóm kiến thức.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                  {(['NO_DATA', 'NEEDS_SUPPORT', 'DEVELOPING', 'PROFICIENT'] as CompetencyLevel[]).map((lv) => (
                    <span key={lv} className={`rounded-full px-2 py-0.5 ${COMPETENCY_LEVEL_META[lv].badgeCls}`}>
                      {COMPETENCY_LEVEL_META[lv].label}
                    </span>
                  ))}
                </div>
              </div>

              {data.competencyProfile.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--lms-border-strong)] bg-[var(--lms-surface-subtle)]/40 p-6 text-center text-xs text-[var(--lms-ink-muted)]">
                  Chưa có dữ liệu năng lực theo chủ đề cho khóa học này.
                </div>
              ) : (
                <div className="space-y-3">
                  {data.competencyProfile.map((item) => {
                    const meta = COMPETENCY_LEVEL_META[item.level]
                    const pct = item.accuracyPercent !== null ? Math.max(0, Math.min(100, item.accuracyPercent)) : 0
                    return (
                      <div
                        key={item.key}
                        className="min-w-0 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-3.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-bold text-[var(--lms-ink)] break-words">{item.label}</p>
                              <span className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badgeCls}`}>
                                {meta.label}
                              </span>
                            </div>
                            {item.chapterTitle && item.chapterTitle !== item.label && (
                              <p className="mt-0.5 text-[11px] text-[var(--lms-ink-muted)]">{item.chapterTitle}</p>
                            )}
                          </div>

                          <div className="shrink-0 text-right tabular-nums">
                            <p className="text-xs font-bold text-[var(--lms-ink)]">
                              {formatPercentOrEmpty(item.accuracyPercent)}
                            </p>
                            <p className="text-[11px] text-[var(--lms-ink-muted)]">
                              {item.attemptedCount > 0
                                ? `${item.correctCount}/${item.attemptedCount} câu đúng`
                                : NO_DATA_LABEL}
                            </p>
                          </div>
                        </div>

                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--lms-surface-subtle)]">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${meta.barCls}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>

            {/* Personal Pre / Post Progress */}
            <section aria-label="Tiến bộ Trước và Sau cá nhân" className="tq-card min-w-0 space-y-4 p-4 sm:p-5">
              <div>
                <h2 className="tq-section-title">Tiến bộ Trước / Sau của tôi</h2>
                <p className="text-xs text-[var(--lms-ink-muted)]">
                  So sánh bài đánh giá đầu vào (Pre-test) và đầu ra (Post-test) của bạn trong khóa học.
                </p>
              </div>

              {!pp || (!pp.hasPair && pp.prePercent === null && pp.postPercent === null) ? (
                <div className="rounded-xl border border-dashed border-[var(--lms-border-strong)] bg-[var(--lms-surface-subtle)]/40 p-6 text-center space-y-1.5">
                  <span className="material-symbols-outlined text-3xl text-[var(--lms-ink-muted)]" aria-hidden="true">
                    trending_up
                  </span>
                  <p className="text-xs font-bold text-[var(--lms-ink)]">{NO_DATA_LABEL}</p>
                  <p className="text-[11px] text-[var(--lms-ink-muted)]">
                    Hoàn thành cả bài Pre-test và Post-test đã được công bố để xem mức tiến bộ cá nhân.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)]/55 p-4 text-center space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--lms-ink-muted)]">
                      Chênh lệch (Post − Pre)
                    </p>
                    <p className={`text-3xl font-bold tabular-nums ${deltaUi.cls}`}>
                      {deltaUi.arrow ? `${deltaUi.arrow} ` : ''}
                      {deltaUi.text}
                    </p>
                  </div>

                  {/* Dual horizontal bars starting at 0 */}
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--lms-ink)] truncate">
                          Pre-test{pp.preExamTitle ? `: ${pp.preExamTitle}` : ''}
                        </span>
                        <span className="shrink-0 font-bold tabular-nums text-[#086FB5] dark:text-[#7DC1FF]">
                          {formatPercentOrEmpty(pp.prePercent)}
                          {pp.preScore !== null ? ` (${formatScoreRatio(pp.preScore, pp.preTotalPoints)})` : ''}
                        </span>
                      </div>
                      <div className="h-3 w-full overflow-hidden rounded-full bg-[var(--lms-surface-subtle)]">
                        <div
                          className="h-full rounded-full bg-[#086FB5]"
                          style={{ width: `${pp.prePercent !== null ? Math.max(0, Math.min(100, pp.prePercent)) : 0}%` }}
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--lms-ink)] truncate">
                          Post-test{pp.postExamTitle ? `: ${pp.postExamTitle}` : ''}
                        </span>
                        <span className="shrink-0 font-bold tabular-nums text-[#0E7A5F] dark:text-[#6EE7A0]">
                          {formatPercentOrEmpty(pp.postPercent)}
                          {pp.postScore !== null ? ` (${formatScoreRatio(pp.postScore, pp.postTotalPoints)})` : ''}
                        </span>
                      </div>
                      <div className="h-3 w-full overflow-hidden rounded-full bg-[var(--lms-surface-subtle)]">
                        <div
                          className="h-full rounded-full bg-[#0E7A5F]"
                          style={{ width: `${pp.postPercent !== null ? Math.max(0, Math.min(100, pp.postPercent)) : 0}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Exam History & Appeals */}
          <section aria-label="Lịch sử điểm thi và phúc khảo của tôi" className="tq-card min-w-0 space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="tq-section-title">Lịch sử điểm thi &amp; phúc khảo của tôi</h2>
                <p className="text-xs text-[var(--lms-ink-muted)]">
                  Xem kết quả các bài kiểm tra đã công bố và gửi yêu cầu phúc khảo nếu cần giảng viên rà soát lại.
                </p>
              </div>
              <Link
                href={ROUTES.exams}
                className="text-xs font-bold text-[#0A54C2] hover:underline dark:text-[#8EC5FF]"
              >
                Vào phòng thi →
              </Link>
            </div>

            {data.examHistory.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--lms-border-strong)] bg-[var(--lms-surface-subtle)]/40 p-6 text-center text-xs text-[var(--lms-ink-muted)]">
                Bạn chưa có bài thi nào được công bố điểm trong khóa học này.
              </div>
            ) : (
              <ul className="space-y-3">
                {data.examHistory.map((item) => {
                  const appeal = item.appeal
                  const canSubmitAppeal = !appeal || appeal.status === 'REJECTED' || appeal.status === 'RESOLVED'
                  return (
                    <li
                      key={item.attemptId}
                      className="min-w-0 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-3.5 sm:p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-[var(--lms-ink)] break-words">{item.examTitle}</h3>
                            {item.assessmentStage !== 'REGULAR' && (
                              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STAGE_META[item.assessmentStage].cls}`}>
                                {STAGE_META[item.assessmentStage].shortLabel}
                              </span>
                            )}
                            {item.passed !== null && (
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                                  item.passed
                                    ? 'bg-emerald-50 text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-[#6EE7A0]'
                                    : 'bg-rose-50 text-[#BE123C] dark:bg-rose-500/15 dark:text-rose-300'
                                }`}
                              >
                                {item.passed ? 'Đạt' : 'Chưa đạt'}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[var(--lms-ink-muted)] tabular-nums">
                            Lượt {item.attemptNo} · Điểm:{' '}
                            <strong className="text-[var(--lms-ink)]">
                              {formatScoreRatio(item.score, item.totalPoints)}
                            </strong>
                            {item.percent !== null ? ` (${formatPercentOrEmpty(item.percent)})` : ''}
                            {item.submittedAt ? ` · Nộp ${formatDateTimeVi(item.submittedAt)}` : ''}
                          </p>
                        </div>

                        {canSubmitAppeal && (
                          <button
                            type="button"
                            onClick={() => setAppealTarget(item)}
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[#0A54C2]/35 bg-[#EAF2FF] px-3 text-xs font-bold text-[#0A54C2] transition-colors hover:bg-[#DCEBFE] dark:border-[#8EC5FF]/35 dark:bg-[#132A47] dark:text-[#8EC5FF]"
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">rate_review</span>
                            Gửi phúc khảo
                          </button>
                        )}
                      </div>

                      {appeal && (
                        <div className="rounded-lg border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)]/55 p-3 space-y-1.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[var(--lms-ink)]">Trạng thái phúc khảo</span>
                            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${APPEAL_STATUS_META[appeal.status].cls}`}>
                              {APPEAL_STATUS_META[appeal.status].label}
                            </span>
                          </div>
                          <p className="text-[var(--lms-ink)] break-words">
                            <span className="font-semibold text-[var(--lms-ink-muted)]">Lý do đã gửi: </span>
                            {appeal.reason}
                          </p>
                          {appeal.revisedScore !== null && (
                            <p className="tabular-nums font-semibold text-[#0E7A5F] dark:text-[#6EE7A0]">
                              Điểm sau phúc khảo: {formatScoreRatio(appeal.revisedScore, item.totalPoints)}
                            </p>
                          )}
                          {appeal.resolutionNote && (
                            <p className="text-[var(--lms-ink)] break-words">
                              <span className="font-semibold text-[#0A54C2] dark:text-[#8EC5FF]">Phản hồi giảng viên: </span>
                              {appeal.resolutionNote}
                            </p>
                          )}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </>
      )}

      {/* Appeal Modal */}
      {appealTarget && (
        <SubmitAppealModal
          attempt={appealTarget}
          onClose={() => setAppealTarget(null)}
          onSubmitted={async () => {
            setAppealTarget(null)
            setNotice(`Đã gửi yêu cầu phúc khảo cho "${appealTarget.examTitle}". Giảng viên sẽ xem xét và phản hồi sớm.`)
            await load(selectedCourseId || undefined)
          }}
        />
      )}
    </div>
  )
}

function SubmitAppealModal({
  attempt,
  onClose,
  onSubmitted,
}: {
  attempt: StudentExamHistoryItem
  onClose: () => void
  onSubmitted: () => Promise<void>
}) {
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [submitting, onClose])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    if (reason.trim().length < 5) {
      return setError('Vui lòng trình bày rõ lý do phúc khảo (tối thiểu 5 ký tự).')
    }
    setSubmitting(true)
    setError('')
    try {
      await lmsFetch(`/api/exam-attempts/${encodeURIComponent(attempt.attemptId)}/appeals`, {
        method: 'POST',
        json: { reason: reason.trim() },
      })
      await onSubmitted()
    } catch (err) {
      setError((err as LmsApiError).message || 'Không gửi được yêu cầu phúc khảo. Vui lòng thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Gửi yêu cầu phúc khảo"
    >
      <div className="fixed inset-0" onClick={() => !submitting && onClose()} aria-hidden="true" />
      <form
        onSubmit={submit}
        className="relative z-10 w-full max-w-lg rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--lms-border)] pb-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#0A54C2] dark:text-[#8EC5FF]">
              Yêu cầu phúc khảo bài thi
            </p>
            <h2 className="text-base font-bold text-[var(--lms-ink)] break-words">{attempt.examTitle}</h2>
            <p className="text-xs text-[var(--lms-ink-muted)] tabular-nums">
              Lượt {attempt.attemptNo} · Điểm hiện tại: {formatScoreRatio(attempt.score, attempt.totalPoints)}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--lms-border)] text-[var(--lms-ink-muted)]"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
          </button>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-[#BE123C]/30 bg-rose-50 px-3 py-2 text-xs font-semibold text-[#BE123C] dark:bg-rose-950/35 dark:text-rose-200">
            {error}
          </div>
        )}

        <label className="block text-xs font-semibold text-[var(--lms-ink)]">
          Lý do phúc khảo &amp; câu hỏi cần xem lại *
          <textarea
            rows={4}
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Nêu rõ số câu hoặc nội dung bạn muốn giảng viên rà soát lại..."
            className={`${inputCls} mt-1.5`}
          />
        </label>

        <div className="flex justify-end gap-2 border-t border-[var(--lms-border)] pt-3">
          <button type="button" disabled={submitting} onClick={onClose} className={btnGhost}>
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className={`${btnPrimary} inline-flex items-center gap-1.5`}
          >
            {submitting && <Spinner size={14} />}
            Gửi phúc khảo
          </button>
        </div>
      </form>
    </div>
  )
}
