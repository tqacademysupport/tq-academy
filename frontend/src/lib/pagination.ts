export type PageResult<T> = {
  items: T[]
  page: number
  pageSize: number
  total: number
  totalPages: number
  legacy: boolean
}

type PagePayload<T> = {
  items: T[]
  page?: number
  pageSize?: number
  total?: number
  totalPages?: number
}

export function parsePageResult<T>(
  payload: unknown,
  requestedPage: number,
  requestedPageSize: number,
  transformLegacy?: (items: T[]) => T[],
): PageResult<T> {
  if (payload && !Array.isArray(payload) && Array.isArray((payload as PagePayload<T>).items)) {
    const response = payload as PagePayload<T>
    const total = Number(response.total) || 0
    const pageSize = Number(response.pageSize) || requestedPageSize
    return {
      items: response.items,
      page: Number(response.page) || requestedPage,
      pageSize,
      total,
      totalPages: Number.isFinite(Number(response.totalPages))
        ? Number(response.totalPages)
        : Math.ceil(total / pageSize),
      legacy: false,
    }
  }

  const source = Array.isArray(payload) ? payload as T[] : []
  const items = transformLegacy ? transformLegacy(source) : source
  const start = (requestedPage - 1) * requestedPageSize
  return {
    items: items.slice(start, start + requestedPageSize),
    page: requestedPage,
    pageSize: requestedPageSize,
    total: items.length,
    totalPages: items.length === 0 ? 0 : Math.ceil(items.length / requestedPageSize),
    legacy: true,
  }
}

