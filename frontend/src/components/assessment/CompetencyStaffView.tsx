'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ROUTES } from '@/lib/constants'
import { lmsFetch, LmsApiError } from '@/lib/lmsFetch'
import { ApiErrorBlock, EmptyBlock, SkeletonBlock, inputCls } from '@/components/ui/StateBlocks'
import Spinner from '@/components/ui/Spinner'
import GradingAppealQueuePanel from './GradingAppealQueuePanel'
import ItemAnalysisPanel from './ItemAnalysisPanel'
import {
  COMPETENCY_LEVEL_META,
  NO_DATA_LABEL,
  STAGE_META,
  downloadCompetencyExport,
  formatDeltaPercent,
  formatPercentOrEmpty,
  formatScoreRatio,
  formatStatNumber,
  normalizeStaffCompetencyOverview,
  type CompetencyExportDataset,
  type CompetencyExportFormat,
  type CompetencyLevel,
  type StaffCompetencyOverviewData,
} from './competencyShared'

type StaffTabKey = 'queue' | 'item-analysis' | 'competency'

const STAFF_TABS: { key: StaffTabKey; label: string; icon: string }[] = [
  { key: 'queue', label: 'Hàng chờ chấm & Phúc khảo', icon: 'pending_actions' },
  { key: 'item-analysis', label: 'Phổ điểm & Item Analysis', icon: 'bar_chart' },
  { key: 'competency', label: 'Hồ sơ năng lực, Trước/Sau & Cần hỗ trợ', icon: 'insights' },
]

