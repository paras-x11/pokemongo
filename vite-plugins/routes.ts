import { productCategoryIds } from '../src/lib/product-categories.ts'
/**
 * The public addresses of the site, worked out from store.json at build time.
 * Each one gets its own HTML file with its own title, description and preview photo, so a shared
 * link (WhatsApp, Instagram, Facebook) shows the right product, and search engines can read it.
 * Hidden things are left out. The admin address is never listed.
 */
import { isMediaRef } from '../src/lib/content-rules.ts'
import type { StoreData } from '../src/lib/types.ts'

export interface RouteMeta {
  /** Path without the site base and without slashes at the ends. "" is the home page. */
  path: string
  /** The text of the browser tab (for example "Leather Watch · My Store"). */
  title: string
  description: string
  /** A photo reference as stored (media/x.webp or an https address), or "". */
  image: string
}

const clip = (text: string, max = 200) => {
  const t = text.replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t
}

export function listRoutes(store: StoreData): RouteMeta[] {
  const site = store.settings.site_name
  const tagline = store.settings.tagline
  const withSite = (name: string) => `${name} · ${site}`
  const activeCategories = store.categories.filter((c) => c.is_active)
  const activeCategoryIds = new Set(activeCategories.map((c) => c.id))
  const fallbackImage = store.settings.banner_url || store.settings.logo_url || ''

  const routes: RouteMeta[] = []
  const home = store.pages?.find((p) => p.is_home)
  routes.push({ path: '', title: site, description: clip(home?.seo_description || tagline), image: fallbackImage || '' })
  routes.push({ path: 'products', title: withSite('All products'), description: clip(tagline), image: fallbackImage })

  for (const c of activeCategories) {
    routes.push({ path: `c/${c.slug}`, title: withSite(c.name), description: clip(c.description || tagline), image: c.image_url || fallbackImage })
  }
  for (const p of store.products) {
    if (!p.is_active || !productCategoryIds(p).some((id) => activeCategoryIds.has(id))) continue
    routes.push({ path: `p/${p.slug}`, title: withSite(p.name), description: clip(p.description || tagline), image: p.images[0] || fallbackImage })
  }
  for (const pg of store.pages ?? []) {
    if (pg.is_home || !pg.is_active) continue
    routes.push({ path: pg.slug, title: withSite(pg.title), description: clip(pg.seo_description || tagline), image: fallbackImage })
  }
  return routes
}

/** The full address of a stored photo for a link preview, or "" when it cannot be made. */
export function absoluteImage(ref: string, site: string | null): string {
  if (/^https:\/\//.test(ref)) return ref
  if (isMediaRef(ref) && site) return `${site.replace(/\/?$/, '/')}${ref}`
  return ''
}

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')

/** sitemap.xml listing every public page. `site` ends with a slash. */
export function buildSitemap(routes: RouteMeta[], site: string): string {
  const base = site.replace(/\/?$/, '/')
  const urls = routes.map((r) => `  <url><loc>${xml(`${base}${r.path}${r.path ? '/' : ''}`)}</loc></url>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
}
