export type EventConceptMode =
  | 'auto'
  | 'default'
  | 'christmas'
  | 'christmas_frost'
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
  | 'snow_heavy'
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
  buttonColor: string
  particleColor: string
  applyGlobalColors: boolean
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
  buttonBg: string
  bannerBg: string
  bannerText: string
  bannerCtaBg: string
  bannerCtaText: string
  heroBg: string
  heroImage?: string
  heroScrim?: string
  heroEmColor: string
  heroTint: string
  heroGlow: string
  heroScreenBg: string
  heroScreenBorder: string
  ctaBannerBg: string
  particleKind: EventParticleKind
  particleDirection: 'fall' | 'rise'
  particleColors: [string, string, string]
  defaultBannerText: string
  defaultCtaLabel: string
  defaultCtaHref: string
}

export const EVENT_CONCEPT_PREVIEW_EVENT = 'tq_event_concept_preview'
export const EVENT_CONCEPT_UPDATED_EVENT = 'tq_event_concept_updated'

export const EVENT_CONCEPTS: Record<ResolvedEventConceptId, EventConceptMeta> = {
  default: {
    id: 'default',
    label: 'Mặc định TQ Academy',
    shortTag: 'Chuẩn học viện',
    dateRangeLabel: 'Quanh năm',
    description: 'Giữ nguyên giao diện tiêu chuẩn của học viện, không hiển thị hiệu ứng sự kiện.',
    swatches: ['#0872b6', '#225e4d', '#f7f9fc'],
    accent: '#0872b6',
    accentStrong: '#065e98',
    accentSoft: '#eaf3fb',
    border: '#dbe6eb',
    buttonBg: '#ec6a3c',
    bannerBg: 'linear-gradient(90deg, #0b213f 0%, #0872b6 100%)',
    bannerText: '#ffffff',
    bannerCtaBg: '#ffffff',
    bannerCtaText: '#0b213f',
    heroBg: '',
    heroEmColor: '#ffce61',
    heroTint: 'transparent',
    heroGlow: 'rgba(9, 141, 229, 0.24)',
    heroScreenBg: 'linear-gradient(145deg, #1157ab, #032e75)',
    heroScreenBorder: 'rgba(187, 235, 255, 0.85)',
    ctaBannerBg: 'linear-gradient(115deg, #fa5e2d, #ff8b0b)',
    particleKind: 'none',
    particleDirection: 'fall',
    particleColors: ['#0872b6', '#225e4d', '#94a3b8'],
    defaultBannerText: '',
    defaultCtaLabel: 'Khám phá khóa học',
    defaultCtaHref: '/academy',
  },
  christmas: {
    id: 'christmas',
    label: 'Noel 1 · Giáng Sinh Ấm Áp',
    shortTag: 'Giáng sinh',
    dateRangeLabel: '15/12 – 28/12',
    description: 'Cành thông xanh trầm phối ánh đèn ấm áp cùng hạt tuyết mịn rơi chậm tự nhiên.',
    swatches: ['#0f4730', '#b91c1c', '#f0f7f4'],
    accent: '#0f4730',
    accentStrong: '#0a3322',
    accentSoft: '#eef6f2',
    border: '#cce0d6',
    buttonBg: '#b91c1c',
    bannerBg: 'linear-gradient(90deg, #09291c 0%, #10422d 55%, #7c1920 100%)',
    bannerText: '#ffffff',
    bannerCtaBg: '#fef3c7',
    bannerCtaText: '#7c2d12',
    heroBg:
      'radial-gradient(ellipse at 82% 28%, rgba(251, 191, 36, 0.16) 0%, transparent 48%), linear-gradient(118deg, #071d15 0%, #0d3526 56%, #2a181a 100%)',
    heroImage: '/images/events/hero-noel-1.jpg',
    heroScrim:
      'linear-gradient(90deg, rgba(6, 24, 18, 0.86) 0%, rgba(7, 29, 21, 0.52) 42%, rgba(7, 29, 21, 0.08) 66%, transparent 100%)',
    heroEmColor: '#f8dca0',
    heroTint: 'rgba(15, 71, 48, 0.06)',
    heroGlow: 'rgba(248, 220, 160, 0.2)',
    heroScreenBg: 'linear-gradient(145deg, rgba(15, 68, 48, 0.72), rgba(7, 26, 20, 0.88))',
    heroScreenBorder: 'rgba(248, 220, 160, 0.42)',
    ctaBannerBg: 'linear-gradient(115deg, #0b3324 0%, #124833 55%, #8f1d22 100%)',
    particleKind: 'snow',
    particleDirection: 'fall',
    particleColors: ['#ffffff', '#dbeafe', '#fde68a'],
    defaultBannerText: 'Giáng sinh An Lành cùng TQ Academy — Ưu đãi học phí mùa lễ hội tháng 12.',
    defaultCtaLabel: 'Xem ưu đãi',
    defaultCtaHref: '/academy',
  },
  christmas_frost: {
    id: 'christmas_frost',
    label: 'Noel 2 · Tuyết Rơi Mùa Đông',
    shortTag: 'Mùa đông',
    dateRangeLabel: 'Mùa Đông · Noel',
    description: 'Không gian đêm đông xanh trầm tự nhiên với làn tuyết mịn nhiều tầng chiều sâu bay trong gió.',
    swatches: ['#0f3f75', '#60a5fa', '#f0f7ff'],
    accent: '#0f4c8a',
    accentStrong: '#0a3869',
    accentSoft: '#eef5fc',
    border: '#cbdcf0',
    buttonBg: '#0369a1',
    bannerBg: 'linear-gradient(90deg, #071933 0%, #0d3566 56%, #164e8c 100%)',
    bannerText: '#f0f9ff',
    bannerCtaBg: '#ffffff',
    bannerCtaText: '#0c4a6e',
    heroBg:
      'radial-gradient(ellipse at 82% 28%, rgba(147, 197, 253, 0.22) 0%, transparent 48%), linear-gradient(118deg, #06142a 0%, #0b2a54 54%, #15457d 100%)',
    heroImage: '/images/events/hero-noel-2.jpg',
    heroScrim:
      'linear-gradient(90deg, rgba(6, 20, 42, 0.84) 0%, rgba(8, 28, 58, 0.48) 42%, rgba(11, 38, 76, 0.08) 66%, transparent 100%)',
    heroEmColor: '#c7e3ff',
    heroTint: 'rgba(15, 76, 138, 0.06)',
    heroGlow: 'rgba(147, 197, 253, 0.24)',
    heroScreenBg: 'linear-gradient(145deg, rgba(14, 58, 114, 0.72), rgba(6, 20, 46, 0.88))',
    heroScreenBorder: 'rgba(199, 227, 255, 0.45)',
    ctaBannerBg: 'linear-gradient(115deg, #082042 0%, #0f417a 55%, #0369a1 100%)',
    particleKind: 'snow_heavy',
    particleDirection: 'fall',
    particleColors: ['#ffffff', '#e0f2fe', '#bae6fd'],
    defaultBannerText: 'Mùa Đông Tuyết Rơi cùng TQ Academy — Đăng ký lịch khai giảng cuối năm với ưu đãi riêng.',
    defaultCtaLabel: 'Xem khóa học',
    defaultCtaHref: '/academy',
  },
  tet: {
    id: 'tet',
    label: 'Tết Nguyên Đán · Đỏ Son',
    shortTag: 'Tết Nguyên Đán',
    dateRangeLabel: '15/01 – 22/02',
    description: 'Nền đỏ son truyền thống cùng cành hoa mai, hoa đào thật và cánh hoa bay nhẹ trong gió xuân.',
    swatches: ['#b81422', '#e5a93c', '#fff5f5'],
    accent: '#b81422',
    accentStrong: '#8f0e19',
    accentSoft: '#fdf2f3',
    border: '#f5cfd2',
    buttonBg: '#c81625',
    bannerBg: 'linear-gradient(90deg, #7d0a15 0%, #b81422 54%, #cf1e2d 100%)',
    bannerText: '#fffbeb',
    bannerCtaBg: '#fde68a',
    bannerCtaText: '#781018',
    heroBg:
      'radial-gradient(ellipse at 82% 28%, rgba(250, 204, 21, 0.24) 0%, transparent 48%), linear-gradient(120deg, #6b0610 0%, #a8101e 52%, #c81b2a 100%)',
    heroImage: '/images/events/hero-tet.jpg',
    heroScrim:
      'linear-gradient(90deg, rgba(96, 6, 15, 0.84) 0%, rgba(128, 11, 22, 0.45) 42%, rgba(140, 14, 26, 0.06) 66%, transparent 100%)',
    heroEmColor: '#fce08b',
    heroTint: 'rgba(184, 20, 34, 0.06)',
    heroGlow: 'rgba(252, 224, 139, 0.24)',
    heroScreenBg: 'linear-gradient(145deg, rgba(154, 16, 28, 0.72), rgba(82, 6, 14, 0.88))',
    heroScreenBorder: 'rgba(252, 224, 139, 0.5)',
    ctaBannerBg: 'linear-gradient(115deg, #7d0a15 0%, #b81422 52%, #cf1e2d 100%)',
    particleKind: 'blossom',
    particleDirection: 'fall',
    particleColors: ['#f5c242', '#f29cb0', '#fde08d'],
    defaultBannerText: 'Chúc Mừng Năm Mới — Khai xuân tri thức, nhận lì xì học phí cho lộ trình TQ Academy.',
    defaultCtaLabel: 'Nhận lì xì',
    defaultCtaHref: '/academy',
  },
  new_year: {
    id: 'new_year',
    label: 'Chào Năm Mới',
    shortTag: 'Năm Mới',
    dateRangeLabel: '29/12 – 05/01',
    description: 'Tông xanh đêm sâu lắng phối ánh vàng champagne nhẹ nhàng bay lên chào năm mới.',
    swatches: ['#1e3a8a', '#ca8a04', '#eff6ff'],
    accent: '#1e3a8a',
    accentStrong: '#172554',
    accentSoft: '#eff6ff',
    border: '#bfdbfe',
    buttonBg: '#b45309',
    bannerBg: 'linear-gradient(90deg, #081229 0%, #173073 58%, #27276b 100%)',
    bannerText: '#f8fafc',
    bannerCtaBg: '#fde68a',
    bannerCtaText: '#1e293b',
    heroBg:
      'radial-gradient(ellipse at 82% 28%, rgba(250, 204, 21, 0.22) 0%, transparent 45%), linear-gradient(118deg, #060e26 0%, #132b6e 56%, #1f1b52 100%)',
    heroEmColor: '#fde68a',
    heroTint: 'rgba(30, 58, 138, 0.06)',
    heroGlow: 'rgba(250, 204, 21, 0.22)',
    heroScreenBg: 'linear-gradient(145deg, rgba(24, 54, 132, 0.72), rgba(11, 20, 58, 0.9))',
    heroScreenBorder: 'rgba(253, 230, 138, 0.45)',
    ctaBannerBg: 'linear-gradient(115deg, #0c1b47 0%, #1e3a8a 56%, #92400e 100%)',
    particleKind: 'sparkle',
    particleDirection: 'rise',
    particleColors: ['#f5c242', '#93c5fd', '#fde68a'],
    defaultBannerText: 'Chào Năm Mới — Lập mục tiêu kỹ năng mới và xem lịch khai giảng đầu năm tại TQ Academy.',
    defaultCtaLabel: 'Xem lịch khai giảng',
    defaultCtaHref: '/academy?tab=schedule',
  },
  reunification: {
    id: 'reunification',
    label: 'Đại lễ 30/4 – 1/5',
    shortTag: '30/4 – 1/5',
    dateRangeLabel: '25/04 – 03/05',
    description: 'Sắc đỏ trang trọng phối ánh vàng ấm áp với dải lụa mỏng bay nhẹ dịp nghỉ lễ.',
    swatches: ['#b81422', '#d97706', '#fef2f2'],
    accent: '#b81422',
    accentStrong: '#8f0e19',
    accentSoft: '#fef2f2',
    border: '#fecaca',
    buttonBg: '#b81422',
    bannerBg: 'linear-gradient(90deg, #750d17 0%, #b81422 60%, #b45309 100%)',
    bannerText: '#ffffff',
    bannerCtaBg: '#fef08a',
    bannerCtaText: '#7f1d1d',
    heroBg:
      'radial-gradient(ellipse at 84% 30%, rgba(250, 204, 21, 0.24) 0%, transparent 45%), linear-gradient(118deg, #5c0812 0%, #a8101f 56%, #ba1d29 100%)',
    heroEmColor: '#fef08a',
    heroTint: 'rgba(184, 20, 34, 0.06)',
    heroGlow: 'rgba(254, 240, 138, 0.22)',
    heroScreenBg: 'linear-gradient(145deg, rgba(148, 18, 30, 0.72), rgba(74, 10, 18, 0.9))',
    heroScreenBorder: 'rgba(254, 240, 138, 0.46)',
    ctaBannerBg: 'linear-gradient(115deg, #7f101a 0%, #b81422 56%, #a16207 100%)',
    particleKind: 'star',
    particleDirection: 'fall',
    particleColors: ['#eab308', '#dc2626', '#f59e0b'],
    defaultBannerText: 'Mừng Đại lễ 30/4 – 1/5 — Ưu đãi đăng ký khóa học & Combo thực chiến trong tuần lễ.',
    defaultCtaLabel: 'Xem ưu đãi',
    defaultCtaHref: '/academy',
  },
  national_day: {
    id: 'national_day',
    label: 'Quốc Khánh 2/9',
    shortTag: 'Quốc Khánh 2/9',
    dateRangeLabel: '25/08 – 05/09',
    description: 'Tông đỏ ruby trang nhã kết hợp ánh vàng dịu nhẹ cho dịp lễ Quốc Khánh 2/9.',
    swatches: ['#b81422', '#d97706', '#fff7ed'],
    accent: '#b81422',
    accentStrong: '#8f0e19',
    accentSoft: '#fff1f2',
    border: '#fecdd3',
    buttonBg: '#b81422',
    bannerBg: 'linear-gradient(90deg, #6e0a14 0%, #b0111f 58%, #92400e 100%)',
    bannerText: '#ffffff',
    bannerCtaBg: '#fde68a',
    bannerCtaText: '#7c2d12',
    heroBg:
      'radial-gradient(ellipse at 84% 30%, rgba(251, 191, 36, 0.24) 0%, transparent 45%), linear-gradient(118deg, #540710 0%, #9f0f1d 54%, #ba1c28 100%)',
    heroEmColor: '#fde68a',
    heroTint: 'rgba(184, 20, 34, 0.06)',
    heroGlow: 'rgba(251, 191, 36, 0.24)',
    heroScreenBg: 'linear-gradient(145deg, rgba(140, 16, 28, 0.72), rgba(66, 9, 16, 0.9))',
    heroScreenBorder: 'rgba(253, 230, 138, 0.46)',
    ctaBannerBg: 'linear-gradient(115deg, #6e0a14 0%, #b0111f 56%, #92400e 100%)',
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
    shortTag: 'Ưu đãi lớn',
    dateRangeLabel: '15/11 – 30/11',
    description: 'Nền than chì hiện đại phối sắc vàng hổ phách tinh tế cùng bụi ánh kim nhẹ.',
    swatches: ['#111827', '#d97706', '#fef3c7'],
    accent: '#b45309',
    accentStrong: '#92400e',
    accentSoft: '#fffbeb',
    border: '#fde68a',
    buttonBg: '#d97706',
    bannerBg: 'linear-gradient(90deg, #0b0f18 0%, #1c2436 56%, #78350f 100%)',
    bannerText: '#fefce8',
    bannerCtaBg: '#f59e0b',
    bannerCtaText: '#111827',
    heroBg:
      'radial-gradient(ellipse at 82% 32%, rgba(245, 158, 11, 0.24) 0%, transparent 46%), linear-gradient(118deg, #090c14 0%, #141a29 56%, #291c0d 100%)',
    heroEmColor: '#fbbf24',
    heroTint: 'rgba(217, 119, 6, 0.06)',
    heroGlow: 'rgba(245, 158, 11, 0.24)',
    heroScreenBg: 'linear-gradient(145deg, rgba(30, 38, 56, 0.78), rgba(11, 15, 25, 0.92))',
    heroScreenBorder: 'rgba(251, 191, 36, 0.45)',
    ctaBannerBg: 'linear-gradient(115deg, #0f172a 0%, #1e293b 50%, #92400e 100%)',
    particleKind: 'diamond',
    particleDirection: 'fall',
    particleColors: ['#f5c242', '#eab308', '#cbd5e1'],
    defaultBannerText: 'Tuần lễ Tri ân 20/11 & Black Friday — Tiết kiệm lớn cho các lộ trình Combo TQ Academy.',
    defaultCtaLabel: 'Xem Combo',
    defaultCtaHref: '/academy',
  },
  autumn: {
    id: 'autumn',
    label: 'Mùa Tựu Trường',
    shortTag: 'Tựu trường',
    dateRangeLabel: '06/09 – 25/09',
    description: 'Sắc cam đất ấm áp kết hợp xanh rêu học viện cùng lá thu rơi chậm tự nhiên.',
    swatches: ['#b84214', '#146b34', '#fff7ed'],
    accent: '#b84214',
    accentStrong: '#91330e',
    accentSoft: '#fff7ed',
    border: '#fed7aa',
    buttonBg: '#b84214',
    bannerBg: 'linear-gradient(90deg, #5e200b 0%, #a3380f 58%, #14532d 100%)',
    bannerText: '#fff7ed',
    bannerCtaBg: '#ffedd5',
    bannerCtaText: '#7c2d12',
    heroBg:
      'radial-gradient(ellipse at 84% 32%, rgba(251, 146, 60, 0.24) 0%, transparent 46%), linear-gradient(118deg, #351208 0%, #732910 52%, #133928 100%)',
    heroEmColor: '#fed7aa',
    heroTint: 'rgba(184, 66, 20, 0.06)',
    heroGlow: 'rgba(251, 146, 60, 0.22)',
    heroScreenBg: 'linear-gradient(145deg, rgba(114, 42, 16, 0.74), rgba(20, 52, 36, 0.9))',
    heroScreenBorder: 'rgba(254, 215, 170, 0.44)',
    ctaBannerBg: 'linear-gradient(115deg, #732910 0%, #b84214 54%, #14532d 100%)',
    particleKind: 'leaf',
    particleDirection: 'fall',
    particleColors: ['#d96426', '#d99126', '#6d9132'],
    defaultBannerText: 'Mùa Tựu Trường — Mở lớp mới hàng tuần, đồng hành trực tiếp cùng giảng viên TQ Academy.',
    defaultCtaLabel: 'Xem khóa học',
    defaultCtaHref: '/academy',
  },
}

