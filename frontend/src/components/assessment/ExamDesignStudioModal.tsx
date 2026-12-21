'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { asList, lmsFetch, LmsApiError } from '@/lib/lmsFetch'
import Spinner from '@/components/ui/Spinner'
import { ApiErrorBlock, EmptyBlock, btnGhost, btnPrimary, inputCls } from '@/components/ui/StateBlocks'
import {
  BLOOM_LABEL, BLOOM_ORDER, DIFFICULTY_LABEL, QUESTION_TYPE_LABEL, num,
} from './questionBankShared'

/* ------------------------------------------------------------------ types */
interface StudioExamLite {
  id: string
  courseId: string
  title: string
  status: string
  durationMinutes?: number
  passingScore?: number
  weight?: number
  publishedVersion?: number
  variantCount?: number
}
interface MatrixRule {
  label: string
  chapterId: string
  categoryId: string
  topic: string
  learningObjective: string
  bloomLevel: string
  difficulty: string
  questionType: string
  count: number
  pointsPerQuestion: number
}
interface MatrixConfig {
  rules: MatrixRule[]
  variantCount: number
  codePrefix: string
  shuffleQuestions: boolean
  shuffleOptions: boolean
  allowOverlapBetweenVariants: boolean
}
interface VariantInfo {
  id: string
  code?: string
  label?: string
  questionCount?: number
  totalPoints?: number
  matrixSummary?: {
    byDifficulty?: Record<string, number>
    byBloom?: Record<string, number>
    difficulty?: Record<string, number>
    bloom?: Record<string, number>
    bloomLevel?: Record<string, number>
  } | null
}
interface VersionInfo {
  id?: string
  version: number
  frozenAt?: string
  createdAt?: string
  publishedAt?: string
  publishedByName?: string | null
  publishedBy?: { fullName?: string; name?: string } | string | null
  variantCount?: number
  totalQuestions?: number
  questionCount?: number
  totalPoints?: number
  durationMinutes?: number
  weight?: number
  changeSummary?: string | null
}
interface AccommodationInfo {
  userId: string
  extraMinutes: number
  extraAttempts: number
  reason?: string | null
  user?: { id?: string; fullName?: string; name?: string; studentCode?: string; email?: string }
  userName?: string
  userEmail?: string
  fullName?: string
  studentCode?: string
}
interface StudentInfo { id: string; fullName?: string; name?: string; studentCode?: string; email?: string }
interface StudioPayload {
  exam: StudioExamLite
  matrixConfig?: Partial<MatrixConfig> | null
  variants?: VariantInfo[]
  versions?: VersionInfo[]
  accommodations?: AccommodationInfo[]
  enrolledStudents?: StudentInfo[]
}
interface RuleReport {
  ruleIndex: number
  label?: string
  requiredPerVariant: number
  requiredTotal: number
  availableCount: number
  sufficient: boolean
  message?: string
}
interface ValidateResult {
  feasible: boolean
  totalQuestions: number
  totalPoints: number
  variantCount: number
  allowOverlapBetweenVariants?: boolean
  ruleReports: RuleReport[]
}
interface Taxonomy {
  chapters: { id: string; title: string }[]
  categories: { id: string; name: string }[]
  topics: { name: string; count?: number }[]
}
interface PreviewQuestion {
  id?: string
  questionId?: string
  prompt: string
  points?: number
  questionType?: string
  type?: string
  options?: { id?: string; content: string }[]
}
interface PreviewPayload {
  variant?: { id?: string; code?: string } | null
  questionCount?: number
  totalPoints?: number
  passingScore?: number
  weight?: number
  publishedVersion?: number
  frozen?: boolean
  questions?: PreviewQuestion[]
}

type StudioTab = 'matrix' | 'variants' | 'accommodations' | 'versions'
const STUDIO_TABS: { key: StudioTab; label: string; icon: string }[] = [
  { key: 'matrix', label: 'Ma trận đề thi', icon: 'grid_view' },
  { key: 'variants', label: 'Mã đề & Xem trước', icon: 'visibility' },
  { key: 'accommodations', label: 'Thời gian bổ sung', icon: 'more_time' },
  { key: 'versions', label: 'Phiên bản & Đóng băng', icon: 'ac_unit' },
]

const emptyRule = (): MatrixRule => ({
  label: '', chapterId: '', categoryId: '', topic: '', learningObjective: '',
  bloomLevel: '', difficulty: '', questionType: '', count: 5, pointsPerQuestion: 1,
})
const defaultConfig = (): MatrixConfig => ({
  rules: [emptyRule()], variantCount: 1, codePrefix: 'MA',
  shuffleQuestions: true, shuffleOptions: true, allowOverlapBetweenVariants: false,
})
const fmt = (n: number) => (Math.round(n * 100) / 100).toLocaleString('vi-VN')
const fmtDate = (s?: string) => {
  if (!s) return '—'
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })
}
const errMsg = (e: unknown, fb: string) => (e as LmsApiError)?.message || fb
const studentName = (s?: { fullName?: string; name?: string; userName?: string; email?: string; userEmail?: string }) =>
  s?.fullName || s?.name || s?.userName || s?.email || s?.userEmail || 'Học viên'

