'use client'

import { BLOOM_LABEL, DIFFICULTY_LABEL, QUESTION_TYPE_LABEL, type BloomLevel, type QuestionType } from './questionBankShared'

export type PracticeMode = 'TOPIC_DRILL' | 'WRONG_REVIEW' | 'MOCK_EXAM'
export type PracticeSessionStatus = 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED'
export type PracticeReminderFrequency = 'ONCE' | 'DAILY' | 'WEEKLY'
export type PracticeReminderStatus = 'ACTIVE' | 'DONE' | 'DISMISSED'
export type MasteryStatus = 'NOT_STARTED' | 'NEEDS_WORK' | 'IN_PROGRESS' | 'MASTERED'

export interface PracticeCourseItem {
  id: string
  title: string
  code?: string | null
}

export interface PracticeSummary {
  completedSessions: number
  accuracyPercent: number | null
  wrongQuestionsCount: number
  activeRemindersCount: number
  totalAnswered: number
  totalCorrect: number
  inProgressSessions: number
}

export interface PracticeChapterOption {
  id: string
  title: string
  questionCount?: number
}

export interface PracticeTopicOption {
  name: string
  count?: number
}

export interface PracticeTaxonomy {
  chapters: PracticeChapterOption[]
  topics: PracticeTopicOption[]
  difficulties: string[]
  bloomLevels: string[]
}

export interface TopicMasteryItem {
  key: string
  topic: string
  rawTopic: string | null
  chapterId: string | null
  chapterTitle: string | null
  totalQuestions: number
  attemptedCount: number
  correctCount: number
  accuracyPercent: number | null
  status: MasteryStatus
}

export interface PracticeRecommendation {
  id: string
  mode: PracticeMode
  title: string
  reason: string
  topic: string | null
  chapterId: string | null
  difficulty: string | null
  bloomLevel: string | null
  questionCount: number | null
  durationMinutes: number | null
  ctaLabel: string
  priority: 'HIGH' | 'MEDIUM' | 'LOW'
}

export interface PracticeSessionSummary {
  id: string
  courseId: string
  courseTitle: string | null
  mode: PracticeMode
  title: string
  status: PracticeSessionStatus
  totalQuestions: number
  answeredCount: number
  correctCount: number
  accuracyPercent: number | null
  durationMinutes: number | null
  startedAt: string
  completedAt: string | null
}

export interface PracticeQuestionOption {
  id: string
  orderNo: number
  content: string
  isCorrect?: boolean
}

export interface PracticeQuestionFeedback {
  isCorrect: boolean | null
  correctOptionIds: string[]
  answerKey: string | null
  explanation: string | null
  rubricGuide: string | null
  message: string | null
}

export interface PracticeQuestionItem {
  questionId: string
  orderNo: number
  prompt: string
  questionType: QuestionType
  difficulty: string | null
  bloomLevel: string | null
  topic: string | null
  chapterId: string | null
  chapterTitle: string | null
  points: number
  options: PracticeQuestionOption[]
  selectedOptionIds: string[]
  textAnswer: string
  isCorrect: boolean | null
  checked: boolean
  answerKey: string | null
  explanation: string | null
  rubricGuide: string | null
  feedback: PracticeQuestionFeedback | null
}

export interface PracticeTopicBreakdown {
  topic: string
  chapterId: string | null
  total: number
  answered: number
  correct: number
  accuracyPercent: number | null
  status: MasteryStatus
}

export interface PracticeSessionDetail {
  id: string
  courseId: string
  courseTitle: string | null
  mode: PracticeMode
  title: string
  status: PracticeSessionStatus
  totalQuestions: number
  answeredCount: number
  correctCount: number
  accuracyPercent: number | null
  durationMinutes: number | null
  startedAt: string
  completedAt: string | null
  expiresAt: string | null
  serverNow: string | null
  questions: PracticeQuestionItem[]
  topicBreakdown: PracticeTopicBreakdown[]
}

