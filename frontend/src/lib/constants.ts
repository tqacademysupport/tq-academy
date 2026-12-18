export const ROUTES = {
  home: '/',
  login: '/login',
  dashboard: '/dashboard',
  academy: '/academy',
  documents: '/documents',
  dashboard_documents: '/dashboard/documents',
  schedule: '/dashboard/schedule',
  assignments: '/dashboard/assignments',
  recordings: '/dashboard/recordings',
  attendance: '/dashboard/attendance',
  courses: '/dashboard/courses',
  my_courses: '/dashboard/my-courses',
  blog: '/dashboard/blog',
  profile: '/dashboard/profile',
  contact: '/contact',
  about: '/about',
  terms: '/terms',
  privacy: '/privacy',
  notifications: '/dashboard/notifications',
  instructor_schedule: '/dashboard/instructor/schedule',
  // Admin academic routes
  users: '/dashboard/admin/users',
  admin_courses: '/dashboard/admin/courses',
  admin_schedules: '/dashboard/admin/schedules',
  admin_enrollments: '/dashboard/admin/enrollments',
  admin_blog: '/dashboard/admin/blog',
  admin_vouchers: '/dashboard/admin/vouchers',
  admin_settings: '/dashboard/admin/settings',
  admin_supports: '/dashboard/admin/supports',
  admin_live_chat: '/dashboard/admin/live-chat',
  // Legacy aliases kept mapped to academic routes so existing imports stay safe
  services: '/academy',
  orders: '/dashboard/my-courses',
  resources: '/academy',
  my_resources: '/dashboard/my-courses',
  tiktok: '/academy',
  facebook: '/academy',
  google: '/academy',
  instagram: '/academy',
  youtube: '/academy',
  ads_tiktok: '/academy',
  ads_facebook: '/academy',
  ads_google: '/academy',
  admin_services: '/dashboard/admin/courses',
  admin_orders: '/dashboard/admin/enrollments',
  admin_agencies: '/dashboard/admin/users',
  admin_resources: '/dashboard/admin/courses',
  admin_resource_orders: '/dashboard/admin/enrollments',
  admin_referrals: '/dashboard/admin/users',
  api_docs: '/academy',
  upgrade: '/dashboard/courses',
  affiliate: '/dashboard',
  ktv_orders: '/dashboard',
} as const

export interface NavItem {
  label: string
  href?: string
  icon?: string
  iconFill?: boolean
  subItems?: NavItem[]
}

export interface RoleMeta {
  key: 'STUDENT' | 'INSTRUCTOR' | 'ADMIN'
  label: string
  shortLabel: string
  badgeClass: string
  icon: string
}

export const CONTACT_TO_ENROLL_LABEL = 'Liên hệ để đăng ký'

// Khóa có giá hiệu lực (salePrice ?? price) > 0 không tự ghi danh được, phải liên hệ.
export function isPaidCourse(course: { salePrice?: number | null; price?: number | null }): boolean {
  return Number(course.salePrice ?? course.price ?? 0) > 0
}

export function canSelfEnroll(role?: string | null): boolean {
  return role === 'HOC_VIEN' || role === 'USER'
}

export function getAcademicRoleMeta(role?: string | null): RoleMeta {
  if (role === 'ADMIN') {
    return {
      key: 'ADMIN',
      label: 'Ban Đào tạo',
      shortLabel: 'Quản trị',
      badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      icon: 'admin_panel_settings',
    }
  }
  if (role === 'INSTRUCTOR') {
    return {
      key: 'INSTRUCTOR',
      label: 'Giảng viên',
      shortLabel: 'Giảng viên',
      badgeClass: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
      icon: 'cast_for_education',
    }
  }
  return {
    key: 'STUDENT',
    label: 'Học viên',
    shortLabel: 'Học viên',
    badgeClass: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
    icon: 'school',
  }
}

// --- MENU THEO TỪNG VAI TRÒ (THUẦN HỌC THUẬT, KHÔNG CHỒNG CHÉO) ---

export const MENU_STUDENT_STUDY: NavItem[] = [
  { label: 'Tổng quan Học tập', href: ROUTES.dashboard, icon: 'dashboard' },
  { label: 'Lịch học của tôi', href: ROUTES.schedule, icon: 'calendar_month' },
  { label: 'Bài tập của tôi', href: ROUTES.assignments, icon: 'assignment' },
  { label: 'Lớp học của tôi', href: ROUTES.my_courses, icon: 'local_library' },
  { label: 'Video buổi học', href: ROUTES.recordings, icon: 'video_library' },
  { label: 'Xin vắng mặt', href: ROUTES.attendance, icon: 'event_busy' },
  { label: 'Tài liệu học tập', href: ROUTES.dashboard_documents, icon: 'folder_copy' },
  { label: 'Khóa học & Ghi danh', href: ROUTES.courses, icon: 'menu_book' },
]

export const MENU_STUDENT_ACADEMIC: NavItem[] = [
  { label: 'Bài viết học thuật', href: ROUTES.blog, icon: 'article' },
  { label: 'Thông báo & Hỗ trợ', href: ROUTES.notifications, icon: 'campaign' },
]

