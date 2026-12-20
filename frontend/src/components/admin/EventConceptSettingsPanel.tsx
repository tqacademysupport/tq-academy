'use client'

import React, { useEffect, useMemo } from 'react'
import { EventEmblemSvg } from '@/components/layout/EventConceptLayer'
import {
  EVENT_CONCEPTS,
  EVENT_CONCEPT_ORDER,
  EVENT_CONCEPT_PREVIEW_EVENT,
  applyCustomEventColors,
  resolveActiveEventConcept,
  resolveVietnamAutoConcept,
  sanitizeHexColor,
  type EventConceptMode,
  type EventConceptSettings,
  type EventEffectsIntensity,
} from '@/lib/eventConcepts'

const QUICK_COLOR_SWATCHES: Array<{ label: string; primary: string; secondary: string; particle: string }> = [
  { label: 'Xanh TQ', primary: '#0872b6', secondary: '#0f4c81', particle: '#60a5fa' },
  { label: 'Thông Noel', primary: '#165b33', secondary: '#b91c1c', particle: '#93c5fd' },
  { label: 'Đỏ Tết', primary: '#b91c1c', secondary: '#d97706', particle: '#fbbf24' },
  { label: 'Xanh Đêm', primary: '#1e3a8a', secondary: '#ca8a04', particle: '#eab308' },
  { label: 'Cam Đất', primary: '#c2410c', secondary: '#146b34', particle: '#f97316' },
  { label: 'Tím Đậm', primary: '#6d28d9', secondary: '#db2777', particle: '#c084fc' },
]

const INTENSITY_OPTIONS: Array<{
  id: EventEffectsIntensity
  label: string
  hint: string
  icon: string
}> = [
  { id: 'off', label: 'Tắt hiệu ứng', hint: 'Chỉ đổi bảng màu & thanh sự kiện', icon: 'visibility_off' },
  { id: 'subtle', label: 'Nhẹ nhàng', hint: 'Ít hạt, mượt mà (khuyên dùng)', icon: 'auto_awesome' },
  { id: 'festive', label: 'Lễ hội sinh động', hint: 'Rõ không khí lễ hội hơn', icon: 'celebration' },
]

interface Props {
  value: EventConceptSettings
  onChange: (next: EventConceptSettings) => void
}

function ColorPickerField({
  label,
  hint,
  customHex,
  effectiveHex,
  onChange,
  onReset,
}: {
  label: string
  hint: string
  customHex: string
  effectiveHex: string
  onChange: (hex: string) => void
  onReset: () => void
}) {
  const isCustom = Boolean(customHex)
  const [draftHex, setDraftHex] = React.useState(customHex || effectiveHex)

  React.useEffect(() => {
    setDraftHex(customHex || effectiveHex)
  }, [customHex, effectiveHex])

  return (
    <div className="rounded-xl border border-[#DCE4EE] dark:border-white/10 bg-white dark:bg-[#0b1220] p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-[#182033] dark:text-slate-100">{label}</p>
          <p className="text-[11px] text-[#5F6B7E] dark:text-slate-400">{hint}</p>
        </div>
        {isCustom ? (
          <button
            type="button"
            onClick={onReset}
            className="text-[11px] font-semibold text-[#0872b6] dark:text-sky-400 hover:underline shrink-0"
          >
            Màu gốc
          </button>
        ) : (
          <span className="rounded-full bg-[#F1F5FA] dark:bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-[#64748B] dark:text-slate-400 shrink-0">
            Theo sự kiện
          </span>
        )}
      </div>
      <div className="flex items-center gap-2.5">
        <label className="relative h-9 w-11 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-[#CBD5E1] dark:border-white/15 shadow-sm">
          <input
            type="color"
            aria-label={label}
            value={effectiveHex}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
          <span className="block h-full w-full" style={{ backgroundColor: effectiveHex }} />
        </label>
        <input
          type="text"
          value={draftHex}
          onChange={(e) => {
            const raw = e.target.value
            setDraftHex(raw)
            const trimmed = raw.trim()
            if (trimmed === '') {
              onReset()
              return
            }
            const formatted = trimmed.startsWith('#') ? trimmed : `#${trimmed}`
            const valid = sanitizeHexColor(formatted)
            if (valid) onChange(valid)
          }}
          onBlur={() => setDraftHex(customHex || effectiveHex)}
          maxLength={7}
          placeholder="#0872b6"
          aria-label={`Mã màu hex cho ${label}`}
          className="w-full rounded-lg border border-[#DCE4EE] dark:border-white/10 bg-[#F8FAFC] dark:bg-[#0f172a] px-2.5 py-1.5 font-mono text-xs font-semibold uppercase text-[#182033] dark:text-slate-100 focus:outline-none focus:border-[#0872b6]"
        />
      </div>
    </div>
  )
}

