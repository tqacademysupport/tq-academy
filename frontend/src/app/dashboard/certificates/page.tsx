'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import SurfaceLink from '@/components/SurfaceLink'
import CelebrationBurst from '@/components/ui/CelebrationBurst'
import { LmsApiError, lmsFetch } from '@/lib/lmsFetch'
import { ApiErrorBlock, SkeletonBlock } from '@/components/ui/StateBlocks'

interface CertificateItem {
  id: string
  code: string
  courseId: string
  studentName: string
  courseTitle: string
  instructorName: string
  status: string
  issuedAt: string
  revokedAt: string | null
  verifyUrl: string
}

interface CourseCertStatus {
  courseId: string
  courseTitle: string
  instructorName: string
  deliveryMode: string
  totalCount: number
  completedCount: number
  percent: number
  eligible: boolean
  certificateCode: string | null
  certificateStatus: string | null
}

interface CompletionCriterion {
  key: string
  label: string
  required: number | string | boolean | null
  actual: number | string | boolean | null
  passed: boolean
}

interface CompletionPayload {
  courseId: string
  courseTitle: string
  configured: boolean
  eligible: boolean
  rule?: unknown
  metrics?: {
    lessonPercent?: number | null
    completedLessons?: number | null
    totalLessons?: number | null
    attendancePercent?: number | null
    attendedSessions?: number | null
    totalSessions?: number | null
    averageScore10?: number | null
    gradedAssignmentsCount?: number | null
    requiredExamsPassedCount?: number | null
    requiredExamsTotalCount?: number | null
  }
  criteria: CompletionCriterion[]
  missingReasons: string[]
  certificate?: { id?: string; code?: string } | null
}

type CompletionState =
  | { status: 'loading' }
  | { status: 'error'; httpStatus?: number; message: string }
  | { status: 'ready'; data: CompletionPayload }

const fmtVal = (v: CompletionCriterion['actual']) => {
  if (v === null || v === undefined) return '—'
  if (typeof v === 'boolean') return v ? 'Có' : 'Chưa'
  return String(v)
}

