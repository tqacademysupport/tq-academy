export type DeliveryMode = 'SELF_PACED' | 'LIVE' | 'BLENDED'

export const DELIVERY_MODE_OPTIONS: { value: DeliveryMode; label: string }[] = [
  { value: 'SELF_PACED', label: 'Tự học' },
  { value: 'LIVE', label: 'Trực tuyến' },
  { value: 'BLENDED', label: 'Kết hợp' },
]

// Máy chủ mặc định LIVE khi khóa chưa khai báo hình thức.
export function deliveryModeLabel(mode?: string | null): string {
  return DELIVERY_MODE_OPTIONS.find((o) => o.value === mode)?.label ?? 'Trực tuyến'
}

export function classTeacherName(
  schedule?: { instructorName?: string | null } | null,
  courseInstructor?: string | null
): string {
  return schedule?.instructorName || courseInstructor || ''
}

// Khớp backend: lớp không phân công riêng thì thuộc giảng viên phụ trách khóa.
export function teachesClass(
  schedule: { teacherId?: string | null },
  course: { instructorId?: string | null },
  userId?: string
): boolean {
  return Boolean(userId) && (schedule.teacherId || course.instructorId) === userId
}
