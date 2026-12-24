'use client'

import { authHeaders, LmsApiError } from '@/lib/lmsFetch'
import { BLOOM_LABEL, DIFFICULTY_LABEL, QUESTION_TYPE_LABEL, type BloomLevel, type QuestionType } from './questionBankShared'

export type AssessmentStage = 'REGULAR' | 'PRE_TEST' | 'POST_TEST'
export type AppealStatus = 'PENDING' | 'IN_REVIEW' | 'RESOLVED' | 'REJECTED'
export type CompetencyLevel = 'NO_DATA' | 'NEEDS_SUPPORT' | 'DEVELOPING' | 'PROFICIENT'
export type ItemQualityFlag = 'GOOD' | 'TOO_EASY' | 'TOO_HARD' | 'LOW_DISCRIMINATION' | 'INSUFFICIENT_DATA'
export type CompetencyExportDataset = 'competency' | 'item-analysis' | 'at-risk'
export type CompetencyExportFormat = 'csv' | 'xlsx'

export const NO_DATA_LABEL = 'Chưa có dữ liệu'

export interface CompetencyCourseOption {
  id: string
  title: string
  code?: string | null
}

export interface CompetencyExamOption {
  id: string
  courseId: string
  title: string
  status: string
  assessmentStage: AssessmentStage
  rubricId: string | null
  rubricTitle: string | null
  totalPoints: number | null
  passingScore: number | null
  attemptCount: number
}

export interface RubricLevelOption {
  label: string
  points: number
  description?: string
}

export interface RubricCriterionOption {
  id: string
  title: string
  description: string
  maxPoints: number
  weight: number
  orderNo: number
  levels: RubricLevelOption[]
}

export interface RubricOption {
  id: string
  title: string
  description: string
  courseId: string | null
  isArchived: boolean
  criteria: RubricCriterionOption[]
}

export interface GradingQueueSummary {
  pendingManualExams: number
  readyToReleaseExams: number
  openAppeals: number
  pendingAssignments: number
}

export interface ExamAppealItem {
  id: string
  attemptId: string
  examId: string
  examTitle: string
  courseId: string | null
  courseTitle: string | null
  userId: string
  studentName: string
  studentCode: string | null
  attemptNo: number | null
  questionIds: string[]
  reason: string
  status: AppealStatus
  previousScore: number | null
  revisedScore: number | null
  totalPoints: number | null
  resolutionNote: string
  resolvedByName: string | null
  resolvedAt: string | null
  createdAt: string | null
}

export interface ExamQueueItem {
  attemptId: string
  examId: string
  examTitle: string
  courseId: string | null
  courseTitle: string | null
  userId: string
  studentName: string
  studentCode: string | null
  attemptNo: number
  gradingStatus: string
  score: number | null
  totalPoints: number | null
  submittedAt: string | null
  manualQuestionCount: number
  gradedManualCount: number
  rubricId: string | null
  rubricTitle: string | null
  assessmentStage: AssessmentStage
}

export interface AssignmentQueueItem {
  submissionId: string
  assignmentId: string
  assignmentTitle: string
  scheduleId: string | null
  scheduleName: string | null
  studentName: string
  studentCode: string | null
  submittedAt: string | null
  status: string
  isDraftGrade: boolean
  score: number | null
  maxScore: number | null
}

export interface ScoreHistoryItem {
  id: string
  attemptId: string | null
  submissionId: string | null
  examTitle: string | null
  studentName: string | null
  studentCode: string | null
  action: string
  previousScore: number | null
  newScore: number | null
  actorName: string | null
  reason: string
  createdAt: string | null
}

export interface GradingQueueData {
  summary: GradingQueueSummary
  appeals: ExamAppealItem[]
  examQueue: ExamQueueItem[]
  assignmentQueue: AssignmentQueueItem[]
  scoreHistory: ScoreHistoryItem[]
}

export interface AttemptRubricCriterionScore {
  criterionId: string
  points: number
  comment: string
}

export interface AttemptRubricQuestion {
  questionId: string
  attemptAnswerId: string | null
  prompt: string
  questionType: string
  points: number
  textAnswer: string
  manualScore: number | null
  manualFeedback: string
  rubricGuide: string | null
  scores: AttemptRubricCriterionScore[]
}

export interface AttemptRubricScoresData {
  attemptId: string
  examId: string
  examTitle: string
  gradingStatus: string
  score: number | null
  totalPoints: number | null
  rubric: RubricOption | null
  questions: AttemptRubricQuestion[]
}

export interface SmallSampleWarning {
  active: boolean
  sampleSize: number
  threshold: number
  message: string
}

export interface ScoreDistributionBin {
  key: string
  label: string
  count: number
  percent: number
}

export interface OptionDistributionItem {
  optionId: string | null
  key: string
  label: string
  content: string
  count: number
  percent: number
  isCorrect: boolean
}

export interface ItemAnalysisQuestionRow {
  questionId: string
  orderNo: number
  prompt: string
  questionType: string
  topic: string | null
  chapterTitle: string | null
  bloomLevel: string | null
  difficulty: string | null
  points: number
  attemptCount: number
  correctCount: number
  difficultyP: number | null
  discriminationD: number | null
  qualityFlag: ItemQualityFlag
  qualityNote: string | null
  optionDistribution: OptionDistributionItem[]
}

export interface ItemAnalysisSummary {
  sampleSize: number
  mean: number | null
  median: number | null
  stdDev: number | null
  passRate: number | null
  minScore: number | null
  maxScore: number | null
  totalPoints: number | null
  passingScore: number | null
}

export interface ItemAnalysisData {
  examId: string
  examTitle: string
  courseId: string | null
  courseTitle: string | null
  smallSampleWarning: SmallSampleWarning
  summary: ItemAnalysisSummary
  scoreDistribution: ScoreDistributionBin[]
  items: ItemAnalysisQuestionRow[]
}

export interface CompetencyProfileItem {
  key: string
  label: string
  topic: string | null
  chapterId: string | null
  chapterTitle: string | null
  accuracyPercent: number | null
  averageScore: number | null
  attemptedCount: number
  correctCount: number
  studentCount: number | null
  questionCount: number | null
  level: CompetencyLevel
}

export interface PrePostStudentRow {
  userId: string
  studentName: string
  studentCode: string | null
  preScore: number | null
  preTotalPoints: number | null
  prePercent: number | null
  postScore: number | null
  postTotalPoints: number | null
  postPercent: number | null
  deltaPercent: number | null
  trend: 'IMPROVED' | 'UNCHANGED' | 'DECLINED' | 'NO_DATA'
}

export interface PrePostComparisonData {
  preExamId: string | null
  preExamTitle: string | null
  postExamId: string | null
  postExamTitle: string | null
  matchedStudents: number
  smallSampleWarning: SmallSampleWarning
  preAvgPercent: number | null
  postAvgPercent: number | null
  deltaPercent: number | null
  improvedCount: number
  unchangedCount: number
  declinedCount: number
  students: PrePostStudentRow[]
}

