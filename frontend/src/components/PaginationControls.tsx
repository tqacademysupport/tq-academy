import type { PageResult } from '@/lib/pagination'

export default function PaginationControls({
  result, onPageChange, busy = false,
}: {
  result?: PageResult<unknown>
  onPageChange: (page: number) => void
  busy?: boolean
}) {
  if (!result || result.total === 0 || result.items.length === 0) return null

  const { page, pageSize, total, totalPages, items } = result
  const start = (page - 1) * pageSize

  return (
    <nav aria-label="Phân trang" className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
      <p aria-live="polite">Hiển thị {start + 1}–{start + items.length} trong {total} kết quả</p>
      {totalPages > 1 && (
        <div className="flex items-center gap-3">
          <button type="button" disabled={busy || page <= 1} onClick={() => onPageChange(page - 1)}
            className="rounded-lg border border-current/20 px-3 py-1.5 disabled:opacity-40">
            Trước
          </button>
          <span>Trang {page} / {totalPages}</span>
          <button type="button" disabled={busy || page >= totalPages} onClick={() => onPageChange(page + 1)}
            className="rounded-lg border border-current/20 px-3 py-1.5 disabled:opacity-40">
            Sau
          </button>
        </div>
      )}
    </nav>
  )
}
