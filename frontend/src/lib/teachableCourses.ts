// Khớp quyền backend: giảng viên chỉ thao tác trên khóa mình phụ trách; admin thấy tất cả.
export function teachableCourses<T extends { instructorId?: string | null }>(
  courses: T[],
  role: string,
  userId?: string
): T[] {
  if (role !== 'INSTRUCTOR') return courses
  return userId ? courses.filter((course) => course.instructorId === userId) : []
}