export default function EventConceptSettingsPanel({ value, onChange }: Props) {
  const autoResolved = useMemo(() => EVENT_CONCEPTS[resolveVietnamAutoConcept()], [])
  const resolvedBase = useMemo(
    () => resolveActiveEventConcept(value.concept),
    [value.concept]
  )
  const effectiveTheme = useMemo(
    () => applyCustomEventColors(resolvedBase, value),
    [resolvedBase, value]
  )

  // Broadcast live preview so Admin immediately sees hairline, accents & effects on the page
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(EVENT_CONCEPT_PREVIEW_EVENT, { detail: value }))
  }, [value])

  // Clear live preview override when leaving this tab without saving
  useEffect(() => {
    return () => {
      window.dispatchEvent(new CustomEvent(EVENT_CONCEPT_PREVIEW_EVENT, { detail: null }))
    }
  }, [])

  const update = (patch: Partial<EventConceptSettings>) => {
    onChange({ ...value, ...patch })
  }

  const selectConcept = (mode: EventConceptMode) => {
    // Switching concept clears previous custom colors so Admin sees the preset's native palette cleanly
    update({
      concept: mode,
      primaryColor: '',
      secondaryColor: '',
      particleColor: '',
    })
  }

  const previewHeadline =
    value.bannerText.trim() ||
    effectiveTheme.defaultBannerText ||
    'Thông báo sự kiện tùy chỉnh của TQ Academy'
  const previewCta = value.bannerCtaLabel.trim() || effectiveTheme.defaultCtaLabel
  const ribbonFg = effectiveTheme.bannerText

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Live Preview Header */}
      <div className="rounded-2xl border border-[#DCE4EE] dark:border-white/10 bg-[#F8FAFC] dark:bg-[#0f172a] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E5E8EE] dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            <span className="text-xs font-semibold text-[#182033] dark:text-slate-100">
              Đang xem trước trực tiếp: {effectiveTheme.label}
            </span>
            {value.concept === 'auto' && (
              <span className="rounded-full bg-[#EAF3FB] dark:bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-[#0872b6] dark:text-sky-300">
                Chế độ Tự động theo lịch VN
              </span>
            )}
          </div>
          <span className="text-[11px] text-[#5F6B7E] dark:text-slate-400">
            Nhấn <strong>Lưu thay đổi</strong> ở cuối trang để áp dụng cho toàn bộ học viên &amp; khách
          </span>
        </div>

        <div className="p-4 space-y-3">
          {/* Simulated Top Announcement Ribbon */}
          {value.bannerEnabled && (effectiveTheme.id !== 'default' || value.bannerText.trim()) ? (
            <div
              className="rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-sm"
              style={{ background: effectiveTheme.bannerBg, color: ribbonFg }}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5 text-xs">
                <span
                  className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor:
                      ribbonFg === '#ffffff' ? 'rgba(255,255,255,0.16)' : 'rgba(17,24,39,0.12)',
                    color: ribbonFg,
                  }}
                >
                  <EventEmblemSvg kind={effectiveTheme.particleKind} color={ribbonFg} size={13} />
                  <span>{effectiveTheme.shortTag}</span>
                </span>
                <span className="truncate font-medium" style={{ color: ribbonFg }}>
                  {previewHeadline}
                </span>
              </div>
              {previewCta && (
                <span
                  className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                  style={{
                    backgroundColor: effectiveTheme.bannerCtaBg,
                    color: effectiveTheme.bannerCtaText,
                  }}
                >
                  {previewCta} →
                </span>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-white/15 px-4 py-3 text-xs text-[#5F6B7E] dark:text-slate-400">
              Thanh thông báo sự kiện đang tắt hoặc ở chế độ Mặc định không có nội dung.
            </div>
          )}

          {/* Active palette summary */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5F6B7E] dark:text-slate-400">
            <div className="flex items-center gap-2">
              <span>Bảng màu đang áp dụng:</span>
              <span
                className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE4EE] dark:border-white/10 bg-white dark:bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px]"
              >
                <span
                  className="h-3 w-3 rounded-full border border-black/10"
                  style={{ backgroundColor: effectiveTheme.effectivePrimary }}
                />
                {effectiveTheme.effectivePrimary}
              </span>
              <span
                className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE4EE] dark:border-white/10 bg-white dark:bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px]"
              >
                <span
                  className="h-3 w-3 rounded-full border border-black/10"
                  style={{ backgroundColor: effectiveTheme.effectiveSecondary }}
                />
                {effectiveTheme.effectiveSecondary}
              </span>
              {effectiveTheme.particleKind !== 'none' && value.intensity !== 'off' && (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE4EE] dark:border-white/10 bg-white dark:bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px]"
                >
                  <EventEmblemSvg
                    kind={effectiveTheme.particleKind}
                    color={effectiveTheme.effectiveParticle}
                    size={13}
                  />
                  {effectiveTheme.effectiveParticle}
                </span>
              )}
            </div>
            <span className="text-[11px]">
              Hiệu ứng:{' '}
              <strong className="text-[#182033] dark:text-slate-200">
                {INTENSITY_OPTIONS.find((o) => o.id === value.intensity)?.label}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* 1. Concept Selection Grid */}
      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-[#182033] dark:text-white">
            1. Chọn Concept sự kiện
          </h3>
          <p className="text-xs text-[#5F6B7E] dark:text-slate-400 mt-0.5">
            Áp dụng đồng bộ cho cả trang bán khóa học (www.tqacademy.click) và cổng LMS (lms.tqacademy.click).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {EVENT_CONCEPT_ORDER.map((mode) => {
            const isSelected = value.concept === mode
            if (mode === 'auto') {
              return (
                <button
                  key="auto"
                  type="button"
                  onClick={() => selectConcept('auto')}
                  className={`text-left rounded-xl border p-3.5 transition-all ${
                    isSelected
                      ? 'border-[#0872b6] bg-[#EAF3FB]/70 dark:bg-sky-500/[0.14] ring-2 ring-[#0872b6]/20'
                      : 'border-[#DCE4EE] dark:border-white/10 bg-white dark:bg-[#0b1220] hover:border-[#94A3B8] dark:hover:border-white/25'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="h-8 w-8 rounded-lg bg-[#EAF3FB] dark:bg-sky-500/20 text-[#0872b6] dark:text-sky-300 flex items-center justify-center">
                        <span className="material-symbols-outlined text-[18px]">event_repeat</span>
                      </span>
                      <div>
                        <p className="text-[13px] font-semibold text-[#182033] dark:text-white">
                          Tự động theo lịch VN
                        </p>
                        <p className="text-[11px] text-[#0872b6] dark:text-sky-300 font-medium">
                          Hôm nay: {autoResolved.label}
                        </p>
                      </div>
                    </div>
                    {isSelected && (
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#0872b6] text-[#ffffff]">
                        <span className="material-symbols-outlined text-[13px]">check</span>
                      </span>
                    )}
                  </div>
                  <p className="mt-2.5 text-[11.5px] leading-relaxed text-[#5F6B7E] dark:text-slate-400">
                    Tự bật Noel, Năm Mới, Tết Nguyên Đán, 30/4, 2/9, Tựu trường và Black Friday đúng lịch; ngày thường tự về Mặc định.
                  </p>
                </button>
              )
            }

            const meta = EVENT_CONCEPTS[mode]
            return (
              <button
                key={meta.id}
                type="button"
                onClick={() => selectConcept(meta.id)}
                className={`text-left rounded-xl border p-3.5 transition-all ${
                  isSelected
                    ? 'border-[#0872b6] bg-[#EAF3FB]/70 dark:bg-sky-500/[0.14] ring-2 ring-[#0872b6]/20'
                    : 'border-[#DCE4EE] dark:border-white/10 bg-white dark:bg-[#0b1220] hover:border-[#94A3B8] dark:hover:border-white/25'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-8 w-8 rounded-lg shrink-0 flex items-center justify-center border border-black/5"
                      style={{ backgroundColor: meta.accentSoft, color: meta.accent }}
                    >
                      {meta.particleKind === 'none' ? (
                        <span className="material-symbols-outlined text-[17px]">school</span>
                      ) : (
                        <EventEmblemSvg kind={meta.particleKind} color={meta.accent} size={17} />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-[#182033] dark:text-white truncate">
                        {meta.label}
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                        {meta.dateRangeLabel}
                      </p>
                    </div>
                  </div>
                  {isSelected && (
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0872b6] text-[#ffffff]">
                      <span className="material-symbols-outlined text-[13px]">check</span>
                    </span>
                  )}
                </div>

                <p className="mt-2 text-[11.5px] leading-relaxed text-[#5F6B7E] dark:text-slate-400 line-clamp-2">
                  {meta.description}
                </p>

                <div className="mt-2.5 flex items-center gap-1.5">
                  {meta.swatches.map((hex, i) => (
                    <span
                      key={i}
                      className="h-3.5 w-6 rounded-full border border-black/10"
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* 2. Custom Color Overrides */}
      <div className="rounded-2xl border border-[#DCE4EE] dark:border-white/10 bg-[#F8FAFC] dark:bg-white/[0.02] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#182033] dark:text-white">
              2. Tùy chỉnh màu sắc toàn trang
            </h3>
            <p className="text-xs text-[#5F6B7E] dark:text-slate-400 mt-0.5">
              Đổi trực tiếp màu chủ đạo, màu phối dải và màu hạt rơi; hệ thống tự cân chỉnh độ tương phản chữ cho dễ đọc.
            </p>
          </div>
          {effectiveTheme.hasCustomColors && (
            <button
              type="button"
              onClick={() =>
                update({ primaryColor: '', secondaryColor: '', particleColor: '' })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE4EE] dark:border-white/15 bg-white dark:bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-[#334155] dark:text-slate-200 hover:bg-[#F1F5FA] dark:hover:bg-white/10 transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">restart_alt</span>
              Khôi phục màu gốc
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <ColorPickerField
            label="Màu chủ đạo"
            hint="Thanh sự kiện, điểm nhấn trang bán & LMS"
            customHex={value.primaryColor}
            effectiveHex={effectiveTheme.effectivePrimary}
            onChange={(hex) => update({ primaryColor: hex })}
            onReset={() => update({ primaryColor: '' })}
          />
          <ColorPickerField
            label="Màu phụ phối dải"
            hint="Chuyển sắc mượt cho thanh thông báo"
            customHex={value.secondaryColor}
            effectiveHex={effectiveTheme.effectiveSecondary}
            onChange={(hex) => update({ secondaryColor: hex })}
            onReset={() => update({ secondaryColor: '' })}
          />
          <ColorPickerField
            label="Màu hiệu ứng rơi"
            hint="Tuyết, cánh hoa, sao hoặc lá rơi"
            customHex={value.particleColor}
            effectiveHex={effectiveTheme.effectiveParticle}
            onChange={(hex) => update({ particleColor: hex })}
            onReset={() => update({ particleColor: '' })}
          />
        </div>

        {/* Quick color palettes */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-[11.5px] font-medium text-[#5F6B7E] dark:text-slate-400">
            Phối nhanh:
          </span>
          {QUICK_COLOR_SWATCHES.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() =>
                update({
                  primaryColor: preset.primary,
                  secondaryColor: preset.secondary,
                  particleColor: preset.particle,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE4EE] dark:border-white/10 bg-white dark:bg-[#0b1220] hover:border-[#0872b6] px-2.5 py-1 text-[11px] font-semibold text-[#334155] dark:text-slate-200 transition-colors"
            >
              <span
                className="h-3 w-3 rounded-full"
                style={{
                  background: `linear-gradient(135deg, ${preset.primary} 50%, ${preset.secondary} 50%)`,
                }}
              />
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3. Motion Intensity & Top Ribbon */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#DCE4EE] dark:border-white/10 bg-[#F8FAFC] dark:bg-white/[0.02] p-4 sm:p-5 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-[#182033] dark:text-white">
              3. Mức độ hiệu ứng chuyển động
            </h3>
            <p className="text-xs text-[#5F6B7E] dark:text-slate-400 mt-0.5">
              Chạy bằng GPU nhẹ, tự tắt trên màn hình thi thử, phòng học và khi người dùng bật giảm chuyển động.
            </p>
          </div>

          <div className="space-y-2">
            {INTENSITY_OPTIONS.map((opt) => {
              const active = value.intensity === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => update({ intensity: opt.id })}
                  className={`w-full flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                    active
                      ? 'border-[#0872b6] bg-[#EAF3FB]/70 dark:bg-sky-500/[0.14]'
                      : 'border-[#DCE4EE] dark:border-white/10 bg-white dark:bg-[#0b1220] hover:border-[#94A3B8]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`material-symbols-outlined text-[18px] ${
                        active ? 'text-[#0872b6] dark:text-sky-300' : 'text-[#64748B]'
                      }`}
                    >
                      {opt.icon}
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-[#182033] dark:text-slate-100">
                        {opt.label}
                      </p>
                      <p className="text-[11px] text-[#5F6B7E] dark:text-slate-400">{opt.hint}</p>
                    </div>
                  </div>
                  <span
                    className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                      active
                        ? 'border-[#0872b6] bg-[#0872b6]'
                        : 'border-[#CBD5E1] dark:border-slate-600'
                    }`}
                  >
                    {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-[#DCE4EE] dark:border-white/10 bg-[#F8FAFC] dark:bg-white/[0.02] p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#182033] dark:text-white">
                4. Thanh thông báo sự kiện
              </h3>
              <p className="text-xs text-[#5F6B7E] dark:text-slate-400 mt-0.5">
                Hiển thị thanh mỏng ở đầu trang bán khóa học (học viên có thể ẩn nếu muốn).
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={value.bannerEnabled}
                onChange={(e) => update({ bannerEnabled: e.target.checked })}
              />
              <div className="w-10 h-6 bg-[#CBD5E1] dark:bg-slate-700 rounded-full peer peer-checked:bg-[#0872b6] after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:after:translate-x-4" />
            </label>
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#182033] dark:text-slate-200 mb-1">
                Nội dung thông báo (để trống sẽ dùng câu mặc định theo sự kiện)
              </label>
              <input
                type="text"
                value={value.bannerText}
                onChange={(e) => update({ bannerText: e.target.value })}
                placeholder={effectiveTheme.defaultBannerText || 'Nhập thông điệp sự kiện...'}
                className="w-full rounded-lg border border-[#DCE4EE] dark:border-white/10 bg-white dark:bg-[#0b1220] px-3 py-2 text-xs text-[#182033] dark:text-slate-100 focus:outline-none focus:border-[#0872b6]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-[#182033] dark:text-slate-200 mb-1">
                  Nhãn nút bấm
                </label>
                <input
                  type="text"
                  value={value.bannerCtaLabel}
                  onChange={(e) => update({ bannerCtaLabel: e.target.value })}
                  placeholder={effectiveTheme.defaultCtaLabel}
                  className="w-full rounded-lg border border-[#DCE4EE] dark:border-white/10 bg-white dark:bg-[#0b1220] px-3 py-2 text-xs text-[#182033] dark:text-slate-100 focus:outline-none focus:border-[#0872b6]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#182033] dark:text-slate-200 mb-1">
                  Đường dẫn nút bấm
                </label>
                <input
                  type="text"
                  value={value.bannerCtaHref}
                  onChange={(e) => update({ bannerCtaHref: e.target.value })}
                  placeholder={effectiveTheme.defaultCtaHref}
                  className="w-full rounded-lg border border-[#DCE4EE] dark:border-white/10 bg-white dark:bg-[#0b1220] px-3 py-2 text-xs text-[#182033] dark:text-slate-100 focus:outline-none focus:border-[#0872b6]"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
