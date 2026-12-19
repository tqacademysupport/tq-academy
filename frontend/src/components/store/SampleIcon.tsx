// Bộ biểu tượng lấy nguyên từ bản mẫu (reference-ui.js).
const ICONS = {
  affiliate: <><circle cx="5" cy="12" r="2" /><circle cx="18" cy="5" r="2" /><circle cx="18" cy="19" r="2" /><path d="m7 11 9-5M7 13l9 5" /></>,
  courses: <><path d="M5 7h14l1 14H4L5 7Z" /><path d="M8 8V6a4 4 0 0 1 8 0v2m-8 4a4 4 0 0 0 8 0" /></>,
  live: <><rect x="3" y="6" width="13" height="12" rx="2" /><path d="m16 10 5-3v10l-5-3" /></>,
  study: <path d="m2 9 10-5 10 5-10 5L2 9Zm4 2v6c4 3 8 3 12 0v-6m4-2v8" />,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 10h18m-13 4h3m2 0h3m-8 3h3" /></>,
  community: <><circle cx="9" cy="7" r="3" /><path d="M3 21v-3a6 6 0 0 1 12 0v3m1-17a3 3 0 0 1 0 6m3 4a5 5 0 0 1 3 5v2" /></>,
  exam: <path d="M6 3h9l4 4v14H6V3Zm8 0v5h5m-10 6 2 2 4-5" />,
  instructors: <><circle cx="12" cy="7" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2" /></>,
  materials: <path d="M3 5h7l2 3h9v13H3V5Zm4 7h10m-10 4h7" />,
}

export type SampleIconName = keyof typeof ICONS

export default function SampleIcon({ name }: { name: SampleIconName }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  )
}
