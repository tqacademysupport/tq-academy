'use client'

import { useCallback, useEffect, useState } from 'react'
import { lmsFetch, LmsApiError, formatDateTimeVi } from '@/lib/lmsFetch'
import Spinner from '@/components/ui/Spinner'
import { inputCls } from '@/components/ui/StateBlocks'
import {
  type PracticeReminder,
  type PracticeReminderFrequency,
  type PracticeTopicOption,
  REMINDER_FREQUENCY_LABEL,
  REMINDER_STATUS_META,
  normalizeReminder,
} from './practiceShared'

interface Props {
  courseId: string
  topics: PracticeTopicOption[]
  initialReminders: PracticeReminder[]
  onChanged?: (activeCount: number) => void
}

function defaultScheduledLocalValue(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000)
  d.setMinutes(0, 0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function PracticeRemindersCard({ courseId, topics, initialReminders, onChanged }: Props) {
  const [reminders, setReminders] = useState<PracticeReminder[]>(initialReminders)
  const [loadingList, setLoadingList] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const [title, setTitle] = useState('')
  const [topic, setTopic] = useState('')
  const [scheduledAt, setScheduledAt] = useState(() => defaultScheduledLocalValue())
  const [frequency, setFrequency] = useState<PracticeReminderFrequency>('ONCE')
  const [targetQuestions, setTargetQuestions] = useState(10)
  const [note, setNote] = useState('')

  useEffect(() => {
    setReminders(initialReminders)
  }, [initialReminders])

  const syncReminders = useCallback(async () => {
    if (!courseId) return
    setLoadingList(true)
    setError('')
    try {
      const data = await lmsFetch<any>(`/api/practice/reminders?courseId=${encodeURIComponent(courseId)}`)
      const rawList = Array.isArray(data) ? data : Array.isArray(data?.reminders) ? data.reminders : Array.isArray(data?.items) ? data.items : []
      const normalized = rawList.map(normalizeReminder)
      setReminders(normalized)
      onChanged?.(normalized.filter((r: PracticeReminder) => r.status === 'ACTIVE').length)
    } catch (err) {
      setError((err as LmsApiError).message || 'Không tải được danh sách nhắc lịch.')
    } finally {
      setLoadingList(false)
    }
  }, [courseId, onChanged])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!courseId || saving) return
    const trimmedTitle = title.trim()
    if (!trimmedTitle) {
      setError('Vui lòng nhập tiêu đề nhắc lịch ôn tập.')
      return
    }
    const parsedDate = new Date(scheduledAt)
    if (Number.isNaN(parsedDate.getTime())) {
      setError('Vui lòng chọn ngày giờ hợp lệ.')
      return
    }

    setSaving(true)
    setError('')
    try {
      const res = await lmsFetch<any>('/api/practice/reminders', {
        method: 'POST',
        json: {
          courseId,
          title: trimmedTitle,
          topic: topic.trim() || undefined,
          scheduledAt: parsedDate.toISOString(),
          frequency,
          targetQuestions: Math.max(1, Math.min(100, Number(targetQuestions) || 10)),
          note: note.trim() || undefined,
        },
      })
      const createdRaw = res?.reminder ?? res
      if (createdRaw?.id) {
        const created = normalizeReminder(createdRaw)
        setReminders((prev) => {
          const next = [created, ...prev]
          onChanged?.(next.filter((r) => r.status === 'ACTIVE').length)
          return next
        })
      } else {
        await syncReminders()
      }
      setTitle('')
      setTopic('')
      setScheduledAt(defaultScheduledLocalValue())
      setFrequency('ONCE')
      setTargetQuestions(10)
      setNote('')
      setFormOpen(false)
    } catch (err) {
      setError((err as LmsApiError).message || 'Không tạo được nhắc lịch ôn tập.')
    } finally {
      setSaving(false)
    }
  }

  const updateStatus = async (id: string, status: 'DONE' | 'DISMISSED') => {
    if (busyId) return
    setBusyId(id)
    setError('')
    try {
      const res = await lmsFetch<any>(`/api/practice/reminders/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        json: { status },
      })
      const updatedRaw = res?.reminder ?? res
      setReminders((prev) => {
        const next = prev.map((r) =>
          r.id === id ? (updatedRaw?.id ? normalizeReminder(updatedRaw) : { ...r, status }) : r,
        )
        onChanged?.(next.filter((r) => r.status === 'ACTIVE').length)
        return next
      })
    } catch (err) {
      setError((err as LmsApiError).message || 'Không cập nhật được trạng thái nhắc lịch.')
    } finally {
      setBusyId(null)
    }
  }

  const deleteReminder = async (id: string) => {
    if (busyId) return
    setBusyId(id)
    setError('')
    try {
      await lmsFetch(`/api/practice/reminders/${encodeURIComponent(id)}`, { method: 'DELETE' })
      setReminders((prev) => {
        const next = prev.filter((r) => r.id !== id)
        onChanged?.(next.filter((r) => r.status === 'ACTIVE').length)
        return next
      })
    } catch (err) {
      setError((err as LmsApiError).message || 'Không xóa được nhắc lịch.')
    } finally {
      setBusyId(null)
    }
  }

  const activeCount = reminders.filter((r) => r.status === 'ACTIVE').length
  const visible = showAll ? reminders : reminders.filter((r) => r.status === 'ACTIVE')

  return (
    <section
      aria-label="Kế hoạch và nhắc lịch ôn tập"
      className="tq-card min-w-0 space-y-4 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#0A54C2] dark:text-[#8EC5FF]" aria-hidden="true">
              event_repeat
            </span>
            <h2 className="tq-section-title truncate">Kế hoạch &amp; Nhắc lịch ôn tập</h2>
          </div>
          <p className="mt-0.5 text-xs text-[var(--lms-ink-muted)]">
            Tự đặt lịch ôn tập định kỳ cho các chủ đề cần củng cố.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {reminders.length > activeCount && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="inline-flex h-8 items-center rounded-lg border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)] px-2.5 text-[11px] font-semibold text-[var(--lms-ink-muted)] transition-colors hover:text-[var(--lms-ink)]"
            >
              {showAll ? `Chỉ đang bật (${activeCount})` : `Tất cả (${reminders.length})`}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setError('')
              setFormOpen((v) => !v)
            }}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0A54C2] px-3 text-xs font-bold !text-white transition-colors hover:bg-[#0844A0]"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              {formOpen ? 'close' : 'add'}
            </span>
            {formOpen ? 'Đóng' : 'Tạo nhắc lịch'}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-[#BE123C] dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="space-y-3 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)] p-3.5 sm:p-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0 sm:col-span-2">
              <label htmlFor="practice-reminder-title" className="mb-1 block text-xs font-semibold text-[var(--lms-ink)]">
                Tiêu đề nhắc lịch <span className="text-[#BE123C]">*</span>
              </label>
              <input
                id="practice-reminder-title"
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Ôn lại 15 câu Chương 2 trước buổi kiểm tra"
                className={inputCls}
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="practice-reminder-topic" className="mb-1 block text-xs font-semibold text-[var(--lms-ink)]">
                Chủ đề (tùy chọn)
              </label>
              <input
                id="practice-reminder-topic"
                type="text"
                list="practice-reminder-topic-list"
                maxLength={100}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Chọn hoặc nhập chủ đề"
                className={inputCls}
              />
              {topics.length > 0 && (
                <datalist id="practice-reminder-topic-list">
                  {topics.map((t) => (
                    <option key={t.name} value={t.name} />
                  ))}
                </datalist>
              )}
            </div>

            <div className="min-w-0">
              <label htmlFor="practice-reminder-time" className="mb-1 block text-xs font-semibold text-[var(--lms-ink)]">
                Ngày giờ <span className="text-[#BE123C]">*</span>
              </label>
              <input
                id="practice-reminder-time"
                type="datetime-local"
                required
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className={inputCls}
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="practice-reminder-freq" className="mb-1 block text-xs font-semibold text-[var(--lms-ink)]">
                Tần suất
              </label>
              <select
                id="practice-reminder-freq"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as PracticeReminderFrequency)}
                className={inputCls}
              >
                <option value="ONCE">Một lần</option>
                <option value="DAILY">Hằng ngày</option>
                <option value="WEEKLY">Hằng tuần</option>
              </select>
            </div>

            <div className="min-w-0">
              <label htmlFor="practice-reminder-target" className="mb-1 block text-xs font-semibold text-[var(--lms-ink)]">
                Mục tiêu số câu
              </label>
              <input
                id="practice-reminder-target"
                type="number"
                min={1}
                max={100}
                value={targetQuestions}
                onChange={(e) => setTargetQuestions(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                className={`${inputCls} tabular-nums`}
              />
            </div>

            <div className="min-w-0 sm:col-span-2">
              <label htmlFor="practice-reminder-note" className="mb-1 block text-xs font-semibold text-[var(--lms-ink)]">
                Ghi chú
              </label>
              <textarea
                id="practice-reminder-note"
                rows={2}
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ghi chú phần lý thuyết cần đọc trước khi luyện..."
                className={inputCls}
              />
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-[var(--lms-border-strong)] bg-[var(--lms-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--lms-ink)] hover:bg-[var(--lms-surface-subtle)] disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A54C2] px-4 py-2 text-xs font-bold !text-white hover:bg-[#0844A0] disabled:opacity-50"
            >
              {saving && <Spinner size={14} />}
              {saving ? 'Đang lưu…' : 'Lưu nhắc lịch'}
            </button>
          </div>
        </form>
      )}

      {loadingList ? (
        <div className="flex items-center justify-center gap-2 py-6 text-xs text-[var(--lms-ink-muted)]">
          <Spinner size={16} />
          Đang tải danh sách nhắc lịch…
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--lms-border-strong)] bg-[var(--lms-surface-subtle)]/60 px-4 py-6 text-center">
          <span className="material-symbols-outlined text-[28px] text-[var(--lms-ink-muted)]" aria-hidden="true">
            notifications_none
          </span>
          <p className="mt-1 text-xs font-bold text-[var(--lms-ink)]">
            {reminders.length === 0 ? 'Chưa có nhắc lịch ôn tập nào' : 'Không còn nhắc lịch đang bật'}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--lms-ink-muted)]">
            Tạo nhắc lịch để duy trì nhịp luyện tập đều đặn mỗi tuần.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {visible.map((item) => {
            const st = REMINDER_STATUS_META[item.status]
            const isBusy = busyId === item.id
            const isOverdue = item.status === 'ACTIVE' && item.scheduledAt && new Date(item.scheduledAt).getTime() < Date.now()
            return (
              <li
                key={item.id}
                className="min-w-0 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface)] p-3.5 transition-colors hover:border-[var(--lms-border-strong)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${st.badgeCls}`}>
                        {st.label}
                      </span>
                      <span className="tq-badge">
                        {REMINDER_FREQUENCY_LABEL[item.frequency]}
                      </span>
                      <span className="tq-badge tabular-nums">
                        Mục tiêu: {item.targetQuestions} câu
                      </span>
                      {isOverdue && (
                        <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-[#D97706] dark:bg-amber-500/15 dark:text-amber-300">
                          Đã tới hạn
                        </span>
                      )}
                    </div>
                    <p className="break-words text-sm font-bold text-[var(--lms-ink)]">{item.title}</p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--lms-ink-muted)] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">schedule</span>
                        {formatDateTimeVi(item.scheduledAt)}
                      </span>
                      {item.topic && (
                        <span className="inline-flex min-w-0 items-center gap-1">
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">label</span>
                          <span className="truncate">{item.topic}</span>
                        </span>
                      )}
                    </div>
                    {item.note && (
                      <p className="break-words text-xs text-[var(--lms-ink-muted)]">{item.note}</p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {item.status === 'ACTIVE' && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void updateStatus(item.id, 'DONE')}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#0E7A5F]/35 bg-emerald-50 px-2.5 text-[11px] font-bold text-[#0E7A5F] transition-colors hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-[#6EE7A0]"
                        >
                          {isBusy ? <Spinner size={12} /> : <span className="material-symbols-outlined text-[14px]" aria-hidden="true">check</span>}
                          Hoàn thành
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void updateStatus(item.id, 'DISMISSED')}
                          className="inline-flex h-8 items-center rounded-lg border border-[var(--lms-border)] px-2.5 text-[11px] font-semibold text-[var(--lms-ink-muted)] transition-colors hover:bg-[var(--lms-surface-subtle)] hover:text-[var(--lms-ink)] disabled:opacity-50"
                        >
                          Bỏ qua
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-label={`Xóa nhắc lịch ${item.title}`}
                      onClick={() => void deleteReminder(item.id)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--lms-border)] text-[var(--lms-ink-muted)] transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-[#BE123C] disabled:opacity-50 dark:hover:border-rose-500/40 dark:hover:bg-rose-950/30 dark:hover:text-rose-300"
                      title="Xóa nhắc lịch"
                    >
                      {isBusy ? <Spinner size={12} /> : <span className="material-symbols-outlined text-[16px]" aria-hidden="true">delete</span>}
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
