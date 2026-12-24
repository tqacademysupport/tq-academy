'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { ROUTES } from '@/lib/constants'
import { lmsFetch, LmsApiError, formatDateTimeVi } from '@/lib/lmsFetch'
import { ApiErrorBlock, EmptyBlock, SkeletonBlock, inputCls } from '@/components/ui/StateBlocks'
import Spinner from '@/components/ui/Spinner'
import PracticeRunner from '@/components/assessment/PracticeRunner'
import PracticeRemindersCard from '@/components/assessment/PracticeRemindersCard'
import {
  type PracticeMode,
  type PracticeOverviewData,
  type PracticeRecommendation,
  type PracticeSessionDetail,
  type TopicMasteryItem,
  type WrongQuestionItem,
  MASTERY_META,
  PRACTICE_MODE_META,
  formatAccuracy,
  normalizePracticeOverview,
  normalizePracticeSession,
  normalizeWrongQuestions,
  practiceBloomLabel,
  practiceDifficultyLabel,
  practiceQuestionTypeLabel,
} from '@/components/assessment/practiceShared'

const DRILL_COUNT_OPTIONS = [5, 10, 15, 20] as const
const MOCK_COUNT_OPTIONS = [10, 20, 30] as const
const MOCK_DURATION_OPTIONS = [15, 30, 45] as const

