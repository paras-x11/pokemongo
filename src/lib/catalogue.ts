import { PRODUCT_AVAILABILITY, type Product } from './types.ts'
import { raidStatus } from './raid.ts'

export const PRODUCT_BADGE_PRESETS = ['Shiny', 'Legendary', 'Special Background', 'Event Background', 'Costume', 'Rare', 'Regional'] as const
export const CATALOGUE_STATUSES = ['available', 'reserved', 'unavailable', 'upcoming'] as const
export type CatalogueStatus = (typeof CATALOGUE_STATUSES)[number]
export const CATALOGUE_STATUS_LABELS: Record<CatalogueStatus, string> = {
  available: 'Available', reserved: 'Reserved', unavailable: 'Unavailable', upcoming: 'Upcoming',
}

export function catalogueStatus(product: Pick<Product, 'availability' | 'raid'>): CatalogueStatus {
  return product.raid ? raidStatus(product.raid) : product.availability ?? 'available'
}

export function productBadges(product: Pick<Product, 'badges' | 'is_new'>): string[] {
  const badges = product.badges ?? []
  return product.is_new ? ['New Arrival', ...badges.filter((badge) => badge.toLowerCase() !== 'new arrival')] : badges
}

export function validateProductBadges(value: unknown): string | null {
  if (value === undefined) return null
  if (!Array.isArray(value) || value.length > 8) return 'Use up to 8 product badges.'
  const seen = new Set<string>()
  for (const badge of value) {
    if (typeof badge !== 'string' || !badge.trim() || badge.length > 32) return 'Each badge must contain 1 to 32 characters.'
    const key = badge.trim().toLowerCase()
    if (seen.has(key)) return 'Product badges must be unique.'
    seen.add(key)
  }
  return null
}

export function validateCatalogueFields(product: Record<string, unknown>): string | null {
  if (product.availability !== undefined && !(PRODUCT_AVAILABILITY as readonly unknown[]).includes(product.availability)) return 'Choose a valid product availability.'
  if (product.is_new !== undefined && typeof product.is_new !== 'boolean') return 'New Arrival must be true or false.'
  if (product.inquiry_message !== undefined && (typeof product.inquiry_message !== 'string' || product.inquiry_message.length > 500)) return 'Inquiry message must be text up to 500 characters.'
  return validateProductBadges(product.badges)
}
