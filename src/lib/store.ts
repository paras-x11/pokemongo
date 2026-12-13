/** Loading the store data that the website itself shows (no login needed). */
import { defaultHomePage, mapImages } from './blocks'
import { isMediaRef, validateStore } from './content-rules'
import { defaultFooter, defaultHeader, defaultShop } from './links'
import { DEFAULT_PAYMENTS } from './payments'
import type { Product, StoreData } from './types'

/** The page address of a photo that lives in this repo, on the deployed site. */
export function publicMediaUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`
}

/** Apply `map` to every photo address in the store (returns a copy). */
export function mapStoreImages(store: StoreData, map: (value: string) => string): StoreData {
  const m = (v: string | null): string | null => (v ? map(v) : v)
  return {
    ...store,
    settings: { ...store.settings, logo_url: m(store.settings.logo_url), banner_url: m(store.settings.banner_url) },
    categories: store.categories.map((c) => ({ ...c, image_url: m(c.image_url) })),
    pages: store.pages?.map((pg) => ({ ...pg, blocks: pg.blocks.map((b) => ({ ...b, props: mapImages(b.props, map) })) })),
    products: store.products.map((p) => ({ ...p, images: (p.images ?? []).map((i) => map(i)) })),
  }
}

/** Fill in anything missing in the file so the rest of the app can rely on the shape. */
export function normalizeStore(data: StoreData): StoreData {
  return {
    ...data,
    labels: data.labels ?? {},
    payments: data.payments ?? DEFAULT_PAYMENTS,
    pages: data.pages && data.pages.length > 0 ? data.pages : [defaultHomePage(data)],
    header: data.header ?? defaultHeader(data.categories),
    footer: data.footer ?? defaultFooter(),
    shop: data.shop ?? defaultShop(),
    products: data.products.map((p): Product => ({
      ...p,
      price: p.price === null || p.price === undefined ? null : Number(p.price),
      images: p.images ?? [],
    })),
  }
}

const toPublicDisplay = (value: string) => (isMediaRef(value) ? publicMediaUrl(value) : value)

let inflight: Promise<StoreData> | null = null

/**
 * The store as the deployed website has it (public/content/store.json).
 * Several parts of a page ask for it at the same moment: they share one request.
 */
export function fetchPublicStore(): Promise<StoreData> {
  if (!inflight) {
    inflight = (async () => {
      let res: Response
      try {
        res = await fetch(`${import.meta.env.BASE_URL}content/store.json`, { cache: 'no-cache' })
      } catch {
        throw new Error('Could not load the store. Check your internet connection and try again.')
      }
      if (!res.ok) throw new Error(`Could not load the store data (error ${res.status}).`)
      let data: unknown
      try {
        data = await res.json()
      } catch {
        throw new Error('The store data file is not valid JSON.')
      }
      const problems = validateStore(data)
      if (problems.length > 0) throw new Error(`The store data is not valid: ${problems[0]}`)
      return mapStoreImages(normalizeStore(data as StoreData), toPublicDisplay)
    })().finally(() => {
      inflight = null
    })
  }
  return inflight
}
