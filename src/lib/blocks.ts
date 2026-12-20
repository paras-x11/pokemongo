/**
 * The building pieces ("blocks") of pages: what each block is called, what it can be set to,
 * what its starting settings are, and the rules for its settings.
 *
 * Everything the admin editor shows (labels, help, limits) and everything the validator checks
 * comes from the field lists below, so adding a setting is one line in one place.
 * Photos are always stored in a property called `image`, so the code that uploads and cleans up
 * photos finds them in every block.
 */
import { pageSlugProblem, validateTarget, type TargetIds } from './links.ts'
import { youtubeId } from './youtube.ts'
import type { Block, BlockType, Page, StoreData } from './types.ts'
import { BLOCK_TYPES } from './types.ts'

export interface FieldBase {
  key: string
  label: string
  /** Short help shown under the field in the admin. */
  help?: string
}

export type FieldDef =
  | (FieldBase & { kind: 'text'; max: number; required?: boolean; placeholder?: string })
  | (FieldBase & { kind: 'textarea'; max: number; placeholder?: string })
  | (FieldBase & { kind: 'number'; min: number; max: number })
  | (FieldBase & { kind: 'select'; options: { value: string; label: string }[] })
  | (FieldBase & { kind: 'bool' })
  | (FieldBase & { kind: 'image' })
  | (FieldBase & { kind: 'target'; optional?: boolean })
  | (FieldBase & { kind: 'category' })
  | (FieldBase & { kind: 'youtube' })
  | (FieldBase & {
      kind: 'list'
      max: number
      itemName: string
      fields: FieldDef[]
      /** The settings of a new item (without id). */
      blank: () => Record<string, unknown>
    })

export interface BlockDef {
  type: BlockType
  name: string
  /** One line: what this block is. */
  summary: string
  /** Where it appears and what the visitor can do. */
  help: string
  fields: FieldDef[]
  defaults: () => Record<string, unknown>
}

const SIZE_OPTIONS = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
]

