'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import TopNavbar from '@/components/layout/TopNavbar'
import Footer from '@/components/layout/Footer'

export default function VerifyCertificateSearchPage() {
  const router = useRouter()
  const [code, setCode] = useState('')

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const clean = code.trim().toUpperCase()
    if (!clean) return
    router.push(`/verify/${encodeURIComponent(clean)}`)
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F8FB] dark:bg-[#0B111A]">
      <TopNavbar />
      <main className="flex-1 max-w-xl w-full mx-auto px-4 py-14">
        <div className="rounded-2xl border border-[#DBE6EB] dark:border-white/10 bg-white dark:bg-[#111822] p-6 sm:p-8 shadow-sm space-y-5">
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0872b6]">TQ Academy · Xác thực văn bằng</p>
            <h1 className="text-2xl font-bold text-[#1B2124] dark:text-white">Tra cứu chứng nhận khóa học</h1>
            <p className="text-sm text-[#4D595E] dark:text-slate-400">
              Nhập mã chứng nhận (ví dụ <span className="font-mono font-semibold">TQ-2026-XXXXXXXX</span>) để kiểm tra tính hợp lệ trực tiếp từ hệ thống TQ Academy.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Nhập mã chứng nhận..."
              aria-label="Mã chứng nhận"
              maxLength={64}
              className="flex-1 rounded-xl border border-[#CBD5E1] dark:border-white/15 bg-white dark:bg-[#0B111A] px-4 py-3 font-mono text-sm uppercase text-[#1B2124] dark:text-white focus:border-[#0872b6] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#102A4C] hover:bg-[#193B68] px-5 py-3 text-sm font-bold text-white"
            >
              Tra cứu
            </button>
          </form>
        </div>
      </main>
      <Footer />
    </div>
  )
}
