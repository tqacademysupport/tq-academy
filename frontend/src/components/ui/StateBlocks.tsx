'use client'

import type { ReactNode } from 'react'
import DuotoneIcon from '@/components/ui/DuotoneIcon'

export function SkeletonBlock({ rows = 3, className = 'h-20' }: { rows?: number; className?: string }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Đang tải dữ liệu">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className={`${className} rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-[#F7F9FC] dark:bg-white/[0.04] animate-pulse`} />
      ))}
    </div>
  )
}

export function EmptyBlock({
  icon = 'inbox', title, hint, action,
}: { icon?: string; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-[#D5E1EE] dark:border-white/15 bg-[#F9FBFE] dark:bg-white/[0.02] px-6 py-7 text-center space-y-2">
      <div className="mx-auto inline-flex size-10 items-center justify-center rounded-xl bg-[#EAF2FF] dark:bg-[#132A47] text-[#086FB5] dark:text-[#8EC5FF]">
        <DuotoneIcon name={icon} size={22} />
      </div>
      <p className="text-[13.5px] font-bold text-[#182033] dark:text-white">{title}</p>
      {hint && <p className="mx-auto max-w-md text-xs leading-relaxed text-[#5F6B7E] dark:text-slate-400">{hint}</p>}
      {action && <div className="pt-1.5 flex justify-center">{action}</div>}
    </div>
  )
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 p-5 text-center space-y-2.5">
      <div className="mx-auto inline-flex size-9 items-center justify-center rounded-xl bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300">
        <DuotoneIcon name="warning" size={20} />
      </div>
      <p className="text-sm font-bold text-rose-800 dark:text-rose-200">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] px-4 py-2 text-xs font-bold text-white transition-colors duration-150 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A54C2] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#111822]">
          Thử lại
        </button>
      )}
    </div>
  )
}

export function ForbiddenBlock({ message }: { message?: string }) {
  return (
    <div role="alert" className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/30 p-6 text-center space-y-2">
      <div className="mx-auto inline-flex size-10 items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300">
        <DuotoneIcon name="lock" size={20} />
      </div>
      <p className="text-sm font-bold text-amber-900 dark:text-amber-200">Bạn không đủ quyền truy cập mục này</p>
      <p className="text-xs text-amber-800 dark:text-amber-300">{message || 'Liên hệ quản trị viên nếu bạn cần được cấp quyền.'}</p>
    </div>
  )
}

/** Hiển thị đúng 1 trong: lỗi quyền / lỗi chung. */
export function ApiErrorBlock({ error, onRetry }: { error: { status?: number; message: string }; onRetry?: () => void }) {
  if (error.status === 403) return <ForbiddenBlock message={error.message} />
  return <ErrorBlock message={error.message} onRetry={onRetry} />
}

export const inputCls =
  'w-full rounded-xl border border-[#E4EAF2] dark:border-white/15 bg-white dark:bg-[#172130] px-3 py-2 text-xs sm:text-sm text-[#182033] dark:text-white transition-colors duration-150 focus:outline-none focus:border-[#0A54C2] focus-visible:ring-2 focus-visible:ring-[#0A54C2]/30 placeholder:text-[#5F6B7E]'
export const btnPrimary =
  'rounded-xl bg-[#0A54C2] hover:bg-[#0844A0] px-4 py-2 text-xs font-bold text-white transition-colors duration-150 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 disabled:opacity-50 disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A54C2] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#111822]'
export const btnGhost =
  'rounded-xl border border-[#E4EAF2] dark:border-white/15 px-4 py-2 text-xs font-semibold text-[#4D595E] dark:text-slate-300 transition-colors duration-150 hover:bg-[#F1F5FA] dark:hover:bg-white/[0.06] active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 disabled:opacity-50 disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A54C2] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#111822]'