export const BLOCK_DEFS: Record<BlockType, BlockDef> = {
  hero: {
    type: 'hero',
    name: 'Banner',
    summary: 'A big banner with a title, a line of text, a photo and buttons.',
    help: 'Put it first on the page. Without a photo it shows coloured shapes. The second button is your primary contact link (for example Instagram).',
    fields: [
      { key: 'title', label: 'Title', kind: 'text', max: 120, placeholder: 'Discover something you will love' },
      { key: 'subtitle', label: 'Text under the title', kind: 'textarea', max: 300 },
      { key: 'image', label: 'Background photo', kind: 'image', help: 'Wide photos work best. Optional.' },
      { key: 'button_label', label: 'Button text', kind: 'text', max: 40, placeholder: 'Empty = "Browse products"', help: 'The white button.' },
      { key: 'button_target', label: 'Button leads to', kind: 'target', optional: true, help: 'Leave empty for no white button.' },
      { key: 'show_contact_button', label: 'Show the primary contact button', kind: 'bool', help: 'The second button, from Contact links.' },
    ],
    defaults: () => ({ title: 'Welcome', subtitle: '', image: null, button_label: '', button_target: { type: 'products' }, show_contact_button: true }),
  },
  slider: {
    type: 'slider',
    name: 'Photo slider',
    summary: 'Photos that visitors swipe through, each with an optional title and link.',
    help: 'Good for offers and new arrivals. On a phone visitors swipe. Photos do not move by themselves unless you turn that on.',
    fields: [
      { key: 'autoplay', label: 'Move to the next photo by itself', kind: 'bool', help: 'Every 5 seconds. Off for people who asked their device for less motion.' },
      {
        key: 'slides',
        label: 'Slides',
        kind: 'list',
        max: 10,
        itemName: 'slide',
        blank: () => ({ image: null, title: '', subtitle: '', link_label: '', link: null }),
        fields: [
          { key: 'image', label: 'Photo', kind: 'image' },
          { key: 'title', label: 'Title', kind: 'text', max: 80 },
          { key: 'subtitle', label: 'Text', kind: 'text', max: 160 },
          { key: 'link_label', label: 'Button text', kind: 'text', max: 40, help: 'Shown only when the slide leads somewhere.' },
          { key: 'link', label: 'Slide leads to', kind: 'target', optional: true },
        ],
      },
    ],
    defaults: () => ({ autoplay: false, slides: [] }),
  },
  search: {
    type: 'search',
    name: 'Search box',
    summary: 'A search box. Visitors type a word and see matching products.',
    help: 'Place it near the top. The hint inside the box is the text "Search products" from Texts.',
    fields: [{ key: 'title', label: 'Title above the box (optional)', kind: 'text', max: 80 }],
    defaults: () => ({ title: '' }),
  },
  featured_products: {
    type: 'featured_products',
    name: 'Featured products',
    summary: 'A row of products you marked as Featured.',
    help: 'Mark products as Featured in Products. If none is marked, the newest products are shown.',
    fields: [
      { key: 'title', label: 'Title', kind: 'text', max: 80, placeholder: 'Empty = "Featured"' },
      { key: 'count', label: 'How many products', kind: 'number', min: 1, max: 24 },
      { key: 'show_view_all', label: 'Show a "View all" link', kind: 'bool' },
    ],
    defaults: () => ({ title: '', count: 8, show_view_all: true }),
  },
  product_grid: {
    type: 'product_grid',
    name: 'Product list',
    summary: 'A list of products, all of them or one category, with a Load more button.',
    help: 'Use it for a category such as "New arrivals". When there are more products than fit, a Load more button appears.',
    fields: [
      { key: 'title', label: 'Title', kind: 'text', max: 80 },
      { key: 'category_id', label: 'Show products from', kind: 'category' },
      { key: 'count', label: 'Products shown first', kind: 'number', min: 2, max: 48, help: 'Visitors can load more.' },
      { key: 'show_view_all', label: 'Show a "View all" link', kind: 'bool' },
    ],
    defaults: () => ({ title: '', category_id: '', count: 12, show_view_all: true }),
  },
  categories: {
    type: 'categories',
    name: 'Categories',
    summary: 'Cards for your categories. Visitors tap one to see its products.',
    help: 'Categories come from Categories in the admin menu. Hidden categories are not shown.',
    fields: [
      { key: 'title', label: 'Title', kind: 'text', max: 80, placeholder: 'Empty = "Shop by category"' },
      {
        key: 'layout',
        label: 'Layout',
        kind: 'select',
        options: [
          { value: 'grid', label: 'Grid' },
          { value: 'scroll', label: 'One row you can swipe' },
        ],
      },
    ],
    defaults: () => ({ title: '', layout: 'grid' }),
  },
  text: {
    type: 'text',
    name: 'Text',
    summary: 'A title and text. Good for About us, Shipping and Refund policy.',
    help: 'Type plain text. Marks you can use: # Big heading, ## Smaller heading, - list item, **bold**, *italic*, [link text](https://example.com). Links inside the store look like [Refund](/refund-policy). HTML is not allowed.',
    fields: [
      { key: 'title', label: 'Title (optional)', kind: 'text', max: 120 },
      { key: 'body', label: 'Text', kind: 'textarea', max: 8000 },
      {
        key: 'align',
        label: 'Alignment',
        kind: 'select',
        options: [
          { value: 'left', label: 'Left' },
          { value: 'center', label: 'Centre' },
        ],
      },
    ],
    defaults: () => ({ title: '', body: '', align: 'left' }),
  },
  image: {
    type: 'image',
    name: 'Photo',
    summary: 'One photo, with an optional caption and link.',
    help: 'Add a short description of the photo for people who cannot see it.',
    fields: [
      { key: 'image', label: 'Photo', kind: 'image' },
      { key: 'alt', label: 'Description of the photo', kind: 'text', max: 160 },
      { key: 'caption', label: 'Caption (optional)', kind: 'text', max: 160 },
      { key: 'link', label: 'Photo leads to (optional)', kind: 'target', optional: true },
    ],
    defaults: () => ({ image: null, alt: '', caption: '', link: null }),
  },
  image_text: {
    type: 'image_text',
    name: 'Photo and text',
    summary: 'A photo next to a title and text, with an optional button.',
    help: 'On a phone the photo is above the text. On bigger screens they sit side by side.',
    fields: [
      { key: 'image', label: 'Photo', kind: 'image' },
      { key: 'title', label: 'Title', kind: 'text', max: 120 },
      { key: 'body', label: 'Text', kind: 'textarea', max: 4000 },
      {
        key: 'image_side',
        label: 'Photo on',
        kind: 'select',
        options: [
          { value: 'left', label: 'Left' },
          { value: 'right', label: 'Right' },
        ],
      },
      { key: 'button_label', label: 'Button text (optional)', kind: 'text', max: 40 },
      { key: 'button_target', label: 'Button leads to', kind: 'target', optional: true },
    ],
    defaults: () => ({ image: null, title: '', body: '', image_side: 'left', button_label: '', button_target: null }),
  },
  faq: {
    type: 'faq',
    name: 'Questions and answers',
    summary: 'A list of questions. Tapping a question shows its answer.',
    help: 'Good for delivery, returns and payment questions.',
    fields: [
      { key: 'title', label: 'Title', kind: 'text', max: 80 },
      {
        key: 'items',
        label: 'Questions',
        kind: 'list',
        max: 30,
        itemName: 'question',
        blank: () => ({ q: '', a: '' }),
        fields: [
          { key: 'q', label: 'Question', kind: 'text', max: 200, required: true },
          { key: 'a', label: 'Answer', kind: 'textarea', max: 2000 },
        ],
      },
    ],
    defaults: () => ({ title: 'Frequently asked questions', items: [] }),
  },
  testimonials: {
    type: 'testimonials',
    name: 'Customer reviews',
    summary: 'What customers say about you, with their name and an optional photo.',
    help: 'Only add reviews that are real and that the customer agreed to share.',
    fields: [
      { key: 'title', label: 'Title', kind: 'text', max: 80 },
      {
        key: 'items',
        label: 'Reviews',
        kind: 'list',
        max: 12,
        itemName: 'review',
        blank: () => ({ name: '', text: '', image: null }),
        fields: [
          { key: 'name', label: 'Customer name', kind: 'text', max: 60, required: true },
          { key: 'text', label: 'What they said', kind: 'textarea', max: 500 },
          { key: 'image', label: 'Photo (optional)', kind: 'image' },
        ],
      },
    ],
    defaults: () => ({ title: 'What customers say', items: [] }),
  },
  video: {
    type: 'video',
    name: 'YouTube video',
    summary: 'A video from YouTube that plays on your page.',
    help: 'Paste the address of the video from YouTube. Only YouTube is allowed. The video loads from youtube-nocookie.com.',
    fields: [
      { key: 'title', label: 'Title (optional)', kind: 'text', max: 120 },
      { key: 'url', label: 'YouTube address', kind: 'youtube' },
    ],
    defaults: () => ({ title: '', url: '' }),
  },
  payment_methods: {
    type: 'payment_methods',
    name: 'We accept (payment methods)',
    summary: 'The list of payment methods you accept.',
    help: 'The methods come from Payment methods in the admin menu. Visitors do not pay on the website.',
    fields: [],
    defaults: () => ({}),
  },
  contact_cta: {
    type: 'contact_cta',
    name: 'Contact buttons',
    summary: 'A box with all your contact buttons (Instagram, WhatsApp...).',
    help: 'The buttons come from Contact links in the admin menu.',
    fields: [
      { key: 'title', label: 'Title', kind: 'text', max: 80 },
      { key: 'text', label: 'Text under the title (optional)', kind: 'textarea', max: 300 },
    ],
    defaults: () => ({ title: 'Contact us', text: '' }),
  },
  spacer: {
    type: 'spacer',
    name: 'Space or line',
    summary: 'Empty space, or a thin line, between two blocks.',
    help: 'Use it to give a page more air.',
    fields: [
      { key: 'size', label: 'Size', kind: 'select', options: SIZE_OPTIONS },
      { key: 'divider', label: 'Draw a thin line', kind: 'bool' },
    ],
    defaults: () => ({ size: 'medium', divider: false }),
  },
}

