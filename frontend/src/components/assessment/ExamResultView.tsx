'use client'

import { formatDateTimeVi } from '@/lib/lmsFetch'
import { type ExamAttemptView, isTextType, qType } from './examRoomShared'
import { ScoreGauge } from './StudentPracticeVisuals'

function StatusBanner({ icon, tone, title, text }: { icon: string; tone: 'amber' | 'blue'; title: string; text: string }) {
  const cls = tone === 'amber'
    ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200'
    : 'border-[#0A54C2]/25 bg-[#0A54C2]/8 text-[#0A54C2] dark:border-[#8EC5FF]/30 dark:bg-[#143560]/40 dark:text-[#8EC5FF]'
  return (
    <div role="status" className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${cls}`}>
      <span className="material-symbols-outlined text-[22px]" aria-hidden="true">{icon}</span>
      <div>
        <p className="text-sm font-bold">{title}</p>
        <p className="text-xs">{text}</p>
      </div>
    </div>
  )
}

function StatusPill({ correct }: { correct: boolean | null }) {
  if (correct === null) return <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-[#B45309] dark:text-amber-300">Chờ chấm</span>
  return correct
    ? <span className="inline-flex items-center gap-1 rounded-full bg-[#0E7A5F]/12 px-2.5 py-0.5 text-[11px] font-bold text-[#0E7A5F] dark:text-[#6EE7A0]"><span className="material-symbols-outlined text-[14px]" aria-hidden="true">check_circle</span>Chính xác</span>
    : <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/12 px-2.5 py-0.5 text-[11px] font-bold text-[#BE123C] dark:text-rose-300"><span className="material-symbols-outlined text-[14px]" aria-hidden="true">error</span>Cần xem lại</span>
}

export default function ExamResultView({ attempt, onBack }: { attempt: ExamAttemptView; onBack: () => void }) {
  const gs = attempt.gradingStatus
  const released = attempt.released ?? (gs === 'RELEASED' || (!gs && attempt.score !== null))
  const gradable = attempt.questions.filter((q) => q.isCorrect !== null)
  const correct = gradable.filter((q) => q.isCorrect === true).length
  const percent = released && attempt.totalPoints > 0 ? ((attempt.score ?? 0) / attempt.totalPoints) * 100 : null

  return (
    <div className="min-w-0 space-y-5">
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-3 rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--lms-ink-muted)]">{attempt.exam.courseTitle} · Lượt {attempt.attemptNo}</p>
              <h1 className="break-words text-xl font-bold text-[var(--lms-ink)]">{attempt.exam.title}</h1>
              <p className="text-[11px] tabular-nums text-[var(--lms-ink-muted)]">Nộp lúc {formatDateTimeVi(attempt.submittedAt)}</p>
            </div>
            <button type="button" onClick={onBack} className="rounded-xl border border-[var(--lms-border-strong)] px-3.5 py-1.5 text-xs font-semibold text-[var(--lms-ink)] hover:bg-[var(--lms-surface-subtle)]">
              Danh sách đề thi
            </button>
          </div>
          {!released && gs === 'PENDING_MANUAL' && (
            <StatusBanner icon="hourglass_top" tone="amber" title="Đang chờ giảng viên chấm tự luận" text="Bài của bạn đã được ghi nhận an toàn. Điểm sẽ hiển thị sau khi giảng viên chấm và công bố." />
          )}
          {!released && (gs === 'AUTO_GRADED' || gs === 'GRADED') && (
            <StatusBanner icon="task_alt" tone="blue" title="Đã ghi nhận — chờ công bố điểm" text="Bài thi đã được chấm xong. Điểm sẽ hiển thị khi giảng viên công bố kết quả." />
          )}
          {released && (
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-3.5 py-1 text-sm font-bold tabular-nums !text-white ${attempt.passed ? 'bg-[#0E7A5F]' : 'bg-rose-600'}`}>
                {attempt.passed ? 'Đạt' : 'Chưa đạt'} · {attempt.score ?? 0}/{attempt.totalPoints} điểm
              </span>
              <span className="text-xs tabular-nums text-[var(--lms-ink-muted)]">Điểm đạt: {attempt.passingScore}</span>
            </div>
          )}
          {!gs && !released && (
            <StatusBanner icon="task_alt" tone="blue" title="Đã ghi nhận bài làm" text="Kết quả sẽ hiển thị khi được công bố." />
          )}
        </div>
        <ScoreGauge percent={percent} sub={gradable.length ? `${correct} / ${gradable.length} câu đúng` : `${attempt.score ?? 0} / ${attempt.totalPoints} điểm`} />
      </div>

      {released && (
        <div className="space-y-4">
          {attempt.questions.map((q) => {
            const text = isTextType(qType(q))
            return (
              <div key={q.questionId} className="space-y-3 rounded-2xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="min-w-0 break-words text-base font-bold text-[var(--lms-ink)]">Câu {q.orderNo}. {q.prompt}</h2>
                  <div className="flex shrink-0 items-center gap-2">
                    <StatusPill correct={q.isCorrect} />
                    <span className="text-xs font-semibold tabular-nums text-[var(--lms-ink-muted)]">{q.earnedScore ?? 0}/{q.points}</span>
                  </div>
                </div>
                {text ? (
                  <div className="space-y-2">
                    <div className="whitespace-pre-wrap break-words rounded-xl bg-[var(--lms-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--lms-ink)]">
                      {q.textAnswer || <span className="italic text-[var(--lms-ink-muted)]">Bạn đã bỏ trống.</span>}
                    </div>
                    {q.answerKey && (
                      <div className="rounded-xl border border-[#0E7A5F]/30 bg-[#0E7A5F]/8 px-3.5 py-2 text-sm text-[#0E7A5F] dark:text-[#6EE7A0]">
                        <strong>Đáp án chuẩn: </strong>{q.answerKey}
                      </div>
                    )}
                    {q.manualFeedback && (
                      <div className="rounded-xl border border-[#0A54C2]/20 bg-[#0A54C2]/8 px-3.5 py-2 text-sm text-[var(--lms-ink)]">
                        <strong className="text-[#0A54C2] dark:text-[#8EC5FF]">Nhận xét giảng viên: </strong>{q.manualFeedback}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {q.options.map((opt, oi) => {
                      const selected = q.selectedOptionIds?.includes(opt.id) || q.selectedOptionId === opt.id
                      const tone = opt.isCorrect
                        ? 'border-[#0E7A5F] bg-[#0E7A5F]/10'
                        : selected ? 'border-rose-400 bg-rose-500/10' : 'border-[var(--lms-border)] bg-[var(--lms-surface-subtle)]/60'
                      return (
                        <div key={opt.id} className={`flex min-w-0 items-center gap-3 rounded-xl border px-3.5 py-3 text-sm ${tone}`}>
                          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${opt.isCorrect ? 'bg-[#0E7A5F] text-white' : 'border border-[var(--lms-border-strong)] text-[var(--lms-ink-muted)]'}`} aria-hidden="true">
                            {opt.isCorrect
                              ? <span className="material-symbols-outlined text-[18px]">check</span>
                              : <span className="text-xs font-bold">{String.fromCharCode(65 + oi)}</span>}
                          </span>
                          <span className="min-w-0 flex-1 break-words text-[var(--lms-ink)]">{opt.content}</span>
                          {selected && <span className="shrink-0 text-[11px] font-bold text-[var(--lms-ink-muted)]">Bạn chọn</span>}
                          {opt.isCorrect && <span className="sr-only">Đáp án đúng</span>}
                        </div>
                      )
                    })}
                  </div>
                )}
                {q.explanation && attempt.showExplanation !== false && (
                  <div className="rounded-xl bg-[var(--lms-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--lms-ink-muted)]">
                    <strong className="text-[var(--lms-ink)]">Giải thích: </strong>{q.explanation}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