export default function CompetencyStaffView() {
  const [activeTab, setActiveTab] = useState<StaffTabKey>('queue')
  const [selectedCourseId, setSelectedCourseId] = useState('')
  const [selectedExamId, setSelectedExamId] = useState('')
  const [preExamId, setPreExamId] = useState('')
  const [postExamId, setPostExamId] = useState('')
  const [exportDataset, setExportDataset] = useState<CompetencyExportDataset>('competency')

  const [overview, setOverview] = useState<StaffCompetencyOverviewData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<{ status?: number; message: string } | null>(null)
  const [exportingFormat, setExportingFormat] = useState<CompetencyExportFormat | null>(null)
  const [exportNotice, setExportNotice] = useState('')
  const [exportError, setExportError] = useState('')

  const loadOverview = useCallback(
    async (opts?: { courseId?: string; preId?: string; postId?: string }) => {
      setLoading(true)
      setError(null)
      try {
        const qs = new URLSearchParams()
        if (opts?.courseId) qs.set('courseId', opts.courseId)
        if (opts?.preId) qs.set('preExamId', opts.preId)
        if (opts?.postId) qs.set('postExamId', opts.postId)
        const query = qs.toString() ? `?${qs.toString()}` : ''
        const raw = await lmsFetch<any>(`/api/admin/competency/overview${query}`)
        const normalized = normalizeStaffCompetencyOverview(raw)
        setOverview(normalized)

        const resolvedCourseId = opts?.courseId || normalized.selectedCourseId || normalized.courses[0]?.id || ''
        setSelectedCourseId(resolvedCourseId)

        setSelectedExamId((prev) => {
          if (prev && normalized.exams.some((e) => e.id === prev)) return prev
          return normalized.exams[0]?.id || ''
        })

        // Keep explicit selection or sync from backend's default PRE_TEST / POST_TEST pair
        setPreExamId((prev) => {
          if (opts?.preId !== undefined) return opts.preId
          if (prev && normalized.exams.some((e) => e.id === prev)) return prev
          return normalized.prePostComparison.preExamId || normalized.exams.find((e) => e.assessmentStage === 'PRE_TEST')?.id || ''
        })
        setPostExamId((prev) => {
          if (opts?.postId !== undefined) return opts.postId
          if (prev && normalized.exams.some((e) => e.id === prev)) return prev
          return normalized.prePostComparison.postExamId || normalized.exams.find((e) => e.assessmentStage === 'POST_TEST')?.id || ''
        })
      } catch (err) {
        const e = err as LmsApiError
        setError({ status: e.status, message: e.message || 'Không tải được dữ liệu Năng lực & Khảo thí.' })
      } finally {
        setLoading(false)
      }
    },
    [],
  )

  useEffect(() => {
    void loadOverview()
  }, [loadOverview])

  const handleCourseChange = (nextCourseId: string) => {
    setSelectedCourseId(nextCourseId)
    setSelectedExamId('')
    setPreExamId('')
    setPostExamId('')
    void loadOverview({ courseId: nextCourseId })
  }

  const handlePrePostChange = (nextPre: string, nextPost: string) => {
    setPreExamId(nextPre)
    setPostExamId(nextPost)
    void loadOverview({ courseId: selectedCourseId, preId: nextPre, postId: nextPost })
  }

  const handleTabChange = (nextTab: StaffTabKey) => {
    setActiveTab(nextTab)
    if (nextTab === 'item-analysis') setExportDataset('item-analysis')
    else if (nextTab === 'competency') setExportDataset('competency')
  }

  const handleExport = async (format: CompetencyExportFormat) => {
    if (exportingFormat) return
    setExportError('')
    setExportNotice('')
    if (exportDataset === 'item-analysis' && !selectedExamId) {
      setExportError('Vui lòng chọn một đề thi trước khi xuất báo cáo Item Analysis.')
      return
    }
    setExportingFormat(format)
    try {
      const filename = await downloadCompetencyExport({
        courseId: selectedCourseId || undefined,
        examId: selectedExamId || undefined,
        format,
        dataset: exportDataset,
      })
      setExportNotice(`Đã tải xuống báo cáo: ${filename}`)
    } catch (err) {
      setExportError((err as LmsApiError).message || 'Không thể xuất tệp báo cáo.')
    } finally {
      setExportingFormat(null)
    }
  }

  const selectedExam = useMemo(
    () => overview?.exams.find((e) => e.id === selectedExamId) ?? null,
    [overview?.exams, selectedExamId],
  )

  const prePost = overview?.prePostComparison
  const deltaUi = formatDeltaPercent(prePost?.deltaPercent)

  return (
    <div className="min-w-0 space-y-5">
      {/* Header + Top Controls */}
      <div className="tq-card min-w-0 space-y-4 p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="academy-page-title text-[var(--lms-ink)]">Năng lực &amp; Khảo thí</h1>
              <span className="inline-flex items-center rounded-full bg-[#EAF2FF] px-2.5 py-0.5 text-[11px] font-bold text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]">
                LMS 3.3 · Analytics
              </span>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-[var(--lms-ink-muted)]">
              Hàng chờ chấm tự luận theo Rubric, xử lý phúc khảo, phổ điểm &amp; Item Analysis, hồ sơ năng lực, đối chiếu Trước/Sau và học viên cần hỗ trợ.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={ROUTES.instructor_exams}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface)] px-3 text-xs font-semibold text-[var(--lms-ink-muted)] transition-colors hover:border-[#0A54C2]/40 hover:text-[#0A54C2] dark:hover:text-[#8EC5FF]"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">quiz</span>
              Đề thi
            </Link>
            <Link
              href={ROUTES.instructor_grading}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface)] px-3 text-xs font-semibold text-[var(--lms-ink-muted)] transition-colors hover:border-[#0A54C2]/40 hover:text-[#0A54C2] dark:hover:text-[#8EC5FF]"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">grading</span>
              Sổ điểm &amp; Rubric
            </Link>
          </div>
        </div>

        {/* Course selector, Exam selector, Export bar */}
        <div className="grid grid-cols-1 gap-3 border-t border-[var(--lms-border)] pt-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
          <div className="min-w-0">
            <label htmlFor="staff-competency-course" className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[var(--lms-ink-muted)]">
              Khóa học
            </label>
            <select
              id="staff-competency-course"
              value={selectedCourseId}
              onChange={(e) => handleCourseChange(e.target.value)}
              disabled={loading && !overview}
              className={inputCls}
            >
              {!overview || overview.courses.length === 0 ? (
                <option value="">Chưa có khóa học</option>
              ) : (
                overview.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="min-w-0">
            <label htmlFor="staff-competency-exam" className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[var(--lms-ink-muted)]">
              Đề thi (Item Analysis &amp; cấu hình)
            </label>
            <select
              id="staff-competency-exam"
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              disabled={!overview || overview.exams.length === 0}
              className={inputCls}
            >
              {!overview || overview.exams.length === 0 ? (
                <option value="">Chưa có đề thi trong khóa này</option>
              ) : (
                overview.exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.title}
                    {ex.assessmentStage !== 'REGULAR' ? ` [${STAGE_META[ex.assessmentStage].shortLabel}]` : ''}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="min-w-0 md:col-span-2 xl:col-span-1">
            <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[var(--lms-ink-muted)]">
              Xuất báo cáo thật
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Chọn bộ dữ liệu cần xuất"
                value={exportDataset}
                onChange={(e) => setExportDataset(e.target.value as CompetencyExportDataset)}
                className="h-10 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface)] px-3 text-xs font-semibold text-[var(--lms-ink)] focus:border-[#0A54C2] focus:outline-none"
              >
                <option value="competency">Hồ sơ năng lực</option>
                <option value="item-analysis">Item Analysis</option>
                <option value="at-risk">Cần hỗ trợ</option>
              </select>

              <button
                type="button"
                disabled={exportingFormat !== null}
                onClick={() => void handleExport('xlsx')}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0E7A5F] px-3.5 text-xs font-bold !text-white transition-colors hover:bg-[#0B614C] disabled:opacity-50"
              >
                {exportingFormat === 'xlsx' ? (
                  <Spinner size={14} />
                ) : (
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">table_view</span>
                )}
                Xuất Excel (.xlsx)
              </button>

              <button
                type="button"
                disabled={exportingFormat !== null}
                onClick={() => void handleExport('csv')}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#0A54C2]/35 bg-[#EAF2FF] px-3.5 text-xs font-bold text-[#0A54C2] transition-colors hover:bg-[#DCEBFE] disabled:opacity-50 dark:border-[#8EC5FF]/35 dark:bg-[#132A47] dark:text-[#8EC5FF]"
              >
                {exportingFormat === 'csv' ? (
                  <Spinner size={14} />
                ) : (
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">download</span>
                )}
                Xuất CSV
              </button>
            </div>
          </div>
        </div>

        {exportNotice && (
          <div role="status" className="rounded-xl border border-[#0E7A5F]/30 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-[#0E7A5F] dark:border-emerald-500/30 dark:bg-emerald-950/35 dark:text-[#6EE7A0]">
            {exportNotice}
          </div>
        )}
        {exportError && (
          <div role="alert" className="rounded-xl border border-[#BE123C]/30 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-[#BE123C] dark:border-rose-500/30 dark:bg-rose-950/35 dark:text-rose-200">
            {exportError}
          </div>
        )}
      </div>

      {/* Staff Navigation Tabs */}
      <div role="tablist" aria-label="Phân khu Năng lực và Khảo thí" className="flex gap-1 overflow-x-auto border-b border-[var(--lms-border)]">
        {STAFF_TABS.map((t) => {
          const active = activeTab === t.key
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleTabChange(t.key)}
              className={`shrink-0 inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs sm:text-sm font-bold transition-colors ${
                active
                  ? 'border-[#0A54C2] text-[#0A54C2] dark:border-[#8EC5FF] dark:text-[#8EC5FF]'
                  : 'border-transparent text-[var(--lms-ink-muted)] hover:text-[var(--lms-ink)]'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{t.icon}</span>
              {t.label}
            </button>
          )
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'queue' && (
        <GradingAppealQueuePanel
          courseId={selectedCourseId}
          examId={selectedExamId}
          exams={overview?.exams ?? []}
          scoreHistory={overview?.scoreHistory ?? []}
          onExamMetaUpdated={() => loadOverview({ courseId: selectedCourseId, preId: preExamId, postId: postExamId })}
        />
      )}

      {activeTab === 'item-analysis' && (
        <ItemAnalysisPanel examId={selectedExamId} examTitle={selectedExam?.title} />
      )}

      {activeTab === 'competency' && (
        <div className="min-w-0 space-y-5">
          {loading ? (
            <SkeletonBlock rows={3} className="h-32" />
          ) : error ? (
            <ApiErrorBlock
              error={error}
              onRetry={() => void loadOverview({ courseId: selectedCourseId, preId: preExamId, postId: postExamId })}
            />
          ) : !overview ? (
            <EmptyBlock
              icon="insights"
              title="Chưa có dữ liệu năng lực"
              hint="Chọn một khóa học để xem hồ sơ năng lực, so sánh Trước/Sau và danh sách học viên cần hỗ trợ."
            />
          ) : (
            <>
              {/* Block A: Course/Class Competency Profile */}
              <section aria-label="Hồ sơ năng lực theo chủ đề" className="tq-card min-w-0 space-y-4 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="tq-section-title">Hồ sơ năng lực lớp / khóa học theo chủ đề</h2>
                    <p className="text-xs text-[var(--lms-ink-muted)]">
                      Mức độ thành thạo tổng hợp từ các bài thi chính thức đã công bố của học viên trong khóa.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold">
                    {(['NO_DATA', 'NEEDS_SUPPORT', 'DEVELOPING', 'PROFICIENT'] as CompetencyLevel[]).map((lv) => (
                      <span key={lv} className={`rounded-full px-2 py-0.5 ${COMPETENCY_LEVEL_META[lv].badgeCls}`}>
                        {COMPETENCY_LEVEL_META[lv].label}
                      </span>
                    ))}
                  </div>
                </div>

                {overview.competencyProfile.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--lms-border-strong)] bg-[var(--lms-surface-subtle)]/40 p-6 text-center text-xs text-[var(--lms-ink-muted)]">
                    Chưa có chủ đề/chương nào phát sinh dữ liệu đánh giá trong khóa học này.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {overview.competencyProfile.map((item) => {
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
                                <span className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold ${meta.badgeCls}`}>
                                  {meta.label}
                                </span>
                              </div>
                              {item.chapterTitle && item.chapterTitle !== item.label && (
                                <p className="mt-0.5 text-[11px] text-[var(--lms-ink-muted)]">{item.chapterTitle}</p>
                              )}
                            </div>

                            <div className="shrink-0 text-right tabular-nums">
                              <p className="text-sm font-bold text-[var(--lms-ink)]">
                                {formatPercentOrEmpty(item.accuracyPercent)}
                              </p>
                              <p className="text-[11px] text-[var(--lms-ink-muted)]">
                                {item.attemptedCount > 0
                                  ? `${item.correctCount}/${item.attemptedCount} lượt đúng`
                                  : NO_DATA_LABEL}
                                {item.studentCount !== null ? ` · ${item.studentCount} HV` : ''}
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

              {/* Block B: Pre / Post Comparison */}
              <section aria-label="So sánh Trước và Sau (Pre-test / Post-test)" className="tq-card min-w-0 space-y-4 p-4 sm:p-5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                  <div>
                    <h2 className="tq-section-title">So sánh tiến bộ Trước / Sau (Pre-test vs Post-test)</h2>
                    <p className="text-xs text-[var(--lms-ink-muted)]">
                      Đối chiếu trực tiếp kết quả từng học viên giữa bài đánh giá đầu vào và đầu ra.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:w-[460px]">
                    <div className="min-w-0">
                      <label htmlFor="pre-exam-select" className="mb-1 block text-[11px] font-bold text-[var(--lms-ink-muted)]">
                        Đề Trước (Pre-test)
                      </label>
                      <select
                        id="pre-exam-select"
                        value={preExamId}
                        onChange={(e) => handlePrePostChange(e.target.value, postExamId)}
                        className={inputCls}
                      >
                        <option value="">Tự động theo PRE_TEST</option>
                        {overview.exams.map((ex) => (
                          <option key={ex.id} value={ex.id}>
                            {ex.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="min-w-0">
                      <label htmlFor="post-exam-select" className="mb-1 block text-[11px] font-bold text-[var(--lms-ink-muted)]">
                        Đề Sau (Post-test)
                      </label>
                      <select
                        id="post-exam-select"
                        value={postExamId}
                        onChange={(e) => handlePrePostChange(preExamId, e.target.value)}
                        className={inputCls}
                      >
                        <option value="">Tự động theo POST_TEST</option>
                        {overview.exams.map((ex) => (
                          <option key={ex.id} value={ex.id}>
                            {ex.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Small sample warning when matchedStudents < 10 */}
                {prePost && (prePost.matchedStudents < 10 || prePost.smallSampleWarning.active) && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-[#D97706]/50 bg-amber-50 px-3.5 py-2.5 text-xs text-[#92400E] dark:border-amber-400/40 dark:bg-amber-950/35 dark:text-amber-200"
                  >
                    <span className="material-symbols-outlined shrink-0 text-[18px] text-[#D97706] dark:text-amber-300" aria-hidden="true">
                      warning
                    </span>
                    <p className="leading-relaxed">
                      <strong className="tabular-nums">
                        Cảnh báo cỡ mẫu đối chiếu nhỏ (n = {prePost.matchedStudents} &lt; 10):
                      </strong>{' '}
                      {prePost.smallSampleWarning.message ||
                        'Số học viên hoàn thành cả hai đề Trước và Sau nhỏ hơn 10; chênh lệch trung bình chỉ nên xem là tín hiệu tham khảo.'}
                    </p>
                  </div>
                )}

                {prePost && (
                  <>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                      <div className="rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)]/55 p-3.5">
                        <p className="text-[11px] font-semibold text-[var(--lms-ink-muted)]">Trung bình Trước → Sau</p>
                        <p className="mt-1.5 text-lg font-bold tabular-nums text-[var(--lms-ink)]">
                          {formatPercentOrEmpty(prePost.preAvgPercent)} → {formatPercentOrEmpty(prePost.postAvgPercent)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--lms-ink-muted)] truncate">
                          {prePost.preExamTitle && prePost.postExamTitle
                            ? `${prePost.preExamTitle} → ${prePost.postExamTitle}`
                            : 'Chưa đủ cặp đề Trước / Sau'}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)]/55 p-3.5">
                        <p className="text-[11px] font-semibold text-[var(--lms-ink-muted)]">Chênh lệch trung bình (Delta)</p>
                        <p className={`mt-1.5 text-2xl font-bold tabular-nums ${deltaUi.cls}`}>
                          {deltaUi.arrow ? `${deltaUi.arrow} ` : ''}
                          {deltaUi.text}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--lms-ink-muted)] tabular-nums">
                          Trên {prePost.matchedStudents} học viên đối chiếu
                        </p>
                      </div>

                      <div className="rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)]/55 p-3.5">
                        <p className="text-[11px] font-semibold text-[var(--lms-ink-muted)]">Học viên tiến bộ / giữ nguyên</p>
                        <p className="mt-1.5 text-lg font-bold tabular-nums text-[#0E7A5F] dark:text-[#6EE7A0]">
                          ▲ {prePost.improvedCount} tiến bộ{' '}
                          <span className="text-sm font-semibold text-[var(--lms-ink-muted)]">
                            · {prePost.unchangedCount} giữ nguyên
                          </span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--lms-ink-muted)]">Theo độ chênh % điểm giữa 2 lần</p>
                      </div>

                      <div className="rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)]/55 p-3.5">
                        <p className="text-[11px] font-semibold text-[var(--lms-ink-muted)]">Học viên giảm điểm</p>
                        <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#BE123C] dark:text-rose-300">
                          ▼ {prePost.declinedCount}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--lms-ink-muted)]">Cần rà soát lại phần kiến thức hổng</p>
                      </div>
                    </div>

                    {prePost.students.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[var(--lms-border-strong)] bg-[var(--lms-surface-subtle)]/35 p-6 text-center text-xs text-[var(--lms-ink-muted)]">
                        Chưa có học viên nào có điểm công bố ở cả hai đề Trước và Sau để đối chiếu.
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-xl border border-[var(--lms-border)]">
                        <table className="w-full min-w-[640px] text-left text-xs">
                          <thead className="border-b border-[var(--lms-border)] bg-[var(--lms-surface-subtle)] text-[var(--lms-ink-muted)]">
                            <tr>
                              <th className="px-4 py-2.5 font-bold">Học viên</th>
                              <th className="px-3 py-2.5 font-bold text-right">Điểm Trước (Pre)</th>
                              <th className="px-3 py-2.5 font-bold text-right">Điểm Sau (Post)</th>
                              <th className="px-3 py-2.5 font-bold text-right">Chênh lệch</th>
                              <th className="px-4 py-2.5 font-bold text-right">Xu hướng</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--lms-border)]">
                            {prePost.students.map((row) => {
                              const d = formatDeltaPercent(row.deltaPercent)
                              return (
                                <tr key={row.userId} className="hover:bg-[var(--lms-surface-subtle)]/35">
                                  <td className="px-4 py-2.5">
                                    <span className="font-bold text-[var(--lms-ink)]">{row.studentName}</span>
                                    {row.studentCode && (
                                      <span className="ml-2 font-mono text-[11px] text-[var(--lms-ink-muted)]">
                                        {row.studentCode}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 text-right tabular-nums text-[var(--lms-ink)]">
                                    {formatPercentOrEmpty(row.prePercent)}
                                    {row.preScore !== null && (
                                      <span className="block text-[10.5px] text-[var(--lms-ink-muted)]">
                                        ({formatScoreRatio(row.preScore, row.preTotalPoints)})
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 text-right tabular-nums text-[var(--lms-ink)]">
                                    {formatPercentOrEmpty(row.postPercent)}
                                    {row.postScore !== null && (
                                      <span className="block text-[10.5px] text-[var(--lms-ink-muted)]">
                                        ({formatScoreRatio(row.postScore, row.postTotalPoints)})
                                      </span>
                                    )}
                                  </td>
                                  <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${d.cls}`}>
                                    {d.arrow ? `${d.arrow} ` : ''}
                                    {d.text}
                                  </td>
                                  <td className="px-4 py-2.5 text-right">
                                    <span
                                      className={`inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                                        row.trend === 'IMPROVED'
                                          ? 'bg-emerald-50 text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-[#6EE7A0]'
                                          : row.trend === 'DECLINED'
                                            ? 'bg-rose-50 text-[#BE123C] dark:bg-rose-500/15 dark:text-rose-300'
                                            : 'bg-[var(--lms-surface-subtle)] text-[var(--lms-ink-muted)]'
                                      }`}
                                    >
                                      {row.trend === 'IMPROVED'
                                        ? 'Tiến bộ'
                                        : row.trend === 'DECLINED'
                                          ? 'Giảm'
                                          : row.trend === 'UNCHANGED'
                                            ? 'Giữ nguyên'
                                            : NO_DATA_LABEL}
                                    </span>
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}
              </section>

              {/* Block C: At-Risk Students */}
              <section aria-label="Danh sách học viên cần hỗ trợ" className="tq-card min-w-0 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--lms-border)] px-4 py-3.5 sm:px-5">
                  <div>
                    <h2 className="tq-section-title">Danh sách học viên cần hỗ trợ ({overview.atRiskStudents.length})</h2>
                    <p className="text-xs text-[var(--lms-ink-muted)]">
                      Nhận diện sớm học viên có điểm trung bình thấp, nhiều bài chưa đạt hoặc chủ đề yếu cần kèm cặp.
                    </p>
                  </div>
                  {overview.atRiskStudents.length > 0 && (
                    <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#BE123C] dark:bg-rose-500/15 dark:text-rose-300">
                      {overview.atRiskStudents.length} học viên cần lưu ý
                    </span>
                  )}
                </div>

                {overview.atRiskStudents.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[var(--lms-ink-muted)]">
                    Hiện chưa ghi nhận học viên nào thuộc nhóm cần hỗ trợ trong khóa học này.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[740px] text-left text-xs">
                      <thead className="border-b border-[var(--lms-border)] bg-[var(--lms-surface-subtle)] text-[var(--lms-ink-muted)]">
                        <tr>
                          <th className="px-4 py-2.5 font-bold">Mã HV &amp; Họ tên</th>
                          <th className="px-3 py-2.5 font-bold text-right">Điểm TB</th>
                          <th className="px-3 py-2.5 font-bold text-right">Đề chưa đạt</th>
                          <th className="px-3 py-2.5 font-bold">Chủ đề yếu</th>
                          <th className="px-4 py-2.5 font-bold">Lý do cần hỗ trợ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--lms-border)] align-top">
                        {overview.atRiskStudents.map((st) => (
                          <tr key={st.userId} className="hover:bg-[var(--lms-surface-subtle)]/35">
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-[var(--lms-ink)]">{st.studentName}</span>
                                <span
                                  className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    st.severity === 'HIGH'
                                      ? 'bg-rose-50 text-[#BE123C] dark:bg-rose-500/15 dark:text-rose-300'
                                      : 'bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-amber-300'
                                  }`}
                                >
                                  {st.severity === 'HIGH' ? 'Ưu tiên cao' : 'Theo dõi'}
                                </span>
                              </div>
                              <p className="mt-0.5 font-mono text-[11px] text-[var(--lms-ink-muted)]">
                                {st.studentCode || NO_DATA_LABEL}
                              </p>
                            </td>
                            <td className="px-3 py-3 text-right font-bold tabular-nums text-[var(--lms-ink)] whitespace-nowrap">
                              {st.averagePercent !== null
                                ? formatPercentOrEmpty(st.averagePercent)
                                : formatStatNumber(st.averageScore)}
                              {st.averageScore !== null && st.averagePercent !== null && (
                                <span className="block text-[10.5px] font-normal text-[var(--lms-ink-muted)]">
                                  ({formatStatNumber(st.averageScore)}đ)
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-3 text-right font-bold tabular-nums text-[#BE123C] dark:text-rose-300 whitespace-nowrap">
                              {st.failedExamCount}
                              {st.totalExamsTaken > 0 ? `/${st.totalExamsTaken}` : ''}
                            </td>
                            <td className="px-3 py-3">
                              {st.weakTopics.length === 0 ? (
                                <span className="text-[var(--lms-ink-muted)]">{NO_DATA_LABEL}</span>
                              ) : (
                                <div className="flex flex-wrap gap-1">
                                  {st.weakTopics.map((topic, i) => (
                                    <span
                                      key={`${topic}-${i}`}
                                      className="rounded-md bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-[#D97706] dark:bg-amber-500/15 dark:text-amber-300"
                                    >
                                      {topic}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-[var(--lms-ink)]">
                              {st.reasons.length === 0 ? (
                                <span className="text-[var(--lms-ink-muted)]">{NO_DATA_LABEL}</span>
                              ) : (
                                <ul className="list-disc pl-4 space-y-0.5">
                                  {st.reasons.map((r, i) => (
                                    <li key={i} className="break-words">{r}</li>
                                  ))}
                                </ul>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}
    </div>
  )
}
