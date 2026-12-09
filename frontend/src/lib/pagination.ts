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
  requestedPage: number | null,
  requestedPageSize: number,
  transformLegacy?: (items: T[]) => T[],
): PageResult<T> {
  if (payload && !Array.isArray(payload) && Array.isArray((payload as PagePayload<T>).items)) {
    const response = payload as PagePayload<T>
    const total = Number(response.total) || 0
    const pageSize = Number(response.pageSize) || requestedPageSize
    return {
      items: response.items,
      page: Number(response.page) || requestedPage || 1,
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
  const page = requestedPage ?? 1
  const pageSize = requestedPage === null ? Math.max(1, items.length) : requestedPageSize
  const start = (page - 1) * pageSize
  return {
    items: items.slice(start, start + pageSize),
    page,
    pageSize,
    total: items.length,
    totalPages: items.length === 0 ? 0 : Math.ceil(items.length / pageSize),
    legacy: true,
  }
}


export async function fetchAllItems<T>(
  endpoint: string,
  params: URLSearchParams,
  options: RequestInit,
): Promise<T[]> {
  const query = new URLSearchParams(params)
  const readPage = async () => {
    const res = await fetch(query.size ? `${endpoint}?${query}` : endpoint, options)
    if (!res.ok) throw new Error(`GET ${endpoint}: ${res.status}`)
    return res.json()
  }

  const data = await readPage()
  if (Array.isArray(data)) return data

  const first = parsePageResult<T>(data, 1, 20)
  const items = [...first.items]
  for (let page = first.page + 1; page <= first.totalPages; page += 1) {
    query.set('page', String(page))
    query.set('pageSize', String(first.pageSize))
    const payload = await readPage()
    const next = parsePageResult<T>(payload, page, first.pageSize)
    if (Array.isArray(payload)) return payload
    items.push(...next.items)
  }
  return items
}
