'use client'

import { useCallback, useEffect, useState } from 'react'

// Giỏ hàng chỉ lưu mã khóa trên trình duyệt; giá và tên luôn lấy lại từ API.
const CART_KEY = 'tq_cart'
const CART_EVENT = 'tq_cart_change'

function readCart(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(CART_KEY) || '[]')
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

export function useCart() {
  const [ids, setIds] = useState<string[]>([])
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const sync = () => setIds(readCart())
    sync()
    setReady(true)
    window.addEventListener(CART_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(CART_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const write = useCallback((next: string[]) => {
    setIds(next)
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(next))
      window.dispatchEvent(new Event(CART_EVENT))
    } catch {
      // Trình duyệt chặn lưu trữ: giỏ chỉ tồn tại trong trang hiện tại.
    }
  }, [])

  return {
    ids,
    ready,
    add: (id: string) => write(Array.from(new Set([...readCart(), id]))),
    remove: (id: string) => write(readCart().filter((item) => item !== id)),
  }
}
