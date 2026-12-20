'use client'

import { useEffect, useState } from 'react'

interface SuccessModalProps {
  isOpen: boolean
  onClose: () => void
  onContinue: () => void
  orderId?: string
  message?: string
  title?: string
}

export default function SuccessModal({
  isOpen,
  onClose,
  onContinue,
  orderId,
  message = 'Yêu cầu của bạn đã được hệ thống tiếp nhận và xử lý thành công.',
  title = 'Hoàn tất thành công!',
}: SuccessModalProps) {
  const [show, setShow] = useState(false)

  useEffect(() => {
    if (isOpen) {
      setShow(true)
    } else {
      const timer = setTimeout(() => setShow(false), 300)
      return () => clearTimeout(timer)
    }
  }, [isOpen])

  if (!isOpen && !show) return null

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
      <div
        className={`absolute inset-0 bg-slate-950/55 backdrop-blur-xs transition-opacity duration-300 ${
          isOpen ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={onClose}
      />

      <div
        className={`tq-card relative w-full max-w-[460px] p-7 sm:p-8 text-center shadow-2xl transition-all duration-300 ${
          isOpen ? 'scale-100 opacity-100 translate-y-0' : 'scale-95 opacity-0 translate-y-4'
        }`}
      >
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#eaf2ff] dark:bg-[#086fb5]/20 text-[#086fb5] dark:text-[#7dc1ff]">
          <span className="material-symbols-outlined text-4xl">check_circle</span>
        </div>

        <h2 className="mb-2 text-xl font-bold text-on-surface">{title}</h2>

        <p className="mb-6 text-sm text-on-surface-variant leading-relaxed">{message}</p>

        {orderId && (
          <div className="mb-6 flex w-full flex-col items-center rounded-xl border border-outline-variant bg-surface-container/50 p-4">
            <span className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Mã giao dịch
            </span>
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[#086fb5] dark:text-[#7dc1ff] text-[18px]">
                receipt_long
              </span>
              <span className="font-mono text-base font-bold text-on-surface tracking-wider">
                {orderId}
              </span>
            </div>
          </div>
        )}

        <div className="flex w-full flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-outline-variant bg-surface py-2.5 text-sm font-semibold text-on-surface hover:bg-surface-container transition-colors"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="btn-primary flex-1 rounded-xl py-2.5 text-sm font-semibold"
          >
            Tiếp tục
          </button>
        </div>
      </div>
    </div>
  )
}
