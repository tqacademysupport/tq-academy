import type { ReactNode } from 'react'

/**
 * Bộ icon Duotone 2 lớp cho LMS: lớp nền (fill currentColor, độ mờ thấp) + lớp nét (stroke 1.75, đầu nét tròn).
 * Không phụ thuộc font icon nên không bị nhảy chữ khi tải.
 */

type Glyph = { f?: ReactNode; s: ReactNode }

const GLYPHS: Record<string, Glyph> = {
  space_dashboard: {
    f: (<><rect x="3" y="3" width="8" height="10" rx="2" /><rect x="13" y="10" width="8" height="11" rx="2" /></>),
    s: (<><rect x="3" y="3" width="8" height="10" rx="2" /><rect x="13" y="3" width="8" height="5" rx="2" /><rect x="13" y="10" width="8" height="11" rx="2" /><rect x="3" y="15" width="8" height="6" rx="2" /></>),
  },
  insights: {
    f: <path d="M3 21V17l6-6 4 3 8-9v15z" />,
    s: <path d="M3 17l6-6 4 3 8-9M3 21h18M17 5h4v4" />,
  },
  calendar_month: {
    f: <rect x="3" y="5" width="18" height="16" rx="3" />,
    s: <path d="M6 5h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM8 3v4M16 3v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01" />,
  },
  task_alt: {
    f: <circle cx="12" cy="12" r="9" />,
    s: <path d="M21 12a9 9 0 1 1-4.2-7.6M8 12l3 3 9-9" />,
  },
  groups: {
    f: <><circle cx="9" cy="8" r="3.5" /><circle cx="17.5" cy="9" r="2.5" /></>,
    s: <path d="M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.3 2.9-5.5 6.5-5.5s6.5 2.2 6.5 5.5M17.5 11.5a2.5 2.5 0 1 0 0-5M18 14.5c2 .4 3.5 2 3.5 4.5" />,
  },
  event_note: {
    f: <rect x="3" y="5" width="18" height="16" rx="3" />,
    s: <path d="M6 5h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM8 3v4M16 3v4M3 10h18M7.5 14h9M7.5 17.5h5" />,
  },
  menu_book: {
    f: <path d="M12 6.5c-2.7-1.6-5.7-1.9-9-1v13c3.3-.9 6.3-.6 9 1z" />,
    s: <path d="M12 6.5c-2.7-1.6-5.7-1.9-9-1v13c3.3-.9 6.3-.6 9 1 2.7-1.6 5.7-1.9 9-1v-13c-3.3-.9-6.300-.6-9 1zM12 6.500v13" />,
  },
  grading: {
    f: <rect x="4" y="4" width="16" height="17" rx="3" />,
    s: <path d="M9 4h6v3H9zM7 4h-0a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3M8.500 14l2 2 4.500-5" />,
  },
  quiz: {
    f: <circle cx="12" cy="12" r="9" />,
    s: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.500 9.500a2.600 2.600 0 1 1 3.800 2.300c-.800.400-1.300 1-1.300 1.900M12 17h.01" />,
  },
  workspace_premium: {
    f: <circle cx="12" cy="9" r="6" />,
    s: <path d="M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.500 14l-1.500 7 5-2.500 5 2.500-1.500-7M12 6.500l.9 1.800 2 .3-1.400 1.400.3 2-1.800-.9-1.800.9.3-2-1.400-1.400 2-.3z" />,
  },
  smart_display: {
    f: <rect x="3" y="5" width="18" height="14" rx="3" />,
    s: <path d="M6 5h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM10 9.500v5l4.500-2.500z" />,
  },
  folder_open: {
    f: <path d="M3 8a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
    s: <path d="M3 8a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 11h18" />,
  },
  forum: {
    f: <path d="M3 5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H8l-4 3.500V13a2 2 0 0 1-1-1.700z" />,
    s: <path d="M3 5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H8l-4 3.500V5M19 9h0a2 2 0 0 1 2 2v9l-3.500-3H12a2 2 0 0 1-2-2v-1" />,
  },
  monitoring: {
    f: <rect x="3" y="4" width="18" height="13" rx="3" />,
    s: <path d="M6 4h12a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM7 13l3-3 3 2 4-4M8 21h8M12 17v4" />,
  },
  confirmation_number: {
    f: <path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z" />,
    s: <path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14 7v2M14 11v2M14 15v2" />,
  },
  handshake: {
    f: <path d="M12 20s-7.500-4.500-7.500-10.200A4.200 4.200 0 0 1 12 7.500a4.200 4.200 0 0 1 7.500 2.300C19.500 15.500 12 20 12 20z" />,
    s: <path d="M12 20s-7.500-4.500-7.500-10.200A4.200 4.200 0 0 1 12 7.500a4.200 4.200 0 0 1 7.500 2.300C19.500 15.500 12 20 12 20z" />,
  },
  article: {
    f: <rect x="4" y="3" width="16" height="18" rx="3" />,
    s: <path d="M7 3h10a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM8 8h8M8 12h8M8 16h5" />,
  },
  support_agent: {
    f: <circle cx="12" cy="11" r="7" />,
    s: <path d="M5 12v-1a7 7 0 0 1 14 0v1M5 12h1.500v4H5a1 1 0 0 1-1-1v-2a1 1 0 0 1 1-1zM19 12h-1.500v4H19a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1zM18 16c0 2.500-2.500 3.500-6 3.500" />,
  },
  chat_bubble: {
    f: <path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />,
    s: <path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />,
  },
  tune: {
    f: <><circle cx="9" cy="7" r="2.500" /><circle cx="15" cy="17" r="2.500" /></>,
    s: <path d="M3 7h3.500M11.500 7H21M3 17h8.500M17.500 17H21M9 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM15 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z" />,
  },
  local_library: {
    f: <path d="M2.500 9L12 4.500 21.500 9 12 13.500z" />,
    s: <path d="M2.500 9L12 4.500 21.500 9 12 13.500zM6.500 11.500V16c0 1.500 2.500 3 5.500 3s5.500-1.500 5.500-3v-4.500M21.500 9v5" />,
  },
  school: {
    f: <path d="M2.500 9L12 4.500 21.500 9 12 13.500z" />,
    s: <path d="M2.500 9L12 4.500 21.500 9 12 13.500zM6.500 11.500V16c0 1.500 2.500 3 5.500 3s5.500-1.500 5.500-3v-4.500M21.500 9v5" />,
  },
  assignment: {
    f: <rect x="4" y="4" width="16" height="17" rx="3" />,
    s: <path d="M9 4h6v3H9zM7 4a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3M8 12h8M8 16h5" />,
  },
  event_busy: {
    f: <rect x="3" y="5" width="18" height="16" rx="3" />,
    s: <path d="M6 5h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM8 3v4M16 3v4M3 10h18M10 13.500l4 4M14 13.500l-4 4" />,
  },
  receipt_long: {
    f: <path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z" />,
    s: <path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6M9 16h3" />,
  },
  campaign: {
    f: <path d="M4 10v4l12 5V5z" />,
    s: <path d="M4 10v4l12 5V5zM4 10H3M7 14.500l1 4.500h2.500l-.8-3.500M19.500 9.500a4 4 0 0 1 0 5" />,
  },
  manage_accounts: {
    f: <circle cx="9" cy="8" r="3.500" />,
    s: <path d="M9 11.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20c0-3.300 2.900-5.500 6.500-5.500 1.100 0 2.100.2 3 .6M18 20a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM18 13v1.500M18 20.500V22M21 16.500l-1.300.8M16.300 19.200L15 20M21 20l-1.300-.8M16.300 16.800L15 16" />,
  },
  logout: {
    f: <path d="M4 4h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4z" />,
    s: <path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9" />,
  },
  bolt: {
    f: <path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
    s: <path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
  },
  dock_to_left: {
    f: <path d="M4 5a2 2 0 0 1 2-2h3v18H6a2 2 0 0 1-2-2z" />,
    s: <path d="M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 3v18M16 9.500L13.500 12l2.500 2.500" />,
  },
  dock_to_right: {
    f: <path d="M20 5a2 2 0 0 0-2-2h-3v18h3a2 2 0 0 0 2-2z" />,
    s: <path d="M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM15 3v18M8 9.500l2.500 2.500L8 14.500" />,
  },
  close: { s: <path d="M6 6l12 12M18 6L6 18" /> },
  folder_copy: {
    f: <path d="M7 7a2 2 0 0 1 2-2h3l2 2h5a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z" />,
    s: <path d="M4 8v10a2 2 0 0 0 2 2h12M7 7a2 2 0 0 1 2-2h3l2 2h5a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z" />,
  },
  help_center: {
    f: <circle cx="12" cy="12" r="9" />,
    s: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.500a2.600 2.600 0 1 1 3.800 2.300c-.8.400-1.300 1-1.300 1.700M12 17h.01" />,
  },
  history: {
    f: <circle cx="12" cy="12" r="8" />,
    s: <path d="M3.500 12a8.500 8.500 0 1 0 2.600-6.100L3.500 8.500M3.500 4v4.500H8M12 7.500V12l3 2" />,
  },
  expand_less: { s: <path d="M6 15l6-6 6 6" /> },
  cast_for_education: {
    f: <rect x="3" y="5" width="18" height="12" rx="3" />,
    s: <path d="M6 5h12a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6M3 21h.01M3 17a4 4 0 0 1 4 4M3 13a8 8 0 0 1 8 8" />,
  },
  fact_check: {
    f: <rect x="3" y="4" width="18" height="16" rx="3" />,
    s: <path d="M6 4h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM8 9l1.500 1.500L12 8M14 9.500h4M8 15l1.500 1.500L12 14M14 15.500h4" />,
  },
  library_add: {
    f: <rect x="7" y="3" width="14" height="14" rx="3" />,
    s: <path d="M4 7v11a3 3 0 0 0 3 3h11M10 3h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-8a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM14 7v6M11 10h6" />,
  },
  expand_more: { s: <path d="M6 9l6 6 6-6" /> },
  chevron_right: { s: <path d="M9 6l6 6-6 6" /> },
  arrow_forward: { s: <path d="M5 12h14M13 6l6 6-6 6" /> },
  search: {
    f: <circle cx="11" cy="11" r="7" />,
    s: <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4" />,
  },
  videocam: {
    f: <rect x="3" y="6" width="13" height="12" rx="3" />,
    s: <path d="M6 6h7a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3zM16 10.500l5-3v9l-5-3" />,
  },
  link_off: {
    s: <path d="M9.500 14.500l-2 2a3.500 3.500 0 0 1-5-5l2-2M14.500 9.500l2-2a3.500 3.500 0 0 1 5 5l-2 2M4 4l16 16" />,
  },
  add: { s: <path d="M12 5v14M5 12h14" /> },
  refresh: { s: <path d="M20 11a8 8 0 0 0-14.500-3.500M4 4v4h4M4 13a8 8 0 0 0 14.500 3.500M20 20v-4h-4" /> },
  light_mode: {
    f: <circle cx="12" cy="12" r="4.5" />,
    s: <path d="M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />,
  },
  dark_mode: {
    f: <path d="M20 14.5A8 8 0 0 1 9.5 4a8.2 8.2 0 1 0 10.5 10.5z" />,
    s: <path d="M20 14.5A8 8 0 0 1 9.5 4a8.2 8.2 0 1 0 10.5 10.5z" />,
  },
  notifications: {
    f: <path d="M18 16v-5a6 6 0 1 0-12 0v5l-2 2h16l-2-2z" />,
    s: <path d="M18 16v-5a6 6 0 1 0-12 0v5l-2 2h16l-2-2zM9.8 18a2.3 2.3 0 0 0 4.4 0" />,
  },
  menu: { s: <path d="M4 7h16M4 12h16M4 17h16" /> },
  arrow_back: { s: <path d="M19 12H5M11 6l-6 6 6 6" /> },
  account_circle: {
    f: <circle cx="12" cy="12" r="9" />,
    s: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6.8 18.7a6.2 6.2 0 0 1 10.4 0" />,
  },
  analytics: {
    f: <><rect x="4" y="13" width="4" height="7" rx="1.2" /><rect x="10" y="9" width="4" height="11" rx="1.2" /><rect x="16" y="4" width="4" height="16" rx="1.2" /></>,
    s: <path d="M4 13h4v7H4zM10 9h4v11h-4zM16 4h4v16h-4zM3 20h18" />,
  },
  bar_chart: {
    f: <><rect x="4" y="12" width="4" height="8" rx="1" /><rect x="10" y="7" width="4" height="13" rx="1" /><rect x="16" y="10" width="4" height="10" rx="1" /></>,
    s: <path d="M4 12h4v8H4zM10 7h4v13h-4zM16 10h4v10h-4z" />,
  },
  warning: {
    f: <path d="M12 3.5L2.8 19.5h18.4z" />,
    s: <path d="M10.6 4.4L3 17.6A1.6 1.6 0 0 0 4.4 20h15.2a1.6 1.6 0 0 0 1.4-2.4L13.4 4.4a1.6 1.6 0 0 0-2.8 0zM12 9.5v4.5M12 17h.01" />,
  },
  check_circle: {
    f: <circle cx="12" cy="12" r="9" />,
    s: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 12.3l2.3 2.3 4.8-5.1" />,
  },
  info: {
    f: <circle cx="12" cy="12" r="9" />,
    s: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01" />,
  },
  pending_actions: {
    f: <rect x="4" y="4" width="14" height="17" rx="3" />,
    s: <path d="M9 4h4v2.5H9zM7 4a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h4.5M18 11V7a3 3 0 0 0-3-3h-2M17 21a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM17 15v2l1.3 1" />,
  },
  event_available: {
    f: <rect x="3" y="5" width="18" height="16" rx="3" />,
    s: <path d="M6 5h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM8 3v4M16 3v4M3 10h18M9 15.2l2 2 4.2-4.2" />,
  },
  schedule: {
    f: <circle cx="12" cy="12" r="9" />,
    s: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.2 2" />,
  },
  open_in_new: {
    s: <path d="M14 5h5v5M19 5l-9 9M10 6H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" />,
  },
  lock: {
    f: <rect x="5" y="10" width="14" height="10" rx="2.5" />,
    s: <path d="M7.5 10h9a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 17.5v-5A2.5 2.5 0 0 1 7.5 10zM8.5 10V7.5a3.5 3.5 0 0 1 7 0V10" />,
  },
  inbox: {
    f: <path d="M4 13h4.5l1.5 2.5h4l1.5-2.5H20v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />,
    s: <path d="M5.5 5h13L20 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-5zM4 13h4.5l1.5 2.5h4l1.5-2.5H20" />,
  },
  play_lesson: {
    f: <rect x="4" y="3" width="14" height="18" rx="2.5" />,
    s: <path d="M6.5 3h9A2.5 2.5 0 0 1 18 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 4 18.5v-13A2.5 2.5 0 0 1 6.5 3zM9.5 9v6l5-3z" />,
  },
  calendar_view_week: {
    f: <rect x="3" y="5" width="18" height="14" rx="2.5" />,
    s: <path d="M5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9A2.5 2.5 0 0 1 5.5 5zM9 5v14M15 5v14" />,
  },
}

