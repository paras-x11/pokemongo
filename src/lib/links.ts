/**
 * Links that point at things inside the store (menu items, footer links, buttons in blocks).
 * They are stored by id, so renaming a page, category or product never breaks them.
 */
import { SLUG_PATTERN } from './slug.ts'
import type { Category, FooterConfig, HeaderConfig, LinkTarget, MenuItem, Page, Product, ShopConfig } from './types.ts'

export interface LinkContext {
  categories: Pick<Category, 'id' | 'slug' | 'name' | 'is_active'>[]
  products: Pick<Product, 'id' | 'slug' | 'name' | 'is_active'>[]
  pages: Pick<Page, 'id' | 'slug' | 'title' | 'is_home' | 'is_active'>[]
}

export interface ResolvedLink {
  href: string
  /** A web address outside the store (opens in a new tab). */
  external: boolean
  /** The natural name of the thing it points at. Null for Home and All products (the texts are editable). */
  name: string | null
}

/** Only https links and mailto:/tel: are allowed. Never http:, javascript: or data:. */
export function isSafeLink(value: string): boolean {
  if (/^(mailto:|tel:)[^\s]+$/i.test(value)) return true
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

/** The address a target leads to now, or null when the thing it points at is gone or hidden. */
export function resolveTarget(target: LinkTarget | null | undefined, ctx: LinkContext): ResolvedLink | null {
  if (!target) return null
  switch (target.type) {
    case 'home':
      return { href: '/', external: false, name: null }
    case 'products':
      return { href: '/products', external: false, name: null }
    case 'category': {
      const c = ctx.categories.find((x) => x.id === target.id)
      return c && c.is_active ? { href: `/c/${c.slug}`, external: false, name: c.name } : null
    }
    case 'product': {
      const p = ctx.products.find((x) => x.id === target.id)
      return p && p.is_active ? { href: `/p/${p.slug}`, external: false, name: p.name } : null
    }
    case 'page': {
      const g = ctx.pages.find((x) => x.id === target.id)
      return g && g.is_active ? { href: g.is_home ? '/' : `/${g.slug}`, external: false, name: g.title } : null
    }
    case 'url':
      return isSafeLink(target.url) ? { href: target.url, external: true, name: null } : null
  }
}

export const TARGET_TYPES = ['home', 'products', 'category', 'product', 'page', 'url'] as const

export const TARGET_TYPE_LABELS: Record<(typeof TARGET_TYPES)[number], string> = {
  home: 'Home page',
  products: 'All products',
  category: 'A category',
  product: 'A product',
  page: 'A page',
  url: 'A web address',
}

export interface TargetIds {
  categories: Set<string>
  products: Set<string>
  pages: Set<string>
}

/** A problem with a stored target, or null when it is fine. */
export function validateTarget(raw: unknown, ids: TargetIds): string | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return 'the link target is missing.'
  const t = raw as Record<string, unknown>
  switch (t.type) {
    case 'home':
    case 'products':
      return null
    case 'category':
      return typeof t.id === 'string' && ids.categories.has(t.id) ? null : 'it links to a category that does not exist.'
    case 'product':
      return typeof t.id === 'string' && ids.products.has(t.id) ? null : 'it links to a product that does not exist.'
    case 'page':
      return typeof t.id === 'string' && ids.pages.has(t.id) ? null : 'it links to a page that does not exist.'
    case 'url':
      return typeof t.url === 'string' && t.url.length <= 500 && isSafeLink(t.url) ? null : 'a web address must start with https:// (or mailto: / tel:).'
    default:
      return 'the link type is not known.'
  }
}

export function sameTarget(a: LinkTarget | null | undefined, b: LinkTarget | null | undefined): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
}

/** Does a target point at this thing? Used to clean up links when something is deleted. */
export function targetPointsAt(target: LinkTarget | null | undefined, kind: 'category' | 'product' | 'page', id: string): boolean {
  return !!target && target.type === kind && target.id === id
}

// ---------------------------------------------------------------- slugs for pages

/** Addresses a page may not use: they belong to the site itself. */
export const RESERVED_PAGE_SLUGS = ['products', 'c', 'p', 'search', 'content', 'media', 'assets', 'admin', 'login', 'sitemap', 'index', '404']
export const MAX_PAGE_SLUG_LENGTH = 60

export function pageSlugProblem(slug: string): string | null {
  if (!SLUG_PATTERN.test(slug)) return 'The address may only have lowercase letters, numbers and dashes.'
  if (slug.length > MAX_PAGE_SLUG_LENGTH) return `The address must be at most ${MAX_PAGE_SLUG_LENGTH} characters.`
  if (RESERVED_PAGE_SLUGS.includes(slug)) return `"${slug}" is used by the site itself. Choose another address.`
  return null
}

// ---------------------------------------------------------------- defaults

/** The menu that existed before the menu could be edited: Home, All products, then the categories. */
export function defaultMenu(categories: Pick<Category, 'id' | 'sort_order' | 'is_active'>[]): MenuItem[] {
  const items: MenuItem[] = [
    { id: 'default-home', label: '', target: { type: 'home' }, new_tab: false },
    { id: 'default-products', label: '', target: { type: 'products' }, new_tab: false },
  ]
  for (const c of [...categories].filter((x) => x.is_active).sort((a, b) => a.sort_order - b.sort_order)) {
    items.push({ id: `default-cat-${c.id}`, label: '', target: { type: 'category', id: c.id }, new_tab: false })
  }
  return items
}

export function defaultHeader(categories: Pick<Category, 'id' | 'sort_order' | 'is_active'>[]): HeaderConfig {
  return {
    show_logo: true,
    show_name: true,
    show_search: true,
    show_theme_toggle: true,
    bottom_bar: false,
    announcement: { is_active: false, text: '', target: null },
    menu: defaultMenu(categories),
  }
}

export function defaultShop(): ShopConfig {
  return { show_category: true, show_related: true, show_share: true, show_payments: true, sticky_bar: true, page_size: 12 }
}

export const DEFAULT_COPYRIGHT = '© {year} {site}'

export function defaultFooter(): FooterConfig {
  return { text: '', copyright: DEFAULT_COPYRIGHT, show_contacts: true, show_payments: true, columns: [] }
}

export function fillCopyright(template: string, siteName: string, year = new Date().getFullYear()): string {
  return template.split('{year}').join(String(year)).split('{site}').join(siteName).trim()
}