export interface AtRiskStudentItem {
  userId: string
  studentName: string
  studentCode: string | null
  email: string | null
  averageScore: number | null
  averagePercent: number | null
  failedExamCount: number
  totalExamsTaken: number
  weakTopics: string[]
  reasons: string[]
  severity: 'HIGH' | 'MEDIUM'
}

export interface StaffCompetencyOverviewData {
  selectedCourseId: string | null
  courses: CompetencyCourseOption[]
  exams: CompetencyExamOption[]
  competencyProfile: CompetencyProfileItem[]
  prePostComparison: PrePostComparisonData
  atRiskStudents: AtRiskStudentItem[]
  scoreHistory: ScoreHistoryItem[]
}

export interface StudentExamHistoryItem {
  attemptId: string
  examId: string
  examTitle: string
  courseId: string | null
  courseTitle: string | null
  attemptNo: number
  score: number | null
  totalPoints: number | null
  percent: number | null
  passingScore: number | null
  passed: boolean | null
  gradingStatus: string
  submittedAt: string | null
  releasedAt: string | null
  assessmentStage: AssessmentStage
  appeal: ExamAppealItem | null
}

export interface StudentPrePostData {
  hasPair: boolean
  preExamTitle: string | null
  postExamTitle: string | null
  preScore: number | null
  preTotalPoints: number | null
  prePercent: number | null
  postScore: number | null
  postTotalPoints: number | null
  postPercent: number | null
  deltaPercent: number | null
}

export interface StudentCompetencyData {
  selectedCourseId: string | null
  courses: CompetencyCourseOption[]
  summary: {
    competencyAccuracyPercent: number | null
    releasedExamCount: number
    masteredTopicCount: number
    totalTopicCount: number
    activeAppealCount: number
  }
  competencyProfile: CompetencyProfileItem[]
  prePostComparison: StudentPrePostData
  examHistory: StudentExamHistoryItem[]
  appeals: ExamAppealItem[]
}

// ===== UI METADATA & BADGES (TQ Academy palette, Light & Dark) =====

export const COMPETENCY_LEVEL_META: Record<
  CompetencyLevel,
  { label: string; badgeCls: string; barCls: string }
> = {
  NO_DATA: {
    label: 'Chưa có dữ liệu',
    badgeCls: 'bg-[var(--lms-surface-subtle)] text-[var(--lms-ink-muted)]',
    barCls: 'bg-slate-300 dark:bg-slate-600',
  },
  NEEDS_SUPPORT: {
    label: 'Cần hỗ trợ',
    badgeCls: 'bg-rose-50 text-[#BE123C] dark:bg-rose-500/15 dark:text-rose-300',
    barCls: 'bg-[#BE123C]',
  },
  DEVELOPING: {
    label: 'Đang tiến bộ',
    badgeCls: 'bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-amber-300',
    barCls: 'bg-[#D97706]',
  },
  PROFICIENT: {
    label: 'Thành thạo',
    badgeCls: 'bg-emerald-50 text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-[#6EE7A0]',
    barCls: 'bg-[#0E7A5F]',
  },
}

export const APPEAL_STATUS_META: Record<AppealStatus, { label: string; cls: string }> = {
  PENDING: {
    label: 'Chờ xử lý',
    cls: 'bg-amber-50 text-[#D97706] border border-[#D97706]/30 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/30',
  },
  IN_REVIEW: {
    label: 'Đang xem xét',
    cls: 'bg-[#EAF2FF] text-[#0A54C2] border border-[#0A54C2]/25 dark:bg-[#132A47] dark:text-[#8EC5FF] dark:border-[#8EC5FF]/30',
  },
  RESOLVED: {
    label: 'Đã chấp nhận',
    cls: 'bg-emerald-50 text-[#0E7A5F] border border-[#0E7A5F]/25 dark:bg-emerald-500/15 dark:text-[#6EE7A0] dark:border-emerald-400/30',
  },
  REJECTED: {
    label: 'Từ chối',
    cls: 'bg-rose-50 text-[#BE123C] border border-[#BE123C]/25 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-400/30',
  },
}

export const QUALITY_FLAG_META: Record<ItemQualityFlag, { label: string; cls: string; hint: string }> = {
  GOOD: {
    label: 'Tốt',
    cls: 'bg-emerald-50 text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-[#6EE7A0]',
    hint: 'Độ khó và độ phân biệt trong ngưỡng chuẩn.',
  },
  TOO_EASY: {
    label: 'Quá dễ',
    cls: 'bg-[#EAF2FF] text-[#086FB5] dark:bg-[#132A47] dark:text-[#7DC1FF]',
    hint: 'Tỷ lệ đúng rất cao (p > 0.85), ít khả năng phân tầng.',
  },
  TOO_HARD: {
    label: 'Quá khó',
    cls: 'bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-amber-300',
    hint: 'Tỷ lệ đúng rất thấp (p < 0.25), cần rà soát đề hoặc kiến thức nền.',
  },
  LOW_DISCRIMINATION: {
    label: 'Phân biệt thấp',
    cls: 'bg-rose-50 text-[#BE123C] dark:bg-rose-500/15 dark:text-rose-300',
    hint: 'Độ phân biệt D thấp (< 0.2), cần kiểm tra phương án nhiễu hoặc đáp án.',
  },
  INSUFFICIENT_DATA: {
    label: 'Thiếu dữ liệu',
    cls: 'bg-[var(--lms-surface-subtle)] text-[var(--lms-ink-muted)]',
    hint: 'Chưa đủ lượt làm bài để kết luận chất lượng câu hỏi.',
  },
}

export const STAGE_META: Record<AssessmentStage, { label: string; shortLabel: string; cls: string }> = {
  REGULAR: {
    label: 'Đề định kỳ / thường',
    shortLabel: 'Đề thường',
    cls: 'bg-[var(--lms-surface-subtle)] text-[var(--lms-ink-muted)]',
  },
  PRE_TEST: {
    label: 'Pre-test (Đánh giá đầu vào)',
    shortLabel: 'Pre-test',
    cls: 'bg-[#EAF2FF] text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]',
  },
  POST_TEST: {
    label: 'Post-test (Đánh giá đầu ra)',
    shortLabel: 'Post-test',
    cls: 'bg-emerald-50 text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-[#6EE7A0]',
  },
}

export const GRADING_STATUS_META: Record<string, { label: string; cls: string }> = {
  PENDING_MANUAL: {
    label: 'Chờ chấm tự luận',
    cls: 'bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-amber-300',
  },
  AUTO_GRADED: {
    label: 'Chờ công bố',
    cls: 'bg-[#EAF2FF] text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]',
  },
  GRADED: {
    label: 'Sẵn sàng công bố',
    cls: 'bg-[#EAF2FF] text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]',
  },
  RELEASED: {
    label: 'Đã công bố',
    cls: 'bg-emerald-50 text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-[#6EE7A0]',
  },
}

