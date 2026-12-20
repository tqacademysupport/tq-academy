// Đồng bộ trạng thái màn hình vào query string. Dùng history.replaceState (Next App Router
// vẫn cập nhật useSearchParams) để ghi tức thì, nhiều component ghi không đè lẫn nhau.
export function readQuery(key: string): string | null {
  if (typeof window === 'undefined') return null
  return new URLSearchParams(window.location.search).get(key)
}

/** Giá trị null hoặc rỗng sẽ xóa tham số; các tham số khác giữ nguyên. */
export function writeQuery(updates: Record<string, string | null>): void {
  if (typeof window === 'undefined') return
  const params = new URLSearchParams(window.location.search)
  for (const [key, value] of Object.entries(updates)) {
    if (value) params.set(key, value)
    else params.delete(key)
  }
  const next = params.toString()
  if (next === new URLSearchParams(window.location.search).toString()) return
  window.history.replaceState(null, '', `${window.location.pathname}${next ? `?${next}` : ''}${window.location.hash}`)
}
