'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { EventEmblemSvg } from '@/components/layout/EventConceptLayer'
import EventCanvasEffects from '@/components/layout/EventCanvasEffects'
import HeroSeasonalDecor from '@/components/layout/HeroSeasonalDecor'
import CelebrationBurst from '@/components/ui/CelebrationBurst'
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

const QUICK_COLOR_SWATCHES: Array<{
  label: string
  primary: string
  secondary: string
  button: string
  particle: string
}> = [
  { label: 'Đỏ Tết', primary: '#b81422', secondary: '#e5a93c', button: '#c81625', particle: '#f5c242' },
  { label: 'Noel 1 · Thông Đỏ', primary: '#0f4730', secondary: '#b91c1c', button: '#b91c1c', particle: '#ffffff' },
  { label: 'Noel 2 · Tuyết Băng', primary: '#0f4c8a', secondary: '#60a5fa', button: '#0369a1', particle: '#ffffff' },
  { label: 'Xanh TQ', primary: '#0872b6', secondary: '#0f4c81', button: '#0872b6', particle: '#93c5fd' },
  { label: 'Cam Đất', primary: '#b84214', secondary: '#146b34', button: '#b84214', particle: '#d96426' },
  { label: 'Xanh Học thuật', primary: '#138548', secondary: '#0b213f', button: '#138548', particle: '#D7EDDF' },
]

interface Props {
  value: EventConceptSettings
  onChange: (next: EventConceptSettings) => void
  onQuickSave?: () => Promise<void> | void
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
  const [draftHex, setDraftHex] = useState(customHex || effectiveHex)

  useEffect(() => {
    setDraftHex(customHex || effectiveHex)
  }, [customHex, effectiveHex])

  return (
    <div className="rounded-xl border border-[#DCE4EE] dark:border-white/10 bg-white dark:bg-[#0b1220] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#182033] dark:text-slate-100 truncate">{label}</p>
          <p className="text-[11px] text-[#5F6B7E] dark:text-slate-400 truncate">{hint}</p>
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
            Mặc định
          </span>
        )}
      </div>
      <div className="flex items-center gap-2">
        <label className="relative h-8 w-10 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-[#CBD5E1] dark:border-white/15 shadow-sm">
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