export interface WrongQuestionItem {
  questionId: string
  prompt: string
  questionType: QuestionType
  topic: string | null
  chapterTitle: string | null
  difficulty: string | null
  bloomLevel: string | null
  wrongCount: number
  lastWrongAt: string | null
}

export interface PracticeReminder {
  id: string
  courseId: string
  courseTitle: string | null
  topic: string
  title: string
  scheduledAt: string
  frequency: PracticeReminderFrequency
  targetQuestions: number
  status: PracticeReminderStatus
  note: string
  completedAt: string | null
  createdAt: string | null
}

export interface PracticeOverviewData {
  selectedCourseId: string | null
  courses: PracticeCourseItem[]
  summary: PracticeSummary
  taxonomy: PracticeTaxonomy
  topicMastery: TopicMasteryItem[]
  recommendations: PracticeRecommendation[]
  wrongQuestionsCount: number
  recentSessions: PracticeSessionSummary[]
  reminders: PracticeReminder[]
}

export const PRACTICE_MODE_META: Record<
  PracticeMode,
  { label: string; shortLabel: string; icon: string; badgeCls: string; desc: string }
> = {
  TOPIC_DRILL: {
    label: 'Luyện theo chương / chuyên đề',
    shortLabel: 'Luyện chuyên đề',
    icon: 'menu_book',
    badgeCls: 'bg-[#EAF2FF] text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]',
    desc: 'Chọn chương, chủ đề, độ khó và mức Bloom; kiểm tra đáp án và lời giải ngay sau từng câu.',
  },
  WRONG_REVIEW: {
    label: 'Luyện lại câu sai',
    shortLabel: 'Ôn câu sai',
    icon: 'history_edu',
    badgeCls: 'bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-amber-300',
    desc: 'Tổng hợp các câu bạn từng làm sai để củng cố đúng lỗ hổng kiến thức.',
  },
  MOCK_EXAM: {
    label: 'Đề thi thử',
    shortLabel: 'Đề thi thử',
    icon: 'timer',
    badgeCls: 'bg-emerald-50 text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-[#6EE7A0]',
    desc: 'Đề thi thử — không tính điểm chính thức. Đếm ngược thời gian, ẩn đáp án đến khi nộp bài.',
  },
}

export const MASTERY_META: Record<
  MasteryStatus,
  { label: string; badgeCls: string; barCls: string }
> = {
  NOT_STARTED: {
    label: 'Chưa luyện',
    badgeCls: 'bg-[var(--lms-surface-subtle)] text-[var(--lms-ink-muted)]',
    barCls: 'bg-slate-300 dark:bg-slate-600',
  },
  NEEDS_WORK: {
    label: 'Cần củng cố',
    badgeCls: 'bg-rose-50 text-[#BE123C] dark:bg-rose-500/15 dark:text-rose-300',
    barCls: 'bg-[#BE123C]',
  },
  IN_PROGRESS: {
    label: 'Đang tiến bộ',
    badgeCls: 'bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-amber-300',
    barCls: 'bg-[#D97706]',
  },
  MASTERED: {
    label: 'Thành thạo',
    badgeCls: 'bg-emerald-50 text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-[#6EE7A0]',
    barCls: 'bg-[#0E7A5F]',
  },
}

export const REMINDER_FREQUENCY_LABEL: Record<PracticeReminderFrequency, string> = {
  ONCE: 'Một lần',
  DAILY: 'Hằng ngày',
  WEEKLY: 'Hằng tuần',
}

export const REMINDER_STATUS_META: Record<
  PracticeReminderStatus,
  { label: string; badgeCls: string }
> = {
  ACTIVE: {
    label: 'Đang bật',
    badgeCls: 'bg-[#EAF2FF] text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]',
  },
  DONE: {
    label: 'Hoàn thành',
    badgeCls: 'bg-emerald-50 text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-[#6EE7A0]',
  },
  DISMISSED: {
    label: 'Đã bỏ qua',
    badgeCls: 'bg-[var(--lms-surface-subtle)] text-[var(--lms-ink-muted)]',
  },
}

