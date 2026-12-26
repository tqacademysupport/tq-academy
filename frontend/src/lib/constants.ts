export const ROUTES = {
  home: '/',
  login: '/login',
  dashboard: '/dashboard',
  academy: '/academy',
  documents: '/documents',
  dashboard_documents: '/dashboard/documents',
  schedule: '/dashboard/schedule',
  assignments: '/dashboard/assignments',
  grades: '/dashboard/grades',
  certificates: '/dashboard/certificates',
  exams: '/dashboard/exams',
  practice: '/dashboard/practice',
  competency: '/dashboard/competency',
  questions: '/dashboard/questions',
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
  orders: '/dashboard/orders',
  affiliate: '/dashboard/affiliate',
  instructor_schedule: '/dashboard/instructor/schedule',
  instructor_grading: '/dashboard/instructor/grading',
  instructor_exams: '/dashboard/instructor/exams',
  // Admin academic routes
  users: '/dashboard/admin/users',
  admin_courses: '/dashboard/admin/courses',
  admin_schedules: '/dashboard/admin/schedules',
  admin_enrollments: '/dashboard/admin/enrollments',
  admin_certificates: '/dashboard/admin/certificates',
  admin_blog: '/dashboard/admin/blog',
  admin_vouchers: '/dashboard/admin/vouchers',
  admin_operations: '/dashboard/admin/operations',
  admin_referrals: '/dashboard/admin/referrals',
  admin_settings: '/dashboard/admin/settings',
  admin_supports: '/dashboard/admin/supports',
  admin_live_chat: '/dashboard/admin/live-chat',
  admin_analytics: '/dashboard/admin/analytics',
} as const

export interface NavItem {
  label: string
  href?: string
  icon?: string
  iconFill?: boolean
  subItems?: NavItem[]
}

export interface RoleMeta {
  key: 'GUEST' | 'STUDENT' | 'INSTRUCTOR' | 'ADMIN'
  label: string
  shortLabel: string
  badgeClass: string
  icon: string
}

