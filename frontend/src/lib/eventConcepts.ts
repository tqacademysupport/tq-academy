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
    description: 'Giữ bảng màu xanh học viện tiêu chuẩn, không bật thanh sự kiện hay hiệu ứng rơi.',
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
    heroGlow: 'rgba(9, 141, 229, 0.28)',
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
    shortTag: 'Noel An Lành',
    dateRangeLabel: '15/12 – 28/12',
    description: 'Xanh thông Bắc Âu phối đỏ nhung ấm, dây đèn vàng lấp lánh trên Hero và tuyết tinh thể rơi nhẹ.',
    swatches: ['#0f5132', '#c81e1e', '#ecfdf5'],
    accent: '#0f5132',
    accentStrong: '#0b3d25',
    accentSoft: '#eaf6f0',
    border: '#c2e2d2',
    buttonBg: '#c81e1e',
    bannerBg: 'linear-gradient(95deg, #082b1d 0%, #114b33 50%, #991b1b 100%)',
    bannerText: '#ffffff',
    bannerCtaBg: '#fef3c7',
    bannerCtaText: '#7c2d12',
    heroBg:
      'radial-gradient(ellipse at 86% 20%, rgba(251, 191, 36, 0.25) 0%, transparent 44%), radial-gradient(ellipse at 76% 78%, rgba(220, 38, 38, 0.26) 0%, transparent 48%), linear-gradient(118deg, #061d16 0%, #0e3f2d 52%, #4a121b 100%)',
    heroEmColor: '#fde68a',
    heroTint: 'rgba(15, 81, 50, 0.08)',
    heroGlow: 'rgba(253, 224, 71, 0.26)',
    heroScreenBg: 'linear-gradient(145deg, rgba(16, 78, 56, 0.78), rgba(9, 34, 28, 0.92))',
    heroScreenBorder: 'rgba(253, 230, 138, 0.56)',
    ctaBannerBg: 'linear-gradient(115deg, #0b3b29 0%, #14532d 48%, #a61b1b 100%)',
    particleKind: 'snow',
    particleDirection: 'fall',
    particleColors: ['#60a5fa', '#93c5fd', '#f59e0b'],
    defaultBannerText: 'Giáng sinh An Lành cùng TQ Academy — Ưu đãi học phí đặc biệt mùa lễ hội tháng 12.',
    defaultCtaLabel: 'Xem khóa học ưu đãi',
    defaultCtaHref: '/academy',
  },
  christmas_frost: {
    id: 'christmas_frost',
    label: 'Noel 2 · Tuyết Rơi Mùa Đông',
    shortTag: 'Winter Snow',
    dateRangeLabel: 'Mùa Đông · Noel',
    description: 'Tông xanh băng Bắc Cực huyền ảo với hiệu ứng tuyết rơi dày mượt đa lớp, bông tuyết tinh thể và ánh cực quang.',
    swatches: ['#0e4a8a', '#38bdf8', '#eff8ff'],
    accent: '#0e5cad',
    accentStrong: '#0a4380',
    accentSoft: '#edf6ff',
    border: '#bfdbfe',
    buttonBg: '#0284c7',
    bannerBg: 'linear-gradient(95deg, #061836 0%, #0d3c78 52%, #1d63b8 100%)',
    bannerText: '#f0f9ff',
    bannerCtaBg: '#ffffff',
    bannerCtaText: '#0c4a6e',
    heroBg:
      'radial-gradient(ellipse at 82% 24%, rgba(125, 211, 252, 0.34) 0%, transparent 46%), radial-gradient(ellipse at 20% 88%, rgba(56, 189, 248, 0.22) 0%, transparent 44%), linear-gradient(118deg, #05132b 0%, #0b2f66 52%, #15539e 100%)',
    heroEmColor: '#bae6fd',
    heroTint: 'rgba(14, 92, 173, 0.08)',
    heroGlow: 'rgba(125, 211, 252, 0.34)',
    heroScreenBg: 'linear-gradient(145deg, rgba(16, 72, 148, 0.78), rgba(6, 23, 56, 0.92))',
    heroScreenBorder: 'rgba(186, 230, 253, 0.65)',
    ctaBannerBg: 'linear-gradient(115deg, #07224d 0%, #0e4a8a 52%, #0284c7 100%)',
    particleKind: 'snow_heavy',
    particleDirection: 'fall',
    particleColors: ['#38bdf8', '#93c5fd', '#e0f2fe'],
    defaultBannerText: 'Mùa Đông Tuyết Rơi cùng TQ Academy — Học trực chiến ấm áp cùng giảng viên & nhận quà cuối năm.',
    defaultCtaLabel: 'Nhận ưu đãi mùa đông',
    defaultCtaHref: '/academy',
  },
  tet: {
    id: 'tet',
    label: 'Tết Nguyên Đán · Đỏ Son Rực Rỡ',
    shortTag: 'Khai Xuân Bứt Phá',
    dateRangeLabel: '15/01 – 22/02',
    description: 'Sắc đỏ son rực rỡ may mắn phối vàng hoàng kim, đèn lồng đỏ đung đưa cùng hoa mai, hoa đào xoay 3D và kim sa.',
    swatches: ['#d11524', '#f59e0b', '#fff5f5'],
    accent: '#d11524',
    accentStrong: '#a30d19',
    accentSoft: '#fff2f2',
    border: '#fecdd3',
    buttonBg: '#d91826',
    bannerBg: 'linear-gradient(95deg, #8a0814 0%, #c91222 50%, #e11d2e 100%)',
    bannerText: '#fffbeb',
    bannerCtaBg: '#fde047',
    bannerCtaText: '#7f0a14',
    heroBg:
      'radial-gradient(ellipse at 86% 24%, rgba(255, 215, 0, 0.34) 0%, transparent 45%), radial-gradient(ellipse at 18% 88%, rgba(251, 113, 133, 0.24) 0%, transparent 44%), linear-gradient(120deg, #6e0410 0%, #b90e1e 50%, #dc1f2f 100%)',
    heroEmColor: '#fde047',
    heroTint: 'rgba(209, 21, 36, 0.08)',
    heroGlow: 'rgba(255, 215, 0, 0.34)',
    heroScreenBg: 'linear-gradient(145deg, rgba(176, 16, 32, 0.74), rgba(92, 6, 16, 0.92))',
    heroScreenBorder: 'rgba(253, 224, 71, 0.64)',
    ctaBannerBg: 'linear-gradient(115deg, #8a0814 0%, #cc1424 52%, #e11d2e 100%)',
    particleKind: 'blossom',
    particleDirection: 'fall',
    particleColors: ['#facc15', '#fb7185', '#f59e0b'],
    defaultBannerText: 'Chúc Mừng Năm Mới — Khai xuân rực rỡ, nhận lì xì học phí cho mọi lộ trình thực chiến TQ Academy.',
    defaultCtaLabel: 'Nhận lì xì học phí',
    defaultCtaHref: '/academy',
  },
  new_year: {
    id: 'new_year',
    label: 'Chào Năm Mới',
    shortTag: 'New Year',
    dateRangeLabel: '29/12 – 05/01',
    description: 'Xanh đêm sapphire thanh lịch cùng ánh sao 4 cánh lấp lánh và bokeh champagne bay lên đón năm mới.',
    swatches: ['#1e3a8a', '#ca8a04', '#eff6ff'],
    accent: '#1e3a8a',
    accentStrong: '#172554',
    accentSoft: '#eff6ff',
    border: '#bfdbfe',
    buttonBg: '#b45309',
    bannerBg: 'linear-gradient(95deg, #071026 0%, #173073 58%, #312e81 100%)',
    bannerText: '#f8fafc',
    bannerCtaBg: '#fde047',
    bannerCtaText: '#1e293b',
    heroBg:
      'radial-gradient(ellipse at 82% 28%, rgba(250, 204, 21, 0.26) 0%, transparent 45%), radial-gradient(ellipse at 22% 86%, rgba(56, 189, 248, 0.2) 0%, transparent 46%), linear-gradient(118deg, #060e26 0%, #132b6e 56%, #1f1b52 100%)',
    heroEmColor: '#fde047',
    heroTint: 'rgba(30, 58, 138, 0.08)',
    heroGlow: 'rgba(250, 204, 21, 0.28)',
    heroScreenBg: 'linear-gradient(145deg, rgba(24, 54, 132, 0.78), rgba(11, 20, 58, 0.92))',
    heroScreenBorder: 'rgba(253, 224, 71, 0.52)',
    ctaBannerBg: 'linear-gradient(115deg, #0c1b47 0%, #1e3a8a 56%, #92400e 100%)',
    particleKind: 'sparkle',
    particleDirection: 'rise',
    particleColors: ['#eab308', '#38bdf8', '#fde047'],
    defaultBannerText: 'Chào Năm Mới — Lập mục tiêu kỹ năng mới và nhận lịch khai giảng đầu năm tại TQ Academy.',
    defaultCtaLabel: 'Xem lịch khai giảng',
    defaultCtaHref: '/academy?tab=schedule',
  },
  reunification: {
    id: 'reunification',
    label: 'Đại lễ 30/4 – 1/5',
    shortTag: 'Đại lễ 30/4',
    dateRangeLabel: '25/04 – 03/05',
    description: 'Sắc đỏ lễ hội trang trọng kết hợp sao vàng tỏa sáng và dải lụa kỷ niệm bay nhẹ trong gió.',
    swatches: ['#c81020', '#eab308', '#fef2f2'],
    accent: '#c81020',
    accentStrong: '#991b1b',
    accentSoft: '#fef2f2',
    border: '#fecaca',
    buttonBg: '#c81020',
    bannerBg: 'linear-gradient(95deg, #7a0c16 0%, #c81020 60%, #d97706 100%)',
    bannerText: '#ffffff',
    bannerCtaBg: '#fef08a',
    bannerCtaText: '#7f1d1d',
    heroBg:
      'radial-gradient(ellipse at 84% 30%, rgba(250, 204, 21, 0.3) 0%, transparent 45%), linear-gradient(118deg, #5c0812 0%, #b31222 56%, #c9202c 100%)',
    heroEmColor: '#fef08a',
    heroTint: 'rgba(200, 16, 32, 0.07)',
    heroGlow: 'rgba(254, 240, 138, 0.28)',
    heroScreenBg: 'linear-gradient(145deg, rgba(155, 20, 32, 0.78), rgba(74, 10, 18, 0.92))',
    heroScreenBorder: 'rgba(254, 240, 138, 0.54)',
    ctaBannerBg: 'linear-gradient(115deg, #7f101a 0%, #c81020 56%, #b45309 100%)',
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
    description: 'Đỏ ruby trang nhã phối ánh sao vàng bay lên và hào quang ấm áp cho dịp lễ Quốc Khánh 2/9.',
    swatches: ['#c81020', '#d97706', '#fff7ed'],
    accent: '#c81020',
    accentStrong: '#991b1b',
    accentSoft: '#fff1f2',
    border: '#fecdd3',
    buttonBg: '#c81020',
    bannerBg: 'linear-gradient(95deg, #750a15 0%, #bd1220 58%, #b45309 100%)',
    bannerText: '#ffffff',
    bannerCtaBg: '#fde68a',
    bannerCtaText: '#7c2d12',
    heroBg:
      'radial-gradient(ellipse at 84% 30%, rgba(251, 191, 36, 0.32) 0%, transparent 45%), linear-gradient(118deg, #570711 0%, #ad1020 54%, #c71f2c 100%)',
    heroEmColor: '#fde68a',
    heroTint: 'rgba(200, 16, 32, 0.07)',
    heroGlow: 'rgba(251, 191, 36, 0.3)',
    heroScreenBg: 'linear-gradient(145deg, rgba(148, 18, 30, 0.78), rgba(66, 9, 16, 0.92))',
    heroScreenBorder: 'rgba(253, 230, 138, 0.54)',
    ctaBannerBg: 'linear-gradient(115deg, #750a15 0%, #bd1220 56%, #92400e 100%)',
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
    description: 'Nền than chì cao cấp phối ánh vàng champagne cùng bụi kim tuyến đa diện sắc nét cho đợt ưu đãi lớn.',
    swatches: ['#111827', '#d97706', '#fef3c7'],
    accent: '#b45309',
    accentStrong: '#92400e',
    accentSoft: '#fffbeb',
    border: '#fde68a',
    buttonBg: '#d97706',
    bannerBg: 'linear-gradient(95deg, #090d16 0%, #1c2436 56%, #92400e 100%)',
    bannerText: '#fefce8',
    bannerCtaBg: '#f59e0b',
    bannerCtaText: '#111827',
    heroBg:
      'radial-gradient(ellipse at 82% 32%, rgba(245, 158, 11, 0.3) 0%, transparent 46%), radial-gradient(ellipse at 18% 82%, rgba(251, 191, 36, 0.12) 0%, transparent 40%), linear-gradient(118deg, #090c14 0%, #141a29 56%, #2b1d0d 100%)',
    heroEmColor: '#fbbf24',
    heroTint: 'rgba(217, 119, 6, 0.08)',
    heroGlow: 'rgba(245, 158, 11, 0.28)',
    heroScreenBg: 'linear-gradient(145deg, rgba(30, 38, 56, 0.82), rgba(11, 15, 25, 0.94))',
    heroScreenBorder: 'rgba(251, 191, 36, 0.5)',
    ctaBannerBg: 'linear-gradient(115deg, #0f172a 0%, #1e293b 50%, #92400e 100%)',
    particleKind: 'diamond',
    particleDirection: 'fall',
    particleColors: ['#d97706', '#f59e0b', '#94a3b8'],
    defaultBannerText: 'Tuần lễ Tri ân 20/11 & Black Friday — Tiết kiệm lớn cho các lộ trình Combo TQ Academy.',
    defaultCtaLabel: 'Săn ưu đãi Combo',
    defaultCtaHref: '/academy',
  },
  autumn: {
    id: 'autumn',
    label: 'Mùa Tựu Trường',
    shortTag: 'Back to School',
    dateRangeLabel: '06/09 – 25/09',
    description: 'Sắc cam đất trầm ấm kết hợp xanh rêu học viện cùng lá thu chao lượn 3D và nắng vàng dịu nhẹ.',
    swatches: ['#c2410c', '#146b34', '#fff7ed'],
    accent: '#c2410c',
    accentStrong: '#9a3412',
    accentSoft: '#fff7ed',
    border: '#fed7aa',
    buttonBg: '#c2410c',
    bannerBg: 'linear-gradient(95deg, #69230c 0%, #b43c0e 58%, #14532d 100%)',
    bannerText: '#fff7ed',
    bannerCtaBg: '#ffedd5',
    bannerCtaText: '#7c2d12',
    heroBg:
      'radial-gradient(ellipse at 84% 32%, rgba(251, 146, 60, 0.28) 0%, transparent 46%), linear-gradient(118deg, #351208 0%, #7c2d12 52%, #133928 100%)',
    heroEmColor: '#fed7aa',
    heroTint: 'rgba(194, 65, 12, 0.07)',
    heroGlow: 'rgba(251, 146, 60, 0.26)',
    heroScreenBg: 'linear-gradient(145deg, rgba(114, 42, 16, 0.78), rgba(20, 52, 36, 0.92))',
    heroScreenBorder: 'rgba(254, 215, 170, 0.48)',
    ctaBannerBg: 'linear-gradient(115deg, #7c2d12 0%, #c2410c 54%, #14532d 100%)',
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
  const bannerBg = `linear-gradient(95deg, ${mixHex(effectivePrimary, '#060c1a', 0.2)} 0%, ${effectivePrimary} 48%, ${effectiveSecondary} 100%)`
  const midColor = mixHex(effectivePrimary, effectiveSecondary, 0.5)
  const bannerText = pickReadableTextColor(midColor)
  const bannerCtaBg = bannerText === '#ffffff' ? '#ffffff' : '#111827'
  const bannerCtaText = bannerText === '#ffffff' ? accentStrong : '#ffffff'
  const particleColors: [string, string, string] = customParticle
    ? [
        customParticle,
        mixHex(customParticle, '#ffffff', 0.25),
        mixHex(customParticle, effectiveSecondary, 0.35),
      ]
    : base.particleColors

  const heroDeepA = mixHex(effectivePrimary, '#060c1a', 0.52)
  const heroDeepB = mixHex(effectivePrimary, '#060c1a', 0.22)
  const heroDeepC = mixHex(effectiveSecondary, '#060c1a', 0.28)
  const heroBg = `radial-gradient(ellipse at 84% 28%, rgba(${sr}, ${sg}, ${sb}, 0.34) 0%, transparent 46%), radial-gradient(ellipse at 18% 88%, rgba(${pr}, ${pg}, ${pb}, 0.2) 0%, transparent 44%), linear-gradient(118deg, ${heroDeepA} 0%, ${heroDeepB} 54%, ${heroDeepC} 100%)`
  const heroScreenBg = `linear-gradient(145deg, rgba(${pr}, ${pg}, ${pb}, 0.58), rgba(6, 12, 26, 0.9))`
  const heroScreenBorder = `rgba(${Math.min(255, sr + 85)}, ${Math.min(255, sg + 85)}, ${Math.min(255, sb + 85)}, 0.54)`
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
    heroTint: `rgba(${pr}, ${pg}, ${pb}, 0.09)`,
    heroGlow: `rgba(${sr}, ${sg}, ${sb}, 0.28)`,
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
