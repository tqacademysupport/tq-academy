'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import SurfaceLink from '@/components/SurfaceLink'
import CelebrationBurst from '@/components/ui/CelebrationBurst'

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

export default function StudentCertificatesPage() {
  const [items, setItems] = useState<CertificateItem[]>([])
  const [courses, setCourses] = useState<CourseCertStatus[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [issuingCourseId, setIssuingCourseId] = useState<string | null>(null)
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const [previewCert, setPreviewCert] = useState<CertificateItem | null>(null)
  const [justIssued, setJustIssued] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const token = localStorage.getItem('tq_token')
      if (!token) return
      const res = await fetch('/api/my/certificates', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Không tải được danh sách chứng nhận.')
      setItems(Array.isArray(data?.items) ? data.items : [])
      setCourses(Array.isArray(data?.courses) ? data.courses : [])
    } catch (err: any) {
      setError(err?.message || 'Lỗi tải dữ liệu chứng nhận.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const handleIssue = async (courseId: string) => {
    setIssuingCourseId(courseId)
    setError('')
    try {
      const token = localStorage.getItem('tq_token')
      const res = await fetch('/api/my/certificates/issue', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ courseId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Chưa đủ điều kiện cấp chứng nhận.')
      await loadData()
      setJustIssued(true)
      if (data?.certificate) setPreviewCert(data.certificate)
    } catch (err: any) {
      setError(err?.message || 'Không thể cấp chứng nhận lúc này.')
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
            Hoàn thành 100% nội dung khóa học để nhận chứng nhận điện tử kèm mã xác thực công khai.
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
            Bạn chưa có chứng nhận nào. Hoàn thành 100% bài giảng ở một khóa học bên dưới để nhận chứng nhận ngay.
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
          Điều kiện nhận chứng nhận theo khóa học
        </h2>
        {loading ? (
          <p className="text-sm text-[#77878F]">Đang kiểm tra tiến độ...</p>
        ) : courses.length === 0 ? (
          <p className="text-sm text-[#77878F]">Bạn chưa ghi danh khóa học nào.</p>
        ) : (
          <div className="space-y-3">
            {courses.map((course) => (
              <div
                key={course.courseId}
                className="rounded-xl border border-[#EBF2F5] dark:border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="font-bold text-sm text-[#1B2124] dark:text-white truncate">
                    {course.courseTitle}
                  </div>
                  <div className="text-xs text-[#77878F]">
                    {course.totalCount > 0
                      ? `Đã hoàn thành ${course.completedCount}/${course.totalCount} bài giảng (${course.percent}%)`
                      : `Tiến độ khóa học: ${course.percent}%`}
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#EBF2F5] dark:bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${course.eligible ? 'bg-[#146B34]' : 'bg-[#3385F0]'}`}
                      style={{ width: `${course.percent}%` }}
                    />
                  </div>
                </div>
                <div className="shrink-0">
                  {course.certificateCode ? (
                    <span className="inline-flex items-center rounded-lg bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      Đã cấp · {course.certificateCode}
                    </span>
                  ) : course.eligible ? (
                    <button
                      type="button"
                      disabled={issuingCourseId === course.courseId}
                      onClick={() => void handleIssue(course.courseId)}
                      className="rounded-lg bg-[#146B34] hover:bg-[#0F5428] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                    >
                      {issuingCourseId === course.courseId ? 'Đang cấp...' : 'Nhận chứng nhận'}
                    </button>
                  ) : (
                    <Link
                      href={`/dashboard/learn/${encodeURIComponent(course.courseId)}`}
                      className="inline-flex rounded-lg border border-[#DBE6EB] dark:border-white/15 px-3.5 py-2 text-xs font-semibold text-[#1B2124] dark:text-white hover:bg-[#F4F8FB] dark:hover:bg-white/5"
                    >
                      Học tiếp bài giảng →
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
