export type EventConceptMode =
  | 'auto'
  | 'default'
  | 'christmas'
  | 'tet'
  | 'new_year'
  | 'reunification'
  | 'national_day'
  | 'black_friday'
  | 'autumn'

export type ResolvedEventConceptId = Exclude<EventConceptMode, 'auto'>

export type EventEffectsIntensity = 'off' | 'subtle' | 'festive'

export type EventParticleKind =
  | 'none'
  | 'snow'
  | 'blossom'
  | 'sparkle'
  | 'star'
  | 'diamond'
  | 'leaf'

export interface EventConceptSettings {
  concept: EventConceptMode
  intensity: EventEffectsIntensity
  bannerEnabled: boolean
  bannerText: string
  bannerCtaLabel: string
  bannerCtaHref: string
  primaryColor: string
  secondaryColor: string
  particleColor: string
}

export interface EventConceptMeta {
  id: ResolvedEventConceptId
  label: string
  shortTag: string
  dateRangeLabel: string
  description: string
  swatches: [string, string, string]
  accent: string
  accentStrong: string
  accentSoft: string
  border: string
  bannerBg: string
  bannerText: string
  bannerCtaBg: string
  bannerCtaText: string
  heroBg: string
  heroEmColor: string
  heroTint: string
  particleKind: EventParticleKind
  particleDirection: 'fall' | 'rise'
  particleColors: [string, string, string]
  defaultBannerText: string
  defaultCtaLabel: string
  defaultCtaHref: string
}

export const EVENT_CONCEPT_PREVIEW_EVENT = 'tq_event_concept_preview'
export const EVENT_CONCEPT_UPDATED_EVENT = 'tq_event_concept_updated'
export const EVENT_EFFECTS_MUTED_KEY = 'tq_event_effects_muted'

