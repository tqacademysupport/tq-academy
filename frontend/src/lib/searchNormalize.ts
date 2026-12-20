// Chuẩn hóa chuỗi tìm kiếm tiếng Việt: bỏ dấu, đ -> d, chữ thường.
export function normalizeSearchText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** So khớp cả dạng bỏ khoảng trắng để "TikTok" và "Tik Tok" ra cùng kết quả. */
export function matchesSearch(fields: unknown[], query: string): boolean {
  const q = normalizeSearchText(query)
  if (!q) return true
  const compact = q.replace(/\s+/g, '')
  return fields.some((field) => {
    const text = normalizeSearchText(field)
    return text.includes(q) || text.replace(/\s+/g, '').includes(compact)
  })
}

export function matchesCourseSearch(
  course: {
    title?: string | null
    instructor?: string | null
    description?: string | null
    tag?: string | null
    category?: { name?: string | null } | null
  },
  query: string,
  extra: unknown[] = []
): boolean {
  return matchesSearch(
    [course.title, course.instructor, course.description, course.tag, course.category?.name, ...extra],
    query
  )
}