export const BLOCK_LIST: BlockDef[] = BLOCK_TYPES.map((t) => BLOCK_DEFS[t])

export function isBlockType(value: unknown): value is BlockType {
  return typeof value === 'string' && (BLOCK_TYPES as readonly string[]).includes(value)
}

export function newBlock(type: BlockType, id: string = crypto.randomUUID()): Block {
  return { id, type, is_active: true, props: BLOCK_DEFS[type].defaults() }
}

// ---------------------------------------------------------------- photos inside blocks

/** Apply `fn` to every photo (`image` property) in some props, at any depth. Returns a copy. */
export function mapImages<T>(value: T, fn: (image: string) => string): T {
  if (Array.isArray(value)) return value.map((v) => mapImages(v, fn)) as T
  if (typeof value === 'object' && value !== null) {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) {
      out[k] = k === 'image' && typeof v === 'string' && v ? fn(v) : mapImages(v, fn)
    }
    return out as T
  }
  return value
}

/** Same as mapImages, but `fn` may wait (uploading photos). Changes the value in place. */
export async function mapImagesAsync(value: unknown, fn: (image: string) => Promise<string>): Promise<void> {
  if (Array.isArray(value)) {
    for (const v of value) await mapImagesAsync(v, fn)
  } else if (typeof value === 'object' && value !== null) {
    const o = value as Record<string, unknown>
    for (const k of Object.keys(o)) {
      if (k === 'image' && typeof o[k] === 'string' && o[k]) o[k] = await fn(o[k] as string)
      else await mapImagesAsync(o[k], fn)
    }
  }
}

