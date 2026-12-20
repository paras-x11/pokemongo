import type { Product } from './types.ts'

/** Primary category first, followed by additional memberships. */
export function productCategoryIds(product: Pick<Product, 'category_id' | 'additional_category_ids'>): string[] {
  return [...new Set([product.category_id, ...(product.additional_category_ids ?? [])])]
}