export const AUDIT_ACTION_META: Record<string, { label: string; cls: string }> = {
  GRADE: { label: 'Chấm điểm', cls: 'bg-[#EAF2FF] text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]' },
  GRADED: { label: 'Đã chấm', cls: 'bg-[#EAF2FF] text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]' },
  RUBRIC_GRADE: { label: 'Chấm Rubric', cls: 'bg-[#EAF2FF] text-[#086FB5] dark:bg-[#132A47] dark:text-[#7DC1FF]' },
  REGRADE: { label: 'Điều chỉnh điểm', cls: 'bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-amber-300' },
  APPEAL_SUBMITTED: { label: 'Gửi phúc khảo', cls: 'bg-[#EAF2FF] text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]' },
  APPEAL_RESOLVED: { label: 'Chấp nhận phúc khảo', cls: 'bg-emerald-50 text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-[#6EE7A0]' },
  APPEAL_REJECTED: { label: 'Từ chối phúc khảo', cls: 'bg-rose-50 text-[#BE123C] dark:bg-rose-500/15 dark:text-rose-300' },
  RELEASE: { label: 'Công bố điểm', cls: 'bg-emerald-50 text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-[#6EE7A0]' },
}

// ===== FORMATTERS =====

export function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

export function toFiniteNumber(value: unknown, fallback = 0): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

export function formatStatNumber(value: number | null | undefined, maxDigits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return NO_DATA_LABEL
  const factor = Math.pow(10, maxDigits)
  const rounded = Math.round(value * factor) / factor
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(Math.min(maxDigits, 2)).replace(/\.?0+$/, '')
}