export const EVENT_CONCEPTS: Record<ResolvedEventConceptId, EventConceptMeta> = {
  default: {
    id: 'default',
    label: 'Mặc định TQ Academy',
    shortTag: 'Chuẩn học viện',
    dateRangeLabel: 'Quanh năm',
    description: 'Giữ nguyên bảng màu xanh học viện tiêu chuẩn, không bật thanh sự kiện hay hạt rơi.',
    swatches: ['#0872b6', '#225e4d', '#f7f9fc'],
    accent: '#0872b6',
    accentStrong: '#065e98',
    accentSoft: '#eaf3fb',
    border: '#dbe6eb',
    bannerBg: '#0b213f',
    bannerText: '#ffffff',
    bannerCtaBg: '#ffffff',
    bannerCtaText: '#0b213f',
    heroBg: '',
    heroEmColor: '#ffce61',
    heroTint: 'transparent',
    particleKind: 'none',
    particleDirection: 'fall',
    particleColors: ['#0872b6', '#225e4d', '#94a3b8'],
    defaultBannerText: '',
    defaultCtaLabel: 'Khám phá khóa học',
    defaultCtaHref: '/academy',
  },
  christmas: {
    id: 'christmas',
    label: 'Giáng sinh · Noel',
    shortTag: 'Noel An Lành',
    dateRangeLabel: '15/12 – 28/12',
    description: 'Sắc xanh thông trầm phối đỏ ấm cùng bông tuyết rơi nhẹ và viền nhấn mùa lễ hội.',
    swatches: ['#165b33', '#b91c1c', '#ecfdf5'],
    accent: '#165b33',
    accentStrong: '#114728',
    accentSoft: '#eaf6ef',
    border: '#c7e3d1',
    bannerBg: 'linear-gradient(90deg, #134e30 0%, #1d5c3b 52%, #991b1b 100%)',
    bannerText: '#ffffff',
    bannerCtaBg: '#fef3c7',
    bannerCtaText: '#7c2d12',
    heroBg:
      'radial-gradient(ellipse at 82% 38%, rgba(239, 68, 68, 0.32) 0%, transparent 48%), linear-gradient(115deg, #0b2e1d 0%, #14532d 58%, #7f1d1d 100%)',
    heroEmColor: '#fde68a',
    heroTint: 'rgba(22, 91, 51, 0.08)',
    particleKind: 'snow',
    particleDirection: 'fall',
    particleColors: ['#93c5fd', '#cbd5e1', '#e0f2fe'],
    defaultBannerText: 'Giáng sinh An Lành cùng TQ Academy — Ưu đãi học phí đặc biệt mùa lễ hội tháng 12.',
    defaultCtaLabel: 'Xem khóa học ưu đãi',
    defaultCtaHref: '/academy',
  },
  tet: {
    id: 'tet',
    label: 'Tết Nguyên Đán',
    shortTag: 'Khai Xuân Bứt Phá',
    dateRangeLabel: '15/01 – 22/02',
    description: 'Đỏ son hoàng kim kết hợp cánh hoa mai và hoa đào bay nhẹ nhàng trên toàn trang.',
    swatches: ['#b91c1c', '#d97706', '#fffbeb'],
    accent: '#b91c1c',
    accentStrong: '#991b1b',
    accentSoft: '#fef2f2',
    border: '#fecaca',
    bannerBg: 'linear-gradient(90deg, #991b1b 0%, #b91c1c 55%, #b45309 100%)',
    bannerText: '#fffbeb',
    bannerCtaBg: '#fde68a',
    bannerCtaText: '#78350f',
    heroBg:
      'radial-gradient(ellipse at 82% 38%, rgba(245, 158, 11, 0.34) 0%, transparent 48%), linear-gradient(115deg, #690c18 0%, #991b1b 58%, #92400e 100%)',
    heroEmColor: '#fde047',
    heroTint: 'rgba(217, 119, 6, 0.09)',
    particleKind: 'blossom',
    particleDirection: 'fall',
    particleColors: ['#f59e0b', '#fb7185', '#fbbf24'],
    defaultBannerText: 'Chúc Mừng Năm Mới — Khai xuân tri thức, đăng ký lộ trình thực chiến cùng TQ Academy.',
    defaultCtaLabel: 'Nhận lì xì học phí',
    defaultCtaHref: '/academy',
  },
  new_year: {
    id: 'new_year',
    label: 'Chào Năm Mới',
    shortTag: 'New Year',
    dateRangeLabel: '29/12 – 05/01',
    description: 'Xanh đêm thanh lịch kết hợp ánh sao vàng champagne bay lên nhẹ nhàng chào năm mới.',
    swatches: ['#1e3a8a', '#ca8a04', '#eff6ff'],
    accent: '#1e3a8a',
    accentStrong: '#172554',
    accentSoft: '#eff6ff',
    border: '#bfdbfe',
    bannerBg: 'linear-gradient(90deg, #0f172a 0%, #1e3a8a 60%, #1d4ed8 100%)',
    bannerText: '#f8fafc',
    bannerCtaBg: '#fde047',
    bannerCtaText: '#1e293b',
    heroBg:
      'radial-gradient(ellipse at 82% 38%, rgba(234, 179, 8, 0.28) 0%, transparent 48%), linear-gradient(115deg, #0b1332 0%, #1e3a8a 60%, #172554 100%)',
    heroEmColor: '#fde047',
    heroTint: 'rgba(30, 58, 138, 0.08)',
    particleKind: 'sparkle',
    particleDirection: 'rise',
    particleColors: ['#eab308', '#38bdf8', '#fbbf24'],
    defaultBannerText: 'Chào Năm Mới — Lập mục tiêu kỹ năng mới và nhận lịch khai giảng đầu năm tại TQ Academy.',
    defaultCtaLabel: 'Xem lịch khai giảng',
    defaultCtaHref: '/academy?tab=schedule',
  },
  reunification: {
    id: 'reunification',
    label: 'Đại lễ 30/4 – 1/5',
    shortTag: 'Đại lễ 30/4',
    dateRangeLabel: '25/04 – 03/05',
    description: 'Sắc đỏ cờ trang trọng cùng ánh sao vàng nhẹ tạo điểm nhấn dịp nghỉ lễ 30/4 – 1/5.',
    swatches: ['#b91c1c', '#eab308', '#fef2f2'],
    accent: '#b91c1c',
    accentStrong: '#991b1b',
    accentSoft: '#fef2f2',
    border: '#fecaca',
    bannerBg: 'linear-gradient(90deg, #991b1b 0%, #dc2626 65%, #b45309 100%)',
    bannerText: '#ffffff',
    bannerCtaBg: '#fef08a',
    bannerCtaText: '#7f1d1d',
    heroBg:
      'radial-gradient(ellipse at 82% 38%, rgba(234, 179, 8, 0.3) 0%, transparent 48%), linear-gradient(115deg, #6b0f1a 0%, #b91c1c 60%, #7c2d12 100%)',
    heroEmColor: '#fef08a',
    heroTint: 'rgba(185, 28, 28, 0.07)',
    particleKind: 'star',
    particleDirection: 'fall',
    particleColors: ['#eab308', '#ef4444', '#f59e0b'],
    defaultBannerText: 'Mừng Đại lễ 30/4 – 1/5 — Ưu đãi đăng ký khóa học & Combo thực chiến trong tuần lễ.',
    defaultCtaLabel: 'Khám phá ưu đãi',
    defaultCtaHref: '/academy',
  },
  national_day: {
    id: 'national_day',
    label: 'Quốc Khánh 2/9',
    shortTag: 'Mừng 2/9',
    dateRangeLabel: '25/08 – 05/09',
    description: 'Tông đỏ lễ kỷ niệm kết hợp điểm nhấn vàng trang nhã và hiệu ứng sao lấp lánh nhẹ.',
    swatches: ['#b91c1c', '#d97706', '#fff7ed'],
    accent: '#b91c1c',
    accentStrong: '#991b1b',
    accentSoft: '#fff1f2',
    border: '#fecdd3',
    bannerBg: 'linear-gradient(90deg, #7f1d1d 0%, #b91c1c 58%, #92400e 100%)',
    bannerText: '#ffffff',
    bannerCtaBg: '#fde68a',
    bannerCtaText: '#7c2d12',
    heroBg:
      'radial-gradient(ellipse at 82% 38%, rgba(245, 158, 11, 0.3) 0%, transparent 48%), linear-gradient(115deg, #5c0d16 0%, #991b1b 58%, #78350f 100%)',
    heroEmColor: '#fde68a',
    heroTint: 'rgba(185, 28, 28, 0.07)',
    particleKind: 'star',
    particleDirection: 'rise',
    particleColors: ['#f59e0b', '#dc2626', '#fbbf24'],
    defaultBannerText: 'Chào mừng Quốc Khánh 2/9 — Ưu tiên xếp lớp sớm cho học viên đăng ký dịp lễ.',
    defaultCtaLabel: 'Đăng ký ngay',
    defaultCtaHref: '/academy',
  },
  black_friday: {
    id: 'black_friday',
    label: 'Siêu Sale · 20/11 & Black Friday',
    shortTag: 'Ưu Đãi Lớn',
    dateRangeLabel: '15/11 – 30/11',
    description: 'Nền than chì hiện đại phối ánh vàng hổ phách sắc nét cho đợt ưu đãi lớn cuối năm.',
    swatches: ['#111827', '#d97706', '#fef3c7'],
    accent: '#b45309',
    accentStrong: '#92400e',
    accentSoft: '#fffbeb',
    border: '#fde68a',
    bannerBg: 'linear-gradient(90deg, #0f172a 0%, #1e293b 55%, #92400e 100%)',
    bannerText: '#fefce8',
    bannerCtaBg: '#f59e0b',
    bannerCtaText: '#111827',
    heroBg:
      'radial-gradient(ellipse at 82% 38%, rgba(245, 158, 11, 0.34) 0%, transparent 48%), linear-gradient(115deg, #090d16 0%, #1e293b 58%, #78350f 100%)',
    heroEmColor: '#fbbf24',
    heroTint: 'rgba(217, 119, 6, 0.08)',
    particleKind: 'diamond',
    particleDirection: 'fall',
    particleColors: ['#f59e0b', '#fbbf24', '#94a3b8'],
    defaultBannerText: 'Tuần lễ Tri ân 20/11 & Black Friday — Tiết kiệm lớn cho các lộ trình Combo TQ Academy.',
    defaultCtaLabel: 'Săn ưu đãi Combo',
    defaultCtaHref: '/academy',
  },
  autumn: {
    id: 'autumn',
    label: 'Mùa Tựu Trường',
    shortTag: 'Back to School',
    dateRangeLabel: '06/09 – 25/09',
    description: 'Sắc cam đất ấm áp kết hợp xanh học viện cùng lá thu rơi chậm đầy cảm hứng học tập.',
    swatches: ['#c2410c', '#146b34', '#fff7ed'],
    accent: '#c2410c',
    accentStrong: '#9a3412',
    accentSoft: '#fff7ed',
    border: '#fed7aa',
    bannerBg: 'linear-gradient(90deg, #7c2d12 0%, #c2410c 58%, #14532d 100%)',
    bannerText: '#fff7ed',
    bannerCtaBg: '#ffedd5',
    bannerCtaText: '#7c2d12',
    heroBg:
      'radial-gradient(ellipse at 82% 38%, rgba(249, 115, 22, 0.3) 0%, transparent 48%), linear-gradient(115deg, #581c0c 0%, #9a3412 58%, #14532d 100%)',
    heroEmColor: '#fed7aa',
    heroTint: 'rgba(194, 65, 12, 0.07)',
    particleKind: 'leaf',
    particleDirection: 'fall',
    particleColors: ['#ea580c', '#d97706', '#65a30d'],
    defaultBannerText: 'Mùa Tựu Trường — Mở lớp mới hàng tuần, đồng hành trực tiếp cùng giảng viên TQ Academy.',
    defaultCtaLabel: 'Xem khóa học mới',
    defaultCtaHref: '/academy',
  },
}