const lbl = 'block text-xs font-semibold text-[#1B2124] dark:text-slate-200'
const chk = 'flex items-center gap-2 text-xs font-semibold text-[#1B2124] dark:text-slate-200'
const cardCls = 'rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#172130]'

/* ------------------------------------------------------------------ modal */
export default function ExamDesignStudioModal({
  exam, onClose, onChanged,
}: {
  exam: { id: string; courseId: string; title: string }
  onClose: () => void
  onChanged?: () => void | Promise<void>
}) {
  const [tab, setTab] = useState<StudioTab>('matrix')
  const [data, setData] = useState<StudioPayload | null>(null)
  const [tax, setTax] = useState<Taxonomy>({ chapters: [], categories: [], topics: [] })
  const [config, setConfig] = useState<MatrixConfig>(defaultConfig())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<{ status?: number; message: string } | null>(null)
  const [notice, setNotice] = useState('')

  const base = `/api/admin/exams/${encodeURIComponent(exam.id)}`

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const p = await lmsFetch<StudioPayload>(`${base}/studio`)
      setData(p)
      const mc = p.matrixConfig || {}
      setConfig({
        ...defaultConfig(),
        ...mc,
        rules: Array.isArray(mc.rules) && mc.rules.length ? mc.rules.map((r) => ({ ...emptyRule(), ...r })) : [emptyRule()],
      })
    } catch (err) {
      const e = err as LmsApiError
      setError({ status: e.status, message: e.message || 'Không tải được dữ liệu Studio.' })
    } finally { setLoading(false) }
  }, [base])

  useEffect(() => { void load() }, [load])
  useEffect(() => {
    lmsFetch<any>(`/api/admin/question-bank/taxonomy?courseId=${encodeURIComponent(exam.courseId)}`)
      .then((t) => setTax({
        chapters: asList<any>(t?.chapters), categories: asList<any>(t?.categories), topics: asList<any>(t?.topics),
      }))
      .catch(() => undefined)
  }, [exam.courseId])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const ex = data?.exam
  const frozen = !!ex && (ex.status !== 'DRAFT' || num(ex.publishedVersion) > 0)
  const variants = data?.variants ?? []
  const versions = data?.versions ?? []

  const refresh = async () => { await load(); await onChanged?.() }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 sm:p-4" role="dialog" aria-modal="true" aria-label="Thiết kế đề thi">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 flex w-full max-w-5xl max-h-[94vh] flex-col overflow-hidden rounded-2xl border border-[#E4EAF2] dark:border-white/15 bg-[#F7F9FC] dark:bg-[#111822] shadow-2xl">
        {/* header */}
        <div className="bg-[#17325C] px-4 py-3 sm:px-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider !text-white/70">Thiết kế đề (Studio)</p>
              <h2 className="text-base sm:text-lg font-bold !text-white break-words">{ex?.title || exam.title}</h2>
            </div>
            <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/30 hover:bg-white/10">
              <span className="material-symbols-outlined text-[18px] !text-white" aria-hidden="true">close</span>
            </button>
          </div>
          {ex && (
            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-bold tabular-nums">
              <span className={`rounded-full px-2.5 py-0.5 ${frozen ? 'bg-[#0E7A5F] !text-white' : 'bg-[#D97706] !text-white'}`}>
                {frozen ? `Đã đóng băng v${num(ex.publishedVersion, 1)}` : 'Nháp'}
              </span>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 !text-white">Trọng số ×{fmt(num(ex.weight, 1))}</span>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 !text-white">Điểm đạt {fmt(num(ex.passingScore))}</span>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 !text-white">{num(ex.durationMinutes)} phút</span>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 !text-white">{variants.length || num(ex.variantCount, 1)} mã đề</span>
            </div>
          )}
        </div>

        {/* tabs */}
        <div role="tablist" aria-label="Studio thiết kế đề" className="flex gap-1 overflow-x-auto border-b border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#111822] px-2">
          {STUDIO_TABS.map((t) => (
            <button
              key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
              className={`shrink-0 inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-bold ${
                tab === t.key ? 'border-[#0A54C2] text-[#0A54C2] dark:text-sky-300' : 'border-transparent text-[#5f6b7e] dark:text-slate-400 hover:text-[#1B2124] dark:hover:text-white'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">{t.icon}</span>{t.label}
            </button>
          ))}
        </div>

        {/* body */}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-5">
          {notice && <div role="status" className="mb-3 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs font-semibold text-[#0E7A5F] dark:text-emerald-200">{notice}</div>}
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-xs text-[#5f6b7e] dark:text-slate-400"><Spinner size={18} className="text-[#0A54C2]" label="Đang tải" /> Đang tải Studio...</div>
          ) : error || !data || !ex ? (
            <ApiErrorBlock error={error || { message: 'Không có dữ liệu.' }} onRetry={() => void load()} />
          ) : (
            <>
              {tab === 'matrix' && (
                <MatrixTab
                  base={base} exam={ex} frozen={frozen} config={config} setConfig={setConfig} tax={tax}
                  setNotice={setNotice}
                  onGenerated={async () => { await refresh(); setTab('variants') }}
                />
              )}
              {tab === 'variants' && <VariantsTab base={base} variants={variants} onGoMatrix={() => setTab('matrix')} />}
              {tab === 'accommodations' && (
                <AccommodationsTab base={base} data={data} setNotice={setNotice} onChanged={refresh} />
              )}
              {tab === 'versions' && (
                <VersionsTab base={base} exam={ex} versions={versions} setNotice={setNotice} onChanged={refresh} />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ tab 1 */
function MatrixTab({
  base, exam, frozen, config, setConfig, tax, setNotice, onGenerated,
}: {
  base: string
  exam: StudioExamLite
  frozen: boolean
  config: MatrixConfig
  setConfig: React.Dispatch<React.SetStateAction<MatrixConfig>>
  tax: Taxonomy
  setNotice: (s: string) => void
  onGenerated: () => Promise<void>
}) {
  const [report, setReport] = useState<ValidateResult | null>(null)
  const [busy, setBusy] = useState<'validate' | 'generate' | null>(null)
  const [err, setErr] = useState('')

  const totals = useMemo(() => {
    const q = config.rules.reduce((s, r) => s + num(r.count), 0)
    const p = config.rules.reduce((s, r) => s + num(r.count) * num(r.pointsPerQuestion), 0)
    return { q, p }
  }, [config.rules])
  const passing = num(exam.passingScore)

  const setRule = (i: number, patch: Partial<MatrixRule>) => {
    setReport(null)
    setConfig((c) => ({ ...c, rules: c.rules.map((r, idx) => (idx === i ? { ...r, ...patch } : r)) }))
  }
  const body = () => ({
    ...config,
    variantCount: Math.min(20, Math.max(1, num(config.variantCount, 1))),
    rules: config.rules.map((r) => ({
      ...r,
      count: Math.max(0, Math.floor(num(r.count))),
      pointsPerQuestion: Math.max(0, num(r.pointsPerQuestion)),
      chapterId: r.chapterId || null, categoryId: r.categoryId || null, topic: r.topic || null,
      learningObjective: r.learningObjective || null, bloomLevel: r.bloomLevel || null,
      difficulty: r.difficulty || null, questionType: r.questionType || null,
    })),
  })

  const validate = async () => {
    setBusy('validate'); setErr(''); setNotice('')
    try {
      setReport(await lmsFetch<ValidateResult>(`${base}/matrix/validate`, { method: 'POST', json: body() }))
    } catch (e) { setErr(errMsg(e, 'Không kiểm tra được ma trận.')) } finally { setBusy(null) }
  }
  const generate = async () => {
    setBusy('generate'); setErr(''); setNotice('')
    try {
      const r = await lmsFetch<{ variants?: unknown[]; totalQuestions?: number; totalPoints?: number }>(`${base}/variants/generate`, { method: 'POST', json: body() })
      setNotice(`Đã sinh ${r?.variants?.length ?? config.variantCount} mã đề · ${num(r?.totalQuestions)} câu · ${fmt(num(r?.totalPoints))} điểm mỗi mã.`)
      await onGenerated()
    } catch (e) {
      const x = e as LmsApiError
      setErr(x.code === 'INSUFFICIENT_QUESTIONS' ? 'Ngân hàng không đủ câu hỏi cho ma trận. Hãy bấm "Kiểm tra ma trận" để xem dòng còn thiếu.' : errMsg(e, 'Không sinh được mã đề.'))
    } finally { setBusy(null) }
  }

  return (
    <div className="space-y-4">
      {frozen && (
        <div role="note" className="flex items-start gap-2 rounded-xl border border-[#D97706]/40 bg-amber-50 dark:bg-amber-950/30 px-3 py-2.5 text-xs font-semibold text-[#92400E] dark:text-amber-200">
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">lock</span>
          <span>Đề đã công bố nên đã được đóng băng (v{num(exam.publishedVersion, 1)}): ma trận và mã đề bị khóa để kết quả các lượt thi không bị lệch. Chỉ được xem; muốn đổi nội dung hãy tạo đề mới.</span>
        </div>
      )}
      {err && <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-semibold text-[#BE123C] dark:text-rose-200">{err}</div>}

      <fieldset disabled={frozen} className="space-y-3 min-w-0">
        <legend className="sr-only">Quy tắc ma trận</legend>
        {config.rules.map((r, i) => {
          const rep = report?.ruleReports?.find((x) => x.ruleIndex === i)
          return (
            <div key={i} className={`${cardCls} p-3 space-y-3`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#17325C] dark:text-[#8EC5FF]">Quy tắc {i + 1}</p>
                <button type="button" className="text-xs font-bold text-[#BE123C] disabled:opacity-40" disabled={frozen || config.rules.length <= 1}
                  onClick={() => { setReport(null); setConfig((c) => ({ ...c, rules: c.rules.filter((_, idx) => idx !== i) })) }}>
                  Xóa quy tắc
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <label className={lbl}>Tên nhóm
                  <input className={`${inputCls} mt-1`} value={r.label} onChange={(e) => setRule(i, { label: e.target.value })} placeholder="VD: Nhớ kiến thức nền" />
                </label>
                <label className={lbl}>Chương
                  <select className={`${inputCls} mt-1`} value={r.chapterId} onChange={(e) => setRule(i, { chapterId: e.target.value })}>
                    <option value="">Mọi chương</option>
                    {tax.chapters.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </select>
                </label>
                <label className={lbl}>Chủ đề danh mục
                  <select className={`${inputCls} mt-1`} value={r.categoryId} onChange={(e) => setRule(i, { categoryId: e.target.value })}>
                    <option value="">Mọi danh mục</option>
                    {tax.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
                <label className={lbl}>Chủ đề chi tiết
                  <select className={`${inputCls} mt-1`} value={r.topic} onChange={(e) => setRule(i, { topic: e.target.value })}>
                    <option value="">Mọi chủ đề</option>
                    {tax.topics.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
                  </select>
                </label>
                <label className={lbl}>Mục tiêu kiến thức
                  <input className={`${inputCls} mt-1`} value={r.learningObjective} onChange={(e) => setRule(i, { learningObjective: e.target.value })} placeholder="Tùy chọn" />
                </label>
                <label className={lbl}>Mức Bloom
                  <select className={`${inputCls} mt-1`} value={r.bloomLevel} onChange={(e) => setRule(i, { bloomLevel: e.target.value })}>
                    <option value="">Mọi mức</option>
                    {BLOOM_ORDER.map((b) => <option key={b} value={b}>{BLOOM_LABEL[b]}</option>)}
                  </select>
                </label>
                <label className={lbl}>Độ khó
                  <select className={`${inputCls} mt-1`} value={r.difficulty} onChange={(e) => setRule(i, { difficulty: e.target.value })}>
                    <option value="">Mọi độ khó</option>
                    {Object.entries(DIFFICULTY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </label>
                <label className={lbl}>Dạng câu hỏi
                  <select className={`${inputCls} mt-1`} value={r.questionType} onChange={(e) => setRule(i, { questionType: e.target.value })}>
                    <option value="">Mọi dạng</option>
                    {Object.entries(QUESTION_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className={lbl}>Số câu
                    <input type="number" min={0} max={200} className={`${inputCls} mt-1 tabular-nums`} value={r.count} onChange={(e) => setRule(i, { count: Number(e.target.value) })} />
                  </label>
                  <label className={lbl}>Điểm/câu
                    <input type="number" min={0} step={0.25} className={`${inputCls} mt-1 tabular-nums`} value={r.pointsPerQuestion} onChange={(e) => setRule(i, { pointsPerQuestion: Number(e.target.value) })} />
                  </label>
                </div>
              </div>
              {rep && (
                <p className={`text-xs font-bold tabular-nums ${rep.sufficient ? 'text-[#0E7A5F] dark:text-emerald-300' : 'text-[#BE123C] dark:text-rose-300'}`}>
                  {rep.sufficient ? 'Đủ' : 'Thiếu'}: có {rep.availableCount} / cần {rep.requiredTotal}
                  {rep.message ? <span className="font-semibold opacity-80"> · {rep.message}</span> : null}
                </p>
              )}
            </div>
          )
        })}
        <button type="button" className={btnGhost} disabled={frozen} onClick={() => { setReport(null); setConfig((c) => ({ ...c, rules: [...c.rules, emptyRule()] })) }}>+ Thêm quy tắc</button>

        <div className={`${cardCls} p-3 space-y-3`}>
          <p className="text-xs font-bold text-[#17325C] dark:text-[#8EC5FF]">Cấu hình sinh mã đề</p>
          <div className="grid grid-cols-2 gap-3 sm:max-w-md">
            <label className={lbl}>Số mã đề (1–20)
              <input type="number" min={1} max={20} className={`${inputCls} mt-1 tabular-nums`} value={config.variantCount}
                onChange={(e) => { setReport(null); setConfig((c) => ({ ...c, variantCount: Number(e.target.value) })) }} />
            </label>
            <label className={lbl}>Tiền tố mã đề
              <input className={`${inputCls} mt-1`} maxLength={8} value={config.codePrefix} onChange={(e) => setConfig((c) => ({ ...c, codePrefix: e.target.value.toUpperCase() }))} />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className={chk}><input type="checkbox" checked={config.shuffleQuestions} onChange={(e) => setConfig((c) => ({ ...c, shuffleQuestions: e.target.checked }))} /> Xáo trộn thứ tự câu hỏi</label>
            <label className={chk}><input type="checkbox" checked={config.shuffleOptions} onChange={(e) => setConfig((c) => ({ ...c, shuffleOptions: e.target.checked }))} /> Xáo trộn thứ tự đáp án</label>
            <label className={chk}><input type="checkbox" checked={config.allowOverlapBetweenVariants} onChange={(e) => { setReport(null); setConfig((c) => ({ ...c, allowOverlapBetweenVariants: e.target.checked })) }} /> Cho phép trùng câu giữa các mã đề</label>
          </div>
        </div>
      </fieldset>

      <div className={`${cardCls} p-3`}>
        <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-3">
          <div><p className="text-[11px] font-semibold text-[#5f6b7e] dark:text-slate-400">Số câu / mã đề</p><p className="text-lg font-bold tabular-nums text-[#17325C] dark:text-white">{totals.q}</p></div>
          <div><p className="text-[11px] font-semibold text-[#5f6b7e] dark:text-slate-400">Tổng điểm / mã đề</p><p className="text-lg font-bold tabular-nums text-[#17325C] dark:text-white">{fmt(totals.p)}</p></div>
          <div className="col-span-2 sm:col-span-1"><p className="text-[11px] font-semibold text-[#5f6b7e] dark:text-slate-400">Điểm đạt</p><p className="text-lg font-bold tabular-nums text-[#17325C] dark:text-white">{fmt(passing)}</p></div>
        </div>
        {passing > totals.p && (
          <p role="alert" className="mt-2 rounded-lg bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-bold text-[#BE123C] dark:text-rose-300">
            Cảnh báo: điểm đạt ({fmt(passing)}) lớn hơn tổng điểm của ma trận ({fmt(totals.p)}). Học viên sẽ không thể đạt.
          </p>
        )}
      </div>

      {report && (
        <div role="status" className={`rounded-xl border px-3 py-2.5 text-xs font-bold tabular-nums ${report.feasible ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 text-[#0E7A5F] dark:text-emerald-200' : 'border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 text-[#BE123C] dark:text-rose-200'}`}>
          {report.feasible ? 'Ma trận khả thi' : 'Ma trận chưa khả thi'} · {report.totalQuestions} câu · {fmt(report.totalPoints)} điểm · {report.variantCount} mã đề{report.allowOverlapBetweenVariants ? ' (cho phép trùng câu)' : ''}
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={btnGhost} disabled={!!busy} onClick={() => void validate()}>
          {busy === 'validate' ? <span className="inline-flex items-center gap-1.5"><Spinner size={14} /> Đang kiểm tra...</span> : 'Kiểm tra ma trận'}
        </button>
        <button type="button" className={`${btnPrimary} !text-white`} disabled={frozen || !!busy} onClick={() => void generate()}>
          {busy === 'generate' ? <span className="inline-flex items-center gap-1.5"><Spinner size={14} /> Đang sinh...</span> : 'Sinh mã đề từ ma trận'}
        </button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ tab 2 */
function VariantsTab({ base, variants, onGoMatrix }: { base: string; variants: VariantInfo[]; onGoMatrix: () => void }) {
  const [activeId, setActiveId] = useState<string>(variants[0]?.id || '')
  const [preview, setPreview] = useState<PreviewPayload | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<{ status?: number; message: string } | null>(null)

  useEffect(() => {
    if (!activeId && variants[0]) setActiveId(variants[0].id)
  }, [variants, activeId])

  useEffect(() => {
    let cancelled = false
    setLoading(true); setError(null); setPreview(null)
    const qs = activeId ? `?variantId=${encodeURIComponent(activeId)}` : ''
    lmsFetch<PreviewPayload>(`${base}/preview${qs}`)
      .then((p) => { if (!cancelled) setPreview(p) })
      .catch((e) => { if (!cancelled) setError({ status: (e as LmsApiError).status, message: errMsg(e, 'Không tải được bản xem trước.') }) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [base, activeId])

  const active = variants.find((v) => v.id === activeId)
  const summary = active?.matrixSummary
  const diff = summary?.byDifficulty || summary?.difficulty || {}
  const bloom = summary?.byBloom || summary?.bloom || summary?.bloomLevel || {}

  if (variants.length === 0 && !loading && !preview?.questions?.length) {
    return <EmptyBlock icon="inventory_2" title="Chưa có mã đề nào (0)" hint="Thiết lập ma trận rồi bấm Sinh mã đề từ ma trận." action={<button type="button" className={`${btnPrimary} !text-white`} onClick={onGoMatrix}>Mở ma trận</button>} />
  }

  return (
    <div className="space-y-4">
      {variants.length > 0 && (
        <div role="tablist" aria-label="Mã đề" className="flex gap-2 overflow-x-auto pb-1">
          {variants.map((v, i) => (
            <button key={v.id} type="button" role="tab" aria-selected={activeId === v.id} onClick={() => setActiveId(v.id)}
              className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-bold ${activeId === v.id ? 'border-[#0A54C2] bg-[#0A54C2] !text-white' : 'border-[#E4EAF2] dark:border-white/15 text-[#4D595E] dark:text-slate-300 hover:bg-[#F1F5FA] dark:hover:bg-white/[0.06]'}`}>
              {v.code || v.label || `MA-${String(i + 1).padStart(2, '0')}`}
            </button>
          ))}
        </div>
      )}

      {active && (
        <div className={`${cardCls} p-3 space-y-2`}>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs font-semibold tabular-nums text-[#1B2124] dark:text-slate-200">
            <span>{num(active.questionCount)} câu</span><span>{fmt(num(active.totalPoints))} điểm</span>
          </div>
          {(Object.keys(diff).length > 0 || Object.keys(bloom).length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
              {Object.keys(diff).length > 0 && (
                <div><p className="font-bold text-[#5f6b7e] dark:text-slate-400 mb-1">Phân bổ độ khó</p>
                  <div className="flex flex-wrap gap-1.5">{Object.entries(diff).map(([k, v]) => <span key={k} className="rounded-full bg-[#EAF2FF] dark:bg-[#132A47] px-2 py-0.5 font-bold text-[#0A54C2] dark:text-[#8EC5FF] tabular-nums">{DIFFICULTY_LABEL[k] || k}: {v}</span>)}</div></div>
              )}
              {Object.keys(bloom).length > 0 && (
                <div><p className="font-bold text-[#5f6b7e] dark:text-slate-400 mb-1">Phân bổ mức Bloom</p>
                  <div className="flex flex-wrap gap-1.5">{Object.entries(bloom).map(([k, v]) => <span key={k} className="rounded-full bg-[#EAF2FF] dark:bg-[#132A47] px-2 py-0.5 font-bold text-[#0A54C2] dark:text-[#8EC5FF] tabular-nums">{BLOOM_LABEL[k as keyof typeof BLOOM_LABEL] || k}: {v}</span>)}</div></div>
              )}
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-xs text-[#5f6b7e] dark:text-slate-400"><Spinner size={18} className="text-[#0A54C2]" label="Đang tải" /> Đang tải bản xem trước...</div>
      ) : error ? (
        <ApiErrorBlock error={error} />
      ) : preview ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            {[
              ['Tổng câu', String(num(preview.questionCount, preview.questions?.length ?? 0))],
              ['Tổng điểm', fmt(num(preview.totalPoints))],
              ['Điểm đạt', fmt(num(preview.passingScore))],
              ['Trọng số', `×${fmt(num(preview.weight, 1))}`],
            ].map(([k, v]) => (
              <div key={k} className={`${cardCls} px-2 py-2`}><p className="text-[11px] font-semibold text-[#5f6b7e] dark:text-slate-400">{k}</p><p className="text-sm font-bold tabular-nums text-[#17325C] dark:text-white">{v}</p></div>
            ))}
          </div>
          {(preview.questions ?? []).length === 0 ? (
            <EmptyBlock icon="quiz" title="Mã đề chưa có câu hỏi (0)" hint="Sinh mã đề từ ma trận để có nội dung xem trước." />
          ) : (
            (preview.questions ?? []).map((q, i) => (
              <div key={q.id || q.questionId || i} className={`${cardCls} p-3.5 space-y-2`}>
                <p className="text-sm font-bold text-[#1B2124] dark:text-white break-words">Câu {i + 1}. {q.prompt} <span className="text-xs font-semibold text-[#5f6b7e] dark:text-slate-400 tabular-nums">({fmt(num(q.points))}đ)</span></p>
                {q.options && q.options.length > 0 ? (
                  <ul className="space-y-1.5">
                    {q.options.map((o, oi) => (
                      <li key={o.id || oi} className="rounded-lg border border-[#E4EAF2] dark:border-white/10 px-3 py-2 text-xs text-[#1B2124] dark:text-slate-200 break-words">
                        <span className="font-mono font-bold opacity-70 mr-2">{String.fromCharCode(65 + oi)}.</span>{o.content}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="rounded-lg border border-dashed border-[#E4EAF2] dark:border-white/15 px-3 py-3 text-xs italic text-[#5f6b7e] dark:text-slate-400">Học viên nhập câu trả lời tại đây.</div>
                )}
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ tab 3 */
function AccommodationsTab({
  base, data, setNotice, onChanged,
}: { base: string; data: StudioPayload; setNotice: (s: string) => void; onChanged: () => Promise<void> }) {
  const students = data.enrolledStudents ?? []
  const list = data.accommodations ?? []
  const [q, setQ] = useState('')
  const [userId, setUserId] = useState('')
  const [extraMinutes, setExtraMinutes] = useState('0')
  const [extraAttempts, setExtraAttempts] = useState('0')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const filtered = students.filter((s) => {
    const k = q.trim().toLowerCase()
    return !k || `${studentName(s)} ${s.studentCode || ''} ${s.email || ''}`.toLowerCase().includes(k)
  })

  const edit = (a: AccommodationInfo) => {
    setUserId(a.userId); setExtraMinutes(String(a.extraMinutes ?? 0)); setExtraAttempts(String(a.extraAttempts ?? 0)); setReason(a.reason || '')
  }
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!userId) return setErr('Hãy chọn học viên.')
    setBusy(true); setErr(''); setNotice('')
    try {
      await lmsFetch(`${base}/accommodations/${encodeURIComponent(userId)}`, {
        method: 'PUT',
        json: {
          extraMinutes: Math.min(240, Math.max(0, Math.floor(num(extraMinutes)))),
          extraAttempts: Math.min(10, Math.max(0, Math.floor(num(extraAttempts)))),
          reason: reason.trim() || null,
        },
      })
      setNotice('Đã lưu cấu hình thời gian bổ sung.')
      setUserId(''); setExtraMinutes('0'); setExtraAttempts('0'); setReason('')
      await onChanged()
    } catch (e2) { setErr(errMsg(e2, 'Không lưu được cấu hình.')) } finally { setBusy(false) }
  }
  const remove = async (a: AccommodationInfo) => {
    if (!window.confirm('Xóa cấu hình bổ sung của học viên này?')) return
    setErr(''); setNotice('')
    try {
      await lmsFetch(`${base}/accommodations/${encodeURIComponent(a.userId)}`, { method: 'DELETE' })
      setNotice('Đã xóa cấu hình bổ sung.')
      await onChanged()
    } catch (e2) { setErr(errMsg(e2, 'Không xóa được cấu hình.')) }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={save} className={`${cardCls} p-3 space-y-3`}>
        <p className="text-xs font-bold text-[#17325C] dark:text-[#8EC5FF]">Cấp thời gian / lượt thi bổ sung cho học viên</p>
        {err && <div role="alert" className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-semibold text-[#BE123C] dark:text-rose-200">{err}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className={lbl}>Tìm học viên (tên / mã)
            <input className={`${inputCls} mt-1`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nhập để lọc danh sách" />
          </label>
          <label className={lbl}>Học viên *
            <select className={`${inputCls} mt-1`} value={userId} onChange={(e) => setUserId(e.target.value)}>
              <option value="">{students.length ? '— Chọn học viên —' : 'Chưa có học viên ghi danh'}</option>
              {filtered.map((s) => <option key={s.id} value={s.id}>{studentName(s)}{s.studentCode ? ` · ${s.studentCode}` : ''}</option>)}
            </select>
          </label>
          <label className={lbl}>Phút bổ sung (0–240)
            <input type="number" min={0} max={240} className={`${inputCls} mt-1 tabular-nums`} value={extraMinutes} onChange={(e) => setExtraMinutes(e.target.value)} />
          </label>
          <label className={lbl}>Lượt bổ sung (0–10)
            <input type="number" min={0} max={10} className={`${inputCls} mt-1 tabular-nums`} value={extraAttempts} onChange={(e) => setExtraAttempts(e.target.value)} />
          </label>
        </div>
        <label className={lbl}>Lý do
          <input className={`${inputCls} mt-1`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="VD: Hỗ trợ học viên có giấy xác nhận" />
        </label>
        <div className="flex justify-end">
          <button type="submit" disabled={busy} className={`${btnPrimary} !text-white`}>
            {busy ? <span className="inline-flex items-center gap-1.5"><Spinner size={14} /> Đang lưu...</span> : 'Lưu cấu hình'}
          </button>
        </div>
      </form>

      {list.length === 0 ? (
        <EmptyBlock icon="more_time" title="Chưa có học viên nào được bổ sung (0)" hint="Chọn học viên ở trên để cấp thêm thời gian hoặc lượt thi." />
      ) : (
        <ul className="space-y-2">
          {list.map((a) => (
            <li key={a.userId} className={`${cardCls} flex flex-wrap items-center justify-between gap-2 p-3`}>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#1B2124] dark:text-white break-words">{studentName(a.user || a)}{(a.user?.studentCode || a.studentCode) ? ` · ${a.user?.studentCode || a.studentCode}` : ''}</p>
                <p className="text-xs tabular-nums text-[#5f6b7e] dark:text-slate-400">+{num(a.extraMinutes)} phút · +{num(a.extraAttempts)} lượt{a.reason ? ` · ${a.reason}` : ''}</p>
              </div>
              <div className="flex gap-2">
                <button type="button" className={btnGhost} onClick={() => edit(a)}>Sửa</button>
                <button type="button" className={`${btnGhost} !text-[#BE123C]`} onClick={() => void remove(a)}>Xóa</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ tab 4 */
function VersionsTab({
  base, exam, versions, setNotice, onChanged,
}: { base: string; exam: StudioExamLite; versions: VersionInfo[]; setNotice: (s: string) => void; onChanged: () => Promise<void> }) {
  const [summary, setSummary] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const isDraft = exam.status === 'DRAFT'
  const sorted = [...versions].sort((a, b) => num(b.version) - num(a.version))

  const publish = async () => {
    if (!window.confirm('Công bố & đóng băng đề? Sau bước này ma trận và mã đề không thể sửa.')) return
    setBusy(true); setErr(''); setNotice('')
    try {
      await lmsFetch(`${base}/status`, { method: 'PATCH', json: { status: 'PUBLISHED', changeSummary: summary.trim() || undefined } })
      setNotice('Đã công bố và đóng băng đề thi.')
      setSummary('')
      await onChanged()
    } catch (e) {
      const x = e as LmsApiError
      setErr(x.code === 'INSUFFICIENT_QUESTIONS' ? 'Đề chưa đủ câu hỏi theo ma trận. Hãy kiểm tra ở tab Ma trận đề thi.' : errMsg(e, 'Không công bố được đề.'))
    } finally { setBusy(false) }
  }

  return (
    <div className="space-y-4">
      {isDraft && (
        <div className={`${cardCls} p-3 space-y-3`}>
          <p className="text-xs font-bold text-[#17325C] dark:text-[#8EC5FF]">Công bố & đóng băng</p>
          <p className="text-xs text-[#5f6b7e] dark:text-slate-400">Đề đang ở trạng thái Nháp. Công bố sẽ tạo phiên bản bất biến v{sorted.length + 1}.</p>
          {err && <div role="alert" className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-semibold text-[#BE123C] dark:text-rose-200">{err}</div>}
          <label className={lbl}>Ghi chú thay đổi
            <textarea rows={2} className={`${inputCls} mt-1`} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="VD: Bổ sung 5 câu Vận dụng chương 3" />
          </label>
          <div className="flex justify-end">
            <button type="button" disabled={busy} className={`${btnPrimary} !text-white`} onClick={() => void publish()}>
              {busy ? <span className="inline-flex items-center gap-1.5"><Spinner size={14} /> Đang công bố...</span> : 'Công bố & Đóng băng đề'}
            </button>
          </div>
        </div>
      )}

      {sorted.length === 0 ? (
        <EmptyBlock icon="ac_unit" title="Chưa có phiên bản đóng băng (0)" hint="Phiên bản đầu tiên được tạo khi bạn công bố đề." />
      ) : (
        <ul className="space-y-2">
          {sorted.map((v) => {
            const by = typeof v.publishedBy === 'string' ? v.publishedBy : v.publishedBy?.fullName || v.publishedBy?.name || v.publishedByName
            return (
              <li key={v.id || v.version} className={`${cardCls} p-3 space-y-1`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-[#EAF2FF] dark:bg-[#132A47] px-2.5 py-0.5 text-xs font-bold text-[#0A54C2] dark:text-[#8EC5FF] tabular-nums">v{v.version}</span>
                  <span className="text-[11px] tabular-nums text-[#5f6b7e] dark:text-slate-400">{fmtDate(v.frozenAt || v.publishedAt || v.createdAt)}{by ? ` · ${by}` : ''}</span>
                </div>
                <p className="text-xs tabular-nums text-[#1B2124] dark:text-slate-200">
                  {num(v.variantCount, 1)} mã đề · {num(v.totalQuestions ?? v.questionCount)} câu · {fmt(num(v.totalPoints))} điểm · {num(v.durationMinutes)} phút · ×{fmt(num(v.weight, 1))}
                </p>
                {v.changeSummary && <p className="text-xs text-[#5f6b7e] dark:text-slate-400 break-words">{v.changeSummary}</p>}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
