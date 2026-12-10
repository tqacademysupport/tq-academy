'use client'

import React, { useEffect, useRef, useState } from 'react'
import { uploadAdminMediaSlot } from '@/lib/imageUploadClient'

export interface ImageEditTarget {
  slotKey: string
  label: string
  currentUrl: string
  defaultUrl?: string
  onSave: (newUrl: string) => Promise<void>
}

const PRESET_GALLERY = [
  {
    label: 'Lớp học Studio',
    url: '/images/hero-studio.jpg',
  },
  {
    label: 'Thảo luận nhóm',
    url: '/images/classroom-session.jpg',
  },
  {
    label: 'Tài liệu & Giáo trình',
    url: '/images/library-materials.jpg',
  },
]

export function AdminImageEditButton({
  label = 'Đổi ảnh',
  onClick,
  className = '',
}: {
  label?: string
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onClick()
      }}
      title={`${label} trực tiếp`}
      className={`z-20 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/30 bg-[#0F2942]/90 hover:bg-[#19864C] px-3 py-1.5 text-xs font-bold text-white shadow-lg backdrop-blur-xs transition-all ${className}`}
      style={{ color: '#FFFFFF' }}
    >
      <span className="material-symbols-outlined text-[15px]">photo_camera</span>
      <span>{label}</span>
    </button>
  )
}

