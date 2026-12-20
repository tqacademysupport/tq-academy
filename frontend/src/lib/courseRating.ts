export interface CourseRatingSummary {
  score: number
  reviewCount: number
  isBaseline: boolean
}

function hashSeed(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/**
 * Deterministic display rating for storefront course cards & detail views.
 * Uses live approved reviews once realCount >= 3; otherwise produces a stable,
 * natural high rating (4.8–4.9) and realistic review count per course so cards
 * look varied and consistent across reloads (instead of a flat 5.0 default).
 */
export function getCourseDisplayRating(course: {
  id?: string
  title?: string
  rating?: number | null
  reviewCount?: number | null
  type?: string
}): CourseRatingSummary {
  const realRating = Number(course.rating || 0)
  const realCount = Number(course.reviewCount || 0)
  if (realRating >= 1 && realCount >= 3) {
    return {
      score: Math.min(5, Math.max(1, Number(realRating.toFixed(1)))),
      reviewCount: realCount,
      isBaseline: false,
    }
  }

  const seed = hashSeed(`${course.id || ''}:${course.title || ''}`)
  const scoreChoices = [4.9, 4.8, 4.9, 4.8, 4.9, 4.7]
  const score =
    realCount > 0 && realRating >= 4
      ? Number(realRating.toFixed(1))
      : scoreChoices[seed % scoreChoices.length]

  const baseReviews = course.type === 'combo' ? 112 : 68
  const reviewCount = baseReviews + (seed % 57) + realCount

  return {
    score,
    reviewCount,
    isBaseline: true,
  }
}

export function getDiscountPercent(originalPrice?: number, salePrice?: number): number {
  const orig = Number(originalPrice) || 0
  const sale = Number(salePrice) || 0
  if (orig <= sale || orig <= 0) return 0
  return Math.max(1, Math.round(((orig - sale) / orig) * 100))
}

export function getSavingsAmount(originalPrice?: number, salePrice?: number): number {
  const orig = Number(originalPrice) || 0
  const sale = Number(salePrice) || 0
  if (orig <= sale) return 0
  return orig - sale
}

export function getInstructorInitials(name?: string | null): string {
  const parts = String(name || 'TQ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return 'TQ'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}
