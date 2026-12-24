'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { lmsFetch, LmsApiError } from '@/lib/lmsFetch'
import { ApiErrorBlock, EmptyBlock, SkeletonBlock } from '@/components/ui/StateBlocks'
import {
  NO_DATA_LABEL,
  QUALITY_FLAG_META,
  formatBloom,
  formatPercentOrEmpty,
  formatQuestionType,
  formatStatNumber,
  normalizeItemAnalysis,
  type ItemAnalysisData,
  type ItemQualityFlag,
  type ScoreDistributionBin,
} from './competencyShared'

interface Props {
  examId: string
  examTitle?: string
}

const DEFAULT_BINS: ScoreDistributionBin[] = [
  { key: '0-2', label: '0–2', count: 0, percent: 0 },
  { key: '2-4', label: '2–4', count: 0, percent: 0 },
  { key: '4-5', label: '4–5', count: 0, percent: 0 },
  { key: '5-6.5', label: '5–6.5', count: 0, percent: 0 },
  { key: '6.5-8', label: '6.5–8', count: 0, percent: 0 },
  { key: '8-9', label: '8–9', count: 0, percent: 0 },
  { key: '9-10', label: '9–10', count: 0, percent: 0 },
]

function ScoreDistributionChart({ bins, total }: { bins: ScoreDistributionBin[]; total: number }) {
  const safeBins = bins.length > 0 ? bins : DEFAULT_BINS
  const maxCount = Math.max(1, ...safeBins.map((b) => b.count))
  const width = 640
  const height = 220
  const padTop = 28
  const padBottom = 40
  const padLeft = 24
  const padRight = 24
  const plotW = width - padLeft - padRight
  const plotH = height - padTop - padBottom
  const slotW = plotW / safeBins.length
  const barW = Math.min(54, Math.max(22, slotW * 0.58))

  return (
    <div className="space-y-2">
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[340px]"
          role="img"
          aria-label={`Biểu đồ phổ điểm theo ${safeBins.length} khoảng điểm, tổng ${total} bài thi`}
        >
          {/* Baseline + subtle horizontal guides */}
          {[0, 0.5, 1].map((ratio) => {
            const y = padTop + plotH * (1 - ratio)
            return (
              <line
                key={ratio}
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeOpacity={ratio === 0 ? 0.25 : 0.1}
                strokeDasharray={ratio === 0 ? undefined : '4 4'}
                className="text-[var(--lms-ink-muted)]"
              />
            )
          })}

          {safeBins.map((bin, idx) => {
            const barH = bin.count > 0 ? Math.max(4, (bin.count / maxCount) * plotH) : 0
            const cx = padLeft + slotW * idx + slotW / 2
            const x = cx - barW / 2
            const y = padTop + plotH - barH
            const isHigh = idx >= safeBins.length - 2
            const isLow = idx <= 1
            const fillColor = isHigh ? '#0E7A5F' : isLow ? '#D97706' : '#0A54C2'

            return (
              <g key={bin.key}>
                {/* Track */}
                <rect
                  x={x}
                  y={padTop}
                  width={barW}
                  height={plotH}
                  rx={6}
                  fill="currentColor"
                  fillOpacity={0.05}
                  className="text-[var(--lms-ink)]"
                />
                {/* Bar anchored at 0 */}
                {barH > 0 && (
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx={6}
                    fill={fillColor}
                  />
                )}
                {/* Direct count label */}
                <text
                  x={cx}
                  y={Math.max(14, y - 6)}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  className="fill-[var(--lms-ink)]"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {bin.count}
                </text>
                {/* Bin label */}
                <text
                  x={cx}
                  y={padTop + plotH + 17}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  className="fill-[var(--lms-ink-muted)]"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {bin.label}
                </text>
                {/* Bin percentage */}
                <text
                  x={cx}
                  y={padTop + plotH + 32}
                  textAnchor="middle"
                  fontSize="10"
                  className="fill-[var(--lms-ink-muted)]"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {total > 0 ? `${Math.round(bin.percent)}%` : '0%'}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--lms-ink-muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#D97706]" aria-hidden="true" />
            Nhóm điểm thấp (0–4)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#0A54C2]" aria-hidden="true" />
            Nhóm trung bình – khá (4–8)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#0E7A5F]" aria-hidden="true" />
            Nhóm giỏi – xuất sắc (8–10)
          </span>
        </div>
        <span className="tabular-nums">Trục tung bắt đầu từ 0 · Tổng cỡ mẫu n = {total}</span>
      </div>
    </div>
  )
}

export default function ItemAnalysisPanel({ examId, examTitle }: Props) {
  const [data, setData] = useState<ItemAnalysisData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<{ status?: number; message: string } | null>(null)
  const [flagFilter, setFlagFilter] = useState<'ALL' | ItemQualityFlag>('ALL')
  const [expandedQuestionId, setExpandedQuestionId] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!examId) {
      setData(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const raw = await lmsFetch<any>(`/api/admin/competency/item-analysis?examId=${encodeURIComponent(examId)}`)
      setData(normalizeItemAnalysis(raw))
    } catch (err) {
      const e = err as LmsApiError
      setError({ status: e.status, message: e.message || 'Không tải được dữ liệu Phổ điểm & Item Analysis.' })
    } finally {
      setLoading(false)
    }
  }, [examId])

  useEffect(() => {
    void load()
  }, [load])

  const flagCounts = useMemo(() => {
    const counts: Record<ItemQualityFlag, number> = {
      GOOD: 0,
      TOO_EASY: 0,
      TOO_HARD: 0,
      LOW_DISCRIMINATION: 0,
      INSUFFICIENT_DATA: 0,
    }
    for (const item of data?.items ?? []) {
      counts[item.qualityFlag] += 1
    }
    return counts
  }, [data?.items])

  const filteredItems = useMemo(() => {
    const items = data?.items ?? []
    if (flagFilter === 'ALL') return items
    return items.filter((it) => it.qualityFlag === flagFilter)
  }, [data?.items, flagFilter])

  if (!examId) {
    return (
      <EmptyBlock
        icon="bar_chart"
        title="Chưa chọn đề thi để phân tích"
        hint="Chọn một đề thi ở thanh điều khiển phía trên để xem phổ điểm và chất lượng từng câu hỏi (p, D)."
      />
    )
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)]" />
          ))}
        </div>
        <SkeletonBlock rows={2} className="h-44" />
      </div>
    )
  }

  if (error) {
    return <ApiErrorBlock error={error} onRetry={() => void load()} />
  }

  if (!data) {
    return (
      <EmptyBlock
        icon="analytics"
        title="Chưa có dữ liệu phân tích đề thi"
        hint="Khi có học viên hoàn thành và công bố điểm đề thi này, phổ điểm và Item Analysis sẽ hiển thị tại đây."
      />
    )
  }

  return (
    <div className="min-w-0 space-y-5">
      {/* Prominent Small Sample Warning Banner (#D97706) */}
      {data.smallSampleWarning.active && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border-2 border-[#D97706]/55 bg-amber-50 px-4 py-3.5 text-[#92400E] dark:border-amber-400/50 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <span className="material-symbols-outlined shrink-0 text-[22px] text-[#D97706] dark:text-amber-300" aria-hidden="true">
            warning
          </span>
          <div className="min-w-0 space-y-0.5 text-xs">
            <p className="font-bold text-[#92400E] dark:text-amber-200 tabular-nums">
              Cảnh báo cỡ mẫu nhỏ (n = {data.smallSampleWarning.sampleSize} &lt; {data.smallSampleWarning.threshold})
            </p>
            <p className="leading-relaxed">
              {data.smallSampleWarning.message}
            </p>
          </div>
        </div>
      )}

      {/* 5 Real Statistical KPI Cards */}
      <section aria-label="Thống kê điểm đề thi" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="tq-kpi min-w-0 p-4">
          <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">Cỡ mẫu (n)</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--lms-ink)]">{data.summary.sampleSize}</p>
          <p className="mt-1 text-[11px] text-[var(--lms-ink-muted)] truncate">
            {data.examTitle || examTitle || 'Đề thi đang chọn'}
          </p>
        </div>

        <div className="tq-kpi min-w-0 p-4">
          <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">Điểm trung bình</p>
          <p className={`mt-2 font-bold tabular-nums ${data.summary.mean === null ? 'text-sm text-[var(--lms-ink-muted)]' : 'text-2xl text-[#0A54C2] dark:text-[#8EC5FF]'}`}>
            {formatStatNumber(data.summary.mean)}
          </p>
          <p className="mt-1 text-[11px] text-[var(--lms-ink-muted)] tabular-nums">
            {data.summary.totalPoints !== null ? `Thang điểm ${formatStatNumber(data.summary.totalPoints)}` : 'Thang điểm chuẩn'}
          </p>
        </div>

        <div className="tq-kpi min-w-0 p-4">
          <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">Trung vị (Median)</p>
          <p className={`mt-2 font-bold tabular-nums ${data.summary.median === null ? 'text-sm text-[var(--lms-ink-muted)]' : 'text-2xl text-[var(--lms-ink)]'}`}>
            {formatStatNumber(data.summary.median)}
          </p>
          <p className="mt-1 text-[11px] text-[var(--lms-ink-muted)] tabular-nums">
            {data.summary.minScore !== null && data.summary.maxScore !== null
              ? `Min ${formatStatNumber(data.summary.minScore)} · Max ${formatStatNumber(data.summary.maxScore)}`
              : NO_DATA_LABEL}
          </p>
        </div>

        <div className="tq-kpi min-w-0 p-4">
          <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">Độ lệch chuẩn (SD)</p>
          <p className={`mt-2 font-bold tabular-nums ${data.summary.stdDev === null ? 'text-sm text-[var(--lms-ink-muted)]' : 'text-2xl text-[var(--lms-ink)]'}`}>
            {formatStatNumber(data.summary.stdDev)}
          </p>
          <p className="mt-1 text-[11px] text-[var(--lms-ink-muted)]">Mức độ phân tán điểm số</p>
        </div>

        <div className="tq-kpi min-w-0 p-4">
          <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">Tỷ lệ đạt</p>
          <p className={`mt-2 font-bold tabular-nums ${data.summary.passRate === null ? 'text-sm text-[var(--lms-ink-muted)]' : 'text-2xl text-[#0E7A5F] dark:text-[#6EE7A0]'}`}>
            {formatPercentOrEmpty(data.summary.passRate)}
          </p>
          <p className="mt-1 text-[11px] text-[var(--lms-ink-muted)] tabular-nums">
            {data.summary.passingScore !== null ? `Ngưỡng đạt ≥ ${formatStatNumber(data.summary.passingScore)}` : 'Theo ngưỡng đề thi'}
          </p>
        </div>
      </section>

      {/* Score Distribution Histogram */}
      <section aria-label="Phổ điểm 7 khoảng" className="tq-card min-w-0 space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="tq-section-title">Phổ điểm theo 7 khoảng điểm (thang 10)</h2>
            <p className="text-xs text-[var(--lms-ink-muted)]">
              Phân bố số lượng và tỷ lệ học viên theo từng khoảng điểm từ 0–2 đến 9–10.
            </p>
          </div>
          <span className="tq-badge">n = {data.summary.sampleSize} bài</span>
        </div>
        <ScoreDistributionChart bins={data.scoreDistribution} total={data.summary.sampleSize} />
      </section>

      {/* Item Analysis Table */}
      <section aria-label="Phân tích từng câu hỏi (Item Analysis)" className="tq-card min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--lms-border)] px-4 py-3.5 sm:px-5">
          <div>
            <h2 className="tq-section-title">Item Analysis từng câu hỏi ({data.items.length} câu)</h2>
            <p className="text-xs text-[var(--lms-ink-muted)]">
              Độ khó <strong className="text-[var(--lms-ink)]">p</strong> (tỷ lệ đúng 0–1), Độ phân biệt{' '}
              <strong className="text-[var(--lms-ink)]">D</strong> (nhóm trên 27% − nhóm dưới 27%) và phân bố chọn phương án nhiễu.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc theo cờ chất lượng">
            <button
              type="button"
              aria-pressed={flagFilter === 'ALL'}
              onClick={() => setFlagFilter('ALL')}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-bold tabular-nums transition-colors ${
                flagFilter === 'ALL'
                  ? 'border-[#0A54C2] bg-[#0A54C2] !text-white'
                  : 'border-[var(--lms-border)] bg-[var(--lms-surface)] text-[var(--lms-ink-muted)]'
              }`}
            >
              Tất cả ({data.items.length})
            </button>
            {(['GOOD', 'TOO_EASY', 'TOO_HARD', 'LOW_DISCRIMINATION', 'INSUFFICIENT_DATA'] as ItemQualityFlag[]).map((flag) => (
              <button
                key={flag}
                type="button"
                aria-pressed={flagFilter === flag}
                onClick={() => setFlagFilter(flag)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-bold tabular-nums transition-colors ${
                  flagFilter === flag
                    ? 'border-[#0A54C2] bg-[#0A54C2] !text-white'
                    : 'border-[var(--lms-border)] bg-[var(--lms-surface)] text-[var(--lms-ink-muted)]'
                }`}
              >
                {QUALITY_FLAG_META[flag].label} ({flagCounts[flag]})
              </button>
            ))}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--lms-ink-muted)]">
            Không có câu hỏi nào khớp bộ lọc chất lượng hiện tại.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[840px] text-left text-xs">
              <thead className="border-b border-[var(--lms-border)] bg-[var(--lms-surface-subtle)] text-[var(--lms-ink-muted)]">
                <tr>
                  <th className="px-4 py-3 font-bold w-[30%]">Câu hỏi &amp; Chủ đề / Bloom</th>
                  <th className="px-3 py-3 font-bold text-right whitespace-nowrap">Số lượt</th>
                  <th className="px-3 py-3 font-bold text-right whitespace-nowrap">Độ khó (p)</th>
                  <th className="px-3 py-3 font-bold text-right whitespace-nowrap">Độ phân biệt (D)</th>
                  <th className="px-3 py-3 font-bold whitespace-nowrap">Cờ chất lượng</th>
                  <th className="px-4 py-3 font-bold w-[26%]">Phân bố chọn phương án nhiễu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--lms-border)] align-top">
                {filteredItems.map((item) => {
                  const flagMeta = QUALITY_FLAG_META[item.qualityFlag]
                  const isExpanded = expandedQuestionId === item.questionId
                  return (
                    <tr key={item.questionId} className="hover:bg-[var(--lms-surface-subtle)]/35">
                      <td className="px-4 py-3 space-y-1.5">
                        <div className="flex items-start gap-1.5">
                          <span className="shrink-0 font-bold tabular-nums text-[#0A54C2] dark:text-[#8EC5FF]">
                            C{item.orderNo}.
                          </span>
                          <div className="min-w-0">
                            <p className={`text-xs font-semibold text-[var(--lms-ink)] break-words ${isExpanded ? '' : 'line-clamp-2'}`}>
                              {item.prompt || NO_DATA_LABEL}
                            </p>
                            {item.prompt.length > 90 && (
                              <button
                                type="button"
                                onClick={() => setExpandedQuestionId(isExpanded ? null : item.questionId)}
                                className="mt-0.5 text-[11px] font-bold text-[#0A54C2] hover:underline dark:text-[#8EC5FF]"
                              >
                                {isExpanded ? 'Thu gọn' : 'Xem đầy đủ'}
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {item.topic && <span className="tq-badge">{item.topic}</span>}
                          {item.bloomLevel && <span className="tq-badge">{formatBloom(item.bloomLevel)}</span>}
                          <span className="tq-badge">{formatQuestionType(item.questionType)}</span>
                        </div>
                      </td>

                      <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                        <span className="font-bold text-[var(--lms-ink)]">{item.attemptCount}</span>
                        <span className="block text-[10.5px] text-[var(--lms-ink-muted)]">
                          {item.correctCount} đúng
                        </span>
                      </td>

                      <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                        {item.difficultyP === null ? (
                          <span className="text-[11px] text-[var(--lms-ink-muted)]">{NO_DATA_LABEL}</span>
                        ) : (
                          <span className="font-bold text-[var(--lms-ink)]">
                            {item.difficultyP.toFixed(2)}
                            <span className="block text-[10.5px] font-normal text-[var(--lms-ink-muted)]">
                              ({Math.round(item.difficultyP * 100)}%)
                            </span>
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                        {item.discriminationD === null ? (
                          <span className="text-[11px] text-[var(--lms-ink-muted)]">{NO_DATA_LABEL}</span>
                        ) : (
                          <span
                            className={`font-bold ${
                              item.discriminationD < 0.2
                                ? 'text-[#BE123C] dark:text-rose-300'
                                : item.discriminationD >= 0.3
                                  ? 'text-[#0E7A5F] dark:text-[#6EE7A0]'
                                  : 'text-[#D97706] dark:text-amber-300'
                            }`}
                          >
                            {item.discriminationD >= 0 ? item.discriminationD.toFixed(2) : item.discriminationD.toFixed(2)}
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-3">
                        <span
                          title={item.qualityNote || flagMeta.hint}
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${flagMeta.cls}`}
                        >
                          {flagMeta.label}
                        </span>
                        {item.qualityNote && (
                          <p className="mt-1 text-[10.5px] text-[var(--lms-ink-muted)] max-w-[160px] break-words">
                            {item.qualityNote}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {item.optionDistribution.length === 0 ? (
                          <span className="text-[11px] text-[var(--lms-ink-muted)]">{NO_DATA_LABEL}</span>
                        ) : (
                          <div className="space-y-1.5">
                            {item.optionDistribution.map((opt) => {
                              const pct = Math.max(0, Math.min(100, opt.percent))
                              return (
                                <div key={opt.key} className="space-y-0.5" title={opt.content || opt.label}>
                                  <div className="flex items-center justify-between gap-2 text-[10.5px] tabular-nums">
                                    <span className={`font-bold ${opt.isCorrect ? 'text-[#0E7A5F] dark:text-[#6EE7A0]' : 'text-[var(--lms-ink)]'}`}>
                                      {opt.label}{opt.isCorrect ? ' ✓' : ''}
                                    </span>
                                    <span className="text-[var(--lms-ink-muted)]">
                                      {Math.round(pct)}% ({opt.count})
                                    </span>
                                  </div>
                                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--lms-surface-subtle)]">
                                    <div
                                      className={`h-full rounded-full ${opt.isCorrect ? 'bg-[#0E7A5F]' : 'bg-[#086FB5]'}`}
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