export default function InlineImageEditorModal({
  target,
  onClose,
}: {
  target: ImageEditTarget | null
  onClose: () => void
}) {
  const [urlValue, setUrlValue] = useState('')
  const [isUploading, setIsUploading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [statusMsg, setStatusMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!target) return
    setUrlValue(target.currentUrl || '')
    setStatusMsg(null)
    setIsUploading(false)
    setIsSaving(false)
  }, [target])

  if (!target) return null

  const handleFilePicked = async (file?: File | null) => {
    if (!file) return
    setIsUploading(true)
    setStatusMsg(null)
    try {
      const uploadedUrl = await uploadAdminMediaSlot(target.slotKey, file, target.label)
      setUrlValue(uploadedUrl)
      setStatusMsg({
        tone: 'ok',
        text: 'Đã tải và tối ưu ảnh thành công. Nhấn "Lưu ảnh ngay" để áp dụng lên trang.',
      })
    } catch (err: any) {
      setStatusMsg({
        tone: 'err',
        text: err?.message || 'Không thể tải ảnh lên. Vui lòng thử lại.',
      })
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleConfirmSave = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = urlValue.trim()
    if (!trimmed) {
      setStatusMsg({ tone: 'err', text: 'Vui lòng tải ảnh lên hoặc nhập đường dẫn ảnh.' })
      return
    }
    setIsSaving(true)
    setStatusMsg(null)
    try {
      await target.onSave(trimmed)
      onClose()
    } catch (err: any) {
      setStatusMsg({
        tone: 'err',
        text: err?.message || 'Lưu ảnh thất bại. Vui lòng kiểm tra đăng nhập Quản trị.',
      })
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#131C2B] p-5 sm:p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-white/10 pb-3.5">
          <div>
            <p className="mb-0.5 text-[11px] font-bold uppercase tracking-[0.13em] text-[#19864C]">
              CHỈNH SỬA HÌNH ẢNH TRỰC TIẾP
            </p>
            <h3 className="mb-0 text-base sm:text-lg font-extrabold text-[#0F2942] dark:text-white">
              {target.label}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại đổi ảnh"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#102A4C] dark:text-slate-300 dark:hover:bg-white/10"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <form onSubmit={handleConfirmSave} className="space-y-4">
          {/* Live Preview Window */}
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#0D1522]">
            {urlValue.trim() ? (
              <img
                src={urlValue.trim()}
                alt={target.label}
                className="size-full object-cover"
              />
            ) : (
              <div className="flex size-full flex-col items-center justify-center gap-1 text-slate-400">
                <span className="material-symbols-outlined text-3xl">image</span>
                <span className="text-xs">Chưa có ảnh xem trước</span>
              </div>
            )}

            <span
              className="absolute bottom-2.5 left-2.5 rounded-md bg-[#0F2942]/85 px-2.5 py-1 text-[11px] font-semibold backdrop-blur-xs"
              style={{ color: '#FFFFFF' }}
            >
              Xem trước hiển thị
            </span>
          </div>

          {/* 1. Upload from Computer */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleFilePicked(e.target.files?.[0])}
            />
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setIsDragging(true)
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault()
                setIsDragging(false)
                handleFilePicked(e.dataTransfer.files?.[0])
              }}
              onClick={() => !isUploading && fileInputRef.current?.click()}
              className={`cursor-pointer rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
                isDragging
                  ? 'border-[#19864C] bg-emerald-50/70 dark:bg-emerald-950/25'
                  : 'border-slate-300 dark:border-white/20 bg-slate-50/80 dark:bg-[#0D1522] hover:border-[#102A4C] dark:hover:border-emerald-400'
              }`}
            >
              <div className="flex flex-col items-center gap-1.5">
                <span className="inline-flex size-9 items-center justify-center rounded-lg bg-[#102A4C] text-white"
                  style={{ color: '#FFFFFF' }}
                >
                  <span className="material-symbols-outlined text-[19px]">
                    {isUploading ? 'hourglass_top' : 'upload_file'}
                  </span>
                </span>
                <p className="mb-0 text-xs sm:text-[13px] font-bold text-[#0F2942] dark:text-white">
                  {isUploading
                    ? 'Đang nén WebP & tải ảnh lên...'
                    : 'Bấm chọn ảnh từ máy tính hoặc kéo thả ảnh vào đây'}
                </p>
                <p className="mb-0 text-[11px] text-slate-500 dark:text-slate-400">
                  Hỗ trợ JPG, PNG, WebP · Hệ thống tự động tối ưu dung lượng hiển thị nhanh
                </p>
              </div>
            </div>
          </div>

          {/* 2. Direct Image URL */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label
                htmlFor="inline-img-url"
                className="text-xs font-bold text-[#0F2942] dark:text-slate-200"
              >
                Hoặc dán đường dẫn ảnh (URL)
              </label>
              {target.defaultUrl && urlValue !== target.defaultUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setUrlValue(target.defaultUrl!)
                    setStatusMsg(null)
                  }}
                  className="cursor-pointer text-[11px] font-semibold text-[#19864C] hover:underline"
                >
                  Khôi phục ảnh mặc định
                </button>
              )}
            </div>
            <input
              id="inline-img-url"
              type="text"
              value={urlValue}
              onChange={(e) => setUrlValue(e.target.value)}
              placeholder="https://... hoặc /images/hero-studio.jpg"
              className="h-10 w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0D1522] px-3 text-xs sm:text-[13px] text-[#0F2942] dark:text-white placeholder:text-slate-400 focus:border-[#102A4C] focus:bg-white dark:focus:bg-[#131C2B] focus:outline-none"
            />
          </div>

          {/* 3. Quick Preset Selector */}
          <div>
            <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Chọn nhanh ảnh có sẵn
            </span>
            <div className="grid grid-cols-3 gap-2.5">
              {PRESET_GALLERY.map((preset) => {
                const selected = urlValue.trim() === preset.url
                return (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => {
                      setUrlValue(preset.url)
                      setStatusMsg(null)
                    }}
                    className={`group cursor-pointer overflow-hidden rounded-lg border text-left transition-all ${
                      selected
                        ? 'border-[#19864C] ring-2 ring-[#19864C]/30'
                        : 'border-slate-200 dark:border-white/10 hover:border-[#102A4C]'
                    }`}
                  >
                    <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100">
                      <img
                        src={preset.url}
                        alt={preset.label}
                        className="size-full object-cover transition-transform group-hover:scale-105"
                      />
                    </div>
                    <span className="block truncate px-2 py-1 text-[11px] font-semibold text-[#0F2942] dark:text-slate-200">
                      {preset.label}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {statusMsg && (
            <div
              role="status"
              className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                statusMsg.tone === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/30 dark:text-emerald-300'
                  : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300'
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-white/10 pt-3.5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 cursor-pointer rounded-lg border border-slate-200 dark:border-white/15 px-4 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isUploading || isSaving}
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-[#102A4C] hover:bg-[#19864C] px-5 text-xs font-bold text-white shadow-sm transition-colors disabled:opacity-50"
              style={{ color: '#FFFFFF' }}
            >
              <span className="material-symbols-outlined text-[16px]">check_circle</span>
              <span>{isSaving ? 'Đang lưu...' : 'Lưu ảnh ngay'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
