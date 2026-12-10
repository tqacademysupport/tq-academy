export interface HeroCmsData {
  eyebrow: string
  titleLine1: string
  titleLine2: string
  description: string
  primaryCtaLabel: string
  primaryCtaHref: string
  secondaryCtaLabel: string
  secondaryCtaHref: string
  heroImage: string
}

export interface RangeCategoryItem {
  label: string
  subtitle: string
  href: string
  image: string
}

export interface RoomSlideItem {
  tag: string
  title: string
  href: string
  image: string
}

export interface FeatureGuaranteeItem {
  icon: string
  title: string
  text: string
}

export interface PublicUiCmsConfig {
  hero: HeroCmsData
  rangeTitle: string
  rangeSubtitle: string
  categories: RangeCategoryItem[]
  coursesTitle: string
  coursesSubtitle: string
  roomsTitle: string
  roomsDescription: string
  roomsCtaLabel: string
  roomsCtaHref: string
  rooms: RoomSlideItem[]
  galleryEyebrow: string
  galleryHashtag: string
  galleryImages: string[]
  features: FeatureGuaranteeItem[]
  academyBannerTitle: string
  documentsBannerTitle: string
  contactBannerTitle: string
  contactHeading: string
  contactSubheading: string
}

export const DEFAULT_PUBLIC_UI_CMS: PublicUiCmsConfig = {
  hero: {
    eyebrow: 'Tuyển sinh Khóa mới · 2026',
    titleLine1: 'Học Facebook Ads, TikTok Ads',
    titleLine2: 'và vận hành livestream',
    description:
      'Học trực tiếp theo ca cố định, được giảng viên sửa bài trực tiếp ngay tại lớp và xem lại trọn buổi học cùng giáo trình mọi lúc.',
    primaryCtaLabel: 'Khám phá Khóa học',
    primaryCtaHref: '/academy',
    secondaryCtaLabel: 'Cổng học viên',
    secondaryCtaHref: '/login',
    heroImage: '/images/hero-studio.jpg',
  },
  rangeTitle: 'Hệ Sinh Thái Học Tập',
  rangeSubtitle:
    'Trọn bộ không gian lớp học trực tuyến, kho video lưu trữ và học liệu biên soạn theo từng buổi.',
  categories: [
    {
      label: 'Lớp học Trực tiếp',
      subtitle: 'Lịch cố định · Sửa bài 1-1',
      href: '/academy',
      image: '/images/hero-studio.jpg',
    },
    {
      label: 'Video Buổi học',
      subtitle: 'Lưu trữ HD · Xem lại 24/7',
      href: '/dashboard/recordings',
      image: '/images/classroom-session.jpg',
    },
    {
      label: 'Kho Giáo trình',
      subtitle: 'Slide · Biểu mẫu · Bài tập',
      href: '/documents',
      image: '/images/library-materials.jpg',
    },
  ],
  coursesTitle: 'Chương Trình Đào Tạo',
  coursesSubtitle:
    'Di chuột hoặc chạm vào từng khóa học để xem nhanh đề cương, chia sẻ hoặc đi tới ghi danh.',
  roomsTitle: '50+ Ca học thực chiến & tài nguyên lớp học',
  roomsDescription:
    'Khám phá cách TQ Academy tổ chức từng buổi dạy trực tuyến, lưu trữ video HD và gửi giáo trình riêng cho học viên.',
  roomsCtaLabel: 'Mở Kho Học Liệu',
  roomsCtaHref: '/documents',
  rooms: [
    {
      tag: 'Studio Thực hành',
      title: 'Sửa bài trực tiếp tại lớp',
      href: '/academy',
      image: '/images/hero-studio.jpg',
    },
    {
      tag: 'Lưu trữ Buổi dạy',
      title: 'Xem lại Video ghi hình 24/7',
      href: '/dashboard/recordings',
      image: '/images/classroom-session.jpg',
    },
    {
      tag: 'Thư viện Học liệu',
      title: 'Giáo trình đóng bộ riêng',
      href: '/documents',
      image: '/images/library-materials.jpg',
    },
    {
      tag: 'Học vụ Tự động',
      title: 'Nhắc lịch ca học qua Gmail',
      href: '/login',
      image: '/images/hero-studio.jpg',
    },
  ],
  galleryEyebrow: 'Không gian đào tạo & thực hành trực tiếp',
  galleryHashtag: 'Lớp Học Thực Chiến TQ Academy',
  galleryImages: [
    '/images/hero-studio.jpg',
    '/images/classroom-session.jpg',
    '/images/library-materials.jpg',
    '/images/hero-studio.jpg',
    '/images/classroom-session.jpg',
    '/images/library-materials.jpg',
    '/images/hero-studio.jpg',
    '/images/classroom-session.jpg',
    '/images/library-materials.jpg',
  ],
  features: [
    {
      icon: 'workspace_premium',
      title: 'Đào tạo Thực chiến',
      text: 'Sửa bài trực tiếp trên lớp',
    },
    {
      icon: 'verified',
      title: 'Lịch học Cố định',
      text: 'Theo ca tuần cùng giảng viên',
    },
    {
      icon: 'video_library',
      title: 'Lưu trữ Video 100%',
      text: 'Xem lại trọn buổi học 24/7',
    },
    {
      icon: 'support_agent',
      title: 'Học vụ & Gmail',
      text: 'Nhắc ca học & giáo trình riêng',
    },
  ],
  academyBannerTitle: 'Khóa Học & Lịch Học',
  documentsBannerTitle: 'Thư Viện Học Liệu',
  contactBannerTitle: 'Liên Hệ Học Vụ',
  contactHeading: 'Kết Nối Cùng Ban Đào Tạo TQ Academy',
  contactSubheading:
    'Để nhận tư vấn chi tiết về lộ trình học thực chiến, lịch khai giảng ca tối hoặc hỗ trợ tài khoản học viên, bạn vui lòng để lại lời nhắn bên dưới.',
}