export function isPracticeTextType(type: QuestionType): boolean {
  return type === 'SHORT_ANSWER' || type === 'ESSAY' || type === 'PRACTICAL'
}

export function practiceQuestionTypeLabel(type?: string | null): string {
  if (!type) return 'Một đáp án'
  return QUESTION_TYPE_LABEL[type as QuestionType] || type
}

export function practiceDifficultyLabel(diff?: string | null): string {
  if (!diff) return ''
  return DIFFICULTY_LABEL[diff] || diff
}

export function practiceBloomLabel(bloom?: string | null): string {
  if (!bloom) return ''
  return BLOOM_LABEL[bloom as BloomLevel] || bloom
}

export function formatAccuracy(accuracyPercent: number | null | undefined): string {
  if (accuracyPercent === null || accuracyPercent === undefined || !Number.isFinite(accuracyPercent)) {
    return 'Chưa có dữ liệu'
  }
  const rounded = Math.round(accuracyPercent * 10) / 10
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`
}

export function formatCountdown(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

export function countWords(text: string): number {
  const trimmed = text.trim()
  return trimmed ? trimmed.split(/\s+/).length : 0
}

function toFiniteNumber(value: unknown, fallback = 0): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function normalizeMode(raw: unknown): PracticeMode {
  if (raw === 'WRONG_REVIEW' || raw === 'MOCK_EXAM' || raw === 'TOPIC_DRILL') return raw
  return 'TOPIC_DRILL'
}

function normalizeSessionStatus(raw: unknown): PracticeSessionStatus {
  if (raw === 'COMPLETED' || raw === 'ABANDONED' || raw === 'IN_PROGRESS') return raw
  return 'IN_PROGRESS'
}

function normalizeQuestionType(raw: unknown): QuestionType {
  const valid: QuestionType[] = ['SINGLE_CHOICE', 'MULTI_CHOICE', 'TRUE_FALSE', 'SHORT_ANSWER', 'ESSAY', 'PRACTICAL']
  if (typeof raw === 'string' && valid.includes(raw as QuestionType)) return raw as QuestionType
  return 'SINGLE_CHOICE'
}

export function normalizeMasteryStatus(raw: unknown, accuracyPercent: number | null, attemptedCount: number): MasteryStatus {
  if (typeof raw === 'string') {
    const key = raw.toUpperCase().trim()
    if (key === 'NOT_STARTED' || key === 'UNPRACTICED' || key === 'NONE') return 'NOT_STARTED'
    if (key === 'NEEDS_WORK' || key === 'NEEDS_REVIEW' || key === 'WEAK' || key === 'LOW') return 'NEEDS_WORK'
    if (key === 'IN_PROGRESS' || key === 'DEVELOPING' || key === 'MEDIUM' || key === 'IMPROVING') return 'IN_PROGRESS'
    if (key === 'MASTERED' || key === 'STRONG' || key === 'PROFICIENT') return 'MASTERED'
  }
  if (attemptedCount <= 0 || accuracyPercent === null) return 'NOT_STARTED'
  if (accuracyPercent >= 80) return 'MASTERED'
  if (accuracyPercent >= 50) return 'IN_PROGRESS'
  return 'NEEDS_WORK'
}

export function normalizeReminder(raw: any): PracticeReminder {
  const freq = raw?.frequency === 'DAILY' || raw?.frequency === 'WEEKLY' ? raw.frequency : 'ONCE'
  const status = raw?.status === 'DONE' || raw?.status === 'DISMISSED' ? raw.status : 'ACTIVE'
  return {
    id: String(raw?.id ?? ''),
    courseId: String(raw?.courseId ?? ''),
    courseTitle: raw?.courseTitle ?? raw?.course?.title ?? null,
    topic: String(raw?.topic ?? ''),
    title: String(raw?.title ?? ''),
    scheduledAt: String(raw?.scheduledAt ?? ''),
    frequency: freq,
    targetQuestions: Math.max(1, toFiniteNumber(raw?.targetQuestions, 10)),
    status,
    note: String(raw?.note ?? ''),
    completedAt: raw?.completedAt ?? null,
    createdAt: raw?.createdAt ?? null,
  }
}

export function normalizePracticeQuestion(raw: any, index: number): PracticeQuestionItem {
  const optionsRaw = Array.isArray(raw?.options) ? raw.options : []
  const options: PracticeQuestionOption[] = optionsRaw.map((opt: any, oi: number) => ({
    id: String(opt?.id ?? `opt-${index}-${oi}`),
    orderNo: toFiniteNumber(opt?.orderNo, oi + 1),
    content: String(opt?.content ?? opt?.label ?? opt?.text ?? ''),
    isCorrect: typeof opt?.isCorrect === 'boolean' ? opt.isCorrect : undefined,
  }))

  const selectedOptionIds: string[] = Array.isArray(raw?.selectedOptionIds)
    ? raw.selectedOptionIds.map((x: any) => String(x))
    : raw?.selectedOptionId
      ? [String(raw.selectedOptionId)]
      : []

  const feedbackRaw = raw?.feedback && typeof raw.feedback === 'object' ? raw.feedback : null
  const directCorrectOptionIds: string[] = Array.isArray(raw?.correctOptionIds)
    ? raw.correctOptionIds.map((x: any) => String(x))
    : []
  const correctOptionIdsFromOptions = options.filter((o) => o.isCorrect === true).map((o) => o.id)
  const resolvedCorrectOptionIds = Array.isArray(feedbackRaw?.correctOptionIds)
    ? feedbackRaw.correctOptionIds.map((x: any) => String(x))
    : directCorrectOptionIds.length > 0
      ? directCorrectOptionIds
      : correctOptionIdsFromOptions

  const feedback: PracticeQuestionFeedback | null = feedbackRaw
    ? {
        isCorrect: typeof feedbackRaw.isCorrect === 'boolean' ? feedbackRaw.isCorrect : null,
        correctOptionIds: resolvedCorrectOptionIds,
        answerKey: feedbackRaw.answerKey ?? raw?.answerKey ?? null,
        explanation: feedbackRaw.explanation ?? raw?.explanation ?? null,
        rubricGuide: feedbackRaw.rubricGuide ?? raw?.rubricGuide ?? null,
        message: feedbackRaw.message ?? null,
      }
    : directCorrectOptionIds.length > 0 || raw?.answerKey || raw?.explanation || Object.prototype.hasOwnProperty.call(raw ?? {}, 'isCorrect')
      ? {
          isCorrect: typeof raw?.isCorrect === 'boolean' ? raw.isCorrect : null,
          correctOptionIds: resolvedCorrectOptionIds,
          answerKey: raw?.answerKey ?? null,
          explanation: raw?.explanation ?? null,
          rubricGuide: raw?.rubricGuide ?? null,
          message: null,
        }
      : null

  const isCorrect = typeof raw?.isCorrect === 'boolean'
    ? raw.isCorrect
    : feedback && typeof feedback.isCorrect === 'boolean'
      ? feedback.isCorrect
      : null

  const hasReveal = Boolean(
    raw?.checked ||
    feedback ||
    Object.prototype.hasOwnProperty.call(raw ?? {}, 'isCorrect') ||
    resolvedCorrectOptionIds.length > 0 ||
    raw?.explanation ||
    raw?.answerKey,
  )

  return {
    questionId: String(raw?.questionId ?? raw?.id ?? `q-${index}`),
    orderNo: toFiniteNumber(raw?.orderNo, index + 1),
    prompt: String(raw?.prompt ?? ''),
    questionType: normalizeQuestionType(raw?.questionType ?? raw?.type),
    difficulty: raw?.difficulty ?? null,
    bloomLevel: raw?.bloomLevel ?? null,
    topic: raw?.topic ?? null,
    chapterId: raw?.chapterId ?? null,
    chapterTitle: raw?.chapterTitle ?? raw?.chapter?.title ?? null,
    points: toFiniteNumber(raw?.points, 1),
    options,
    selectedOptionIds,
    textAnswer: String(raw?.textAnswer ?? ''),
    isCorrect,
    checked: hasReveal,
    answerKey: raw?.answerKey ?? feedback?.answerKey ?? null,
    explanation: raw?.explanation ?? feedback?.explanation ?? null,
    rubricGuide: raw?.rubricGuide ?? feedback?.rubricGuide ?? null,
    feedback,
  }
}

export function normalizePracticeSession(raw: any): PracticeSessionDetail {
  const s = raw?.session ?? raw ?? {}
  const questionsRaw = Array.isArray(s?.questions)
    ? s.questions
    : Array.isArray(s?.items)
      ? s.items
      : []
  const questions = questionsRaw.map((q: any, i: number) => normalizePracticeQuestion(q, i))

  const breakdownRaw = Array.isArray(s?.topicBreakdown)
    ? s.topicBreakdown
    : Array.isArray(raw?.topicBreakdown)
      ? raw.topicBreakdown
      : []

  const topicBreakdown: PracticeTopicBreakdown[] = breakdownRaw.map((b: any) => {
    const total = toFiniteNumber(b?.total ?? b?.totalQuestions, 0)
    const answered = toFiniteNumber(b?.answered ?? b?.answeredCount ?? total, 0)
    const correct = toFiniteNumber(b?.correct ?? b?.correctCount, 0)
    const accuracyPercent = toNullableNumber(b?.accuracyPercent ?? b?.accuracy)
    return {
      topic: String(b?.topic || b?.label || b?.chapterTitle || 'Chưa phân loại'),
      chapterId: b?.chapterId ?? null,
      total,
      answered,
      correct,
      accuracyPercent,
      status: normalizeMasteryStatus(b?.masteryLevel ?? b?.status, accuracyPercent, answered),
    }
  })

  return {
    id: String(s?.id ?? ''),
    courseId: String(s?.courseId ?? ''),
    courseTitle: s?.courseTitle ?? s?.course?.title ?? null,
    mode: normalizeMode(s?.mode),
    title: String(s?.title || PRACTICE_MODE_META[normalizeMode(s?.mode)].label),
    status: normalizeSessionStatus(s?.status),
    totalQuestions: toFiniteNumber(s?.totalQuestions, questions.length),
    answeredCount: toFiniteNumber(s?.answeredCount, 0),
    correctCount: toFiniteNumber(s?.correctCount, 0),
    accuracyPercent: toNullableNumber(s?.accuracyPercent),
    durationMinutes: toNullableNumber(s?.durationMinutes),
    startedAt: String(s?.startedAt ?? new Date().toISOString()),
    completedAt: s?.completedAt ?? null,
    expiresAt: s?.expiresAt ?? null,
    serverNow: s?.serverNow ?? raw?.serverNow ?? null,
    questions,
    topicBreakdown,
  }
}

export function normalizePracticeOverview(raw: any): PracticeOverviewData {
  const courses: PracticeCourseItem[] = Array.isArray(raw?.courses)
    ? raw.courses.map((c: any) => ({
        id: String(c?.id ?? ''),
        title: String(c?.title ?? 'Khóa học'),
        code: c?.code ?? null,
      }))
    : []

  const reminders: PracticeReminder[] = Array.isArray(raw?.reminders)
    ? raw.reminders.map(normalizeReminder)
    : []

  const activeRemindersFallback = reminders.filter((r) => r.status === 'ACTIVE').length
  const s = raw?.summary ?? {}
  const wrongQuestionsCount = toFiniteNumber(
    raw?.wrongQuestionsCount ?? s?.wrongPoolCount ?? s?.wrongQuestionsCount ?? s?.wrongCount,
    0,
  )

  const recentSessionsRaw = Array.isArray(raw?.recentSessions) ? raw.recentSessions : []
  const inProgressFallback = recentSessionsRaw.filter((rs: any) => rs?.status === 'IN_PROGRESS').length

  const summary: PracticeSummary = {
    completedSessions: toFiniteNumber(s?.completedSessions ?? s?.completedCount ?? s?.sessionsCompleted, 0),
    accuracyPercent: toNullableNumber(
      s?.overallAccuracyPercent ?? s?.accuracyPercent ?? s?.averageAccuracyPercent ?? s?.avgAccuracy,
    ),
    wrongQuestionsCount,
    activeRemindersCount: toFiniteNumber(s?.activeRemindersCount ?? s?.activeReminders, activeRemindersFallback),
    totalAnswered: toFiniteNumber(s?.totalAnswered, 0),
    totalCorrect: toFiniteNumber(s?.totalCorrect, 0),
    inProgressSessions: toFiniteNumber(s?.inProgressSessions, inProgressFallback),
  }

  const tax = raw?.taxonomy ?? {}
  const chapters: PracticeChapterOption[] = Array.isArray(tax?.chapters)
    ? tax.chapters.map((ch: any) => ({
        id: String(ch?.id ?? ''),
        title: String(ch?.title ?? ch?.name ?? 'Chương học'),
        questionCount: ch?.questionCount !== undefined ? toFiniteNumber(ch.questionCount, 0) : undefined,
      }))
    : []

  const topics: PracticeTopicOption[] = Array.isArray(tax?.topics)
    ? tax.topics
        .map((t: any) => {
          if (typeof t === 'string') return { name: t.trim() }
          const name = String(t?.name ?? t?.topic ?? t?.label ?? '').trim()
          const cntRaw = t?.questionCount ?? t?.count
          return { name, count: cntRaw !== undefined ? toFiniteNumber(cntRaw, 0) : undefined }
        })
        .filter((t: PracticeTopicOption) => t.name.length > 0)
    : []

  const difficulties: string[] = Array.isArray(tax?.difficulties) && tax.difficulties.length > 0
    ? tax.difficulties
        .map((d: any) => String(typeof d === 'string' ? d : d?.value ?? d?.key ?? '').trim())
        .filter(Boolean)
    : ['EASY', 'MEDIUM', 'HARD']

  const bloomLevels: string[] = Array.isArray(tax?.bloomLevels) && tax.bloomLevels.length > 0
    ? tax.bloomLevels
        .map((b: any) => String(typeof b === 'string' ? b : b?.value ?? b?.key ?? '').trim())
        .filter(Boolean)
    : ['REMEMBER', 'UNDERSTAND', 'APPLY', 'ANALYZE', 'EVALUATE', 'CREATE']

  const topicMastery: TopicMasteryItem[] = Array.isArray(raw?.topicMastery)
    ? raw.topicMastery.map((m: any, i: number) => {
        const attemptedCount = toFiniteNumber(m?.attemptedCount ?? m?.answeredCount ?? m?.attempts, 0)
        const correctCount = toFiniteNumber(m?.correctCount ?? m?.correct, 0)
        const totalQuestions = toFiniteNumber(m?.totalQuestions ?? m?.questionCount ?? attemptedCount, 0)
        const accuracyPercent = toNullableNumber(m?.accuracyPercent ?? m?.accuracy)
        const rawTopicStr = typeof m?.topic === 'string' && m.topic.trim() ? m.topic.trim() : null
        const displayLabel = String(m?.label || rawTopicStr || m?.chapterTitle || `Chủ đề ${i + 1}`)
        return {
          key: String(m?.key ?? `${m?.chapterId || 't'}-${displayLabel}-${i}`),
          topic: displayLabel,
          rawTopic: rawTopicStr,
          chapterId: m?.chapterId ?? null,
          chapterTitle: m?.chapterTitle ?? null,
          totalQuestions,
          attemptedCount,
          correctCount,
          accuracyPercent,
          status: normalizeMasteryStatus(m?.masteryLevel ?? m?.status, accuracyPercent, attemptedCount),
        }
      })
    : []

  const recommendations: PracticeRecommendation[] = Array.isArray(raw?.recommendations)
    ? raw.recommendations.map((r: any, i: number) => {
        const mode = normalizeMode(r?.suggestedMode ?? r?.mode)
        const prio = r?.priority === 'HIGH' || r?.priority === 'LOW' ? r.priority : 'MEDIUM'
        const rawTopic = typeof r?.topic === 'string' && r.topic.trim() ? r.topic.trim() : null
        return {
          id: String(r?.id ?? `rec-${i}`),
          mode,
          title: String(r?.title ?? PRACTICE_MODE_META[mode].label),
          reason: String(r?.reason ?? r?.description ?? ''),
          topic: rawTopic,
          chapterId: r?.chapterId ?? null,
          difficulty: r?.difficulty ?? null,
          bloomLevel: r?.bloomLevel ?? null,
          questionCount: toNullableNumber(r?.questionCount),
          durationMinutes: toNullableNumber(r?.durationMinutes),
          ctaLabel: String(r?.ctaLabel ?? (mode === 'WRONG_REVIEW' ? 'Ôn câu sai ngay' : mode === 'MOCK_EXAM' ? 'Làm đề thi thử' : 'Luyện ngay')),
          priority: prio,
        }
      })
    : []

  const recentSessions: PracticeSessionSummary[] = Array.isArray(raw?.recentSessions)
    ? raw.recentSessions.map((rs: any) => {
        const mode = normalizeMode(rs?.mode)
        return {
          id: String(rs?.id ?? ''),
          courseId: String(rs?.courseId ?? ''),
          courseTitle: rs?.courseTitle ?? rs?.course?.title ?? null,
          mode,
          title: String(rs?.title || PRACTICE_MODE_META[mode].label),
          status: normalizeSessionStatus(rs?.status),
          totalQuestions: toFiniteNumber(rs?.totalQuestions, 0),
          answeredCount: toFiniteNumber(rs?.answeredCount, 0),
          correctCount: toFiniteNumber(rs?.correctCount, 0),
          accuracyPercent: toNullableNumber(rs?.accuracyPercent),
          durationMinutes: toNullableNumber(rs?.durationMinutes),
          startedAt: String(rs?.startedAt ?? ''),
          completedAt: rs?.completedAt ?? null,
        }
      })
    : []

  return {
    selectedCourseId: raw?.selectedCourseId ?? courses[0]?.id ?? null,
    courses,
    summary,
    taxonomy: { chapters, topics, difficulties, bloomLevels },
    topicMastery,
    recommendations,
    wrongQuestionsCount,
    recentSessions,
    reminders,
  }
}

export function normalizeWrongQuestions(raw: any): { total: number; items: WrongQuestionItem[] } {
  const list = Array.isArray(raw?.items) ? raw.items : Array.isArray(raw) ? raw : []
  const items: WrongQuestionItem[] = list.map((item: any, idx: number) => ({
    questionId: String(item?.questionId ?? item?.id ?? `wq-${idx}`),
    prompt: String(item?.prompt ?? ''),
    questionType: normalizeQuestionType(item?.questionType ?? item?.type),
    topic: item?.topic ?? null,
    chapterTitle: item?.chapterTitle ?? item?.chapter?.title ?? null,
    difficulty: item?.difficulty ?? null,
    bloomLevel: item?.bloomLevel ?? null,
    wrongCount: Math.max(1, toFiniteNumber(item?.wrongCount ?? item?.incorrectCount, 1)),
    lastWrongAt: item?.lastWrongAt ?? item?.answeredAt ?? null,
  }))
  return {
    total: toFiniteNumber(raw?.total, items.length),
    items,
  }
}