export const EVENT_CONCEPT_ORDER: EventConceptMode[] = [
  'auto',
  'default',
  'christmas',
  'tet',
  'new_year',
  'reunification',
  'national_day',
  'black_friday',
  'autumn',
]

export function isValidEventConceptMode(value: unknown): value is EventConceptMode {
  return typeof value === 'string' && EVENT_CONCEPT_ORDER.includes(value as EventConceptMode)
}

export function isValidEventIntensity(value: unknown): value is EventEffectsIntensity {
  return value === 'off' || value === 'subtle' || value === 'festive'
}

export function sanitizeEventHref(href?: string | null): string {
  const trimmed = String(href || '').trim()
  if (!trimmed) return '/academy'
  if (trimmed.startsWith('/') || /^https?:\/\//i.test(trimmed)) return trimmed
  return '/academy'
}

export function resolveVietnamAutoConcept(now: Date = new Date()): ResolvedEventConceptId {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now)
    const month = Number(parts.find((p) => p.type === 'month')?.value || now.getMonth() + 1)
    const day = Number(parts.find((p) => p.type === 'day')?.value || now.getDate())
    const mmdd = month * 100 + day

    if (mmdd >= 1215 && mmdd <= 1228) return 'christmas'
    if (mmdd >= 1229 || mmdd <= 105) return 'new_year'
    if (mmdd >= 115 && mmdd <= 222) return 'tet'
    if (mmdd >= 425 && mmdd <= 503) return 'reunification'
    if (mmdd >= 825 && mmdd <= 905) return 'national_day'
    if (mmdd >= 906 && mmdd <= 925) return 'autumn'
    if (mmdd >= 1115 && mmdd <= 1130) return 'black_friday'
    return 'default'
  } catch {
    return 'default'
  }
}