export default function StudentPracticeCenterPage() {
  const [selectedCourseId, setSelectedCourseId] = useState<string>('')
  const [overview, setOverview] = useState<PracticeOverviewData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<{ status?: number; message: string } | null>(null)
  const [actionError, setActionError] = useState('')

  // Active mode panel
  const [activeModeTab, setActiveModeTab] = useState<PracticeMode>('TOPIC_DRILL')

  // TOPIC_DRILL filters
  const [chapterId, setChapterId] = useState('')
  const [topic, setTopic] = useState('')
  const [difficulty, setDifficulty] = useState('')
  const [bloomLevel, setBloomLevel] = useState('')
  const [drillCount, setDrillCount] = useState<number>(10)

  // WRONG_REVIEW list
  const [wrongItems, setWrongItems] = useState<WrongQuestionItem[]>([])
  const [wrongTotal, setWrongTotal] = useState(0)
  const [loadingWrong, setLoadingWrong] = useState(false)
  const [wrongExpanded, setWrongExpanded] = useState(false)

  // MOCK_EXAM config
  const [mockCount, setMockCount] = useState<number>(20)
  const [mockDuration, setMockDuration] = useState<number>(30)

  // Session runner state
  const [activeSession, setActiveSession] = useState<PracticeSessionDetail | null>(null)
  const [startingKey, setStartingKey] = useState<string | null>(null)
  const [openingSessionId, setOpeningSessionId] = useState<string | null>(null)
  const [activeRemindersCount, setActiveRemindersCount] = useState(0)

  const loadWrongQuestions = useCallback(async (courseId: string) => {
    if (!courseId) {
      setWrongItems([])
      setWrongTotal(0)
      return
    }
    setLoadingWrong(true)
    try {
      const data = await lmsFetch<any>(
        `/api/practice/wrong-questions?courseId=${encodeURIComponent(courseId)}&limit=30`,
      )
      const normalized = normalizeWrongQuestions(data)
      setWrongItems(normalized.items)
      setWrongTotal(normalized.total)
    } catch {
      setWrongItems([])
    } finally {
      setLoadingWrong(false)
    }
  }, [])

  const loadOverview = useCallback(
    async (courseIdParam?: string) => {
      setLoading(true)
      setError(null)
      setActionError('')
      try {
        const qs = courseIdParam ? `?courseId=${encodeURIComponent(courseIdParam)}` : ''
        const raw = await lmsFetch<any>(`/api/practice/overview${qs}`)
        const data = normalizePracticeOverview(raw)
        setOverview(data)
        setActiveRemindersCount(data.summary.activeRemindersCount)
        const resolvedCourseId = data.selectedCourseId || data.courses[0]?.id || ''
        setSelectedCourseId(resolvedCourseId)
        setWrongTotal(data.wrongQuestionsCount)
        if (resolvedCourseId) {
          void loadWrongQuestions(resolvedCourseId)
        } else {
          setWrongItems([])
        }
      } catch (err) {
        const e = err as LmsApiError
        setError({ status: e.status, message: e.message || 'Không tải được dữ liệu Trung tâm luyện tập.' })
      } finally {
        setLoading(false)
      }
    },
    [loadWrongQuestions],
  )

  useEffect(() => {
    void loadOverview()
  }, [loadOverview])

  const handleCourseChange = (nextCourseId: string) => {
    setSelectedCourseId(nextCourseId)
    setChapterId('')
    setTopic('')
    setDifficulty('')
    setBloomLevel('')
    setWrongExpanded(false)
    void loadOverview(nextCourseId)
  }

  const createSession = async (
    key: string,
    payload: {
      mode: PracticeMode
      title?: string
      chapterId?: string
      topic?: string
      difficulty?: string
      bloomLevel?: string
      questionCount?: number
      durationMinutes?: number
    },
  ) => {
    const courseId = selectedCourseId || overview?.selectedCourseId
    if (!courseId || startingKey) return
    setStartingKey(key)
    setActionError('')
    try {
      const res = await lmsFetch<any>('/api/practice/sessions', {
        method: 'POST',
        json: {
          courseId,
          ...payload,
        },
      })
      const session = normalizePracticeSession(res)
      if (!session.id) throw new LmsApiError('Máy chủ không trả về thông tin phiên luyện tập.', 500)
      setActiveSession(session)
    } catch (err) {
      setActionError((err as LmsApiError).message || 'Không thể khởi tạo phiên luyện tập. Vui lòng thử lại.')
    } finally {
      setStartingKey(null)
    }
  }

  const openExistingSession = async (sessionId: string) => {
    if (openingSessionId) return
    setOpeningSessionId(sessionId)
    setActionError('')
    try {
      const res = await lmsFetch<any>(`/api/practice/sessions/${encodeURIComponent(sessionId)}`)
      const session = normalizePracticeSession(res)
      if (!session.id) throw new LmsApiError('Không tải được chi tiết phiên luyện tập.', 500)
      setActiveSession(session)
    } catch (err) {
      setActionError((err as LmsApiError).message || 'Không mở được phiên luyện tập.')
    } finally {
      setOpeningSessionId(null)
    }
  }

  const startFromMastery = (item: TopicMasteryItem) => {
    void createSession(`mastery-${item.key}`, {
      mode: 'TOPIC_DRILL',
      title: `Luyện chủ đề: ${item.topic}`,
      chapterId: item.chapterId || undefined,
      topic: item.rawTopic || undefined,
      questionCount: 10,
    })
  }

  const startFromRecommendation = (rec: PracticeRecommendation) => {
    const safeCount = Math.max(1, Math.min(50, Math.round(rec.questionCount ?? (rec.mode === 'MOCK_EXAM' ? 20 : 10))))
    void createSession(`rec-${rec.id}`, {
      mode: rec.mode,
      title: rec.title,
      chapterId: rec.chapterId || undefined,
      topic: rec.topic || undefined,
      difficulty: rec.difficulty || undefined,
      bloomLevel: rec.bloomLevel || undefined,
      questionCount: safeCount,
      durationMinutes: rec.mode === 'MOCK_EXAM' ? (rec.durationMinutes ?? 30) : undefined,
    })
  }

  // ===== Đang mở trình làm bài / xem lại đáp án =====
  if (activeSession) {
    return (
      <PracticeRunner
        initialSession={activeSession}
        onBack={() => {
          setActiveSession(null)
          void loadOverview(selectedCourseId || undefined)
        }}
        onStartWrongReview={() => {
          setActiveSession(null)
          void createSession('wrong-after-review', {
            mode: 'WRONG_REVIEW',
            title: 'Ôn lại các câu làm sai',
            questionCount: Math.max(1, Math.min(20, wrongTotal || 10)),
          })
        }}
      />
    )
  }

  const effectiveWrongCount = Math.max(overview?.wrongQuestionsCount ?? 0, wrongTotal)
  const wrongReviewTargetCount = Math.min(effectiveWrongCount, 20)

  return (
    <div className="min-w-0 space-y-5">
      {/* Header + Course selector */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="academy-page-title text-[var(--lms-ink)]">Trung tâm Luyện tập cá nhân</h1>
            <Link
              href={ROUTES.exams}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--lms-border)] bg-[var(--lms-surface)] px-2.5 text-xs font-semibold text-[var(--lms-ink-muted)] transition-colors hover:border-[#0A54C2]/40 hover:text-[#0A54C2] dark:hover:text-[#8EC5FF]"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">quiz</span>
              Phòng thi chính thức
            </Link>
          </div>
          <p className="mt-1 text-[13px] text-[var(--lms-ink-muted)]">
            Luyện theo chương chuyên đề, ôn lại câu làm sai, làm đề thi thử và theo dõi mức độ thành thạo từng chủ đề.
          </p>
        </div>

        {overview && overview.courses.length > 0 && (
          <div className="w-full shrink-0 sm:w-72">
            <label htmlFor="practice-course-select" className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[var(--lms-ink-muted)]">
              Khóa học đang luyện
            </label>
            <select
              id="practice-course-select"
              value={selectedCourseId}
              onChange={(e) => handleCourseChange(e.target.value)}
              className={inputCls}
            >
              {overview.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Transparency Banner */}
      <div
        role="status"
        className="flex items-start gap-3 rounded-xl border border-[#0A54C2]/25 bg-[#EAF2FF] px-4 py-3 text-xs font-semibold text-[#0A54C2] dark:border-[#8EC5FF]/30 dark:bg-[#132A47] dark:text-[#8EC5FF]"
      >
        <span className="material-symbols-outlined shrink-0 text-[20px]" aria-hidden="true">verified_user</span>
        <p className="leading-relaxed">
          Không gian luyện tập cá nhân — kết quả hoàn toàn tách biệt với điểm thi và sổ điểm chính thức.
        </p>
      </div>

      {actionError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-[#BE123C] dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200">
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
          <SkeletonBlock rows={2} className="h-48" />
        </div>
      ) : error ? (
        <ApiErrorBlock error={error} onRetry={() => void loadOverview(selectedCourseId || undefined)} />
      ) : !overview || overview.courses.length === 0 ? (
        <EmptyBlock
          icon="school"
          title="Bạn chưa ghi danh khóa học nào để luyện tập"
          hint="Khi bạn có khóa học đang theo học, Trung tâm luyện tập cá nhân sẽ tự động hiển thị chuyên đề và bộ câu hỏi tương ứng."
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
          <section aria-label="Chỉ số luyện tập cá nhân" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="tq-kpi min-w-0 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">Phiên đã hoàn thành</p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EAF2FF] text-[#0A54C2] dark:bg-[#132A47] dark:text-[#8EC5FF]">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">task_alt</span>
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--lms-ink)]">
                {overview.summary.completedSessions}
              </p>
              <p className="mt-1 text-[11px] text-[var(--lms-ink-muted)] tabular-nums">
                {overview.summary.inProgressSessions > 0
                  ? `${overview.summary.inProgressSessions} phiên đang làm dở`
                  : 'Tính trong khóa học đang chọn'}
              </p>
            </div>

            <div className="tq-kpi min-w-0 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">Độ chính xác trung bình</p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-[#6EE7A0]">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">target</span>
                </span>
              </div>
              <p className={`mt-2 font-bold tabular-nums ${overview.summary.accuracyPercent === null ? 'text-base text-[var(--lms-ink-muted)]' : 'text-2xl text-[#0E7A5F] dark:text-[#6EE7A0]'}`}>
                {formatAccuracy(overview.summary.accuracyPercent)}
              </p>
              <p className="mt-1 text-[11px] text-[var(--lms-ink-muted)] tabular-nums">
                {overview.summary.totalAnswered > 0
                  ? `${overview.summary.totalCorrect}/${overview.summary.totalAnswered} câu đúng`
                  : 'Hoàn thành phiên đầu tiên để ghi nhận'}
              </p>
            </div>

            <div className="tq-kpi min-w-0 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">Câu cần ôn lại</p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-amber-300">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">history_edu</span>
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#D97706] dark:text-amber-300">
                {effectiveWrongCount}
              </p>
              <p className="mt-1 text-[11px] text-[var(--lms-ink-muted)]">
                {effectiveWrongCount > 0 ? 'Sẵn sàng ôn lại bất cứ lúc nào' : 'Chưa có câu sai tồn đọng'}
              </p>
            </div>

            <div className="tq-kpi min-w-0 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">Nhắc lịch đang bật</p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EAF2FF] text-[#086FB5] dark:bg-[#132A47] dark:text-[#7DC1FF]">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">notifications_active</span>
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--lms-ink)]">
                {activeRemindersCount}
              </p>
              <p className="mt-1 text-[11px] text-[var(--lms-ink-muted)]">
                Lịch ôn tập cá nhân đang hoạt động
              </p>
            </div>
          </section>

          {/* Main 2-column grid */}
          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
            {/* Left column: 3 Practice Modes + Topic Mastery */}
            <div className="min-w-0 space-y-5">
              {/* 3 Quick-Start Modes & Practice Filters */}
              <section aria-label="Chế độ luyện tập nhanh" className="tq-card min-w-0 space-y-4 p-4 sm:p-5">
                <div className="space-y-1">
                  <h2 className="tq-section-title">Bắt đầu phiên luyện tập mới</h2>
                  <p className="text-xs text-[var(--lms-ink-muted)]">
                    Chọn một trong 3 chế độ luyện tập phù hợp với mục tiêu ôn tập hôm nay.
                  </p>
                </div>

                {/* Mode selector tabs */}
                <div role="tablist" aria-label="Chọn chế độ luyện tập" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(['TOPIC_DRILL', 'WRONG_REVIEW', 'MOCK_EXAM'] as PracticeMode[]).map((mode) => {
                    const meta = PRACTICE_MODE_META[mode]
                    const active = activeModeTab === mode
                    return (
                      <button
                        key={mode}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveModeTab(mode)}
                        className={`flex min-w-0 items-center gap-2.5 rounded-xl border-2 px-3.5 py-3 text-left transition-colors ${
                          active
                            ? 'border-[#0A54C2] bg-[#EAF2FF] dark:border-[#8EC5FF] dark:bg-[#132A47]'
                            : 'border-[var(--lms-border)] bg-[var(--lms-surface)] hover:border-[var(--lms-border-strong)]'
                        }`}
                      >
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                            active
                              ? 'bg-[#0A54C2] !text-white'
                              : 'bg-[var(--lms-surface-subtle)] text-[var(--lms-ink-muted)]'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[19px]" aria-hidden="true">{meta.icon}</span>
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[var(--lms-ink)]">{meta.shortLabel}</p>
                          <p className="truncate text-[11px] text-[var(--lms-ink-muted)] tabular-nums">
                            {mode === 'WRONG_REVIEW'
                              ? `${effectiveWrongCount} câu cần ôn`
                              : mode === 'MOCK_EXAM'
                                ? 'Đếm giờ · Không tính điểm'
                                : 'Xem giải thích ngay'}
                          </p>
                        </div>
                      </button>
                    )
                  })}
                </div>

                {/* Tab 1: TOPIC_DRILL */}
                {activeModeTab === 'TOPIC_DRILL' && (
                  <div className="space-y-4 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)]/55 p-4">
                    <p className="text-xs text-[var(--lms-ink-muted)]">
                      {PRACTICE_MODE_META.TOPIC_DRILL.desc}
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="min-w-0">
                        <label htmlFor="drill-chapter" className="mb-1 block text-xs font-semibold text-[var(--lms-ink)]">
                          Chương học
                        </label>
                        <select
                          id="drill-chapter"
                          value={chapterId}
                          onChange={(e) => setChapterId(e.target.value)}
                          className={inputCls}
                        >
                          <option value="">Tất cả các chương</option>
                          {overview.taxonomy.chapters.map((ch) => (
                            <option key={ch.id} value={ch.id}>
                              {ch.title}
                              {ch.questionCount !== undefined ? ` (${ch.questionCount} câu)` : ''}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="min-w-0">
                        <label htmlFor="drill-topic" className="mb-1 block text-xs font-semibold text-[var(--lms-ink)]">
                          Chủ đề
                        </label>
                        <select
                          id="drill-topic"
                          value={topic}
                          onChange={(e) => setTopic(e.target.value)}
                          className={inputCls}
                        >
                          <option value="">Tất cả chủ đề</option>
                          {overview.taxonomy.topics.map((t) => (
                            <option key={t.name} value={t.name}>
                              {t.name}
                              {t.count !== undefined ? ` (${t.count} câu)` : ''}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="min-w-0">
                        <label htmlFor="drill-difficulty" className="mb-1 block text-xs font-semibold text-[var(--lms-ink)]">
                          Độ khó
                        </label>
                        <select
                          id="drill-difficulty"
                          value={difficulty}
                          onChange={(e) => setDifficulty(e.target.value)}
                          className={inputCls}
                        >
                          <option value="">Tất cả độ khó</option>
                          {overview.taxonomy.difficulties.map((d) => (
                            <option key={d} value={d}>
                              {practiceDifficultyLabel(d)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="min-w-0">
                        <label htmlFor="drill-bloom" className="mb-1 block text-xs font-semibold text-[var(--lms-ink)]">
                          Mức độ Bloom
                        </label>
                        <select
                          id="drill-bloom"
                          value={bloomLevel}
                          onChange={(e) => setBloomLevel(e.target.value)}
                          className={inputCls}
                        >
                          <option value="">Tất cả mức Bloom</option>
                          {overview.taxonomy.bloomLevels.map((b) => (
                            <option key={b} value={b}>
                              {practiceBloomLabel(b)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="mr-1 text-xs font-semibold text-[var(--lms-ink)]">Số câu:</span>
                        {DRILL_COUNT_OPTIONS.map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => setDrillCount(cnt)}
                            className={`h-8 rounded-lg px-3 text-xs font-bold tabular-nums transition-colors ${
                              drillCount === cnt
                                ? 'bg-[#0A54C2] !text-white'
                                : 'border border-[var(--lms-border)] bg-[var(--lms-surface)] text-[var(--lms-ink)] hover:border-[#0A54C2]/50'
                            }`}
                          >
                            {cnt} câu
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        disabled={startingKey !== null}
                        onClick={() =>
                          void createSession('topic-drill', {
                            mode: 'TOPIC_DRILL',
                            chapterId: chapterId || undefined,
                            topic: topic || undefined,
                            difficulty: difficulty || undefined,
                            bloomLevel: bloomLevel || undefined,
                            questionCount: drillCount,
                          })
                        }
                        className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0A54C2] px-5 text-xs font-bold !text-white transition-colors hover:bg-[#0844A0] disabled:opacity-50"
                      >
                        {startingKey === 'topic-drill' ? (
                          <Spinner size={14} />
                        ) : (
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">play_arrow</span>
                        )}
                        Bắt đầu luyện {drillCount} câu
                      </button>
                    </div>
                  </div>
                )}

                {/* Tab 2: WRONG_REVIEW */}
                {activeModeTab === 'WRONG_REVIEW' && (
                  <div className="space-y-4 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)]/55 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-bold text-[var(--lms-ink)] tabular-nums">
                          Hiện có {effectiveWrongCount} câu cần ôn lại
                        </p>
                        <p className="text-xs text-[var(--lms-ink-muted)]">
                          Danh sách dưới đây chỉ hiển thị đề bài rút gọn (không lộ đáp án) để bạn tự kiểm tra lại kiến thức.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={effectiveWrongCount === 0 || startingKey !== null}
                        onClick={() =>
                          void createSession('wrong-review', {
                            mode: 'WRONG_REVIEW',
                            title: `Ôn lại ${wrongReviewTargetCount} câu sai`,
                            questionCount: wrongReviewTargetCount,
                          })
                        }
                        className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-[#D97706] px-4 text-xs font-bold !text-white transition-colors hover:bg-[#B45309] disabled:opacity-45"
                      >
                        {startingKey === 'wrong-review' ? (
                          <Spinner size={14} />
                        ) : (
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">history_edu</span>
                        )}
                        {effectiveWrongCount > 0
                          ? `Bắt đầu ôn ${wrongReviewTargetCount} câu sai`
                          : 'Chưa có câu sai để ôn'}
                      </button>
                    </div>

                    {loadingWrong ? (
                      <div className="flex items-center gap-2 py-3 text-xs text-[var(--lms-ink-muted)]">
                        <Spinner size={14} />
                        Đang tải danh sách câu cần ôn…
                      </div>
                    ) : wrongItems.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[var(--lms-border-strong)] bg-[var(--lms-surface)] p-4 text-center text-xs text-[var(--lms-ink-muted)]">
                        Tuyệt vời! Bạn chưa có câu sai nào trong khóa học này.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <ul className="space-y-2">
                          {(wrongExpanded ? wrongItems : wrongItems.slice(0, 5)).map((item, idx) => (
                            <li
                              key={`${item.questionId}-${idx}`}
                              className="min-w-0 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface)] px-3.5 py-2.5"
                            >
                              <p className="line-clamp-2 break-words text-xs font-semibold text-[var(--lms-ink)]">
                                {idx + 1}. {item.prompt}
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                <span className="tq-badge">{practiceQuestionTypeLabel(item.questionType)}</span>
                                {item.topic && <span className="tq-badge">{item.topic}</span>}
                                {item.difficulty && <span className="tq-badge">{practiceDifficultyLabel(item.difficulty)}</span>}
                                <span className="inline-flex items-center rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#BE123C] dark:bg-rose-500/15 dark:text-rose-300">
                                  Sai {item.wrongCount} lần
                                </span>
                              </div>
                            </li>
                          ))}
                        </ul>
                        {wrongItems.length > 5 && (
                          <button
                            type="button"
                            onClick={() => setWrongExpanded((v) => !v)}
                            className="text-xs font-bold text-[#0A54C2] hover:underline dark:text-[#8EC5FF]"
                          >
                            {wrongExpanded ? 'Thu gọn danh sách' : `Xem thêm ${wrongItems.length - 5} câu sai khác`}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Tab 3: MOCK_EXAM */}
                {activeModeTab === 'MOCK_EXAM' && (
                  <div className="space-y-4 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)]/55 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-[#6EE7A0]">
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">info</span>
                        Đề thi thử — không tính điểm chính thức
                      </span>
                    </div>
                    <p className="text-xs text-[var(--lms-ink-muted)]">
                      Mô phỏng áp lực thời gian như phòng thi thật: đáp án và giải thích được ẩn hoàn toàn cho đến khi bạn bấm Nộp đề thi thử.
                    </p>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-[var(--lms-ink)]">Số lượng câu hỏi</p>
                        <div className="flex flex-wrap gap-1.5">
                          {MOCK_COUNT_OPTIONS.map((cnt) => (
                            <button
                              key={cnt}
                              type="button"
                              onClick={() => setMockCount(cnt)}
                              className={`h-9 rounded-lg px-3.5 text-xs font-bold tabular-nums transition-colors ${
                                mockCount === cnt
                                  ? 'bg-[#0E7A5F] !text-white'
                                  : 'border border-[var(--lms-border)] bg-[var(--lms-surface)] text-[var(--lms-ink)] hover:border-[#0E7A5F]/50'
                              }`}
                            >
                              {cnt} câu
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-[var(--lms-ink)]">Thời gian làm bài</p>
                        <div className="flex flex-wrap gap-1.5">
                          {MOCK_DURATION_OPTIONS.map((mins) => (
                            <button
                              key={mins}
                              type="button"
                              onClick={() => setMockDuration(mins)}
                              className={`h-9 rounded-lg px-3.5 text-xs font-bold tabular-nums transition-colors ${
                                mockDuration === mins
                                  ? 'bg-[#0E7A5F] !text-white'
                                  : 'border border-[var(--lms-border)] bg-[var(--lms-surface)] text-[var(--lms-ink)] hover:border-[#0E7A5F]/50'
                              }`}
                            >
                              {mins} phút
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        disabled={startingKey !== null}
                        onClick={() =>
                          void createSession('mock-exam', {
                            mode: 'MOCK_EXAM',
                            title: `Đề thi thử (${mockCount} câu · ${mockDuration} phút)`,
                            questionCount: mockCount,
                            durationMinutes: mockDuration,
                          })
                        }
                        className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0E7A5F] px-5 text-xs font-bold !text-white transition-colors hover:bg-[#0B614C] disabled:opacity-50"
                      >
                        {startingKey === 'mock-exam' ? (
                          <Spinner size={14} />
                        ) : (
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">timer</span>
                        )}
                        Bắt đầu đề thi thử
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* Topic Mastery Map */}
              <section aria-label="Bản đồ thành thạo theo chủ đề" className="tq-card min-w-0 space-y-4 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-[20px] text-[#0A54C2] dark:text-[#8EC5FF]" aria-hidden="true">
                        monitoring
                      </span>
                      <h2 className="tq-section-title">Bản đồ thành thạo theo chủ đề</h2>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--lms-ink-muted)]">
                      Theo dõi tỷ lệ đúng thực tế của từng chủ đề/chương và vào luyện ngay phần còn yếu.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                    {(['NOT_STARTED', 'NEEDS_WORK', 'IN_PROGRESS', 'MASTERED'] as const).map((st) => (
                      <span key={st} className={`rounded-full px-2 py-0.5 ${MASTERY_META[st].badgeCls}`}>
                        {MASTERY_META[st].label}
                      </span>
                    ))}
                  </div>
                </div>

                {overview.topicMastery.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--lms-border-strong)] bg-[var(--lms-surface-subtle)]/50 p-6 text-center text-xs text-[var(--lms-ink-muted)]">
                    Chưa có chủ đề nào trong ngân hàng câu hỏi của khóa học này.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {overview.topicMastery.map((item) => {
                      const m = MASTERY_META[item.status]
                      const pct = item.accuracyPercent !== null ? Math.max(0, Math.min(100, item.accuracyPercent)) : 0
                      const btnKey = `mastery-${item.key}`
                      return (
                        <div
                          key={item.key}
                          className="min-w-0 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-3.5 transition-colors hover:border-[var(--lms-border-strong)]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="truncate text-sm font-bold text-[var(--lms-ink)]">{item.topic}</p>
                                <span className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${m.badgeCls}`}>
                                  {m.label}
                                </span>
                              </div>
                              {item.chapterTitle && item.chapterTitle !== item.topic && (
                                <p className="mt-0.5 truncate text-[11px] text-[var(--lms-ink-muted)]">
                                  {item.chapterTitle}
                                </p>
                              )}
                            </div>

                            <div className="flex shrink-0 items-center gap-3">
                              <div className="text-right tabular-nums">
                                <p className="text-xs font-bold text-[var(--lms-ink)]">
                                  {formatAccuracy(item.accuracyPercent)}
                                </p>
                                <p className="text-[11px] text-[var(--lms-ink-muted)]">
                                  {item.attemptedCount > 0
                                    ? `${item.correctCount}/${item.attemptedCount} câu đúng`
                                    : `${item.totalQuestions} câu sẵn có`}
                                </p>
                              </div>

                              <button
                                type="button"
                                disabled={startingKey !== null}
                                onClick={() => startFromMastery(item)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#0A54C2]/35 bg-[#EAF2FF] px-3 text-xs font-bold text-[#0A54C2] transition-colors hover:bg-[#DCEBFE] disabled:opacity-50 dark:border-[#8EC5FF]/35 dark:bg-[#132A47] dark:text-[#8EC5FF]"
                              >
                                {startingKey === btnKey && <Spinner size={12} />}
                                Luyện ngay
                              </button>
                            </div>
                          </div>

                          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--lms-surface-subtle)]">
                            <div
                              className={`h-full rounded-full transition-all ${m.barCls}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* Right column: Personalized Recommendations + Reminders + Recent Sessions */}
            <div className="min-w-0 space-y-5">
              {/* Recommendations */}
              <section aria-label="Đề xuất ôn tập cá nhân" className="tq-card min-w-0 space-y-3 p-4 sm:p-5">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-[#086FB5] dark:text-[#7DC1FF]" aria-hidden="true">
                    lightbulb
                  </span>
                  <h2 className="tq-section-title">Đề xuất ôn tập cho bạn</h2>
                </div>

                {overview.recommendations.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--lms-border-strong)] bg-[var(--lms-surface-subtle)]/50 px-4 py-5 text-center text-xs text-[var(--lms-ink-muted)]">
                    Hãy bắt đầu một phiên luyện tập để hệ thống gợi ý lộ trình ôn tập cá nhân hóa.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {overview.recommendations.map((rec) => {
                      const modeMeta = PRACTICE_MODE_META[rec.mode]
                      const btnKey = `rec-${rec.id}`
                      return (
                        <div
                          key={rec.id}
                          className="min-w-0 space-y-2.5 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)]/55 p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${modeMeta.badgeCls}`}>
                              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">{modeMeta.icon}</span>
                              {modeMeta.shortLabel}
                            </span>
                            {rec.questionCount && (
                              <span className="tq-badge tabular-nums">{rec.questionCount} câu</span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="break-words text-sm font-bold text-[var(--lms-ink)]">{rec.title}</p>
                            {rec.reason && (
                              <p className="mt-0.5 break-words text-xs text-[var(--lms-ink-muted)]">{rec.reason}</p>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={startingKey !== null}
                            onClick={() => startFromRecommendation(rec)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0A54C2] px-3.5 text-xs font-bold !text-white transition-colors hover:bg-[#0844A0] disabled:opacity-50"
                          >
                            {startingKey === btnKey ? (
                              <Spinner size={12} />
                            ) : (
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">bolt</span>
                            )}
                            {rec.ctaLabel}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>

              {/* Practice Reminders Card */}
              {selectedCourseId && (
                <PracticeRemindersCard
                  courseId={selectedCourseId}
                  topics={overview.taxonomy.topics}
                  initialReminders={overview.reminders}
                  onChanged={setActiveRemindersCount}
                />
              )}

              {/* Recent Sessions */}
              <section aria-label="Lịch sử phiên luyện tập gần đây" className="tq-card min-w-0 space-y-3 p-4 sm:p-5">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-[#0A54C2] dark:text-[#8EC5FF]" aria-hidden="true">
                    history
                  </span>
                  <h2 className="tq-section-title">Phiên luyện tập gần đây</h2>
                </div>

                {overview.recentSessions.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--lms-border-strong)] bg-[var(--lms-surface-subtle)]/50 px-4 py-5 text-center text-xs text-[var(--lms-ink-muted)]">
                    Chưa có phiên luyện tập nào. Bắt đầu ngay ở mục bên cạnh!
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {overview.recentSessions.map((rs) => {
                      const modeMeta = PRACTICE_MODE_META[rs.mode]
                      const inProgress = rs.status === 'IN_PROGRESS'
                      const isOpening = openingSessionId === rs.id
                      return (
                        <li
                          key={rs.id}
                          className="min-w-0 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-3.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${modeMeta.badgeCls}`}>
                                  {modeMeta.shortLabel}
                                </span>
                                <span
                                  className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    inProgress
                                      ? 'bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-amber-300'
                                      : 'bg-emerald-50 text-[#0E7A5F] dark:bg-emerald-500/15 dark:text-[#6EE7A0]'
                                  }`}
                                >
                                  {inProgress ? 'Đang làm dở' : 'Hoàn thành'}
                                </span>
                              </div>
                              <p className="truncate text-sm font-bold text-[var(--lms-ink)]">{rs.title}</p>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--lms-ink-muted)] tabular-nums">
                                <span>{rs.answeredCount}/{rs.totalQuestions} câu</span>
                                <span>
                                  Chính xác:{' '}
                                  <strong className="text-[var(--lms-ink)]">
                                    {formatAccuracy(rs.accuracyPercent)}
                                  </strong>
                                </span>
                                <span>{formatDateTimeVi(rs.completedAt || rs.startedAt)}</span>
                              </div>
                            </div>

                            <button
                              type="button"
                              disabled={openingSessionId !== null}
                              onClick={() => void openExistingSession(rs.id)}
                              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors disabled:opacity-50 ${
                                inProgress
                                  ? 'bg-[#0A54C2] !text-white hover:bg-[#0844A0]'
                                  : 'border border-[#0A54C2]/35 bg-[#EAF2FF] text-[#0A54C2] hover:bg-[#DCEBFE] dark:border-[#8EC5FF]/35 dark:bg-[#132A47] dark:text-[#8EC5FF]'
                              }`}
                            >
                              {isOpening && <Spinner size={12} />}
                              {inProgress ? 'Tiếp tục' : 'Xem lại đáp án'}
                            </button>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
