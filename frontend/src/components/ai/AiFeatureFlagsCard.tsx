'use client'

import { useCallback, useEffect, useState } from 'react'
import { LmsApiError, lmsFetch } from '@/lib/lmsFetch'
import { ApiErrorBlock, SkeletonBlock, btnPrimary, inputCls } from '@/components/ui/StateBlocks'

interface AiSettings {
  enabled: boolean
  studentTutorEnabled: boolean
  teacherAssistantEnabled: boolean
  dailyLimitStudent: number | null
  dailyLimitTeacher: number | null
  providerConfigured: boolean
  usageToday: { total?: number | null; student?: number | null; teacher?: number | null } | number | null
}

function normalize(raw: any): AiSettings {
  const s = raw?.settings ?? raw ?? {}
  return {
    enabled: !!s.enabled,
    studentTutorEnabled: !!s.studentTutorEnabled,
    teacherAssistantEnabled: !!s.teacherAssistantEnabled,
    dailyLimitStudent: s.dailyLimitStudent ?? s.studentDailyLimit ?? null,
    dailyLimitTeacher: s.dailyLimitTeacher ?? s.teacherDailyLimit ?? null,
    providerConfigured: !!(s.providerConfigured ?? raw?.providerConfigured),
    usageToday: s.usageToday ?? s.usedToday ?? raw?.usageToday ?? null,
  }
}

interface UsageRow { feature: string; label: string; count: number | null; blocked: number | null }

const USAGE_LABELS: { keys: string[]; label: string }[] = [
  { keys: ['student_tutor', 'tutor', 'ai_tutor'], label: 'AI Tutor' },
  { keys: ['teacher_questions', 'question', 'questions', 'question_draft', 'ai_question'], label: 'AI Câu hỏi' },
  { keys: ['teacher_rubric', 'feedback', 'grading_feedback', 'ai_feedback'], label: 'AI Nhận xét' },
  { keys: ['teacher_lesson', 'lesson_outline', 'outline', 'lesson', 'ai_outline'], label: 'AI Giáo án' },
]

function normalizeUsage(raw: any): UsageRow[] {
  const src = raw?.usage ?? raw?.byFeature ?? raw?.features ?? raw ?? {}
  const entries: [string, any][] = Array.isArray(src)
    ? src.map((r: any) => [String(r.feature ?? r.key ?? r.name ?? ''), r])
    : Object.entries(src)
  const lookup = (keys: string[]) => entries.find(([k]) => keys.includes(k.toLowerCase()))?.[1]
  return USAGE_LABELS.map(({ keys, label }) => {
    const v = lookup(keys)
    const count = v == null ? 0 : typeof v === 'number' ? v : Number(v.count ?? v.total ?? v.used ?? 0)
    const blocked =
      v == null || typeof v === 'number'
        ? 0
        : Number(v.blockedCount ?? 0) + Number(v.quotaExceededCount ?? 0) + Number(v.blocked ?? v.overLimit ?? v.rejected ?? 0)
    return { feature: keys[0], label, count, blocked }
  })
}