export function resolveActiveEventConcept(
  mode: EventConceptMode,
  now: Date = new Date()
): EventConceptMeta {
  const resolvedId: ResolvedEventConceptId =
    mode === 'auto' ? resolveVietnamAutoConcept(now) : mode
  return EVENT_CONCEPTS[resolvedId] || EVENT_CONCEPTS.default
}

export function sanitizeHexColor(value?: string | null): string {
  const trimmed = String(value || '').trim()
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toLowerCase() : ''
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ]
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
  )
}

function mixHex(hexA: string, hexB: string, weightB: number): string {
  const [r1, g1, b1] = hexToRgb(hexA)
  const [r2, g2, b2] = hexToRgb(hexB)
  return rgbToHex(
    r1 + (r2 - r1) * weightB,
    g1 + (g2 - g1) * weightB,
    b1 + (b2 - b1) * weightB
  )
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function pickReadableTextColor(bgHex: string): '#ffffff' | '#111827' {
  return relativeLuminance(bgHex) > 0.44 ? '#111827' : '#ffffff'
}

export function applyCustomEventColors(
  base: EventConceptMeta,
  config: Pick<EventConceptSettings, 'primaryColor' | 'secondaryColor' | 'particleColor'>
): EventConceptMeta & { hasCustomColors: boolean; effectivePrimary: string; effectiveSecondary: string; effectiveParticle: string } {
  const customPrimary = sanitizeHexColor(config.primaryColor)
  const customSecondary = sanitizeHexColor(config.secondaryColor)
  const customParticle = sanitizeHexColor(config.particleColor)
  const hasCustomColors = Boolean(customPrimary || customSecondary || customParticle)

  const effectivePrimary = customPrimary || base.swatches[0]
  const effectiveSecondary = customSecondary || base.swatches[1]
  const effectiveParticle = customParticle || base.particleColors[0]

  if (!hasCustomColors) {
    return {
      ...base,
      hasCustomColors: false,
      effectivePrimary,
      effectiveSecondary,
      effectiveParticle,
    }
  }

  const [pr, pg, pb] = hexToRgb(effectivePrimary)
  const accentStrong = mixHex(effectivePrimary, '#000000', 0.22)
  const accentSoft = mixHex(effectivePrimary, '#ffffff', 0.9)
  const border = mixHex(effectivePrimary, '#ffffff', 0.68)
  const bannerBg = `linear-gradient(90deg, ${effectivePrimary} 0%, ${effectiveSecondary} 100%)`
  const midColor = mixHex(effectivePrimary, effectiveSecondary, 0.5)
  const bannerText = pickReadableTextColor(midColor)
  const bannerCtaBg = bannerText === '#ffffff' ? '#ffffff' : '#111827'
  const bannerCtaText = bannerText === '#ffffff' ? accentStrong : '#ffffff'
  const particleColors: [string, string, string] = customParticle
    ? [
        customParticle,
        mixHex(customParticle, '#ffffff', 0.28),
        mixHex(customParticle, effectiveSecondary, 0.35),
      ]
    : base.particleColors

  const heroDeepA = mixHex(effectivePrimary, '#060c1a', 0.52)
  const heroDeepB = mixHex(effectivePrimary, '#060c1a', 0.24)
  const heroDeepC = mixHex(effectiveSecondary, '#060c1a', 0.32)
  const [sr, sg, sb] = hexToRgb(effectiveSecondary)
  const heroBg = `radial-gradient(ellipse at 82% 38%, rgba(${sr}, ${sg}, ${sb}, 0.34) 0%, transparent 48%), linear-gradient(115deg, ${heroDeepA} 0%, ${heroDeepB} 58%, ${heroDeepC} 100%)`

  return {
    ...base,
    accent: effectivePrimary,
    accentStrong,
    accentSoft,
    border,
    bannerBg,
    bannerText,
    bannerCtaBg,
    bannerCtaText,
    heroBg,
    heroEmColor: '#fde68a',
    heroTint: `rgba(${pr}, ${pg}, ${pb}, 0.09)`,
    particleColors,
    swatches: [effectivePrimary, effectiveSecondary, accentSoft],
    hasCustomColors: true,
    effectivePrimary,
    effectiveSecondary,
    effectiveParticle,
  }
}

export function parseEventConceptSettings(
  raw?: Record<string, any> | null
): EventConceptSettings {
  const concept: EventConceptMode = isValidEventConceptMode(raw?.event_concept)
    ? raw!.event_concept
    : 'auto'
  const intensity: EventEffectsIntensity = isValidEventIntensity(raw?.event_effects_intensity)
    ? raw!.event_effects_intensity
    : 'subtle'
  const bannerEnabled = raw?.event_banner_enabled === 'false' ? false : true
  const bannerText = typeof raw?.event_banner_text === 'string' ? raw.event_banner_text : ''
  const bannerCtaLabel =
    typeof raw?.event_banner_cta_label === 'string' ? raw.event_banner_cta_label : ''
  const bannerCtaHref =
    typeof raw?.event_banner_cta_href === 'string' ? raw.event_banner_cta_href : ''
  const primaryColor = sanitizeHexColor(raw?.event_primary_color)
  const secondaryColor = sanitizeHexColor(raw?.event_secondary_color)
  const particleColor = sanitizeHexColor(raw?.event_particle_color)

  return {
    concept,
    intensity,
    bannerEnabled,
    bannerText,
    bannerCtaLabel,
    bannerCtaHref,
    primaryColor,
    secondaryColor,
    particleColor,
  }
}