export function formatPercentOrEmpty(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return NO_DATA_LABEL
  const factor = Math.pow(10, digits)
  const rounded = Math.round(value * factor) / factor
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(digits)}%`
}

export function formatScoreRatio(score: number | null | undefined, totalPoints: number | null | undefined): string {
  if (score === null || score === undefined || !Number.isFinite(score)) return NO_DATA_LABEL
  const s = formatStatNumber(score, 2)
  if (totalPoints !== null && totalPoints !== undefined && Number.isFinite(totalPoints) && totalPoints > 0) {
    return `${s}/${formatStatNumber(totalPoints, 2)}`
  }
  return s
}

export function formatDeltaPercent(delta: number | null | undefined): { text: string; arrow: string; cls: string } {
  if (delta === null || delta === undefined || !Number.isFinite(delta)) {
    return { text: NO_DATA_LABEL, arrow: '', cls: 'text-[var(--lms-ink-muted)]' }
  }
  const rounded = Math.round(delta * 10) / 10
  if (rounded > 0) {
    return {
      text: `+${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}%`,
      arrow: '▲',
      cls: 'text-[#0E7A5F] dark:text-[#6EE7A0]',
    }
  }
  if (rounded < 0) {
    return {
      text: `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}%`,
      arrow: '▼',
      cls: 'text-[#BE123C] dark:text-rose-300',
    }
  }
  return {
    text: '0%',
    arrow: '—',
    cls: 'text-[var(--lms-ink-muted)]',
  }
}

export function formatBloom(bloom?: string | null): string {
  if (!bloom) return ''
  return BLOOM_LABEL[bloom as BloomLevel] || bloom
}

export function formatDifficulty(diff?: string | null): string {
  if (!diff) return ''
  return DIFFICULTY_LABEL[diff] || diff
}

export function formatQuestionType(t?: string | null): string {
  if (!t) return ''
  return QUESTION_TYPE_LABEL[t as QuestionType] || t
}

// ===== NORMALIZERS =====

export function normalizeStage(raw: unknown): AssessmentStage {
  const s = String(raw || '').toUpperCase().trim()
  if (s === 'PRE_TEST' || s === 'PRETEST') return 'PRE_TEST'
  if (s === 'POST_TEST' || s === 'POSTTEST') return 'POST_TEST'
  return 'REGULAR'
}

export function normalizeAppealStatus(raw: unknown): AppealStatus {
  const s = String(raw || '').toUpperCase().trim()
  if (s === 'IN_REVIEW' || s === 'REVIEWING') return 'IN_REVIEW'
  if (s === 'RESOLVED' || s === 'APPROVED' || s === 'ACCEPTED') return 'RESOLVED'
  if (s === 'REJECTED' || s === 'DENIED') return 'REJECTED'
  return 'PENDING'
}

export function normalizeCompetencyLevel(raw: unknown, accuracyPercent: number | null, attemptedCount: number): CompetencyLevel {
  if (typeof raw === 'string' && raw.trim()) {
    const s = raw.toUpperCase().trim()
    if (s === 'NO_DATA' || s === 'NOT_STARTED' || s === 'NONE' || s === 'INSUFFICIENT_DATA') return 'NO_DATA'
    if (s === 'NEEDS_SUPPORT' || s === 'NEEDS_WORK' || s === 'AT_RISK' || s === 'WEAK' || s === 'LOW') return 'NEEDS_SUPPORT'
    if (s === 'DEVELOPING' || s === 'IN_PROGRESS' || s === 'MEDIUM' || s === 'MODERATE') return 'DEVELOPING'
    if (s === 'PROFICIENT' || s === 'MASTERED' || s === 'STRONG' || s === 'HIGH') return 'PROFICIENT'
  }
  if (attemptedCount <= 0 || accuracyPercent === null) return 'NO_DATA'
  if (accuracyPercent >= 80) return 'PROFICIENT'
  if (accuracyPercent >= 60) return 'DEVELOPING'
  return 'NEEDS_SUPPORT'
}

export function normalizeQualityFlag(raw: unknown, p: number | null, d: number | null, attempts: number): ItemQualityFlag {
  if (typeof raw === 'string' && raw.trim()) {
    const s = raw.toUpperCase().trim()
    if (s === 'GOOD' || s === 'OK' || s === 'VALID') return 'GOOD'
    if (s === 'TOO_EASY' || s === 'EASY') return 'TOO_EASY'
    if (s === 'TOO_HARD' || s === 'HARD') return 'TOO_HARD'
    if (s === 'LOW_DISCRIMINATION' || s === 'POOR_DISCRIMINATION' || s === 'NEGATIVE_DISCRIMINATION') return 'LOW_DISCRIMINATION'
    if (s === 'INSUFFICIENT_DATA' || s === 'NO_DATA' || s === 'SMALL_SAMPLE') return 'INSUFFICIENT_DATA'
  }
  if (attempts < 3 || p === null) return 'INSUFFICIENT_DATA'
  if (d !== null && d < 0.2) return 'LOW_DISCRIMINATION'
  if (p > 0.85) return 'TOO_EASY'
  if (p < 0.25) return 'TOO_HARD'
  return 'GOOD'
}

export function normalizeRubric(raw: any): RubricOption {
  const criteriaRaw = Array.isArray(raw?.criteria) ? raw.criteria : []
  const criteria: RubricCriterionOption[] = criteriaRaw.map((c: any, i: number) => {
    let levelsRaw: any[] = []
    if (Array.isArray(c?.levels)) levelsRaw = c.levels
    else if (typeof c?.levels === 'string') {
      try {
        const parsed = JSON.parse(c.levels)
        if (Array.isArray(parsed)) levelsRaw = parsed
      } catch {
        levelsRaw = []
      }
    }
    return {
      id: String(c?.id ?? `crit-${i}`),
      title: String(c?.title ?? `Tiêu chí ${i + 1}`),
      description: String(c?.description ?? ''),
      maxPoints: toFiniteNumber(c?.maxPoints, 10),
      weight: toFiniteNumber(c?.weight, 1),
      orderNo: toFiniteNumber(c?.orderNo, i + 1),
      levels: levelsRaw
        .map((lv: any) => ({
          label: String(lv?.label ?? lv?.title ?? ''),
          points: toFiniteNumber(lv?.points ?? lv?.score, 0),
          description: lv?.description ?? lv?.desc ?? undefined,
        }))
        .filter((lv) => lv.label.length > 0),
    }
  })

  return {
    id: String(raw?.id ?? ''),
    title: String(raw?.title ?? 'Rubric'),
    description: String(raw?.description ?? ''),
    courseId: raw?.courseId ?? null,
    isArchived: Boolean(raw?.isArchived),
    criteria,
  }
}

export function normalizeExamAppeal(raw: any): ExamAppealItem {
  let questionIds: string[] = []
  if (Array.isArray(raw?.questionIds)) {
    questionIds = raw.questionIds.map((x: any) => String(x))
  } else if (typeof raw?.questionIdsJson === 'string') {
    try {
      const parsed = JSON.parse(raw.questionIdsJson)
      if (Array.isArray(parsed)) questionIds = parsed.map((x: any) => String(x))
    } catch {
      questionIds = []
    }
  }
  const person = raw?.user ?? raw?.student ?? null
  return {
    id: String(raw?.id ?? ''),
    attemptId: String(raw?.attemptId ?? raw?.attempt?.id ?? ''),
    examId: String(raw?.examId ?? raw?.exam?.id ?? raw?.attempt?.examId ?? ''),
    examTitle: String(raw?.examTitle ?? raw?.exam?.title ?? raw?.attempt?.exam?.title ?? 'Đề thi'),
    courseId: raw?.courseId ?? raw?.exam?.courseId ?? raw?.course?.id ?? null,
    courseTitle: raw?.courseTitle ?? raw?.exam?.course?.title ?? raw?.course?.title ?? null,
    userId: String(raw?.userId ?? person?.id ?? ''),
    studentName: String(raw?.studentName ?? person?.name ?? 'Học viên'),
    studentCode: raw?.studentCode ?? person?.studentCode ?? null,
    attemptNo: toNullableNumber(raw?.attemptNo ?? raw?.attempt?.attemptNo),
    questionIds,
    reason: String(raw?.reason ?? ''),
    status: normalizeAppealStatus(raw?.status),
    previousScore: toNullableNumber(raw?.previousScore ?? raw?.oldScore ?? raw?.attempt?.score),
    revisedScore: toNullableNumber(raw?.revisedScore ?? raw?.newScore),
    totalPoints: toNullableNumber(raw?.totalPoints ?? raw?.attempt?.totalPoints),
    resolutionNote: String(raw?.resolutionNote ?? ''),
    resolvedByName: raw?.resolvedByName ?? raw?.resolvedBy?.name ?? null,
    resolvedAt: raw?.resolvedAt ?? null,
    createdAt: raw?.createdAt ?? null,
  }
}

export function normalizeScoreHistory(rawList: any): ScoreHistoryItem[] {
  if (!Array.isArray(rawList)) return []
  return rawList.map((row: any, idx: number) => ({
    id: String(row?.id ?? `hist-${idx}`),
    attemptId: row?.attemptId ?? null,
    submissionId: row?.submissionId ?? null,
    examTitle: row?.examTitle ?? row?.title ?? row?.assignmentTitle ?? row?.targetTitle ?? null,
    studentName: row?.studentName ?? row?.student?.name ?? null,
    studentCode: row?.studentCode ?? row?.student?.studentCode ?? null,
    action: String(row?.action ?? 'REGRADE'),
    previousScore: toNullableNumber(row?.previousScore ?? row?.scoreBefore ?? row?.oldScore),
    newScore: toNullableNumber(row?.newScore ?? row?.scoreAfter),
    actorName: row?.actorName ?? row?.actor?.name ?? row?.changedByName ?? null,
    reason: String(row?.reason ?? row?.note ?? ''),
    createdAt: row?.createdAt ?? null,
  }))
}

export function normalizeGradingQueue(raw: any): GradingQueueData {
  const s = raw?.summary ?? raw?.counts ?? {}
  const appealsRaw = Array.isArray(raw?.appeals) ? raw.appeals : []
  const examQueueRaw = Array.isArray(raw?.examQueue)
    ? raw.examQueue
    : Array.isArray(raw?.exams)
      ? raw.exams
      : []
  const assignmentQueueRaw = Array.isArray(raw?.assignmentQueue)
    ? raw.assignmentQueue
    : Array.isArray(raw?.assignments)
      ? raw.assignments
      : []
  const scoreHistoryRaw = Array.isArray(raw?.scoreHistory)
    ? raw.scoreHistory
    : Array.isArray(raw?.auditLogs)
      ? raw.auditLogs
      : Array.isArray(raw?.history)
        ? raw.history
        : []

  const appeals = appealsRaw.map(normalizeExamAppeal)

  const examQueue: ExamQueueItem[] = examQueueRaw.map((row: any, idx: number) => {
    const person = row?.user ?? row?.student ?? null
    return {
      attemptId: String(row?.attemptId ?? row?.id ?? `eq-${idx}`),
      examId: String(row?.examId ?? row?.exam?.id ?? ''),
      examTitle: String(row?.examTitle ?? row?.exam?.title ?? 'Đề thi'),
      courseId: row?.courseId ?? row?.exam?.courseId ?? null,
      courseTitle: row?.courseTitle ?? row?.exam?.course?.title ?? null,
      userId: String(row?.userId ?? person?.id ?? ''),
      studentName: String(row?.studentName ?? person?.name ?? 'Học viên'),
      studentCode: row?.studentCode ?? person?.studentCode ?? null,
      attemptNo: toFiniteNumber(row?.attemptNo, 1),
      gradingStatus: String(row?.gradingStatus ?? 'PENDING_MANUAL'),
      score: toNullableNumber(row?.score),
      totalPoints: toNullableNumber(row?.totalPoints),
      submittedAt: row?.submittedAt ?? null,
      manualQuestionCount: toFiniteNumber(row?.manualQuestionCount ?? row?.essayCount, 0),
      gradedManualCount: toFiniteNumber(row?.gradedManualCount, 0),
      rubricId: row?.rubricId ?? row?.exam?.rubricId ?? null,
      rubricTitle: row?.rubricTitle ?? row?.exam?.rubric?.title ?? null,
      assessmentStage: normalizeStage(row?.assessmentStage ?? row?.exam?.assessmentStage),
    }
  })

  const assignmentQueue: AssignmentQueueItem[] = assignmentQueueRaw.map((row: any, idx: number) => {
    const person = row?.user ?? row?.student ?? null
    return {
      submissionId: String(row?.submissionId ?? row?.id ?? `aq-${idx}`),
      assignmentId: String(row?.assignmentId ?? row?.assignment?.id ?? ''),
      assignmentTitle: String(row?.assignmentTitle ?? row?.assignment?.title ?? 'Bài tập'),
      scheduleId: row?.scheduleId ?? row?.schedule?.id ?? null,
      scheduleName: row?.scheduleName ?? row?.schedule?.name ?? null,
      studentName: String(row?.studentName ?? person?.name ?? 'Học viên'),
      studentCode: row?.studentCode ?? person?.studentCode ?? null,
      submittedAt: row?.submittedAt ?? null,
      status: String(row?.status ?? 'SUBMITTED'),
      isDraftGrade: Boolean(row?.isDraftGrade),
      score: toNullableNumber(row?.score),
      maxScore: toNullableNumber(row?.maxScore),
    }
  })

  const scoreHistory = normalizeScoreHistory(scoreHistoryRaw)

  const pendingManualFallback = examQueue.filter((e) => e.gradingStatus === 'PENDING_MANUAL').length
  const readyFallback = examQueue.filter((e) => e.gradingStatus === 'AUTO_GRADED' || e.gradingStatus === 'GRADED').length
  const openAppealsFallback = appeals.filter((a: ExamAppealItem) => a.status === 'PENDING' || a.status === 'IN_REVIEW').length

  return {
    summary: {
      pendingManualExams: toFiniteNumber(
        s?.pendingManualCount ?? s?.pendingManualExams ?? s?.pendingManual ?? s?.pendingExams,
        pendingManualFallback,
      ),
      readyToReleaseExams: toFiniteNumber(
        s?.readyToReleaseCount ?? s?.readyToReleaseExams ?? s?.readyToRelease ?? s?.readyExams,
        readyFallback,
      ),
      openAppeals: toFiniteNumber(
        s?.openAppealsCount ?? s?.openAppeals ?? s?.pendingAppeals,
        openAppealsFallback,
      ),
      pendingAssignments: toFiniteNumber(
        s?.pendingAssignmentCount ?? s?.pendingAssignments ?? s?.pendingSubmissions,
        assignmentQueue.length,
      ),
    },
    appeals,
    examQueue,
    assignmentQueue,
    scoreHistory,
  }
}

export function normalizeAttemptRubricScores(raw: any): AttemptRubricScoresData {
  const attempt = raw?.attempt ?? raw ?? {}
  const rubricRaw = raw?.rubric ?? attempt?.rubric ?? null
  const questionsRaw = Array.isArray(raw?.questions)
    ? raw.questions
    : Array.isArray(raw?.answers)
      ? raw.answers
      : Array.isArray(attempt?.questions)
        ? attempt.questions
        : []

  const questions: AttemptRubricQuestion[] = questionsRaw.map((q: any, idx: number) => {
    const scoreArr = Array.isArray(q?.scores)
      ? q.scores
      : Array.isArray(q?.rubricScores)
        ? q.rubricScores
        : Array.isArray(q?.answer?.rubricScores)
          ? q.answer.rubricScores
          : []
    return {
      questionId: String(q?.questionId ?? q?.id ?? `rq-${idx}`),
      attemptAnswerId: q?.attemptAnswerId ?? q?.answer?.id ?? null,
      prompt: String(q?.prompt ?? `Câu ${idx + 1}`),
      questionType: String(q?.questionType ?? q?.type ?? 'ESSAY'),
      points: toFiniteNumber(q?.points, 1),
      textAnswer: String(q?.textAnswer ?? q?.answer?.textAnswer ?? q?.answerText ?? ''),
      manualScore: toNullableNumber(q?.manualScore ?? q?.answer?.manualScore ?? q?.earnedScore),
      manualFeedback: String(q?.manualFeedback ?? q?.answer?.manualFeedback ?? q?.feedback ?? ''),
      rubricGuide: q?.rubricGuide ?? null,
      scores: scoreArr.map((sc: any) => ({
        criterionId: String(sc?.criterionId ?? ''),
        points: toFiniteNumber(sc?.points, 0),
        comment: String(sc?.comment ?? ''),
      })),
    }
  })

  return {
    attemptId: String(raw?.attemptId ?? attempt?.id ?? ''),
    examId: String(raw?.examId ?? attempt?.examId ?? ''),
    examTitle: String(raw?.examTitle ?? attempt?.exam?.title ?? 'Đề thi'),
    gradingStatus: String(raw?.gradingStatus ?? attempt?.gradingStatus ?? ''),
    score: toNullableNumber(raw?.score ?? attempt?.score),
    totalPoints: toNullableNumber(raw?.totalPoints ?? attempt?.totalPoints),
    rubric: rubricRaw ? normalizeRubric(rubricRaw) : null,
    questions,
  }
}

export function normalizeSmallSampleWarning(raw: any, fallbackSampleSize: number, defaultThreshold = 10): SmallSampleWarning {
  if (raw && typeof raw === 'object') {
    const sampleSize = toFiniteNumber(raw.sampleSize ?? raw.n ?? raw.count, fallbackSampleSize)
    const threshold = toFiniteNumber(raw.threshold ?? raw.minSampleSize, defaultThreshold)
    const active = typeof raw.active === 'boolean' ? raw.active : sampleSize < threshold
    const message = String(
      raw.message ||
        (active
          ? `Cỡ mẫu hiện tại nhỏ (n = ${sampleSize} < ${threshold}). Các chỉ số thống kê chỉ mang tính tham khảo ban đầu, chưa nên dùng để kết luận cứng.`
          : ''),
    )
    return { active, sampleSize, threshold, message }
  }
  const active = fallbackSampleSize < defaultThreshold
  return {
    active,
    sampleSize: fallbackSampleSize,
    threshold: defaultThreshold,
    message: active
      ? `Cỡ mẫu hiện tại nhỏ (n = ${fallbackSampleSize} < ${defaultThreshold}). Các chỉ số thống kê chỉ mang tính tham khảo ban đầu.`
      : '',
  }
}

export function normalizeItemAnalysis(raw: any): ItemAnalysisData {
  const s = raw?.summary ?? raw?.stats ?? {}
  const sampleSize = toFiniteNumber(s?.sampleSize ?? s?.n ?? raw?.sampleSize ?? raw?.attemptCount, 0)
  const smallSampleWarning = normalizeSmallSampleWarning(raw?.smallSampleWarning, sampleSize, 10)

  const binsRaw = Array.isArray(raw?.scoreDistribution)
    ? raw.scoreDistribution
    : Array.isArray(raw?.distribution)
      ? raw.distribution
      : Array.isArray(raw?.bins)
        ? raw.bins
        : []

  const scoreDistribution: ScoreDistributionBin[] = binsRaw.map((b: any, i: number) => ({
    key: String(b?.key ?? b?.range ?? b?.label ?? `bin-${i}`),
    label: String(b?.label ?? b?.range ?? b?.bucket ?? `Khoảng ${i + 1}`),
    count: toFiniteNumber(b?.count ?? b?.students, 0),
    percent: toFiniteNumber(b?.percent ?? b?.percentage, 0),
  }))

  const itemsRaw = Array.isArray(raw?.items)
    ? raw.items
    : Array.isArray(raw?.questions)
      ? raw.questions
      : []

  const items: ItemAnalysisQuestionRow[] = itemsRaw.map((it: any, idx: number) => {
    const attemptCount = toFiniteNumber(it?.attemptCount ?? it?.attempts ?? it?.totalAnswered ?? it?.n, 0)
    const correctCount = toFiniteNumber(it?.correctCount ?? it?.correct, 0)
    const difficultyP = toNullableNumber(it?.difficultyP ?? it?.difficultyIndex ?? it?.pValue ?? it?.p)
    const discriminationD = toNullableNumber(it?.discriminationD ?? it?.discriminationIndex ?? it?.dValue ?? it?.d)
    const optRaw = Array.isArray(it?.optionDistribution) ? it.optionDistribution : []
    const optionDistribution: OptionDistributionItem[] = optRaw.map((o: any, oi: number) => ({
      optionId: o?.optionId ?? o?.id ?? null,
      key: String(o?.key ?? o?.optionId ?? String.fromCharCode(65 + oi)),
      label: String(o?.label ?? o?.key ?? String.fromCharCode(65 + oi)),
      content: String(o?.content ?? o?.text ?? ''),
      count: toFiniteNumber(o?.count, 0),
      percent: toFiniteNumber(o?.percent ?? o?.percentage, 0),
      isCorrect: Boolean(o?.isCorrect),
    }))
    return {
      questionId: String(it?.questionId ?? it?.id ?? `ia-${idx}`),
      orderNo: toFiniteNumber(it?.orderNo, idx + 1),
      prompt: String(it?.prompt ?? ''),
      questionType: String(it?.questionType ?? it?.type ?? 'SINGLE_CHOICE'),
      topic: it?.topic ?? null,
      chapterTitle: it?.chapterTitle ?? null,
      bloomLevel: it?.bloomLevel ?? null,
      difficulty: it?.difficulty ?? null,
      points: toFiniteNumber(it?.points, 1),
      attemptCount,
      correctCount,
      difficultyP,
      discriminationD,
      qualityFlag: normalizeQualityFlag(it?.qualityFlag ?? it?.flag ?? it?.qualityStatus, difficultyP, discriminationD, attemptCount),
      qualityNote: it?.qualityNote ?? it?.flagReason ?? null,
      optionDistribution,
    }
  })

  return {
    examId: String(raw?.examId ?? raw?.exam?.id ?? ''),
    examTitle: String(raw?.examTitle ?? raw?.exam?.title ?? 'Đề thi'),
    courseId: raw?.courseId ?? raw?.exam?.courseId ?? null,
    courseTitle: raw?.courseTitle ?? raw?.exam?.course?.title ?? null,
    smallSampleWarning,
    summary: {
      sampleSize,
      mean: toNullableNumber(s?.mean ?? s?.average ?? s?.avgScore),
      median: toNullableNumber(s?.median),
      stdDev: toNullableNumber(s?.stdDev ?? s?.standardDeviation),
      passRate: toNullableNumber(s?.passRate ?? s?.passRatePercent),
      minScore: toNullableNumber(s?.minScore ?? s?.min),
      maxScore: toNullableNumber(s?.maxScore ?? s?.max),
      totalPoints: toNullableNumber(s?.totalPoints ?? raw?.exam?.totalPoints),
      passingScore: toNullableNumber(s?.passingScore ?? raw?.exam?.passingScore),
    },
    scoreDistribution,
    items,
  }
}

export function normalizeCompetencyProfile(rawList: any): CompetencyProfileItem[] {
  if (!Array.isArray(rawList)) return []
  return rawList.map((m: any, idx: number) => {
    const attemptedCount = toFiniteNumber(m?.attemptCount ?? m?.attemptedCount ?? m?.answeredCount ?? m?.attempts, 0)
    const correctCount = toFiniteNumber(m?.correctCount ?? m?.correct, 0)
    const accuracyPercent = toNullableNumber(m?.accuracyPercent ?? m?.masteryPercent ?? m?.proficiencyPercent ?? m?.accuracy)
    const label = String(m?.label ?? m?.topic ?? m?.chapterTitle ?? `Chủ đề ${idx + 1}`)
    return {
      key: String(m?.key ?? `${m?.chapterId || 'topic'}-${label}-${idx}`),
      label,
      topic: m?.topic ?? null,
      chapterId: m?.chapterId ?? null,
      chapterTitle: m?.chapterTitle ?? null,
      accuracyPercent,
      averageScore: toNullableNumber(m?.averageScore),
      attemptedCount,
      correctCount,
      studentCount: toNullableNumber(m?.studentCount),
      questionCount: toNullableNumber(m?.questionCount ?? m?.totalQuestions),
      level: normalizeCompetencyLevel(m?.level ?? m?.masteryLevel ?? m?.status, accuracyPercent, attemptedCount),
    }
  })
}

export function normalizeStaffCompetencyOverview(raw: any): StaffCompetencyOverviewData {
  const courses: CompetencyCourseOption[] = Array.isArray(raw?.courses)
    ? raw.courses.map((c: any) => ({
        id: String(c?.id ?? ''),
        title: String(c?.title ?? 'Khóa học'),
        code: c?.code ?? null,
      }))
    : []

  const exams: CompetencyExamOption[] = Array.isArray(raw?.exams)
    ? raw.exams.map((e: any) => ({
        id: String(e?.id ?? ''),
        courseId: String(e?.courseId ?? raw?.selectedCourseId ?? ''),
        title: String(e?.title ?? 'Đề thi'),
        status: String(e?.status ?? 'PUBLISHED'),
        assessmentStage: normalizeStage(e?.assessmentStage),
        rubricId: e?.rubricId ?? e?.rubric?.id ?? null,
        rubricTitle: e?.rubricTitle ?? e?.rubric?.title ?? null,
        totalPoints: toNullableNumber(e?.totalPoints),
        passingScore: toNullableNumber(e?.passingScore),
        attemptCount: toFiniteNumber(e?.attemptCount ?? e?._count?.attempts, 0),
      }))
    : []

  const competencyProfile = normalizeCompetencyProfile(raw?.competencyProfile ?? raw?.profile ?? raw?.topicMastery)

  const pp = raw?.prePostComparison ?? raw?.prePost ?? {}
  const ppStudentsRaw = Array.isArray(pp?.students) ? pp.students : Array.isArray(pp?.rows) ? pp.rows : []
  const ppStudents: PrePostStudentRow[] = ppStudentsRaw.map((st: any, i: number) => {
    const prePercent = toNullableNumber(st?.prePercent ?? st?.preScorePercent)
    const postPercent = toNullableNumber(st?.postPercent ?? st?.postScorePercent)
    const deltaPercent = toNullableNumber(
      st?.deltaPercent ?? (prePercent !== null && postPercent !== null ? postPercent - prePercent : null),
    )
    let trend: PrePostStudentRow['trend'] = 'NO_DATA'
    if (st?.trend === 'IMPROVED' || st?.trend === 'UNCHANGED' || st?.trend === 'DECLINED') {
      trend = st.trend
    } else if (deltaPercent !== null) {
      trend = deltaPercent > 0.05 ? 'IMPROVED' : deltaPercent < -0.05 ? 'DECLINED' : 'UNCHANGED'
    }
    return {
      userId: String(st?.userId ?? st?.id ?? `pp-${i}`),
      studentName: String(st?.studentName ?? st?.name ?? 'Học viên'),
      studentCode: st?.studentCode ?? null,
      preScore: toNullableNumber(st?.preScore),
      preTotalPoints: toNullableNumber(st?.preTotalPoints),
      prePercent,
      postScore: toNullableNumber(st?.postScore),
      postTotalPoints: toNullableNumber(st?.postTotalPoints),
      postPercent,
      deltaPercent,
      trend,
    }
  })

  const matchedStudents = toFiniteNumber(pp?.matchedStudents ?? pp?.sampleSize, ppStudents.length)
  const prePostComparison: PrePostComparisonData = {
    preExamId: pp?.preExamId ?? pp?.preExam?.id ?? null,
    preExamTitle: pp?.preExamTitle ?? pp?.preExam?.title ?? null,
    postExamId: pp?.postExamId ?? pp?.postExam?.id ?? null,
    postExamTitle: pp?.postExamTitle ?? pp?.postExam?.title ?? null,
    matchedStudents,
    smallSampleWarning: normalizeSmallSampleWarning(pp?.smallSampleWarning, matchedStudents, 10),
    preAvgPercent: toNullableNumber(pp?.preAvgPercent ?? pp?.preAveragePercent),
    postAvgPercent: toNullableNumber(pp?.postAvgPercent ?? pp?.postAveragePercent),
    deltaPercent: toNullableNumber(pp?.deltaPercent),
    improvedCount: toFiniteNumber(pp?.improvedCount, ppStudents.filter((s) => s.trend === 'IMPROVED').length),
    unchangedCount: toFiniteNumber(pp?.unchangedCount, ppStudents.filter((s) => s.trend === 'UNCHANGED').length),
    declinedCount: toFiniteNumber(pp?.declinedCount, ppStudents.filter((s) => s.trend === 'DECLINED').length),
    students: ppStudents,
  }

  const atRiskRaw = Array.isArray(raw?.atRiskStudents) ? raw.atRiskStudents : []
  const atRiskStudents: AtRiskStudentItem[] = atRiskRaw.map((ar: any, i: number) => ({
    userId: String(ar?.userId ?? ar?.id ?? `risk-${i}`),
    studentName: String(ar?.studentName ?? ar?.name ?? 'Học viên'),
    studentCode: ar?.studentCode ?? null,
    email: ar?.email ?? null,
    averageScore: toNullableNumber(ar?.averageScore ?? ar?.avgScore),
    averagePercent: toNullableNumber(ar?.averagePercent ?? ar?.avgPercent),
    failedExamCount: toFiniteNumber(ar?.failedExamsCount ?? ar?.failedExamCount ?? ar?.failedCount, 0),
    totalExamsTaken: toFiniteNumber(ar?.totalExamsTaken ?? ar?.examCount, 0),
    weakTopics: Array.isArray(ar?.weakTopics) ? ar.weakTopics.map((x: any) => String(x?.label ?? x?.topic ?? x)).filter(Boolean) : [],
    reasons: Array.isArray(ar?.reasons) ? ar.reasons.map((x: any) => String(x)).filter(Boolean) : ar?.reason ? [String(ar.reason)] : [],
    severity:
      ar?.severity === 'HIGH' || ar?.riskLevel === 'HIGH' || toFiniteNumber(ar?.failedExamsCount ?? ar?.failedExamCount, 0) >= 2
        ? 'HIGH'
        : 'MEDIUM',
  }))

  const scoreHistory = normalizeScoreHistory(raw?.scoreHistory)

  return {
    selectedCourseId: raw?.selectedCourseId ?? courses[0]?.id ?? null,
    courses,
    exams,
    competencyProfile,
    prePostComparison,
    atRiskStudents,
    scoreHistory,
  }
}

export function normalizeStudentCompetency(
  raw: any,
  appealsRawOverride?: any,
  myExamsRaw?: any,
): StudentCompetencyData {
  const courses: CompetencyCourseOption[] = Array.isArray(raw?.courses)
    ? raw.courses.map((c: any) => ({
        id: String(c?.id ?? ''),
        title: String(c?.title ?? 'Khóa học'),
        code: c?.code ?? null,
      }))
    : []

  const selectedCourseId: string | null = raw?.selectedCourseId ?? courses[0]?.id ?? null
  const competencyProfile = normalizeCompetencyProfile(raw?.competencyProfile ?? raw?.topicMastery)

  const appealsSource = Array.isArray(appealsRawOverride)
    ? appealsRawOverride
    : Array.isArray(appealsRawOverride?.appeals)
      ? appealsRawOverride.appeals
      : Array.isArray(appealsRawOverride?.items)
        ? appealsRawOverride.items
        : Array.isArray(raw?.appeals)
          ? raw.appeals
          : []
  const appeals: ExamAppealItem[] = appealsSource.map(normalizeExamAppeal)
  const appealByAttempt = new Map<string, ExamAppealItem>()
  for (const ap of appeals) {
    if (!appealByAttempt.has(ap.attemptId)) appealByAttempt.set(ap.attemptId, ap)
  }

  let historyRaw = Array.isArray(raw?.examHistory)
    ? raw.examHistory
    : Array.isArray(raw?.releasedAttempts)
      ? raw.releasedAttempts
      : Array.isArray(raw?.attempts)
        ? raw.attempts
        : []

  // Fallback: derive released attempts from /api/my/exams filtered to selectedCourseId
  if (historyRaw.length === 0 && myExamsRaw) {
    const myExamsList = Array.isArray(myExamsRaw)
      ? myExamsRaw
      : Array.isArray(myExamsRaw?.items)
        ? myExamsRaw.items
        : Array.isArray(myExamsRaw?.exams)
          ? myExamsRaw.exams
          : []
    const derived: any[] = []
    for (const ex of myExamsList) {
      if (selectedCourseId && ex?.courseId && ex.courseId !== selectedCourseId) continue
      const exAttempts = Array.isArray(ex?.attempts) ? ex.attempts : []
      for (const att of exAttempts) {
        const isReleased = Boolean(att?.released) || att?.gradingStatus === 'RELEASED'
        if (att?.status === 'SUBMITTED' && isReleased) {
          derived.push({
            attemptId: att.id,
            examId: ex.id,
            examTitle: ex.title,
            courseId: ex.courseId,
            courseTitle: ex.courseTitle ?? ex.course?.title ?? null,
            attemptNo: att.attemptNo,
            score: att.score,
            totalPoints: ex.totalPoints,
            passingScore: ex.passingScore,
            passed: att.passed,
            gradingStatus: att.gradingStatus || 'RELEASED',
            submittedAt: att.submittedAt,
            assessmentStage: ex.assessmentStage,
          })
        }
      }
    }
    derived.sort((a, b) => +new Date(b.submittedAt || 0) - +new Date(a.submittedAt || 0))
    historyRaw = derived
  }

  const examHistory: StudentExamHistoryItem[] = historyRaw.map((h: any, idx: number) => {
    const attemptId = String(h?.attemptId ?? h?.id ?? `att-${idx}`)
    const score = toNullableNumber(h?.score)
    const totalPoints = toNullableNumber(h?.totalPoints)
    const percent = toNullableNumber(
      h?.percent ?? h?.scorePercent ?? (score !== null && totalPoints && totalPoints > 0 ? (score / totalPoints) * 100 : null),
    )
    const passingScore = toNullableNumber(h?.passingScore)
    const passed =
      typeof h?.passed === 'boolean'
        ? h.passed
        : score !== null && passingScore !== null
          ? score >= passingScore
          : null
    const inlineAppeal = h?.appeal ? normalizeExamAppeal(h.appeal) : appealByAttempt.get(attemptId) ?? null
    return {
      attemptId,
      examId: String(h?.examId ?? h?.exam?.id ?? ''),
      examTitle: String(h?.examTitle ?? h?.exam?.title ?? 'Bài kiểm tra'),
      courseId: h?.courseId ?? h?.exam?.courseId ?? null,
      courseTitle: h?.courseTitle ?? h?.exam?.course?.title ?? null,
      attemptNo: toFiniteNumber(h?.attemptNo, 1),
      score,
      totalPoints,
      percent,
      passingScore,
      passed,
      gradingStatus: String(h?.gradingStatus ?? 'RELEASED'),
      submittedAt: h?.submittedAt ?? null,
      releasedAt: h?.releasedAt ?? null,
      assessmentStage: normalizeStage(h?.assessmentStage ?? h?.exam?.assessmentStage),
      appeal: inlineAppeal,
    }
  })

  const pp = raw?.prePostComparison ?? raw?.prePost ?? null
  const ownPpRow = Array.isArray(pp?.students) && pp.students.length > 0 ? pp.students[0] : null
  const prePercent = toNullableNumber(ownPpRow?.prePercent ?? pp?.prePercent ?? pp?.preAvgPercent ?? pp?.preScorePercent)
  const postPercent = toNullableNumber(ownPpRow?.postPercent ?? pp?.postPercent ?? pp?.postAvgPercent ?? pp?.postScorePercent)
  const deltaPercent = toNullableNumber(
    ownPpRow?.deltaPercent ?? pp?.deltaPercent ?? (prePercent !== null && postPercent !== null ? postPercent - prePercent : null),
  )
  const prePostComparison: StudentPrePostData = {
    hasPair: Boolean(
      pp &&
        (pp.preExamTitle ||
          pp.preExam?.title ||
          pp.postExamTitle ||
          pp.postExam?.title ||
          prePercent !== null ||
          postPercent !== null),
    ),
    preExamTitle: pp?.preExamTitle ?? pp?.preExam?.title ?? null,
    postExamTitle: pp?.postExamTitle ?? pp?.postExam?.title ?? null,
    preScore: toNullableNumber(ownPpRow?.preScore ?? pp?.preScore),
    preTotalPoints: toNullableNumber(ownPpRow?.preTotalPoints ?? pp?.preTotalPoints),
    prePercent,
    postScore: toNullableNumber(ownPpRow?.postScore ?? pp?.postScore),
    postTotalPoints: toNullableNumber(ownPpRow?.postTotalPoints ?? pp?.postTotalPoints),
    postPercent,
    deltaPercent,
  }

  const s = raw?.summary ?? {}
  const masteredFallback = competencyProfile.filter((c) => c.level === 'PROFICIENT').length
  const activeAppealFallback = appeals.filter((a: ExamAppealItem) => a.status === 'PENDING' || a.status === 'IN_REVIEW').length

  return {
    selectedCourseId,
    courses,
    summary: {
      competencyAccuracyPercent: toNullableNumber(
        s?.competencyAccuracyPercent ?? s?.overallAccuracyPercent ?? s?.accuracyPercent ?? s?.avgExamPercent,
      ),
      releasedExamCount: toFiniteNumber(s?.releasedExamCount ?? s?.publishedExamCount, examHistory.length),
      masteredTopicCount: toFiniteNumber(s?.masteredTopicCount ?? s?.proficientTopicCount, masteredFallback),
      totalTopicCount: toFiniteNumber(s?.totalTopicCount, competencyProfile.length),
      activeAppealCount: toFiniteNumber(s?.activeAppealCount ?? s?.openAppealsCount ?? s?.openAppealCount, activeAppealFallback),
    },
    competencyProfile,
    prePostComparison,
    examHistory,
    appeals,
  }
}

// ===== FILE EXPORT HELPER =====

export async function downloadCompetencyExport(params: {
  courseId?: string
  examId?: string
  format: CompetencyExportFormat
  dataset: CompetencyExportDataset
}): Promise<string> {
  const qs = new URLSearchParams()
  if (params.courseId) qs.set('courseId', params.courseId)
  if (params.examId) qs.set('examId', params.examId)
  qs.set('format', params.format)
  qs.set('dataset', params.dataset)

  const res = await fetch(`/api/admin/competency/export?${qs.toString()}`, {
    credentials: 'include',
    headers: authHeaders(),
    cache: 'no-store',
  })

  if (!res.ok) {
    const payload = await res.json().catch(() => ({}))
    throw new LmsApiError(
      payload?.error || payload?.message || `Xuất tệp thất bại (${res.status}).`,
      res.status,
      payload?.code,
      payload,
    )
  }

  const disp = res.headers.get('content-disposition') || ''
  const utf8Match = disp.match(/filename\*=UTF-8''([^;]+)/i)
  const plainMatch = disp.match(/filename="?([^";]+)"?/i)
  const fallbackName = `tq-academy-${params.dataset}.${params.format}`
  const filename = utf8Match?.[1]
    ? decodeURIComponent(utf8Match[1])
    : plainMatch?.[1] || fallbackName

  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
  return filename
}
