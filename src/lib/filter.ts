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
  { q = '', categoryId, categories = [] }: { q?: string; categoryId?: string | null; categories?: Pick<Category, 'id' | 'name'>[] },
): Product[] {
  const words = normalize(q).split(/\s+/).filter(Boolean)
  const categoryName = new Map(categories.map((c) => [c.id, c.name]))
  return products.filter((p) => {
    if (categoryId && p.category_id !== categoryId) return false
    if (words.length === 0) return true
    const hay = normalize(`${p.name} ${p.description} ${categoryName.get(p.category_id) ?? ''}`)
    return words.every((w) => hay.includes(w))
  })
}

/** Address of the search results page for a word (empty word shows all products). */
export function searchUrl(q: string): string {
  const t = q.trim()
  return t ? `/products?q=${encodeURIComponent(t)}` : '/products'
}