export default function StudentCertificatesPage() {
  const [items, setItems] = useState<CertificateItem[]>([])
  const [courses, setCourses] = useState<CourseCertStatus[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [issuingCourseId, setIssuingCourseId] = useState<string | null>(null)
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const [previewCert, setPreviewCert] = useState<CertificateItem | null>(null)
  const [justIssued, setJustIssued] = useState(false)
  const [completion, setCompletion] = useState<Record<string, CompletionState>>({})

  const loadCompletion = useCallback(async (courseId: string) => {
    setCompletion((prev) => ({ ...prev, [courseId]: { status: 'loading' } }))
    try {
      const data = await lmsFetch<CompletionPayload>(`/api/my/completion/${encodeURIComponent(courseId)}`)
      setCompletion((prev) => ({
        ...prev,
        [courseId]: {
          status: 'ready',
          data: {
            ...data,
            criteria: Array.isArray(data?.criteria) ? data.criteria : [],
            missingReasons: Array.isArray(data?.missingReasons) ? data.missingReasons : [],
          },
        },
      }))
    } catch (err) {
      const e = err as LmsApiError
      setCompletion((prev) => ({
        ...prev,
        [courseId]: { status: 'error', httpStatus: e.status, message: e.message || 'Không tải được tiến độ hoàn thành.' },
      }))
    }
  }, [])

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await lmsFetch<any>('/api/my/certificates')
      const nextCourses: CourseCertStatus[] = Array.isArray(data?.courses) ? data.courses : []
      setItems(Array.isArray(data?.items) ? data.items : [])
      setCourses(nextCourses)
      nextCourses.forEach((c) => void loadCompletion(c.courseId))
    } catch (err: any) {
      setError(err?.message || 'Lỗi tải dữ liệu chứng nhận.')
    } finally {
      setLoading(false)
    }
  }, [loadCompletion])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const handleIssue = async (courseId: string) => {
    setIssuingCourseId(courseId)
    setError('')
    try {
      const data = await lmsFetch<any>('/api/my/certificates/issue', { method: 'POST', json: { courseId } })
      await loadData()
      setJustIssued(true)
      if (data?.certificate) setPreviewCert(data.certificate)
    } catch (err: any) {
      const reasons = Array.isArray((err as LmsApiError)?.details && (err as any).details.missingReasons)
        ? ((err as any).details.missingReasons as string[]).join(' · ')
        : ''
      setError([err?.message || 'Không thể cấp chứng nhận lúc này.', reasons].filter(Boolean).join(' — '))
      void loadCompletion(courseId)
    } finally {
      setIssuingCourseId(null)
    }
  }

  const handleCopyVerify = async (cert: CertificateItem) => {
    try {
      await navigator.clipboard.writeText(cert.verifyUrl)
      setCopiedCode(cert.code)
      window.setTimeout(() => setCopiedCode((prev) => (prev === cert.code ? null : prev)), 2500)
    } catch {}
  }

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso))

  return (
    <div className="space-y-6">
      <CelebrationBurst active={justIssued} />
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #tq-printable-certificate, #tq-printable-certificate * { visibility: visible !important; }
          #tq-printable-certificate {
            position: fixed !important;
            inset: 0 !important;
            margin: 0 !important;
            padding: 32px !important;
            background: #ffffff !important;
            box-shadow: none !important;
            border: 4px double #102A4C !important;
          }
          .no-print { display: none !important; }
        }
      `}</style>

      <div className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#1B2124] dark:text-white">
            Chứng nhận hoàn thành khóa học
          </h1>
          <p className="text-xs sm:text-sm text-[#4D595E] dark:text-slate-400 mt-1">
            Đạt đủ điều kiện hoàn thành của khóa học để nhận chứng nhận điện tử kèm mã xác thực công khai.
          </p>
        </div>
        <SurfaceLink
          surface="storefront"
          href="/verify"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DBE6EB] dark:border-white/15 px-3.5 py-2 text-xs font-semibold text-[#1B2124] dark:text-white hover:bg-[#F4F8FB] dark:hover:bg-white/5"
        >
          <span className="material-symbols-outlined text-[16px]">verified</span>
          Trang tra cứu công khai ↗
        </SurfaceLink>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">
          {error}
        </div>
      )}

      {previewCert && (
        <div className="rounded-2xl border-2 border-[#B88E2F] bg-[#FAF8F5] text-[#102A4C] p-6 sm:p-10 shadow-sm space-y-6" id="tq-printable-certificate">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DEC9] pb-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#9A7320]">
                TRUNG TÂM ĐÀO TẠO THỰC CHIẾN TQ ACADEMY
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold mt-1">CHỨNG NHẬN HOÀN THÀNH</h2>
            </div>
            <span className="rounded-full border border-[#B88E2F] bg-white px-3 py-1 font-mono text-xs font-bold text-[#102A4C]">
              {previewCert.code}
            </span>
          </div>

          <div className="py-4 text-center space-y-3">
            <p className="text-xs uppercase tracking-[0.18em] text-[#64748B]">Trân trọng chứng nhận học viên</p>
            <p className="text-2xl sm:text-3xl font-extrabold text-[#102A4C]">{previewCert.studentName}</p>
            <p className="text-sm text-[#475569]">Đã hoàn thành xuất sắc chương trình đào tạo</p>
            <p className="text-xl sm:text-2xl font-bold text-[#146B34]">{previewCert.courseTitle}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-[#E5DEC9] pt-5 text-xs text-[#475569]">
            <div>
              <div className="uppercase tracking-wider text-[10px] text-[#64748B]">Giảng viên phụ trách</div>
              <div className="font-bold text-[#102A4C] text-sm mt-0.5">{previewCert.instructorName}</div>
            </div>
            <div>
              <div className="uppercase tracking-wider text-[10px] text-[#64748B]">Ngày cấp</div>
              <div className="font-bold text-[#102A4C] text-sm mt-0.5">{formatDate(previewCert.issuedAt)}</div>
            </div>
            <div>
              <div className="uppercase tracking-wider text-[10px] text-[#64748B]">Xác thực trực tuyến</div>
              <div className="font-mono text-[11px] text-[#0872b6] break-all mt-0.5">{previewCert.verifyUrl}</div>
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-xl bg-[#102A4C] hover:bg-[#193B68] px-4 py-2 text-xs font-bold text-white"
            >
              In / Lưu PDF
            </button>
            <button
              type="button"
              onClick={() => setPreviewCert(null)}
              className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#334155]"
            >
              Đóng khung xem
            </button>
          </div>
        </div>
      )}

      {/* Issued Certificates */}
      <section className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-[#1B2124] dark:text-white">
          Chứng nhận đã cấp ({items.length})
        </h2>
        {loading ? (
          <p className="text-sm text-[#77878F]">Đang tải chứng nhận...</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-[#77878F]">
            Bạn chưa có chứng nhận nào. Đạt đủ điều kiện hoàn thành ở một khóa học bên dưới để nhận chứng nhận.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {items.map((cert) => (
              <div
                key={cert.id}
                className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-[#FAFCFE] dark:bg-white/[0.02] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-[11px] font-bold text-[#0872b6] dark:text-[#7DB1F5]">
                      {cert.code}
                    </span>
                    <h3 className="text-base font-bold text-[#1B2124] dark:text-white mt-0.5">
                      {cert.courseTitle}
                    </h3>
                    <p className="text-xs text-[#77878F] mt-0.5">
                      Giảng viên: {cert.instructorName} · Cấp ngày {formatDate(cert.issuedAt)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      cert.status === 'ISSUED'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                    }`}
                  >
                    {cert.status === 'ISSUED' ? 'Hợp lệ' : 'Đã thu hồi'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {cert.status === 'ISSUED' && (
                    <button
                      type="button"
                      onClick={() => setPreviewCert(cert)}
                      className="rounded-lg bg-[#146B34] hover:bg-[#0F5428] px-3 py-1.5 text-xs font-bold text-white"
                    >
                      Xem &amp; In PDF
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleCopyVerify(cert)}
                    className="rounded-lg border border-[#DBE6EB] dark:border-white/15 px-3 py-1.5 text-xs font-semibold text-[#1B2124] dark:text-white"
                  >
                    {copiedCode === cert.code ? 'Đã sao chép link' : 'Sao chép link xác thực'}
                  </button>
                  <SurfaceLink
                    surface="storefront"
                    href={`/verify/${encodeURIComponent(cert.code)}`}
                    className="text-xs font-semibold text-[#3385F0] hover:underline ml-auto"
                  >
                    Mở xác thực ↗
                  </SurfaceLink>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Course Completion Eligibility */}
      <section className="rounded-xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-[#1B2124] dark:text-white">
          Tiến độ hoàn thành &amp; điều kiện cấp chứng nhận
        </h2>
        {loading ? (
          <SkeletonBlock rows={2} className="h-32" />
        ) : courses.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#DBE6EB] dark:border-white/15 p-6 text-center space-y-2">
            <p className="text-sm font-bold text-[#1B2124] dark:text-white">Bạn chưa ghi danh khóa học nào</p>
            <Link href="/dashboard/my-courses" className="inline-flex text-xs font-semibold text-[#0A54C2] hover:underline">
              Xem lớp học của tôi →
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {courses.map((course) => (
              <CompletionCard
                key={course.courseId}
                course={course}
                state={completion[course.courseId] || { status: 'loading' }}
                issuing={issuingCourseId === course.courseId}
                onIssue={() => void handleIssue(course.courseId)}
                onRetry={() => void loadCompletion(course.courseId)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function Metric({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg bg-[#F7F9FC] dark:bg-white/[0.04] px-3 py-2 min-w-0">
      <div className="text-[11px] text-[#5f6b7e] dark:text-slate-400 truncate">{label}</div>
      <div className="text-sm font-bold tabular-nums text-[#182033] dark:text-white">{value}</div>
      {sub && <div className="text-[11px] tabular-nums text-[#5f6b7e] dark:text-slate-400">{sub}</div>}
    </div>
  )
}

function CompletionCard({
  course, state, issuing, onIssue, onRetry,
}: {
  course: CourseCertStatus
  state: CompletionState
  issuing: boolean
  onIssue: () => void
  onRetry: () => void
}) {
  const pct = (v?: number | null) => (v === null || v === undefined ? '—' : `${v}%`)
  const num = (v?: number | null) => (v === null || v === undefined ? '—' : String(v))
  return (
    <div className="rounded-xl border border-[#EBF2F5] dark:border-white/10 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 font-bold text-sm text-[#1B2124] dark:text-white truncate">{course.courseTitle}</div>
        {course.certificateCode && (
          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">check_circle</span>
            Đã cấp · {course.certificateCode}
          </span>
        )}
      </div>

      {state.status === 'loading' && <SkeletonBlock rows={1} className="h-24" />}
      {state.status === 'error' && (
        <ApiErrorBlock error={{ status: state.httpStatus, message: state.message }} onRetry={onRetry} />
      )}

      {state.status === 'ready' && (() => {
        const d = state.data
        const m = d.metrics || {}
        const hasCert = Boolean(d.certificate || course.certificateCode)
        return (
          <>
            {!d.configured && (
              <p className="rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                Đang áp dụng quy tắc hoàn thành 100% bài học mặc định.
              </p>
            )}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
              <Metric label="Bài học" value={pct(m.lessonPercent)} sub={`${num(m.completedLessons)}/${num(m.totalLessons)} bài`} />
              <Metric label="Chuyên cần" value={pct(m.attendancePercent)} sub={`${num(m.attendedSessions)}/${num(m.totalSessions)} buổi`} />
              <Metric
                label="Điểm TB (thang 10)"
                value={m.averageScore10 === null || m.averageScore10 === undefined ? '—' : String(m.averageScore10)}
                sub={m.averageScore10 === null || m.averageScore10 === undefined ? 'Chưa có bài được chấm' : `${num(m.gradedAssignmentsCount)} bài đã chấm`}
              />
              <Metric label="Đề thi bắt buộc" value={`${num(m.requiredExamsPassedCount)}/${num(m.requiredExamsTotalCount)}`} sub="đã đạt" />
            </div>

            {d.criteria.length > 0 && (
              <ul className="space-y-1.5" aria-label="Tiêu chí hoàn thành">
                {d.criteria.map((c) => (
                  <li key={c.key} className="flex items-center gap-2 text-xs">
                    <span
                      className={`material-symbols-outlined text-[18px] ${c.passed ? 'text-[#146B34] dark:text-emerald-300' : 'text-[#DC2626] dark:text-rose-300'}`}
                      aria-hidden="true"
                    >
                      {c.passed ? 'check_circle' : 'cancel'}
                    </span>
                    <span className="flex-1 min-w-0 text-[#182033] dark:text-white">{c.label}</span>
                    <span className="tabular-nums text-[#5f6b7e] dark:text-slate-400">
                      {fmtVal(c.actual)} / yêu cầu {c.required === false ? 'không' : fmtVal(c.required)}
                    </span>
                    <span className={`shrink-0 font-bold ${c.passed ? 'text-[#146B34] dark:text-emerald-300' : 'text-[#DC2626] dark:text-rose-300'}`}>
                      {c.passed ? 'Đạt' : 'Chưa đạt'}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {!d.eligible && d.missingReasons.length > 0 && (
              <div className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
                <p className="font-bold">Còn thiếu:</p>
                <ul className="mt-1 list-disc pl-4 space-y-0.5">
                  {d.missingReasons.map((reason, i) => <li key={i}>{reason}</li>)}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {hasCert ? null : (
                <button
                  type="button"
                  disabled={!d.eligible || issuing}
                  onClick={onIssue}
                  className="rounded-lg bg-[#146B34] hover:bg-[#0F5428] px-4 py-2 text-xs font-bold text-white disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {issuing ? 'Đang cấp...' : 'Cấp chứng chỉ'}
                </button>
              )}
              {!d.eligible && !hasCert && (
                <Link
                  href={`/dashboard/learn/${encodeURIComponent(course.courseId)}`}
                  className="inline-flex rounded-lg border border-[#DBE6EB] dark:border-white/15 px-3.5 py-2 text-xs font-semibold text-[#1B2124] dark:text-white hover:bg-[#F4F8FB] dark:hover:bg-white/5"
                >
                  Học tiếp bài giảng →
                </Link>
              )}
            </div>
          </>
        )
      })()}
    </div>
  )
}
