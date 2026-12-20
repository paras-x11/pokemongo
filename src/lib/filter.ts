import { productCategoryIds } from './product-categories.ts'
import { RAID_TYPE_LABELS, raidQuantityLabel } from './raid.ts'
import { catalogueStatus, productBadges, type CatalogueStatus } from './catalogue.ts'
import type { Category, Product } from './types'

function normalize(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

/**
 * Filter products by free-text search and optional category.
 * The words are looked for in the product name, description and category name.
 */
export function filterProducts(
  products: Product[],
  { q = '', categoryId, categories = [], availability, badge }: { q?: string; categoryId?: string | null; categories?: Pick<Category, 'id' | 'name'>[]; availability?: CatalogueStatus | ''; badge?: string },
): Product[] {
  const words = normalize(q).split(/\s+/).filter(Boolean)
  const categoryName = new Map(categories.map((c) => [c.id, c.name]))
  return products.filter((p) => {
    const memberships = productCategoryIds(p)
    if (categoryId && !memberships.includes(categoryId)) return false
    if (availability && catalogueStatus(p) !== availability) return false
    if (badge && !productBadges(p).some((value) => normalize(value) === normalize(badge))) return false
    if (words.length === 0) return true
    const raidText = p.raid ? [p.raid.boss, RAID_TYPE_LABELS[p.raid.type], raidQuantityLabel(p.raid)].join(' ') : ''
    const hay = normalize(`${p.name} ${p.description} ${raidText} ${productBadges(p).join(' ')} ${memberships.map((id) => categoryName.get(id) ?? '').join(' ')}`)
    return words.every((w) => hay.includes(w))
  })
}

/** Address of the search results page for a word (empty word shows all products). */
export function searchUrl(q: string): string {
  const t = q.trim()
  return t ? `/products?q=${encodeURIComponent(t)}` : '/products'
}
