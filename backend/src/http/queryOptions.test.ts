import assert from 'node:assert/strict'
import { pageResponse, parsePagination, parseSort } from './queryOptions'

assert.deepEqual(parsePagination({}), { enabled: false, page: 1, pageSize: 20, skip: 0, take: 20 })
assert.deepEqual(parsePagination({ page: '2' }), { enabled: true, page: 2, pageSize: 20, skip: 20, take: 20 })
assert.deepEqual(parsePagination({ pageSize: '250' }), { enabled: true, page: 1, pageSize: 100, skip: 0, take: 100 })
assert.deepEqual(parsePagination({ page: '-1', pageSize: 'abc' }), { enabled: true, page: 1, pageSize: 20, skip: 0, take: 20 })

const allowed = ['createdAt', 'title'] as const
assert.deepEqual(parseSort('title', 'asc', allowed, 'createdAt'), { field: 'title', direction: 'asc', requested: true })
assert.deepEqual(parseSort('-title', undefined, allowed, 'createdAt'), { field: 'title', direction: 'desc', requested: true })
assert.deepEqual(parseSort('title:asc', undefined, allowed, 'createdAt'), { field: 'title', direction: 'asc', requested: true })
assert.deepEqual(parseSort('password', 'asc', allowed, 'createdAt'), { field: 'createdAt', direction: 'asc', requested: true })

assert.deepEqual(pageResponse(['a'], parsePagination({ page: '2', pageSize: '10' }), 21), {
  items: ['a'], page: 2, pageSize: 10, total: 21, totalPages: 3,
})

console.log('queryOptions tests passed')

