'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'

interface PublicCertificate {
  code: string
  studentName: string
  courseTitle: string
  instructorName: string
  status: string
  issuedAt: string
  revokedAt: string | null
}

export default function VerifyCertificateResultPage() {
  const params = useParams<{ code: string }>()
  const rawCode = decodeURIComponent(String(params?.code || '')).trim().toUpperCase()
  const [loading, setLoading] = useState(true)
  const [valid, setValid] = useState(false)
  const [cert, setCert] = useState<PublicCertificate | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!rawCode) {
      setError('Thiếu mã chứng nhận cần xác thực.')
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError('')
    fetch(`/api/public/certificates/${encodeURIComponent(rawCode)}`, { cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}))
        if (cancelled) return
        if (res.ok && data?.certificate) {
          setValid(Boolean(data.valid))
          setCert(data.certificate)
        } else {
          setValid(false)
          setCert(null)
          setError(data?.error || 'Không tìm thấy chứng nhận với mã này.')
        }
      })
      .catch(() => {
        if (!cancelled) setError('Không thể kết nối máy chủ xác thực lúc này.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [rawCode])

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso))

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F8FB] dark:bg-[#0B111A]">
      <TopNavbar />
      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-12 space-y-6">
        {loading ? (
          <div className="h-56 rounded-2xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] animate-pulse" />
        ) : cert ? (
          <div className="rounded-2xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-6 sm:p-8 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EBF2F5] dark:border-white/10 pb-4">
              <div>
                <p className="font-mono text-xs font-bold text-[#0872b6]">{cert.code}</p>
                <h1 className="text-xl font-bold text-[#1B2124] dark:text-white mt-0.5">
                  Kết quả xác thực chứng nhận
                </h1>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  valid
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                }`}
              >
                {valid ? 'Chứng nhận hợp lệ' : 'Chứng nhận đã bị thu hồi'}
              </span>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="rounded-xl bg-[#FAFCFE] dark:bg-white/[0.03] border border-[#EBF2F5] dark:border-white/10 p-4">
                <dt className="text-xs text-[#77878F]">Học viên được cấp</dt>
                <dd className="font-bold text-base text-[#1B2124] dark:text-white mt-1">{cert.studentName}</dd>
              </div>
              <div className="rounded-xl bg-[#FAFCFE] dark:bg-white/[0.03] border border-[#EBF2F5] dark:border-white/10 p-4">
                <dt className="text-xs text-[#77878F]">Ngày cấp</dt>
                <dd className="font-bold text-base text-[#1B2124] dark:text-white mt-1">{formatDate(cert.issuedAt)}</dd>
              </div>
              <div className="sm:col-span-2 rounded-xl bg-[#FAFCFE] dark:bg-white/[0.03] border border-[#EBF2F5] dark:border-white/10 p-4">
                <dt className="text-xs text-[#77878F]">Khóa học hoàn thành</dt>
                <dd className="font-bold text-base text-[#146B34] dark:text-emerald-300 mt-1">{cert.courseTitle}</dd>
                <p className="text-xs text-[#77878F] mt-1">Giảng viên phụ trách: {cert.instructorName}</p>
              </div>
            </dl>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Link href="/verify" className="text-xs font-semibold text-[#3385F0] hover:underline">
                ← Tra cứu mã khác
              </Link>
              <Link href="/academy" className="rounded-xl bg-[#146B34] hover:bg-[#0F5428] px-4 py-2 text-xs font-bold text-white">
                Khám phá khóa học TQ Academy
              </Link>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-white dark:bg-[#111822] p-8 text-center space-y-4">
            <p className="font-mono text-xs text-[#77878F]">{rawCode}</p>
            <h1 className="text-lg font-bold text-[#1B2124] dark:text-white">
              {error || 'Không tìm thấy chứng nhận'}
            </h1>
            <div className="flex justify-center gap-3">
              <Link href="/verify" className="rounded-xl bg-[#102A4C] px-4 py-2 text-xs font-bold text-white">
                Thử tra cứu lại
              </Link>
              <Link href="/academy" className="rounded-xl border border-[#DBE6EB] dark:border-white/15 px-4 py-2 text-xs font-semibold text-[#1B2124] dark:text-white">
                Xem khóa học
              </Link>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  )
}