function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint: string; disabled?: boolean }) {
  return (
    <label className={`flex items-start gap-3 rounded-xl border border-[#E4EAF2] p-3 dark:border-white/10 ${disabled ? 'opacity-60' : 'cursor-pointer'}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#0A54C2]" />
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-[#182033] dark:text-white">{label}</span>
        <span className="block text-xs text-[#5F6B7E] dark:text-slate-400">{hint}</span>
      </span>
    </label>
  )
}

export default function AiFeatureFlagsCard() {
  const [form, setForm] = useState<AiSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<{ status?: number; message: string } | null>(null)
  const [usageRows, setUsageRows] = useState<UsageRow[] | null>(null)
  const [usageFailed, setUsageFailed] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setForm(normalize(await lmsFetch('/api/admin/ai/settings')))
    } catch (err) {
      const e = err as LmsApiError
      setError({ status: e.status, message: e.message || 'Không tải được cấu hình AI.' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    let alive = true
    lmsFetch('/api/admin/ai/usage?days=7')
      .then((r) => { if (alive) { setUsageRows(normalizeUsage(r)); setUsageFailed(false) } })
      .catch(() => { if (alive) { setUsageRows(null); setUsageFailed(true) } })
    return () => { alive = false }
  }, [])

  const patch = (p: Partial<AiSettings>) => { setForm((f) => (f ? { ...f, ...p } : f)); setSaved(false) }
  const limit = (raw: string) => (raw === '' ? null : Math.max(0, Math.floor(Number(raw) || 0)))

  const save = async () => {
    if (!form) return
    setSaving(true)
    setError(null)
    try {
      const payload: Record<string, unknown> = {
        enabled: form.enabled,
        studentTutorEnabled: form.studentTutorEnabled,
        teacherAssistantEnabled: form.teacherAssistantEnabled,
      }
      if (form.dailyLimitStudent !== null) payload.dailyLimitStudent = form.dailyLimitStudent
      if (form.dailyLimitTeacher !== null) payload.dailyLimitTeacher = form.dailyLimitTeacher
      const res = await lmsFetch('/api/admin/ai/settings', {
        method: 'PUT',
        json: payload,
      })
      if (res && typeof res === 'object' && Object.keys(res).length > 0) setForm(normalize(res))
      setSaved(true)
    } catch (err) {
      const e = err as LmsApiError
      setError({ status: e.status, message: e.message || 'Không lưu được cấu hình AI.' })
    } finally {
      setSaving(false)
    }
  }

  const usage = form?.usageToday
  const usageText = usage === null || usage === undefined
    ? '—'
    : typeof usage === 'number'
      ? String(usage)
      : `${usage.total ?? '—'} (HV ${usage.student ?? '—'} · GV ${usage.teacher ?? '—'})`

  return (
    <section className="max-w-2xl space-y-4 rounded-2xl border border-[#E4EAF2] bg-white p-4 dark:border-white/10 dark:bg-[#131C2B] md:p-5" aria-label="Trợ lý AI LMS 3.0">
      <div>
        <h2 className="flex items-center gap-2 text-base font-bold text-[#182033] dark:text-white">
          <span className="material-symbols-outlined text-[20px] text-[#106C3B] dark:text-emerald-300" aria-hidden="true">smart_toy</span>
          Trợ lý AI LMS 3.0 (Feature Flags)
        </h2>
        <p className="mt-0.5 text-xs text-[#5F6B7E] dark:text-slate-400">Mặc định tắt. API key được cấu hình ở máy chủ, không hiển thị tại đây.</p>
      </div>

      {loading ? (
        <SkeletonBlock rows={3} className="h-14" />
      ) : error && !form ? (
        <ApiErrorBlock error={error} onRetry={error.status === 403 ? undefined : load} />
      ) : form ? (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <span className={`inline-flex items-center gap-1 font-bold ${form.providerConfigured ? 'text-[#146B34] dark:text-emerald-300' : 'text-[#B45309] dark:text-amber-300'}`}>
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">{form.providerConfigured ? 'check_circle' : 'warning'}</span>
              {form.providerConfigured ? 'Đã cấu hình nhà cung cấp AI' : 'Chưa cấu hình nhà cung cấp AI (AI sẽ dùng chế độ dự phòng)'}
            </span>
            <span className="tabular-nums text-[#5F6B7E] dark:text-slate-400">Lượt dùng hôm nay: <strong className="text-[#182033] dark:text-white">{usageText}</strong></span>
          </div>

          <div className="space-y-2">
            <Toggle checked={form.enabled} onChange={(v) => patch({ enabled: v })} label="Bật trợ lý AI" hint="Công tắc tổng. Tắt thì toàn bộ tính năng AI bị ẩn." />
            <Toggle checked={form.studentTutorEnabled} disabled={!form.enabled} onChange={(v) => patch({ studentTutorEnabled: v })} label="AI Tutor cho học viên" hint="Hỏi đáp trong phòng học, chỉ dựa trên học liệu của khóa đã ghi danh." />
            <Toggle checked={form.teacherAssistantEnabled} disabled={!form.enabled} onChange={(v) => patch({ teacherAssistantEnabled: v })} label="AI Draft cho giảng viên" hint="Tạo nháp câu hỏi và gợi ý nhận xét — luôn cần giảng viên duyệt." />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1 text-xs font-semibold text-[#182033] dark:text-slate-200">
              Hạn mức/ngày — học viên
              <input type="number" min={0} inputMode="numeric" value={form.dailyLimitStudent ?? ''} onChange={(e) => patch({ dailyLimitStudent: limit(e.target.value) })} className={`${inputCls} tabular-nums`} placeholder="Mặc định" />
            </label>
            <label className="block space-y-1 text-xs font-semibold text-[#182033] dark:text-slate-200">
              Hạn mức/ngày — giảng viên
              <input type="number" min={0} inputMode="numeric" value={form.dailyLimitTeacher ?? ''} onChange={(e) => patch({ dailyLimitTeacher: limit(e.target.value) })} className={`${inputCls} tabular-nums`} placeholder="Mặc định" />
            </label>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-bold text-[#182033] dark:text-white">Lượt dùng AI 7 ngày qua</h3>
            {usageFailed || !usageRows ? (
              <p className="rounded-xl border border-dashed border-[#E4EAF2] p-3 text-xs text-[#5F6B7E] dark:border-white/10 dark:text-slate-400">
                {usageFailed ? 'Chưa tải được số liệu sử dụng AI.' : 'Đang tải số liệu sử dụng...'}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#E4EAF2] dark:border-white/10">
                <table className="w-full min-w-[360px] text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-[#E4EAF2] text-[#5F6B7E] dark:border-white/10 dark:text-slate-400">
                      <th className="px-3 py-2 font-semibold">Tính năng</th>
                      <th className="px-3 py-2 text-right font-semibold">Số lượt</th>
                      <th className="px-3 py-2 text-right font-semibold">Bị chặn / vượt hạn mức</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usageRows.map((r) => (
                      <tr key={r.feature} className="border-b border-[#E4EAF2] last:border-0 dark:border-white/5">
                        <td className="px-3 py-2 font-medium text-[#182033] dark:text-white">{r.label}</td>
                        <td className="px-3 py-2 text-right">{r.count ?? '—'}</td>
                        <td className={`px-3 py-2 text-right ${r.blocked ? 'font-bold text-[#B45309] dark:text-amber-300' : ''}`}>{r.blocked ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {error && <ApiErrorBlock error={error} />}
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => void save()} disabled={saving} className={btnPrimary}>{saving ? 'Đang lưu...' : 'Lưu cấu hình AI'}</button>
            {saved && <span role="status" className="text-xs font-semibold text-[#146B34] dark:text-emerald-300">✓ Đã lưu</span>}
          </div>
        </>
      ) : null}
    </section>
  )
}