export const EVENT_CONCEPT_ORDER: EventConceptMode[] = [
  'auto',
  'christmas',
  'christmas_frost',
  'tet',
  'new_year',
  'reunification',
  'national_day',
  'black_friday',
  'autumn',
  'default',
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
  config: Pick<
    EventConceptSettings,
    'primaryColor' | 'secondaryColor' | 'buttonColor' | 'particleColor'
  >
): EventConceptMeta & {
  hasCustomColors: boolean
  effectivePrimary: string
  effectiveSecondary: string
  effectiveButton: string
  effectiveButtonHover: string
  effectiveButtonText: '#ffffff' | '#111827'
  effectiveParticle: string
} {
  const customPrimary = sanitizeHexColor(config.primaryColor)
  const customSecondary = sanitizeHexColor(config.secondaryColor)
  const customButton = sanitizeHexColor(config.buttonColor)
  const customParticle = sanitizeHexColor(config.particleColor)
  const hasCustomColors = Boolean(
    customPrimary || customSecondary || customButton || customParticle
  )

  const effectivePrimary = customPrimary || base.swatches[0]
  const effectiveSecondary = customSecondary || base.swatches[1]
  const effectiveButton = customButton || (customPrimary ? customPrimary : base.buttonBg)
  const effectiveButtonHover = mixHex(effectiveButton, '#000000', 0.16)
  const effectiveButtonText = pickReadableTextColor(effectiveButton)
  const effectiveParticle = customParticle || base.particleColors[0]

  if (!hasCustomColors) {
    return {
      ...base,
      hasCustomColors: false,
      effectivePrimary,
      effectiveSecondary,
      effectiveButton,
      effectiveButtonHover,
      effectiveButtonText,
      effectiveParticle,
    }
  }

  const [pr, pg, pb] = hexToRgb(effectivePrimary)
  const [sr, sg, sb] = hexToRgb(effectiveSecondary)
  const accentStrong = mixHex(effectivePrimary, '#000000', 0.22)
  const accentSoft = mixHex(effectivePrimary, '#ffffff', 0.9)
  const border = mixHex(effectivePrimary, '#ffffff', 0.68)
  const bannerBg = `linear-gradient(90deg, ${mixHex(effectivePrimary, '#060c1a', 0.2)} 0%, ${effectivePrimary} 48%, ${effectiveSecondary} 100%)`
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
  const heroDeepB = mixHex(effectivePrimary, '#060c1a', 0.22)
  const heroDeepC = mixHex(effectiveSecondary, '#060c1a', 0.28)
  const heroBg = `radial-gradient(ellipse at 84% 28%, rgba(${sr}, ${sg}, ${sb}, 0.3) 0%, transparent 46%), linear-gradient(118deg, ${heroDeepA} 0%, ${heroDeepB} 54%, ${heroDeepC} 100%)`
  const heroScreenBg = `linear-gradient(145deg, rgba(${pr}, ${pg}, ${pb}, 0.58), rgba(6, 12, 26, 0.9))`
  const heroScreenBorder = `rgba(${Math.min(255, sr + 85)}, ${Math.min(255, sg + 85)}, ${Math.min(255, sb + 85)}, 0.5)`
  const ctaBannerBg = `linear-gradient(115deg, ${mixHex(effectivePrimary, '#060c1a', 0.22)} 0%, ${effectivePrimary} 52%, ${effectiveSecondary} 100%)`

  return {
    ...base,
    accent: effectivePrimary,
    accentStrong,
    accentSoft,
    border,
    buttonBg: effectiveButton,
    bannerBg,
    bannerText,
    bannerCtaBg,
    bannerCtaText,
    heroBg,
    heroEmColor: '#fde68a',
    heroTint: `rgba(${pr}, ${pg}, ${pb}, 0.08)`,
    heroGlow: `rgba(${sr}, ${sg}, ${sb}, 0.24)`,
    heroScreenBg,
    heroScreenBorder,
    ctaBannerBg,
    particleColors,
    swatches: [effectivePrimary, effectiveSecondary, accentSoft],
    hasCustomColors: true,
    effectivePrimary,
    effectiveSecondary,
    effectiveButton,
    effectiveButtonHover,
    effectiveButtonText,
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
  const buttonColor = sanitizeHexColor(raw?.event_button_color)
  const particleColor = sanitizeHexColor(raw?.event_particle_color)
  const applyGlobalColors = raw?.event_apply_global_colors === 'false' ? false : true

  return {
    concept,
    intensity,
    bannerEnabled,
    bannerText,
    bannerCtaLabel,
    bannerCtaHref,
    primaryColor,
    secondaryColor,
    buttonColor,
    particleColor,
    applyGlobalColors,
  }
}