const CLEAN_EDU_FALLBACKS = [
  '/images/hero-studio.jpg',
  '/images/classroom-session.jpg',
  '/images/library-materials.jpg',
]

function sanitizeLegacyFurniroImage(src: string | undefined, idx = 0): string {
  if (!src || src.includes('/images/furniro/')) {
    return CLEAN_EDU_FALLBACKS[idx % CLEAN_EDU_FALLBACKS.length]
  }
  return src
}

const LEGACY_GENERIC_HERO_TITLES: ReadonlyArray<[string, string]> = [
  ['học thực chiến', 'cùng giảng viên'],
]

function isLegacyGenericHero(line1?: string, line2?: string): boolean {
  const n1 = (line1 || '').trim().toLowerCase()
  const n2 = (line2 || '').trim().toLowerCase()
  return LEGACY_GENERIC_HERO_TITLES.some(([old1, old2]) => n1 === old1 && n2 === old2)
}

export function parsePublicUiCms(rawContent?: string | null): PublicUiCmsConfig {
  if (!rawContent) return DEFAULT_PUBLIC_UI_CMS
  try {
    const parsed = JSON.parse(rawContent) as Partial<PublicUiCmsConfig>
    if (!parsed || typeof parsed !== 'object') return DEFAULT_PUBLIC_UI_CMS
    const rawCategories =
      Array.isArray(parsed.categories) && parsed.categories.length > 0
        ? parsed.categories
        : DEFAULT_PUBLIC_UI_CMS.categories
    const rawRooms =
      Array.isArray(parsed.rooms) && parsed.rooms.length > 0
        ? parsed.rooms
        : DEFAULT_PUBLIC_UI_CMS.rooms
    const rawGallery =
      Array.isArray(parsed.galleryImages) && parsed.galleryImages.length === 9
        ? parsed.galleryImages
        : DEFAULT_PUBLIC_UI_CMS.galleryImages

    const mergedHero = {
      ...DEFAULT_PUBLIC_UI_CMS.hero,
      ...(parsed.hero || {}),
    }
    if (isLegacyGenericHero(parsed.hero?.titleLine1, parsed.hero?.titleLine2)) {
      mergedHero.titleLine1 = DEFAULT_PUBLIC_UI_CMS.hero.titleLine1
      mergedHero.titleLine2 = DEFAULT_PUBLIC_UI_CMS.hero.titleLine2
      mergedHero.description = DEFAULT_PUBLIC_UI_CMS.hero.description
    }
    mergedHero.heroImage = sanitizeLegacyFurniroImage(mergedHero.heroImage, 0)

    return {
      ...DEFAULT_PUBLIC_UI_CMS,
      ...parsed,
      hero: mergedHero,
      categories: rawCategories.map((c, idx) => ({
        ...c,
        image: sanitizeLegacyFurniroImage(c.image, idx),
      })),
      rooms: rawRooms.map((r, idx) => ({
        ...r,
        image: sanitizeLegacyFurniroImage(r.image, idx),
      })),
      galleryImages: rawGallery.map((img, idx) => sanitizeLegacyFurniroImage(img, idx)),
      features:
        Array.isArray(parsed.features) && parsed.features.length > 0
          ? parsed.features
          : DEFAULT_PUBLIC_UI_CMS.features,
    }
  } catch {
    return DEFAULT_PUBLIC_UI_CMS
  }
}
