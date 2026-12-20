/**
 * The rules the store data must follow. They replace the old database constraints.
 *
 * Used in three places, so a bad edit is caught wherever it happens:
 *   1. the admin panel, before it saves a commit
 *   2. the build (vite-plugins/store-plugin.ts), so a bad hand-edit fails the deploy with a clear message
 *   3. tests and `npm run doctor`
 */
import { normalizeContactValue, validateContactValue } from './contact.ts'
import { collectBlockImages, validatePages } from './blocks.ts'
import { validateFooter, validateHeader, validateShop } from './layout-rules.ts'
import { validateLabels } from './labels.ts'
import type { TargetIds } from './links.ts'
import { paymentLink } from './payments.ts'
import { validateRaid } from './raid.ts'
import { validateCatalogueFields } from './catalogue.ts'
import { SLUG_PATTERN } from './slug.ts'
import { CONTACT_PLATFORMS, PAYMENT_KINDS, type StoreData } from './types.ts'

/** Where the store data lives in the repository. */
export const STORE_FILE = 'public/content/store.json'
export const MEDIA_DIR = 'public/media'

/** A photo that lives in this repo: media/<name>.webp (the file is public/media/<name>.webp). */
const MEDIA_REF = /^media\/[A-Za-z0-9][A-Za-z0-9._-]*\.(?:webp|jpe?g|png)$/

export function isMediaRef(value: string): boolean {
  return MEDIA_REF.test(value)
}

/** Photos may be repo files or plain https links. Never http, data:, javascript: or blob:. */
export function isAllowedImageRef(value: string): boolean {
  if (isMediaRef(value)) return true
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isString = (v: unknown): v is string => typeof v === 'string'
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)

/** Every photo reference in the store, in stored form. */
export function collectImageRefs(store: StoreData): string[] {
  const refs: string[] = []
  const add = (v: string | null | undefined) => {
    if (v) refs.push(v)
  }
  add(store.settings?.logo_url)
  add(store.settings?.banner_url)
  for (const c of store.categories ?? []) add(c.image_url)
  for (const p of store.products ?? []) for (const img of p.images ?? []) add(img)
  for (const img of collectBlockImages(store.pages)) add(img)
  return refs
}

export const PRODUCTS_IN_CATEGORY_MESSAGE = 'This category still has products. Move or delete its products first.'
export const SLUG_USED_MESSAGE = 'That URL slug is already used. Choose a different one.'

/**
 * Check the whole store. Returns a list of plain-language problems (empty = valid).
 * Accepts `unknown` because it is also used on JSON read from a file.
 */