export default function EventConceptSettingsPanel({ value, onChange, onQuickSave }: Props) {
  const autoResolved = useMemo(() => EVENT_CONCEPTS[resolveVietnamAutoConcept()], [])
  const resolvedBase = useMemo(
    () => resolveActiveEventConcept(value.concept),
    [value.concept]
  )
  const effectiveTheme = useMemo(
    () => applyCustomEventColors(resolvedBase, value),
    [resolvedBase, value]
  )

  const lastOnIntensityRef = useRef<Exclude<EventEffectsIntensity, 'off'>>(
    value.intensity === 'off' ? 'subtle' : value.intensity
  )
  const [burstKey, setBurstKey] = useState(0)
  const [savingQuick, setSavingQuick] = useState(false)
  const [showBannerEditor, setShowBannerEditor] = useState(false)

  useEffect(() => {
    if (value.intensity !== 'off') {
      lastOnIntensityRef.current = value.intensity
    }
  }, [value.intensity])

  // Broadcast live preview so Admin sees exact look immediately
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(EVENT_CONCEPT_PREVIEW_EVENT, { detail: value }))
  }, [value])

  // Clear preview when leaving tab without saving
  useEffect(() => {
    return () => {
      window.dispatchEvent(new CustomEvent(EVENT_CONCEPT_PREVIEW_EVENT, { detail: null }))
    }
  }, [])

  const update = (patch: Partial<EventConceptSettings>) => {
    onChange({ ...value, ...patch })
  }

  const effectsOn = value.intensity !== 'off'

  const toggleEffectsMaster = () => {
    if (effectsOn) {
      update({ intensity: 'off' })
    } else {
      update({ intensity: lastOnIntensityRef.current || 'subtle' })
    }
  }

  const selectConcept = (mode: EventConceptMode) => {
    const nextIntensity =
      mode !== 'default' && value.concept === 'default' && value.intensity === 'off'
        ? 'subtle'
        : value.intensity
    update({
      concept: mode,
      intensity: nextIntensity,
      primaryColor: '',
      secondaryColor: '',
      buttonColor: '',
      particleColor: '',
    })
  }

  const handleQuickSave = async () => {
    if (!onQuickSave || savingQuick) return
    setSavingQuick(true)
    try {
      await onQuickSave()
    } finally {
      setSavingQuick(false)
    }
  }

  const previewHeadline =
    value.bannerText.trim() ||
    effectiveTheme.defaultBannerText ||
    'Thông báo sự kiện TQ Academy'
  const previewCta = value.bannerCtaLabel.trim() || effectiveTheme.defaultCtaLabel
  const ribbonFg = effectiveTheme.bannerText
  const hasPhotoStage = Boolean(!effectiveTheme.hasCustomColors && effectiveTheme.heroImage)
  const showPreviewCanvas =
    effectiveTheme.id !== 'default' &&
    effectsOn &&
    effectiveTheme.particleKind !== 'none'

  return (
    <div className="space-y-5 max-w-5xl">
      <CelebrationBurst
        triggerKey={burstKey}
        colors={[
          effectiveTheme.effectivePrimary,
          effectiveTheme.effectiveButton,
          effectiveTheme.heroEmColor,
          ...effectiveTheme.particleColors,
        ]}
      />

      {/* Top 1-Click Master Bar */}
      <div className="rounded-2xl border border-[#DCE4EE] dark:border-white/10 bg-white dark:bg-[#0b1220] p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={effectsOn}
            onClick={toggleEffectsMaster}
            className={`inline-flex items-center gap-2.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              effectsOn
                ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/80 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                : 'border-[#DCE4EE] dark:border-white/10 bg-[#F8FAFC] dark:bg-white/[0.03] text-[#475569] dark:text-slate-300'
            }`}
          >
            <span
              className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
                effectsOn ? 'bg-emerald-500' : 'bg-[#CBD5E1] dark:bg-slate-600'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white shadow transform transition-transform mt-0.5 ${
                  effectsOn ? 'translate-x-[18px]' : 'translate-x-[2px]'
                }`}
              />
            </span>
            <span>{effectsOn ? 'Hiệu ứng theo mùa: Đang bật' : 'Hiệu ứng theo mùa: Đang tắt'}</span>
          </button>

          {effectsOn && (
            <div
              className="inline-flex rounded-xl border border-[#DCE4EE] dark:border-white/10 bg-[#F4F7FA] dark:bg-[#111827] p-0.5"
              role="group"
              aria-label="Mức độ hiệu ứng"
            >
              {(
                [
                  { id: 'subtle', label: 'Nhẹ nhàng' },
                  { id: 'festive', label: 'Rõ hơn' },
                ] as const
              ).map((opt) => {
                const active = value.intensity === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => update({ intensity: opt.id })}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-white dark:bg-[#1e293b] text-[#182033] dark:text-white shadow-sm'
                        : 'text-[#64748B] dark:text-slate-400 hover:text-[#182033] dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBurstKey((k) => k + 1)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE4EE] dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2 text-xs font-medium text-[#475569] dark:text-slate-300 hover:bg-[#F1F5FA] dark:hover:bg-white/10 active:scale-[0.98] transition-[background-color,transform] duration-150"
          >
            <span className="material-symbols-outlined text-[16px]">celebration</span>
            Thử pháo chúc mừng
          </button>
          {onQuickSave && (
            <button
              type="button"
              onClick={handleQuickSave}
              disabled={savingQuick}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold shadow-sm active:scale-[0.98] transition-[opacity,transform] duration-150 disabled:opacity-60"
              style={{
                backgroundColor: effectiveTheme.effectiveButton,
                color: effectiveTheme.effectiveButtonText,
              }}
            >
              <span className="material-symbols-outlined text-[16px]">save</span>
              {savingQuick ? 'Đang lưu...' : 'Lưu áp dụng'}
            </button>
          )}
        </div>
      </div>

      {/* Live Preview Stage */}
      <div className="rounded-2xl border border-[#DCE4EE] dark:border-white/10 bg-[#F8FAFC] dark:bg-[#0f172a] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#E5E8EE] dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            <span className="text-xs font-semibold text-[#182033] dark:text-slate-100">
              Xem trước: {effectiveTheme.label}
            </span>
            {value.concept === 'auto' && (
              <span className="rounded-full bg-[#EAF3FB] dark:bg-sky-500/15 px-2 py-0.5 text-[10.5px] font-medium text-[#0872b6] dark:text-sky-300">
                Theo lịch Việt Nam
              </span>
            )}
          </div>
          <span className="text-[11px] text-[#64748B] dark:text-slate-400">
            Logo TQ Academy luôn giữ nguyên màu thương hiệu gốc
          </span>
        </div>

        <div className="p-4 space-y-3">
          {value.bannerEnabled && (effectiveTheme.id !== 'default' || value.bannerText.trim()) && (
            <div
              className="rounded-lg px-3.5 py-2 flex items-center justify-center gap-2.5 text-[11.5px]"
              style={{ background: effectiveTheme.bannerBg, color: ribbonFg }}
            >
              <span
                className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor:
                    ribbonFg === '#ffffff' ? 'rgba(255,255,255,0.14)' : 'rgba(17,24,39,0.08)',
                  borderColor:
                    ribbonFg === '#ffffff' ? 'rgba(255,255,255,0.22)' : 'rgba(17,24,39,0.14)',
                  color: ribbonFg,
                }}
              >
                <EventEmblemSvg kind={effectiveTheme.particleKind} color={ribbonFg} size={11} />
                <span>{effectiveTheme.shortTag}</span>
              </span>
              <span className="truncate font-medium" style={{ color: ribbonFg }}>
                {previewHeadline}
              </span>
              {previewCta && (
                <span
                  className="hidden sm:inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold"
                  style={{
                    backgroundColor: effectiveTheme.bannerCtaBg,
                    color: effectiveTheme.bannerCtaText,
                  }}
                >
                  {previewCta} →
                </span>
              )}
            </div>
          )}

          {/* Mini Storefront Hero Preview */}
          <div
            className="relative overflow-hidden rounded-xl px-6 py-7 sm:px-8 sm:py-8 shadow-sm min-h-[188px] flex items-center border"
            style={{
              background:
                effectiveTheme.id === 'default' && !effectiveTheme.hasCustomColors
                  ? 'radial-gradient(ellipse 56% 80% at 88% 22%, rgba(56, 152, 236, 0.28) 0%, transparent 56%), linear-gradient(118deg, #06183a 0%, #0a2d66 54%, #0c448e 100%)'
                  : effectiveTheme.heroBg,
              borderColor: 'rgba(255, 255, 255, 0.14)',
              color: '#ffffff',
            }}
          >
            <HeroSeasonalDecor
              conceptId={effectiveTheme.id}
              hasCustomColors={effectiveTheme.hasCustomColors}
            />
            {showPreviewCanvas && (
              <EventCanvasEffects
                kind={effectiveTheme.particleKind}
                direction={effectiveTheme.particleDirection}
                colors={effectiveTheme.particleColors}
                intensity={value.intensity}
                contained
              />
            )}
            <div className="relative z-20 flex w-full flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-2 max-w-md">
                <p
                  className="inline-flex rounded-full px-3 py-1 text-[10.5px] font-semibold"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.14)',
                    color: '#e2eeff',
                  }}
                >
                  Tuyển sinh Khóa mới · 2026
                </p>
                <p
                  className="text-lg sm:text-[21px] font-extrabold leading-snug tracking-tight"
                  style={{ color: '#ffffff', textShadow: '0 2px 14px rgba(0,0,0,0.28)' }}
                >
                  Học Facebook Ads, TikTok Ads{' '}
                  <span
                    style={{
                      color:
                        effectiveTheme.id === 'default' && !effectiveTheme.hasCustomColors
                          ? '#ffd070'
                          : effectiveTheme.heroEmColor,
                    }}
                  >
                    và vận hành livestream
                  </span>
                </p>
                <div className="pt-1.5">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold shadow-sm"
                    style={{
                      backgroundColor: effectiveTheme.effectiveButton,
                      color: effectiveTheme.effectiveButtonText,
                    }}
                  >
                    Khám phá Khóa học →
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 1. Theme Cards */}
      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-[#182033] dark:text-white">
            1. Chọn chủ đề sự kiện
          </h3>
          <p className="text-xs text-[#5F6B7E] dark:text-slate-400 mt-0.5">
            Chọn trực tiếp chủ đề để xem trước ở khung phía trên, sau đó nhấn Lưu áp dụng.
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
                  className={`text-left rounded-xl border overflow-hidden transition-[border-color,box-shadow,transform] duration-150 active:scale-[0.99] ${
                    isSelected
                      ? 'border-[#0872b6] bg-[#EAF3FB]/55 dark:bg-sky-500/[0.14] ring-2 ring-[#0872b6]/20'
                      : 'border-[#DCE4EE] dark:border-white/10 bg-white dark:bg-[#0b1220] hover:border-[#94A3B8] dark:hover:border-white/25'
                  }`}
                >
                  <div className="h-14 w-full relative overflow-hidden" style={{ background: autoResolved.bannerBg }}>
                    {autoResolved.heroImage && (
                      <img
                        src={autoResolved.heroImage}
                        alt=""
                        className="h-full w-full object-cover object-right opacity-85"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-r from-black/55 via-black/25 to-transparent" />
                    <span className="absolute left-3 bottom-2 text-[11px] font-semibold text-white">
                      Hôm nay: {autoResolved.shortTag}
                    </span>
                  </div>
                  <div className="p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[13px] font-semibold text-[#182033] dark:text-white">
                        Tự động theo lịch Việt Nam
                      </p>
                      {isSelected && (
                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0872b6] text-white">
                          <span className="material-symbols-outlined text-[13px]">check</span>
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#5F6B7E] dark:text-slate-400 line-clamp-2">
                      Tự đổi theo mùa Noel, Năm Mới, Tết, 30/4, 2/9, Tựu trường và Black Friday.
                    </p>
                  </div>
                </button>
              )
            }

            const meta = EVENT_CONCEPTS[mode]
            return (
              <button
                key={meta.id}
                type="button"
                onClick={() => selectConcept(meta.id)}
                className={`text-left rounded-xl border overflow-hidden transition-[border-color,box-shadow,transform] duration-150 active:scale-[0.99] ${
                  isSelected
                    ? 'border-[#0872b6] bg-[#EAF3FB]/50 dark:bg-sky-500/[0.14] ring-2 ring-[#0872b6]/20'
                    : 'border-[#DCE4EE] dark:border-white/10 bg-white dark:bg-[#0b1220] hover:border-[#94A3B8] dark:hover:border-white/25'
                }`}
              >
                <div
                  className="h-14 w-full relative overflow-hidden"
                  style={{
                    background:
                      meta.id === 'default'
                        ? 'linear-gradient(115deg, #061c55, #0872b6)'
                        : meta.heroBg || meta.bannerBg,
                  }}
                >
                  {meta.heroImage && (
                    <img
                      src={meta.heroImage}
                      alt=""
                      className="h-full w-full object-cover object-right"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-r from-black/45 via-black/15 to-transparent" />
                  <span className="absolute left-3 bottom-2 text-[10.5px] font-medium text-white/90">
                    {meta.dateRangeLabel}
                  </span>
                </div>
                <div className="p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13px] font-semibold text-[#182033] dark:text-white truncate">
                      {meta.label}
                    </p>
                    {isSelected && (
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0872b6] text-white">
                        <span className="material-symbols-outlined text-[13px]">check</span>
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#5F6B7E] dark:text-slate-400 line-clamp-2">
                    {meta.description}
                  </p>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* 2. Optional Color Tuning */}
      <div className="rounded-2xl border border-[#DCE4EE] dark:border-white/10 bg-[#F8FAFC] dark:bg-white/[0.02] p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#182033] dark:text-white">
              2. Chỉnh màu sắc tùy chọn
            </h3>
            <p className="text-xs text-[#5F6B7E] dark:text-slate-400 mt-0.5">
              Giữ mặc định để dùng ảnh nền studio theo từng dịp, hoặc chọn màu riêng khi cần.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#182033] dark:text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={value.applyGlobalColors}
                onChange={(e) => update({ applyGlobalColors: e.target.checked })}
                className="sr-only peer"
              />
              <span className="relative inline-block w-9 h-5 bg-[#CBD5E1] dark:bg-slate-700 rounded-full peer-checked:bg-[#0872b6] after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-transform peer-checked:after:translate-x-4" />
              <span>Đồng bộ màu nút toàn trang</span>
            </label>
            {effectiveTheme.hasCustomColors && (
              <button
                type="button"
                onClick={() =>
                  update({
                    primaryColor: '',
                    secondaryColor: '',
                    buttonColor: '',
                    particleColor: '',
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[#DCE4EE] dark:border-white/15 bg-white dark:bg-white/[0.05] px-2.5 py-1 text-xs font-semibold text-[#334155] dark:text-slate-200 hover:bg-[#F1F5FA] dark:hover:bg-white/10 transition-colors"
              >
                <span className="material-symbols-outlined text-[15px]">restart_alt</span>
                Về màu gốc
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {QUICK_COLOR_SWATCHES.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() =>
                update({
                  primaryColor: preset.primary,
                  secondaryColor: preset.secondary,
                  buttonColor: preset.button,
                  particleColor: preset.particle,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE4EE] dark:border-white/10 bg-white dark:bg-[#0b1220] hover:border-[#0872b6] px-3 py-1.5 text-xs font-medium text-[#334155] dark:text-slate-200 active:scale-[0.98] transition-[border-color,transform] duration-150"
            >
              <span
                className="h-3.5 w-3.5 rounded-full border border-black/10"
                style={{
                  background: `linear-gradient(135deg, ${preset.primary} 50%, ${preset.secondary} 50%)`,
                }}
              />
              {preset.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <ColorPickerField
            label="Màu chủ đạo"
            hint="Nền Hero & điểm nhấn"
            customHex={value.primaryColor}
            effectiveHex={effectiveTheme.effectivePrimary}
            onChange={(hex) => update({ primaryColor: hex })}
            onReset={() => update({ primaryColor: '' })}
          />
          <ColorPickerField
            label="Màu phụ"
            hint="Chuyển sắc dải nền"
            customHex={value.secondaryColor}
            effectiveHex={effectiveTheme.effectiveSecondary}
            onChange={(hex) => update({ secondaryColor: hex })}
            onReset={() => update({ secondaryColor: '' })}
          />
          <ColorPickerField
            label="Màu nút bấm"
            hint="Nút chính trên trang"
            customHex={value.buttonColor}
            effectiveHex={effectiveTheme.effectiveButton}
            onChange={(hex) => update({ buttonColor: hex })}
            onReset={() => update({ buttonColor: '' })}
          />
          <ColorPickerField
            label="Màu hiệu ứng rơi"
            hint="Tuyết, cánh hoa, ánh sáng"
            customHex={value.particleColor}
            effectiveHex={effectiveTheme.effectiveParticle}
            onChange={(hex) => update({ particleColor: hex })}
            onReset={() => update({ particleColor: '' })}
          />
        </div>
      </div>

      {/* 3. Optional Storefront Announcement Bar */}
      <div className="rounded-2xl border border-[#DCE4EE] dark:border-white/10 bg-[#F8FAFC] dark:bg-white/[0.02] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#182033] dark:text-white">
              3. Thanh thông báo đầu trang chủ
            </h3>
            <p className="text-xs text-[#5F6B7E] dark:text-slate-400 mt-0.5">
              Hiển thị gọn một dòng ở phía trên trang giới thiệu khóa học.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={value.bannerEnabled}
                onChange={(e) => update({ bannerEnabled: e.target.checked })}
              />
              <div className="w-10 h-6 bg-[#CBD5E1] dark:bg-slate-700 rounded-full peer peer-checked:bg-[#0872b6] after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:after:translate-x-4" />
            </label>
            <button
              type="button"
              onClick={() => setShowBannerEditor((v) => !v)}
              className="text-xs font-semibold text-[#0872b6] dark:text-sky-400 hover:underline"
            >
              {showBannerEditor ? 'Thu gọn' : 'Chỉnh câu chữ'}
            </button>
          </div>
        </div>

        {showBannerEditor && value.bannerEnabled && (
          <div className="space-y-2.5 pt-2 border-t border-[#E5E8EE] dark:border-white/10">
            <div>
              <label className="block text-xs font-semibold text-[#182033] dark:text-slate-200 mb-1">
                Nội dung thông báo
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
        )}
      </div>
    </div>
  )
}
