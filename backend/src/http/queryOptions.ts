export type SortDirection = 'asc' | 'desc'

export type PaginationOptions = {
  enabled: boolean
  page: number
  pageSize: number
  skip: number
  take: number
}

const firstQueryValue = (value: unknown): string | undefined => {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.find((item): item is string => typeof item === 'string')
  return undefined
}

export const getQueryString = (value: unknown): string => (firstQueryValue(value) || '').trim()

const positiveInteger = (value: unknown, fallback: number): number => {
  const raw = getQueryString(value)
  if (!/^\d+$/.test(raw)) return fallback
  const parsed = Number(raw)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback
}

export const parsePagination = (query: { page?: unknown; pageSize?: unknown }): PaginationOptions => {
  const enabled = getQueryString(query.page) !== '' || getQueryString(query.pageSize) !== ''
  const page = positiveInteger(query.page, 1)
  const pageSize = Math.min(positiveInteger(query.pageSize, 20), 100)

  return { enabled, page, pageSize, skip: (page - 1) * pageSize, take: pageSize }
}

export const parseSort = <T extends string>(
  sortValue: unknown,
  orderValue: unknown,
  allowedFields: readonly T[],
  fallbackField: T,
  fallbackDirection: SortDirection = 'desc',
): { field: T; direction: SortDirection; requested: boolean } => {
  const rawSort = getQueryString(sortValue)
  const [candidateWithPrefix, inlineOrder] = rawSort.split(':', 2)
  const candidate = candidateWithPrefix.startsWith('-') ? candidateWithPrefix.slice(1) : candidateWithPrefix
  const requested = rawSort !== ''
  const field = allowedFields.includes(candidate as T) ? (candidate as T) : fallbackField

  const requestedDirection = (
    candidateWithPrefix.startsWith('-') ? 'desc' : inlineOrder || getQueryString(orderValue)
  ).toLowerCase()
  const direction: SortDirection = requestedDirection === 'asc'
    ? 'asc'
    : requestedDirection === 'desc'
      ? 'desc'
      : fallbackDirection

  return { field, direction, requested }
}

export const pageResponse = <T>(items: T[], pagination: PaginationOptions, total: number) => ({
  items,
  page: pagination.page,
  pageSize: pagination.pageSize,
  total,
  totalPages: total === 0 ? 0 : Math.ceil(total / pagination.pageSize),
})

