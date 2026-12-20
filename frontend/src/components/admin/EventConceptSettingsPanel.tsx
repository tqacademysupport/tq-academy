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
  { label: 'Đỏ Tết Hoàng Kim', primary: '#d11524', secondary: '#f59e0b', button: '#d91826', particle: '#facc15' },
  { label: 'Noel 1 Thông Đỏ', primary: '#0f5132', secondary: '#c81e1e', button: '#c81e1e', particle: '#93c5fd' },
  { label: 'Noel 2 Tuyết Băng', primary: '#0e5cad', secondary: '#38bdf8', button: '#0284c7', particle: '#93c5fd' },
  { label: 'Xanh TQ', primary: '#0872b6', secondary: '#0f4c81', button: '#0872b6', particle: '#60a5fa' },
  { label: 'Cam Đất', primary: '#c2410c', secondary: '#146b34', button: '#c2410c', particle: '#f97316' },
  { label: 'Tím Đậm', primary: '#6d28d9', secondary: '#db2777', button: '#6d28d9', particle: '#c084fc' },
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
  const [showAdvanced, setShowAdvanced] = useState(false)

  useEffect(() => {
    if (value.intensity !== 'off') {
      lastOnIntensityRef.current = value.intensity
    }
  }, [value.intensity])

  // Broadcast live preview so Admin immediately sees colors & canvas effects across the screen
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

  const effectsOn = value.intensity !== 'off'

  const toggleEffectsMaster = () => {
    if (effectsOn) {
      update({ intensity: 'off' })
    } else {
      update({ intensity: lastOnIntensityRef.current || 'subtle' })
    }
  }

  const selectConcept = (mode: EventConceptMode) => {
    // Switching concept clears previous custom color overrides so the chosen theme shines cleanly.
    // Also auto-enables subtle effects when picking a festive concept from default while off.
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
    'Thông báo sự kiện tùy chỉnh của TQ Academy'
  const previewCta = value.bannerCtaLabel.trim() || effectiveTheme.defaultCtaLabel
  const ribbonFg = effectiveTheme.bannerText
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

      {/* Top 1-Click Master Control Bar (Admin-only ON/OFF + Intensity + Quick Save) */}
      <div className="rounded-2xl border border-[#DCE4EE] dark:border-white/10 bg-white dark:bg-[#0b1220] p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Master ON/OFF Toggle */}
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
            <span>{effectsOn ? 'Hiệu ứng sự kiện: Đang BẬT' : 'Hiệu ứng sự kiện: Đang TẮT'}</span>
          </button>

          {/* Compact 2-level intensity switch when ON */}
          {effectsOn && (
            <div
              className="inline-flex rounded-xl border border-[#DCE4EE] dark:border-white/10 bg-[#F4F7FA] dark:bg-[#111827] p-0.5"
              role="group"
              aria-label="Mức độ hiệu ứng"
            >
              {(
                [
                  { id: 'subtle', label: 'Nhẹ nhàng' },
                  { id: 'festive', label: 'Sinh động' },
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
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE4EE] dark:border-white/15 bg-white dark:bg-white/[0.04] px-3 py-2 text-xs font-semibold text-[#334155] dark:text-slate-200 hover:bg-[#F1F5FA] dark:hover:bg-white/10 active:scale-[0.98] transition-[background-color,transform] duration-150"
          >
            <span className="material-symbols-outlined text-[16px]">celebration</span>
            Thử pháo chúc mừng
          </button>
          {onQuickSave && (
            <button
              type="button"
              onClick={handleQuickSave}
              disabled={savingQuick}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold shadow-sm active:scale-[0.98] transition-[opacity,transform] duration-150 disabled:opacity-60"
              style={{
                backgroundColor: effectiveTheme.effectiveButton,
                color: effectiveTheme.effectiveButtonText,
              }}
            >
              <span className="material-symbols-outlined text-[16px]">save</span>
              {savingQuick ? 'Đang lưu...' : 'Lưu & Áp dụng ngay'}
            </button>
          )}
        </div>
      </div>

      {/* Live Interactive Stage Preview (Ribbon + Mini Seasonal Hero + Real Canvas Snow/Blossoms) */}
      <div className="rounded-2xl border border-[#DCE4EE] dark:border-white/10 bg-[#F8FAFC] dark:bg-[#0f172a] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#E5E8EE] dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            <span className="text-xs font-semibold text-[#182033] dark:text-slate-100">
              Xem trước trực tiếp: {effectiveTheme.label}
            </span>
            {value.concept === 'auto' && (
              <span className="rounded-full bg-[#EAF3FB] dark:bg-sky-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-[#0872b6] dark:text-sky-300">
                Tự động theo lịch VN
              </span>
            )}
          </div>
          <span className="text-[11px] text-[#5F6B7E] dark:text-slate-400">
            Chỉ Admin bật/tắt · Không thêm nút rác lên thanh công cụ
          </span>
        </div>

        <div className="p-4 space-y-3">
          {/* Simulated Slim Storefront Ribbon */}
          {value.bannerEnabled && (effectiveTheme.id !== 'default' || value.bannerText.trim()) && (
            <div
              className="rounded-lg px-3.5 py-2 flex items-center justify-center gap-2.5 text-[11.5px] shadow-sm"
              style={{ background: effectiveTheme.bannerBg, color: ribbonFg }}
            >
              <span
                className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor:
                    ribbonFg === '#ffffff' ? 'rgba(255,255,255,0.14)' : 'rgba(17,24,39,0.1)',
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

          {/* Mini Storefront Hero Stage with Real Live Canvas Animation */}
          <div
            className="relative overflow-hidden rounded-xl px-5 py-5 sm:px-7 sm:py-6 text-white shadow-md"
            style={{
              background:
                effectiveTheme.heroBg ||
                'radial-gradient(ellipse at 83% 40%, #098de5 0%, transparent 44%), linear-gradient(115deg, #061c55, #064a9f 70%, #042c77)',
            }}
          >
            <HeroSeasonalDecor conceptId={effectiveTheme.id} compact />
            {showPreviewCanvas && (
              <EventCanvasEffects
                kind={effectiveTheme.particleKind}
                direction={effectiveTheme.particleDirection}
                colors={effectiveTheme.particleColors}
                intensity={value.intensity}
                contained
              />
            )}
            <div className="relative z-20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5 max-w-md">
                <p
                  className="text-[10px] font-semibold uppercase tracking-[0.14em]"
                  style={{ color: 'rgba(255, 255, 255, 0.84)' }}
                >
                  TUYỂN SINH KHÓA MỚI · 2026
                </p>
                <p
                  className="text-lg sm:text-xl font-bold leading-snug"
                  style={{ color: '#ffffff' }}
                >
                  Học Facebook Ads, TikTok Ads{' '}
                  <span style={{ color: effectiveTheme.heroEmColor }}>
                    và vận hành livestream
                  </span>
                </p>
                <div className="pt-2 flex items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1 rounded-lg px-3.5 py-1.5 text-xs font-semibold shadow-sm"
                    style={{
                      backgroundColor: effectiveTheme.effectiveButton,
                      color: effectiveTheme.effectiveButtonText,
                    }}
                  >
                    Khám phá Khóa học →
                  </span>
                  <span className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-[11px] font-medium text-white/90">
                    {effectsOn
                      ? effectiveTheme.id === 'default'
                        ? 'Nền chuẩn không hạt'
                        : value.intensity === 'festive'
                        ? 'Hiệu ứng sinh động'
                        : 'Hiệu ứng nhẹ nhàng'
                      : 'Hiệu ứng đang tắt'}
                  </span>
                </div>
              </div>

              <div
                className="hidden sm:flex flex-col justify-between w-44 h-28 rounded-xl border p-3 shadow-lg shrink-0"
                style={{
                  background: effectiveTheme.heroScreenBg,
                  borderColor: effectiveTheme.heroScreenBorder,
                }}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: effectiveTheme.heroEmColor }}
                  />
                  <span className="h-1.5 w-1.5 rounded-full bg-white/50" />
                  <span className="h-1.5 w-1.5 rounded-full bg-white/30" />
                </div>
                <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full shadow-md text-xs"
                  style={{
                    backgroundColor: effectiveTheme.effectiveButton,
                    color: effectiveTheme.effectiveButtonText,
                  }}
                >
                  ▶
                </div>
                <div className="space-y-1">
                  <div className="h-1 w-full rounded bg-white/30" />
                  <div className="h-1 w-2/3 rounded bg-white/20" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 1. One-Tap Concept Selection Grid */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#182033] dark:text-white">
              1. Chọn nhanh Concept sự kiện (1 chạm)
            </h3>
            <p className="text-xs text-[#5F6B7E] dark:text-slate-400 mt-0.5">
              Bấm chọn để xem ngay bản dựng trực tiếp phía trên; nổi bật nhất là Noel 1, Noel 2 (tuyết rơi) và Tết đỏ son.
            </p>
          </div>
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
                      ? 'border-[#0872b6] bg-[#EAF3FB]/60 dark:bg-sky-500/[0.14] ring-2 ring-[#0872b6]/20'
                      : 'border-[#DCE4EE] dark:border-white/10 bg-white dark:bg-[#0b1220] hover:border-[#94A3B8] dark:hover:border-white/25'
                  }`}
                >
                  <div
                    className="h-2 w-full"
                    style={{ background: autoResolved.bannerBg }}
                  />
                  <div className="p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="h-8 w-8 rounded-lg bg-[#EAF3FB] dark:bg-sky-500/20 text-[#0872b6] dark:text-sky-300 flex items-center justify-center shrink-0">
                          <span className="material-symbols-outlined text-[18px]">event_repeat</span>
                        </span>
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-[#182033] dark:text-white">
                            Tự động theo lịch VN
                          </p>
                          <p className="text-[11px] text-[#0872b6] dark:text-sky-300 font-medium truncate">
                            Hôm nay: {autoResolved.shortTag}
                          </p>
                        </div>
                      </div>
                      {isSelected && (
                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0872b6] text-white">
                          <span className="material-symbols-outlined text-[13px]">check</span>
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-[11.5px] leading-relaxed text-[#5F6B7E] dark:text-slate-400 line-clamp-2">
                      Tự bật Noel, Năm Mới, Tết, 30/4, 2/9, Tựu trường, Black Friday đúng lịch; ngày thường tự về Mặc định.
                    </p>
                  </div>
                </button>
              )
            }

            const meta = EVENT_CONCEPTS[mode]
            const isFeatured =
              meta.id === 'christmas' || meta.id === 'christmas_frost' || meta.id === 'tet'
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
                {/* Theme visual color strip */}
                <div
                  className="h-2 w-full"
                  style={{
                    background:
                      meta.id === 'default'
                        ? 'linear-gradient(90deg, #0872b6, #225e4d)'
                        : meta.bannerBg,
                  }}
                />
                <div className="p-3.5">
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
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                            {meta.dateRangeLabel}
                          </span>
                          {isFeatured && (
                            <span
                              className="rounded px-1.5 py-0 text-[9.5px] font-bold"
                              style={{ backgroundColor: meta.accentSoft, color: meta.accent }}
                            >
                              Nổi bật
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    {isSelected && (
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0872b6] text-white">
                        <span className="material-symbols-outlined text-[13px]">check</span>
                      </span>
                    )}
                  </div>

                  <p className="mt-2 text-[11.5px] leading-relaxed text-[#5F6B7E] dark:text-slate-400 line-clamp-2">
                    {meta.description}
                  </p>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* 2. Quick Color Customization */}
      <div className="rounded-2xl border border-[#DCE4EE] dark:border-white/10 bg-[#F8FAFC] dark:bg-white/[0.02] p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#182033] dark:text-white">
              2. Chỉnh màu sắc theo ý muốn
            </h3>
            <p className="text-xs text-[#5F6B7E] dark:text-slate-400 mt-0.5">
              Chọn bộ màu phối sẵn bằng 1 chạm hoặc tự chọn mã màu chi tiết.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#182033] dark:text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={value.applyGlobalColors}
                onChange={(e) => update({ applyGlobalColors: e.target.checked })}
                className="sr-only peer"
              />
              <span className="relative inline-block w-9 h-5 bg-[#CBD5E1] dark:bg-slate-700 rounded-full peer-checked:bg-[#0872b6] after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-transform peer-checked:after:translate-x-4" />
              <span>Đồng bộ màu nút toàn web</span>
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
                Khôi phục màu gốc
              </button>
            )}
          </div>
        </div>

        {/* 1-Click Color Presets */}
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
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE4EE] dark:border-white/10 bg-white dark:bg-[#0b1220] hover:border-[#0872b6] px-3 py-1.5 text-xs font-semibold text-[#334155] dark:text-slate-200 active:scale-[0.98] transition-[border-color,transform] duration-150"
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
            hint="Hero & điểm nhấn"
            customHex={value.primaryColor}
            effectiveHex={effectiveTheme.effectivePrimary}
            onChange={(hex) => update({ primaryColor: hex })}
            onReset={() => update({ primaryColor: '' })}
          />
          <ColorPickerField
            label="Màu phụ phối dải"
            hint="Ánh chuyển sắc nền"
            customHex={value.secondaryColor}
            effectiveHex={effectiveTheme.effectiveSecondary}
            onChange={(hex) => update({ secondaryColor: hex })}
            onReset={() => update({ secondaryColor: '' })}
          />
          <ColorPickerField
            label="Màu nút bấm (CTA)"
            hint="Nút chính toàn trang"
            customHex={value.buttonColor}
            effectiveHex={effectiveTheme.effectiveButton}
            onChange={(hex) => update({ buttonColor: hex })}
            onReset={() => update({ buttonColor: '' })}
          />
          <ColorPickerField
            label="Màu hạt hiệu ứng"
            hint="Tuyết, hoa, sao, lá"
            customHex={value.particleColor}
            effectiveHex={effectiveTheme.effectiveParticle}
            onChange={(hex) => update({ particleColor: hex })}
            onReset={() => update({ particleColor: '' })}
          />
        </div>
      </div>

      {/* 3. Optional Storefront Announcement Banner (clean collapsible details so interface stays tidy) */}
      <div className="rounded-2xl border border-[#DCE4EE] dark:border-white/10 bg-[#F8FAFC] dark:bg-white/[0.02] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#182033] dark:text-white">
              3. Thanh thông báo đầu trang bán khóa học (tùy chọn)
            </h3>
            <p className="text-xs text-[#5F6B7E] dark:text-slate-400 mt-0.5">
              Chỉ hiển thị một dòng siêu mỏng trên trang bán khóa học, không bao giờ hiện trên thanh công cụ LMS.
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
              onClick={() => setShowAdvanced((v) => !v)}
              className="text-xs font-semibold text-[#0872b6] dark:text-sky-400 hover:underline"
            >
              {showAdvanced ? 'Thu gọn chữ & link' : 'Sửa nội dung chữ'}
            </button>
          </div>
        </div>

        {showAdvanced && value.bannerEnabled && (
          <div className="space-y-2.5 pt-2 border-t border-[#E5E8EE] dark:border-white/10">
            <div>
              <label className="block text-xs font-semibold text-[#182033] dark:text-slate-200 mb-1">
                Nội dung thông báo (để trống sẽ tự dùng câu chuẩn theo sự kiện)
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