export function validateStore(input: unknown): string[] {
  const problems: string[] = []
  const bad = (msg: string) => problems.push(msg)

  if (!isObject(input)) return ['The store file must contain a JSON object.']
  const { settings, categories, products, contacts } = input
  if (!isObject(settings)) bad('"settings" is missing or is not an object.')
  if (!Array.isArray(categories)) bad('"categories" is missing or is not a list.')
  if (!Array.isArray(products)) bad('"products" is missing or is not a list.')
  if (!Array.isArray(contacts)) bad('"contacts" is missing or is not a list.')
  if (problems.length > 0) return problems

  // ---------------------------------------------------------------- settings
  const s = settings as Record<string, unknown>
  const text = (v: unknown, name: string, { min = 0, max }: { min?: number; max: number }) => {
    if (!isString(v)) return bad(`Settings: ${name} must be text.`)
    const len = v.trim().length
    if (len < min) bad(`Settings: ${name} cannot be empty.`)
    if (v.length > max) bad(`Settings: ${name} must be at most ${max} characters.`)
  }
  text(s.site_name, 'site name', { min: 1, max: 80 })
  text(s.tagline, 'tagline', { max: 160 })
  text(s.banner_title, 'banner title', { max: 120 })
  text(s.banner_subtitle, 'banner subtitle', { max: 300 })
  text(s.footer_text, 'footer text', { max: 300 })
  if (!isString(s.currency_code) || !/^[A-Z]{3}$/.test(s.currency_code)) bad('Settings: currency must be a 3-letter code such as INR or USD.')
  for (const key of ['logo_url', 'banner_url'] as const) {
    const v = s[key]
    if (v !== null && v !== undefined && (!isString(v) || !isAllowedImageRef(v))) {
      bad(`Settings: ${key === 'logo_url' ? 'the logo' : 'the banner image'} must be a photo from this site (media/...) or an https link.`)
    }
  }

  // ---------------------------------------------------------------- categories
  const categoryIds = new Set<string>()
  const categorySlugs = new Set<string>()
  ;(categories as unknown[]).forEach((raw, i) => {
    const label = `Category ${i + 1}`
    if (!isObject(raw)) return bad(`${label}: must be an object.`)
    const name = isString(raw.name) ? raw.name : ''
    const who = name ? `Category "${name}"` : label
    if (!isString(raw.id) || !raw.id) bad(`${who}: id is missing.`)
    else if (categoryIds.has(raw.id)) bad(`${who}: id is used twice.`)
    else categoryIds.add(raw.id)
    if (!name.trim() || name.length > 80) bad(`${who}: name must be 1 to 80 characters.`)
    if (!isString(raw.slug) || !SLUG_PATTERN.test(raw.slug)) bad(`${who}: slug must be lowercase letters, numbers and dashes.`)
    else if (categorySlugs.has(raw.slug)) bad(`${who}: ${SLUG_USED_MESSAGE}`)
    else categorySlugs.add(raw.slug)
    if (!isString(raw.description) || raw.description.length > 500) bad(`${who}: description must be text up to 500 characters.`)
    if (!isInt(raw.sort_order)) bad(`${who}: sort order must be a whole number.`)
    if (typeof raw.is_active !== 'boolean') bad(`${who}: is_active must be true or false.`)
    if (raw.image_url !== null && raw.image_url !== undefined && (!isString(raw.image_url) || !isAllowedImageRef(raw.image_url))) {
      bad(`${who}: image must be a photo from this site (media/...) or an https link.`)
    }
  })

  // ---------------------------------------------------------------- products
  const productIds = new Set<string>()
  const productSlugs = new Set<string>()
  ;(products as unknown[]).forEach((raw, i) => {
    const label = `Product ${i + 1}`
    if (!isObject(raw)) return bad(`${label}: must be an object.`)
    const name = isString(raw.name) ? raw.name : ''
    const who = name ? `Product "${name}"` : label
    if (!isString(raw.id) || !raw.id) bad(`${who}: id is missing.`)
    else if (productIds.has(raw.id)) bad(`${who}: id is used twice.`)
    else productIds.add(raw.id)
    if (!isString(raw.category_id) || !categoryIds.has(raw.category_id)) bad(`${who}: its category does not exist.`)
    if (raw.additional_category_ids !== undefined) {
      if (!Array.isArray(raw.additional_category_ids)) bad(`${who}: additional categories must be a list.`)
      else {
        const seen = new Set([raw.category_id])
        for (const id of raw.additional_category_ids) {
          if (!isString(id) || !categoryIds.has(id)) bad(`${who}: an additional category does not exist.`)
          else if (seen.has(id)) bad(`${who}: category is assigned twice.`)
          seen.add(id)
        }
      }
    }
    const catalogueProblem = validateCatalogueFields(raw)
    if (catalogueProblem) bad(`${who}: ${catalogueProblem}`)
    const raidProblem = validateRaid(raw.raid)
    if (raidProblem) bad(`${who}: ${raidProblem}`)
    if (!name.trim() || name.length > 120) bad(`${who}: name must be 1 to 120 characters.`)
    if (!isString(raw.slug) || !SLUG_PATTERN.test(raw.slug)) bad(`${who}: slug must be lowercase letters, numbers and dashes.`)
    else if (productSlugs.has(raw.slug)) bad(`${who}: ${SLUG_USED_MESSAGE}`)
    else productSlugs.add(raw.slug)
    if (!isString(raw.description) || raw.description.length > 5000) bad(`${who}: description must be text up to 5000 characters.`)
    if (!Array.isArray(raw.images)) bad(`${who}: images must be a list.`)
    else {
      if (raw.images.length > 10) bad(`${who}: at most 10 images.`)
      for (const img of raw.images) {
        if (!isString(img) || !isAllowedImageRef(img)) bad(`${who}: every image must be a photo from this site (media/...) or an https link.`)
      }
    }
    if (raw.price_type !== 'static' && raw.price_type !== 'inquiry') bad(`${who}: price type must be "static" or "inquiry".`)
    else if (raw.price_type === 'static') {
      const p = raw.price
      if (typeof p !== 'number' || !Number.isFinite(p) || p <= 0) bad(`${who}: a fixed-price product needs a price above 0.`)
      else if (Math.round(p * 100) / 100 !== p || p >= 1e8) bad(`${who}: price can have at most 2 decimals and be under 100,000,000.`)
    } else if (raw.price !== null && raw.price !== undefined) {
      bad(`${who}: an inquiry product must not have a price.`)
    }
    if (typeof raw.is_active !== 'boolean') bad(`${who}: is_active must be true or false.`)
    if (typeof raw.is_featured !== 'boolean') bad(`${who}: is_featured must be true or false.`)
    if (!isInt(raw.sort_order)) bad(`${who}: sort order must be a whole number.`)
  })

  // ---------------------------------------------------------------- contact links
  let primaries = 0
  ;(contacts as unknown[]).forEach((raw, i) => {
    const label = `Contact link ${i + 1}`
    if (!isObject(raw)) return bad(`${label}: must be an object.`)
    const who = isString(raw.label) && raw.label ? `Contact link "${raw.label}"` : label
    if (!isString(raw.id) || !raw.id) bad(`${who}: id is missing.`)
    if (!isString(raw.platform) || !(CONTACT_PLATFORMS as readonly string[]).includes(raw.platform)) {
      bad(`${who}: platform must be one of ${CONTACT_PLATFORMS.join(', ')}.`)
    } else if (!isString(raw.value)) {
      bad(`${who}: value must be text.`)
    } else {
      const platform = raw.platform as (typeof CONTACT_PLATFORMS)[number]
      const err = validateContactValue(platform, normalizeContactValue(platform, raw.value))
      if (err) bad(`${who}: ${err}`)
    }
    if (!isString(raw.label) || !raw.label.trim() || raw.label.length > 60) bad(`${who}: label must be 1 to 60 characters.`)
    if (!isInt(raw.sort_order)) bad(`${who}: sort order must be a whole number.`)
    if (typeof raw.is_active !== 'boolean') bad(`${who}: is_active must be true or false.`)
    if (typeof raw.is_primary !== 'boolean') bad(`${who}: is_primary must be true or false.`)
    else if (raw.is_primary) primaries++
  })
  if (primaries > 1) bad('Only one contact link can be the primary (big) button.')

  // ---------------------------------------------------------------- texts and payment methods (optional)
  problems.push(...validateLabels(input.labels))

  if (input.payments !== undefined) {
    if (!Array.isArray(input.payments)) bad('"payments" must be a list.')
    else {
      if (input.payments.length > 20) bad('At most 20 payment methods.')
      const paymentIds = new Set<string>()
      input.payments.forEach((raw: unknown, i: number) => {
        const label = `Payment method ${i + 1}`
        if (!isObject(raw)) return bad(`${label}: must be an object.`)
        const who = isString(raw.label) && raw.label ? `Payment method "${raw.label}"` : label
        if (!isString(raw.id) || !raw.id) bad(`${who}: id is missing.`)
        else if (paymentIds.has(raw.id)) bad(`${who}: id is used twice.`)
        else paymentIds.add(raw.id)
        if (!isString(raw.kind) || !(PAYMENT_KINDS as readonly string[]).includes(raw.kind)) bad(`${who}: kind must be one of ${PAYMENT_KINDS.join(', ')}.`)
        if (!isString(raw.label) || !raw.label.trim() || raw.label.length > 40) bad(`${who}: name must be 1 to 40 characters.`)
        if (!isString(raw.note) || raw.note.length > 120) bad(`${who}: note must be text up to 120 characters.`)
        if (raw.url !== undefined && (!isString(raw.url) || paymentLink(raw.url) === null)) bad(`${who}: enter a valid HTTPS link or leave it blank.`)
        if (!isInt(raw.sort_order)) bad(`${who}: sort order must be a whole number.`)
        if (typeof raw.is_active !== 'boolean') bad(`${who}: is_active must be true or false.`)
      })
    }
  }

  // ---------------------------------------------------------------- pages, menu and footer (optional)
  const pageIds = new Set<string>()
  if (Array.isArray(input.pages)) for (const p of input.pages) if (isObject(p) && isString(p.id)) pageIds.add(p.id)
  const ids: TargetIds = { categories: categoryIds, products: productIds, pages: pageIds }
  problems.push(...validatePages(input.pages, { ...ids, isImage: isAllowedImageRef }))
  problems.push(...validateHeader(input.header, ids))
  problems.push(...validateFooter(input.footer, ids))
  problems.push(...validateShop(input.shop))

  return problems
}

/** Error thrown when a change would break a rule. `problems` lists everything wrong. */
export class ContentError extends Error {
  problems: string[]
  constructor(problems: string[]) {
    super(problems[0] ?? 'The change is not allowed.')
    this.name = 'ContentError'
    this.problems = problems
  }
}
