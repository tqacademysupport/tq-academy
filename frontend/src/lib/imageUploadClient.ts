'use client'

import { invalidateClientCache } from '@/lib/clientCache'

const MAX_BASE64_CHARS = 72_000 // Comfortably below Express default 100KB JSON body limit

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Không đọc được tệp hình ảnh này.'))
    }
    img.src = objectUrl
  })
}

export async function compressImageFileToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP).')
  }

  const img = await loadImageElement(file)
  const srcW = img.naturalWidth || img.width || 1200
  const srcH = img.naturalHeight || img.height || 800

  const dimensionSteps = [1280, 1080, 920, 760]
  const qualitySteps = [0.82, 0.72, 0.62, 0.52]

  let lastDataUrl = ''

  for (const maxDim of dimensionSteps) {
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH))
    const targetW = Math.max(1, Math.round(srcW * scale))
    const targetH = Math.max(1, Math.round(srcH * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.')

    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, targetW, targetH)

    for (const q of qualitySteps) {
      const webpUrl = canvas.toDataURL('image/webp', q)
      const encoded = webpUrl.startsWith('data:image/webp')
        ? webpUrl
        : canvas.toDataURL('image/jpeg', q)
      lastDataUrl = encoded
      if (encoded.length <= MAX_BASE64_CHARS) {
        return encoded
      }
    }
  }

  if (lastDataUrl && lastDataUrl.length <= 92_000) {
    return lastDataUrl
  }

  throw new Error('Ảnh quá nặng sau khi nén. Vui lòng chọn ảnh khác hoặc dán link ảnh.')
}

export async function uploadAdminMediaSlot(
  slotKey: string,
  file: File,
  label = 'Hình ảnh Trang chủ TQ Academy'
): Promise<string> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('tq_token') : null
  if (!token) {
    throw new Error('Vui lòng đăng nhập tài khoản Quản trị để tải ảnh lên.')
  }

  const safeSlot = slotKey.replace(/[^a-zA-Z0-9_-]/g, '-')
  const mediaSlug = `media-slot-${safeSlot}`
  const dataUrl = await compressImageFileToDataUrl(file)

  const res = await fetch(`/api/admin/pages/${encodeURIComponent(mediaSlug)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      title: label,
      content: dataUrl,
    }),
  })

  if (!res.ok) {
    throw new Error('Không thể tải ảnh lên máy chủ. Vui lòng thử lại.')
  }

  invalidateClientCache(`/api/pages/${encodeURIComponent(mediaSlug)}`)
  return `/media/${mediaSlug}?v=${Date.now()}`
}