// Khóa có giá hiệu lực (salePrice ?? price) > 0 là khóa có phí.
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
      badgeClass: 'bg-[#0E7A5F]/15 text-[#0E7A5F] dark:text-[#6EE7B7] border-[#0E7A5F]/30',
      icon: 'cast_for_education',
    }
  }
  if (role === 'GUEST') {
    return {
      key: 'GUEST',
      label: 'Tài khoản mới',
      shortLabel: 'Khách hàng',
      badgeClass: 'bg-slate-500/15 text-slate-500 border-slate-500/30',
      icon: 'person',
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
  { label: 'Thi thử & Kiểm tra', href: ROUTES.exams, icon: 'quiz' },
  { label: 'Luyện tập cá nhân', href: ROUTES.practice, icon: 'school' },
  { label: 'Điểm số của tôi', href: ROUTES.grades, icon: 'grading' },
  { label: 'Chứng nhận của tôi', href: ROUTES.certificates, icon: 'workspace_premium' },
  { label: 'Lớp học của tôi', href: ROUTES.my_courses, icon: 'local_library' },
  { label: 'Video buổi học', href: ROUTES.recordings, icon: 'video_library' },
  { label: 'Xin vắng mặt', href: ROUTES.attendance, icon: 'event_busy' },
  { label: 'Tài liệu học tập', href: ROUTES.dashboard_documents, icon: 'folder_copy' },
]

export const MENU_STUDENT_ACADEMIC: NavItem[] = [
  { label: 'Hỏi đáp học tập', href: ROUTES.questions, icon: 'help_center' },
  { label: 'Đơn hàng của tôi', href: ROUTES.orders, icon: 'receipt_long' },
  { label: 'Bài viết học thuật', href: ROUTES.blog, icon: 'article' },
  { label: 'Thông báo & Hỗ trợ', href: ROUTES.notifications, icon: 'campaign' },
  { label: 'Giới thiệu bạn bè', href: ROUTES.affiliate, icon: 'handshake' },
]

export const MENU_INSTRUCTOR_TEACH: NavItem[] = [
  { label: 'Tổng quan Giảng dạy', href: ROUTES.dashboard, icon: 'dashboard' },
  { label: 'Lịch dạy Hôm nay', href: ROUTES.instructor_schedule, icon: 'event_available' },
  { label: 'Chấm bài & Sổ điểm', href: ROUTES.instructor_grading, icon: 'grading' },
  { label: 'Đề thi & Câu hỏi', href: ROUTES.instructor_exams, icon: 'quiz' },
  { label: 'Hỏi đáp học viên', href: ROUTES.questions, icon: 'help_center' },
  { label: 'Quản lý Ca học', href: ROUTES.admin_schedules, icon: 'calendar_view_week' },
  { label: 'Video buổi học (Recording)', href: ROUTES.recordings, icon: 'video_library' },
  { label: 'Duyệt đơn xin vắng', href: ROUTES.attendance, icon: 'fact_check' },
  { label: 'Đăng tài liệu học thuật', href: ROUTES.dashboard_documents, icon: 'upload_file' },
  { label: 'Quản lý Học viên', href: ROUTES.admin_enrollments, icon: 'assignment_ind' },
  { label: 'Giáo trình & Khóa học', href: ROUTES.admin_courses, icon: 'play_lesson' },
]

export const MENU_INSTRUCTOR_CAMPUS: NavItem[] = [
  { label: 'Bài viết học thuật', href: ROUTES.blog, icon: 'article' },
  { label: 'Thông báo học vụ', href: ROUTES.notifications, icon: 'campaign' },
]

export const MENU_ADMIN_ACADEMIC: NavItem[] = [
  { label: 'Tổng quan Học viện', href: ROUTES.dashboard, icon: 'dashboard' },
  { label: 'Khóa học & Giáo trình', href: ROUTES.admin_courses, icon: 'play_lesson' },
  { label: 'Quản lý Ca học', href: ROUTES.admin_schedules, icon: 'calendar_view_week' },
  { label: 'Video buổi học (Recording)', href: ROUTES.recordings, icon: 'video_library' },
  { label: 'Duyệt đơn xin vắng', href: ROUTES.attendance, icon: 'fact_check' },
  { label: 'Đăng tài liệu học thuật', href: ROUTES.dashboard_documents, icon: 'upload_file' },
  { label: 'Ghi danh & Tiến độ', href: ROUTES.admin_enrollments, icon: 'assignment_ind' },
  { label: 'Quản lý Chứng nhận', href: ROUTES.admin_certificates, icon: 'workspace_premium' },
  { label: 'Chấm bài & Sổ điểm', href: ROUTES.instructor_grading, icon: 'grading' },
  { label: 'Đề thi & Câu hỏi', href: ROUTES.instructor_exams, icon: 'quiz' },
  { label: 'Hỏi đáp học viên', href: ROUTES.questions, icon: 'help_center' },
  { label: 'Lịch dạy Toàn trường', href: ROUTES.instructor_schedule, icon: 'event_available' },
  { label: 'Học viên & Giảng viên', href: ROUTES.users, icon: 'groups' },
]

export const MENU_ADMIN_OPERATIONS: NavItem[] = [
  { label: 'Đơn hàng, Doanh thu & Vận hành', href: ROUTES.admin_operations, icon: 'monitoring' },
  { label: 'Mã ưu đãi học phí', href: ROUTES.admin_vouchers, icon: 'local_activity' },
  { label: 'Hoa hồng giới thiệu', href: ROUTES.admin_referrals, icon: 'handshake' },
  { label: 'Bài viết học thuật', href: ROUTES.admin_blog, icon: 'edit_document' },
  { label: 'Hỗ trợ học vụ', href: ROUTES.admin_supports, icon: 'contact_support' },
  { label: 'Live Chat tư vấn', href: ROUTES.admin_live_chat, icon: 'forum' },
  { label: 'Cài đặt Trường học', href: ROUTES.admin_settings, icon: 'settings_applications' },
]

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


// --- 3 PORTAL LMS TÁCH BIỆT (Admin / Teacher / Student) ---

export interface PortalSection {
  id: string
  title: string
  collapsible?: boolean
  defaultCollapsed?: boolean
  items: NavItem[]
}

export interface PortalMeta {
  key: 'ADMIN' | 'INSTRUCTOR' | 'STUDENT'
  name: string
  accent: string
  badgeClass: string
  sections: PortalSection[]
}

export const PORTAL_ADMIN: PortalMeta = {
  key: 'ADMIN',
  name: 'Quản trị đào tạo',
  accent: '#086FB5',
  badgeClass: 'bg-[#EAF2FF] text-[#086FB5] border-[#C5DFF8] dark:bg-[#132A47] dark:text-[#8EC5FF] dark:border-[#244975]',
  sections: [
    {
      id: 'admin_exec',
      title: 'Điều hành',
      items: [
        { label: 'Tổng quan', href: ROUTES.dashboard, icon: 'space_dashboard' },
        { label: 'Phân tích học tập', href: ROUTES.admin_analytics, icon: 'insights' },
      ],
    },
    {
      id: 'admin_core',
      title: 'Học vụ & Lớp học',
      items: [
        { label: 'Lịch & Lớp học', href: ROUTES.admin_schedules, icon: 'calendar_month' },
        { label: 'Duyệt đơn vắng', href: ROUTES.attendance, icon: 'task_alt' },
        { label: 'Học viên & Giảng viên', href: ROUTES.users, icon: 'groups' },
        { label: 'Lịch dạy toàn trường', href: ROUTES.instructor_schedule, icon: 'event_note' },
      ],
    },
    {
      id: 'admin_academic',
      title: 'Đào tạo & Khảo thí',
      collapsible: true,
      defaultCollapsed: true,
      items: [
        { label: 'Khóa học & Giáo trình', href: ROUTES.admin_courses, icon: 'menu_book' },
        { label: 'Chấm bài & Điểm', href: ROUTES.instructor_grading, icon: 'grading' },
        { label: 'Đề thi & Câu hỏi', href: ROUTES.instructor_exams, icon: 'quiz' },
        { label: 'Năng lực & Khảo thí', href: ROUTES.competency, icon: 'analytics' },
        { label: 'Chứng nhận', href: ROUTES.admin_certificates, icon: 'workspace_premium' },
        { label: 'Video buổi học', href: ROUTES.recordings, icon: 'smart_display' },
        { label: 'Tài liệu', href: ROUTES.dashboard_documents, icon: 'folder_open' },
        { label: 'Hỏi đáp học viên', href: ROUTES.questions, icon: 'forum' },
      ],
    },
    {
      id: 'admin_ops',
      title: 'Vận hành & Hệ thống',
      collapsible: true,
      defaultCollapsed: true,
      items: [
        { label: 'Đơn hàng & Doanh thu', href: ROUTES.admin_operations, icon: 'monitoring' },
        { label: 'Mã ưu đãi', href: ROUTES.admin_vouchers, icon: 'confirmation_number' },
        { label: 'Hoa hồng giới thiệu', href: ROUTES.admin_referrals, icon: 'handshake' },
        { label: 'Bài viết', href: ROUTES.admin_blog, icon: 'article' },
        { label: 'Hỗ trợ học vụ', href: ROUTES.admin_supports, icon: 'support_agent' },
        { label: 'Trò chuyện tư vấn', href: ROUTES.admin_live_chat, icon: 'chat_bubble' },
        { label: 'Cài đặt trường', href: ROUTES.admin_settings, icon: 'tune' },
      ],
    },
  ],
}

export const PORTAL_TEACHER: PortalMeta = {
  key: 'INSTRUCTOR',
  name: 'Cổng Giảng viên',
  accent: '#0E7A5F',
  badgeClass: 'bg-[#E9F7F3] text-[#0E7A5F] border-[#BCE6D9] dark:bg-[#0E2F27] dark:text-[#6EE7B7] dark:border-[#1E594A]',
  sections: [
    {
      id: 'inst_teach',
      title: 'Giảng dạy',
      items: [
        { label: 'Tổng quan', href: ROUTES.dashboard, icon: 'space_dashboard' },
        { label: 'Lịch dạy & Lớp học', href: ROUTES.instructor_schedule, icon: 'event_note' },
        { label: 'Giáo án & Khóa học', href: ROUTES.admin_courses, icon: 'menu_book' },
      ],
    },
    {
      id: 'inst_exam',
      title: 'Khảo thí & Chấm điểm',
      items: [
        { label: 'Chấm bài & Sổ điểm', href: ROUTES.instructor_grading, icon: 'grading' },
        { label: 'Đề thi & Câu hỏi', href: ROUTES.instructor_exams, icon: 'quiz' },
        { label: 'Năng lực & Khảo thí', href: ROUTES.competency, icon: 'analytics' },
      ],
    },
    {
      id: 'inst_class',
      title: 'Lớp học & Hỗ trợ',
      collapsible: true,
      defaultCollapsed: true,
      items: [
        { label: 'Quản lý ca học', href: ROUTES.admin_schedules, icon: 'calendar_month' },
        { label: 'Duyệt đơn vắng', href: ROUTES.attendance, icon: 'task_alt' },
        { label: 'Video buổi học', href: ROUTES.recordings, icon: 'smart_display' },
        { label: 'Hỏi đáp học viên', href: ROUTES.questions, icon: 'forum' },
      ],
    },
    {
      id: 'inst_material',
      title: 'Phân tích & Học liệu',
      collapsible: true,
      defaultCollapsed: true,
      items: [
        { label: 'Phân tích học tập', href: ROUTES.admin_analytics, icon: 'insights' },
        { label: 'Tài liệu học thuật', href: ROUTES.dashboard_documents, icon: 'folder_open' },
        { label: 'Thông báo học vụ', href: ROUTES.notifications, icon: 'campaign' },
        { label: 'Bài viết', href: ROUTES.blog, icon: 'article' },
      ],
    },
  ],
}

export const PORTAL_STUDENT: PortalMeta = {
  key: 'STUDENT',
  name: 'Cổng Học viên',
  accent: '#086FB5',
  badgeClass: 'bg-[#EAF2FF] text-[#086FB5] border-[#C5DFF8] dark:bg-[#10283F] dark:text-[#8EC5FF] dark:border-[#244975]',
  sections: [
    {
      id: 'stu_learn',
      title: 'Học tập',
      items: [
        { label: 'Tổng quan', href: ROUTES.dashboard, icon: 'space_dashboard' },
        { label: 'Lịch học của tôi', href: ROUTES.schedule, icon: 'calendar_month' },
        { label: 'Lớp học của tôi', href: ROUTES.my_courses, icon: 'local_library' },
        { label: 'Bài tập', href: ROUTES.assignments, icon: 'assignment' },
        { label: 'Xin vắng mặt', href: ROUTES.attendance, icon: 'event_busy' },
      ],
    },
    {
      id: 'stu_exam',
      title: 'Khảo thí & Kết quả',
      items: [
        { label: 'Thi thử & Kiểm tra', href: ROUTES.exams, icon: 'quiz' },
        { label: 'Luyện tập cá nhân', href: ROUTES.practice, icon: 'school' },
        { label: 'Bảng điểm', href: ROUTES.grades, icon: 'grading' },
        { label: 'Hồ sơ năng lực', href: ROUTES.competency, icon: 'analytics' },
        { label: 'Chứng nhận', href: ROUTES.certificates, icon: 'workspace_premium' },
        { label: 'Phân tích học tập', href: ROUTES.admin_analytics, icon: 'insights' },
      ],
    },
    {
      id: 'stu_support',
      title: 'Học liệu & Hỗ trợ',
      collapsible: true,
      defaultCollapsed: true,
      items: [
        { label: 'Video buổi học', href: ROUTES.recordings, icon: 'smart_display' },
        { label: 'Tài liệu học tập', href: ROUTES.dashboard_documents, icon: 'folder_open' },
        { label: 'Hỏi đáp học tập', href: ROUTES.questions, icon: 'forum' },
        { label: 'Đơn hàng của tôi', href: ROUTES.orders, icon: 'receipt_long' },
        { label: 'Thông báo & Hỗ trợ', href: ROUTES.notifications, icon: 'campaign' },
        { label: 'Bài viết', href: ROUTES.blog, icon: 'article' },
        { label: 'Giới thiệu bạn bè', href: ROUTES.affiliate, icon: 'handshake' },
      ],
    },
  ],
}

export function getPortalMeta(roleKey?: string | null): PortalMeta {
  if (roleKey === 'ADMIN') return PORTAL_ADMIN
  if (roleKey === 'INSTRUCTOR') return PORTAL_TEACHER
  return PORTAL_STUDENT
}

export const PROFILE_PAGE_TITLE = { href: ROUTES.profile, label: 'Hồ sơ cá nhân' }