export function collectBlockImages(pages: Page[] | undefined): string[] {
  const out: string[] = []
  for (const p of pages ?? []) for (const b of p.blocks ?? []) mapImages(b.props, (i) => (out.push(i), i))
  return out
}

// ---------------------------------------------------------------- rules

export interface PageRuleContext extends TargetIds {
  isImage: (value: string) => boolean
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function validateFields(fields: FieldDef[], props: Record<string, unknown>, who: string, ctx: PageRuleContext, bad: (m: string) => void) {
  for (const f of fields) {
    const v = props[f.key]
    const name = `${who}: ${f.label}`
    switch (f.kind) {
      case 'text':
      case 'textarea':
        if (v === undefined) break
        if (typeof v !== 'string') bad(`${name} must be text.`)
        else if (v.length > f.max) bad(`${name} must be at most ${f.max} characters.`)
        else if ('required' in f && f.required && !v.trim()) bad(`${name} cannot be empty.`)
        break
      case 'number':
        if (v === undefined) break
        if (typeof v !== 'number' || !Number.isInteger(v) || v < f.min || v > f.max) bad(`${name} must be a whole number from ${f.min} to ${f.max}.`)
        break
      case 'select':
        if (v === undefined) break
        if (typeof v !== 'string' || !f.options.some((o) => o.value === v)) bad(`${name} has a value that is not allowed.`)
        break
      case 'bool':
        if (v !== undefined && typeof v !== 'boolean') bad(`${name} must be on or off.`)
        break
      case 'image':
        if (v !== undefined && v !== null && (typeof v !== 'string' || !ctx.isImage(v))) bad(`${name} must be a photo from this site (media/...) or an https link.`)
        break
      case 'target':
        if (v === undefined || v === null) {
          if (!f.optional && v === null) bad(`${name}: choose where it leads.`)
          break
        }
        {
          const problem = validateTarget(v, ctx)
          if (problem) bad(`${name}: ${problem}`)
        }
        break
      case 'category':
        if (v === undefined || v === '') break
        if (typeof v !== 'string' || !ctx.categories.has(v)) bad(`${name}: that category does not exist.`)
        break
      case 'youtube':
        if (v === undefined || v === '') break
        if (typeof v !== 'string' || !youtubeId(v)) bad(`${name} must be a YouTube address (https://www.youtube.com/watch?v=...).`)
        break
      case 'list': {
        if (v === undefined) break
        if (!Array.isArray(v)) {
          bad(`${name} must be a list.`)
          break
        }
        if (v.length > f.max) bad(`${name}: at most ${f.max} ${f.itemName}s.`)
        const ids = new Set<string>()
        v.forEach((item, i) => {
          if (!isObject(item)) return bad(`${name} ${i + 1} must be an object.`)
          if (typeof item.id !== 'string' || !item.id) bad(`${name} ${i + 1}: id is missing.`)
          else if (ids.has(item.id)) bad(`${name} ${i + 1}: id is used twice.`)
          else ids.add(item.id)
          validateFields(f.fields, item, `${name} ${i + 1}`, ctx, bad)
        })
        break
      }
    }
  }
}

export function validatePages(input: unknown, ctx: PageRuleContext): string[] {
  const problems: string[] = []
  const bad = (m: string) => problems.push(m)
  if (input === undefined) return problems
  if (!Array.isArray(input)) return ['"pages" must be a list.']
  if (input.length > 30) bad('At most 30 pages.')

  const pageIds = new Set<string>()
  const slugs = new Set<string>()
  let homes = 0
  input.forEach((raw: unknown, i) => {
    const label = `Page ${i + 1}`
    if (!isObject(raw)) return bad(`${label}: must be an object.`)
    const title = typeof raw.title === 'string' ? raw.title : ''
    const who = title ? `Page "${title}"` : label
    if (typeof raw.id !== 'string' || !raw.id) bad(`${who}: id is missing.`)
    else if (pageIds.has(raw.id)) bad(`${who}: id is used twice.`)
    else pageIds.add(raw.id)
    if (!title.trim() || title.length > 80) bad(`${who}: title must be 1 to 80 characters.`)
    if (typeof raw.is_home !== 'boolean') bad(`${who}: is_home must be true or false.`)
    if (typeof raw.is_active !== 'boolean') bad(`${who}: is_active must be true or false.`)
    if (typeof raw.seo_description !== 'string' || raw.seo_description.length > 300) bad(`${who}: description must be text up to 300 characters.`)
    if (raw.is_home === true) {
      homes++
      if (raw.is_active === false) bad(`${who}: the home page cannot be hidden.`)
    } else {
      const slug = typeof raw.slug === 'string' ? raw.slug : ''
      const problem = pageSlugProblem(slug)
      if (problem) bad(`${who}: ${problem}`)
      else if (slugs.has(slug)) bad(`${who}: the address /${slug} is used by another page.`)
      else slugs.add(slug)
    }
    if (!Array.isArray(raw.blocks)) return bad(`${who}: blocks must be a list.`)
    if (raw.blocks.length > 60) bad(`${who}: at most 60 blocks.`)
    const blockIds = new Set<string>()
    raw.blocks.forEach((b: unknown, j) => {
      const bwho = `${who}, block ${j + 1}`
      if (!isObject(b)) return bad(`${bwho}: must be an object.`)
      if (typeof b.id !== 'string' || !b.id) bad(`${bwho}: id is missing.`)
      else if (blockIds.has(b.id)) bad(`${bwho}: id is used twice.`)
      else blockIds.add(b.id)
      if (typeof b.is_active !== 'boolean') bad(`${bwho}: is_active must be true or false.`)
      if (!isBlockType(b.type)) return bad(`${bwho}: block type "${String(b.type)}" is not known.`)
      if (!isObject(b.props)) return bad(`${bwho}: settings are missing.`)
      validateFields(BLOCK_DEFS[b.type].fields, b.props, `${who}, ${BLOCK_DEFS[b.type].name}`, ctx, bad)
    })
  })
  if (input.length > 0 && homes !== 1) bad(homes === 0 ? 'One page must be the home page.' : 'Only one page can be the home page.')
  return problems
}

// ---------------------------------------------------------------- the home page of old files

/** The home page the site always had: banner, search, featured products and categories. */
export function defaultHomePage(store: Pick<StoreData, 'settings'>): Page {
  const s = store.settings
  const hero = newBlock('hero', 'default-home-hero')
  hero.props = {
    ...hero.props,
    title: s.banner_title || s.site_name,
    subtitle: s.banner_subtitle || s.tagline,
    image: s.banner_url,
  }
  return {
    id: 'default-home',
    title: 'Home',
    slug: '',
    seo_description: '',
    is_home: true,
    is_active: true,
    blocks: [hero, newBlock('search', 'default-home-search'), newBlock('featured_products', 'default-home-featured'), newBlock('categories', 'default-home-categories')],
  }
}