const FALLBACK: Glyph = {
  f: <circle cx="12" cy="12" r="8" />,
  s: <path d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 12h.01" />,
}

export function hasDuotoneIcon(name?: string | null) {
  return Boolean(name && GLYPHS[name])
}

export default function DuotoneIcon({
  name,
  size = 20,
  active = false,
  className = '',
  title,
}: {
  name?: string | null
  size?: number
  active?: boolean
  className?: string
  title?: string
}) {
  const glyph = (name && GLYPHS[name]) || FALLBACK
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`shrink-0 ${className}`}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      focusable="false"
    >
      {title && <title>{title}</title>}
      {glyph.f && (
        <g fill="currentColor" fillOpacity={active ? 0.22 : 0.14} stroke="none">
          {glyph.f}
        </g>
      )}
      <g stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" fill="none">
        {glyph.s}
      </g>
    </svg>
  )
}

export type KpiKind =
  | 'waiting'
  | 'conflict'
  | 'missing_link'
  | 'review_order'
  | 'classes'
  | 'grading'
  | 'questions'
  | 'analytics'

const P = { strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const

/** Minh họa vector Duotone cho thẻ KPI: xanh dương (currentColor) + cam nhấn. */
export function KpiIllustration({
  kind,
  size = 64,
  className = '',
}: {
  kind: KpiKind
  size?: number
  className?: string
}) {
  let body: ReactNode
  switch (kind) {
    case 'waiting':
      body = (
        <>
          <g className="text-[#0A54C2] dark:text-[#8EC5FF]">
            <circle cx="26" cy="22" r="9" fill="currentColor" fillOpacity={0.16} />
            <path d="M8 52c0-9.500 8-15 18-15s18 5.500 18 15z" fill="currentColor" fillOpacity={0.16} />
            <g stroke="currentColor" {...P}>
              <circle cx="26" cy="22" r="9" />
              <path d="M8 52c0-9.500 8-15 18-15 3.500 0 6.800.7 9.500 2" />
            </g>
          </g>
          <g className="text-[#F05A28] dark:text-[#FF8A5C]">
            <circle cx="46" cy="42" r="12" fill="currentColor" fillOpacity={0.18} />
            <g stroke="currentColor" {...P}>
              <circle cx="46" cy="42" r="12" />
              <path d="M46 35v7l5 3" />
            </g>
          </g>
        </>
      )
      break
    case 'conflict':
      body = (
        <>
          <g className="text-[#0A54C2] dark:text-[#8EC5FF]">
            <rect x="8" y="14" width="38" height="36" rx="7" fill="currentColor" fillOpacity={0.16} />
            <g stroke="currentColor" {...P}>
              <rect x="8" y="14" width="38" height="36" rx="7" />
              <path d="M18 9v10M36 9v10M8 26h38" />
            </g>
          </g>
          <g className="text-[#F05A28] dark:text-[#FF8A5C]">
            <path d="M34 30h18a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4h-8l-6 5v-5h-4a4 4 0 0 1-4-4V34a4 4 0 0 1 4-4z" fill="currentColor" fillOpacity={0.2} />
            <g stroke="currentColor" {...P}>
              <path d="M34 30h18a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4h-8l-6 5v-5h-4a4 4 0 0 1-4-4V34a4 4 0 0 1 4-4z" />
              <path d="M43 35v6M43 45h.01" />
            </g>
          </g>
        </>
      )
      break
    case 'missing_link':
      body = (
        <>
          <g className="text-[#0A54C2] dark:text-[#8EC5FF]">
            <rect x="6" y="14" width="36" height="28" rx="7" fill="currentColor" fillOpacity={0.16} />
            <g stroke="currentColor" {...P}>
              <rect x="6" y="14" width="36" height="28" rx="7" />
              <path d="M42 24l14-8v28l-14-8" />
              <path d="M20 22.500v11l9-5.500z" />
            </g>
          </g>
          <g className="text-[#F05A28] dark:text-[#FF8A5C]">
            <g stroke="currentColor" {...P}>
              <path d="M22 52l-2 2a5 5 0 0 1-7-7l2-2M34 48l2-2a5 5 0 0 1 7 7l-2 2M30 54l2 2" />
            </g>
          </g>
        </>
      )
      break
    case 'review_order':
      body = (
        <>
          <g className="text-[#0A54C2] dark:text-[#8EC5FF]">
            <path d="M12 8h32v46l-5-3.500-5.500 3.500-5.500-3.500-5.500 3.500-5-3.500-5.500 3.500z" fill="currentColor" fillOpacity={0.16} />
            <g stroke="currentColor" {...P}>
              <path d="M12 8h32v46l-5.500-3.500-5.500 3.500-5.500-3.500-5.500 3.500-5-3.500-5 3.500z" />
              <path d="M20 20h16M20 28h16M20 36h8" />
            </g>
          </g>
          <g className="text-[#F05A28] dark:text-[#FF8A5C]">
            <circle cx="44" cy="40" r="10" fill="currentColor" fillOpacity={0.2} />
            <g stroke="currentColor" {...P}>
              <circle cx="44" cy="40" r="10" />
              <path d="M51.500 47.500L58 54" />
            </g>
          </g>
        </>
      )
      break
    case 'classes':
      body = (
        <>
          <g className="text-[#0A54C2] dark:text-[#8EC5FF]">
            <rect x="6" y="12" width="52" height="32" rx="7" fill="currentColor" fillOpacity={0.16} />
            <g stroke="currentColor" {...P}>
              <rect x="6" y="12" width="52" height="32" rx="7" />
              <path d="M22 52h20M32 44v8" />
            </g>
          </g>
          <g className="text-[#F05A28] dark:text-[#FF8A5C]">
            <g stroke="currentColor" {...P}>
              <circle cx="24" cy="26" r="4" /><circle cx="40" cy="26" r="4" />
              <path d="M16 38c0-4 3.500-6 8-6M48 38c0-4-3.500-6-8-6" />
            </g>
          </g>
        </>
      )
      break
    case 'grading':
      body = (
        <>
          <g className="text-[#0A54C2] dark:text-[#8EC5FF]">
            <rect x="12" y="8" width="38" height="48" rx="7" fill="currentColor" fillOpacity={0.16} />
            <g stroke="currentColor" {...P}>
              <rect x="12" y="8" width="38" height="48" rx="7" />
              <path d="M22 22h18M22 32h12" />
            </g>
          </g>
          <g className="text-[#F05A28] dark:text-[#FF8A5C]">
            <circle cx="46" cy="46" r="11" fill="currentColor" fillOpacity={0.2} />
            <g stroke="currentColor" {...P}><circle cx="46" cy="46" r="11" /><path d="M41 46l4 4 7-8" /></g>
          </g>
        </>
      )
      break
    case 'questions':
      body = (
        <>
          <g className="text-[#0A54C2] dark:text-[#8EC5FF]">
            <path d="M10 10h32a6 6 0 0 1 6 6v18a6 6 0 0 1-6 6H26l-10 9v-9h-6a6 6 0 0 1-6-6V16a6 6 0 0 1 6-6z" fill="currentColor" fillOpacity={0.16} transform="translate(2 0)" />
            <g stroke="currentColor" {...P} transform="translate(2 0)">
              <path d="M10 10h32a6 6 0 0 1 6 6v18a6 6 0 0 1-6 6H26l-10 9v-9h-6a6 6 0 0 1-6-6V16a6 6 0 0 1 6-6z" />
            </g>
          </g>
          <g className="text-[#F05A28] dark:text-[#FF8A5C]">
            <g stroke="currentColor" {...P}><path d="M24 22a5 5 0 1 1 7 4.500c-1.500.800-2 1.800-2 3M29 35h.01" /></g>
          </g>
        </>
      )
      break
    case 'analytics':
    default:
      body = (
        <>
          <g className="text-[#0A54C2] dark:text-[#8EC5FF]">
            <rect x="8" y="34" width="10" height="20" rx="3" fill="currentColor" fillOpacity={0.16} />
            <rect x="27" y="22" width="10" height="32" rx="3" fill="currentColor" fillOpacity={0.16} />
            <rect x="46" y="12" width="10" height="42" rx="3" fill="currentColor" fillOpacity={0.16} />
            <g stroke="currentColor" {...P}>
              <rect x="8" y="34" width="10" height="20" rx="3" />
              <rect x="27" y="22" width="10" height="32" rx="3" />
              <rect x="46" y="12" width="10" height="42" rx="3" />
            </g>
          </g>
          <g className="text-[#F05A28] dark:text-[#FF8A5C]">
            <g stroke="currentColor" {...P}><path d="M6 24l16-10 12 6 16-14" /></g>
          </g>
        </>
      )
  }
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={`shrink-0 ${className}`} aria-hidden="true" focusable="false">
      {body}
    </svg>
  )
}