export const MENU_INSTRUCTOR_TEACH: NavItem[] = [
  { label: 'Tổng quan Giảng dạy', href: ROUTES.dashboard, icon: 'dashboard' },
  { label: 'Lịch dạy Hôm nay', href: ROUTES.instructor_schedule, icon: 'event_available' },
  { label: 'Quản lý Ca học', href: ROUTES.admin_schedules, icon: 'calendar_view_week' },
  { label: 'Xếp lớp & Ca học', href: ROUTES.schedule, icon: 'calendar_month' },
  { label: 'Video buổi học (Recording)', href: ROUTES.recordings, icon: 'video_library' },
  { label: 'Duyệt đơn xin vắng', href: ROUTES.attendance, icon: 'fact_check' },
  { label: 'Đăng tài liệu học thuật', href: ROUTES.dashboard_documents, icon: 'upload_file' },
  { label: 'Quản lý Học viên', href: ROUTES.admin_enrollments, icon: 'assignment_ind' },
  { label: 'Giáo trình & Khóa học', href: ROUTES.admin_courses, icon: 'play_lesson' },
]

export const MENU_INSTRUCTOR_CAMPUS: NavItem[] = [
  { label: 'Cổng Học viện', href: ROUTES.academy, icon: 'account_balance' },
  { label: 'Bài viết học thuật', href: ROUTES.blog, icon: 'article' },
  { label: 'Thông báo học vụ', href: ROUTES.notifications, icon: 'campaign' },
]

export const MENU_ADMIN_ACADEMIC: NavItem[] = [
  { label: 'Tổng quan Học viện', href: ROUTES.dashboard, icon: 'dashboard' },
  { label: 'Khóa học & Giáo trình', href: ROUTES.admin_courses, icon: 'play_lesson' },
  { label: 'Quản lý Ca học', href: ROUTES.admin_schedules, icon: 'calendar_view_week' },
  { label: 'Xếp lớp & Ca học', href: ROUTES.schedule, icon: 'calendar_month' },
  { label: 'Video buổi học (Recording)', href: ROUTES.recordings, icon: 'video_library' },
  { label: 'Duyệt đơn xin vắng', href: ROUTES.attendance, icon: 'fact_check' },
  { label: 'Đăng tài liệu học thuật', href: ROUTES.dashboard_documents, icon: 'upload_file' },
  { label: 'Ghi danh & Tiến độ', href: ROUTES.admin_enrollments, icon: 'assignment_ind' },
  { label: 'Lịch dạy Toàn trường', href: ROUTES.instructor_schedule, icon: 'event_available' },
  { label: 'Học viên & Giảng viên', href: ROUTES.users, icon: 'groups' },
]

export const MENU_ADMIN_OPERATIONS: NavItem[] = [
  { label: 'Mã ưu đãi học phí', href: ROUTES.admin_vouchers, icon: 'local_activity' },
  { label: 'Bài viết học thuật', href: ROUTES.admin_blog, icon: 'edit_document' },
  { label: 'Hỗ trợ học vụ', href: ROUTES.admin_supports, icon: 'contact_support' },
  { label: 'Live Chat tư vấn', href: ROUTES.admin_live_chat, icon: 'forum' },
  { label: 'Cài đặt Trường học', href: ROUTES.admin_settings, icon: 'settings_applications' },
]

// Backwards-compatible exports
export const MENU_FINANCE: NavItem[] = MENU_STUDENT_STUDY
export const MENU_SERVICES: NavItem[] = MENU_STUDENT_ACADEMIC
export const MENU_SOCIAL: NavItem[] = []
export const MENU_UTILITIES: NavItem[] = MENU_ADMIN_ACADEMIC
export const MENU_INSTRUCTOR: NavItem[] = MENU_INSTRUCTOR_TEACH

export const SIDEBAR_FOOTER_ITEMS: NavItem[] = [
  { label: 'Hồ sơ cá nhân', href: ROUTES.profile, icon: 'manage_accounts' },
  { label: 'Đăng xuất', href: ROUTES.login, icon: 'logout' },
]

export const TOP_NAV_ITEMS: NavItem[] = [
  { label: 'Trang chủ', href: ROUTES.home, icon: 'home' },
  { label: 'Khóa học', href: ROUTES.academy, icon: 'school' },
  { label: 'Tài liệu', href: ROUTES.documents, icon: 'folder_copy' },
  { label: 'Liên hệ', href: ROUTES.contact, icon: 'contact_support' },
]

export const FOOTER_LINKS = [
  { label: 'Khóa học', href: ROUTES.academy },
  { label: 'Tài liệu học tập', href: ROUTES.documents },
  { label: 'Về trung tâm', href: ROUTES.about },
  { label: 'Điều khoản', href: ROUTES.terms },
  { label: 'Bảo mật', href: ROUTES.privacy },
  { label: 'Liên hệ', href: ROUTES.contact },
]
