export type PriceType = 'static' | 'inquiry'

/** The only person who can use the admin panel is the owner of the GitHub repository. */
export type Role = 'owner'

export const CONTACT_PLATFORMS = [
  'instagram',
  'whatsapp',
  'telegram',
  'x',
  'facebook',
  'snapchat',
  'tiktok',
  'threads',
  'youtube',
  'linkedin',
  'email',
  'phone',
  'custom',
] as const

export type ContactPlatform = (typeof CONTACT_PLATFORMS)[number]

export interface SiteSettings {
  id: number
  site_name: string
  tagline: string
  logo_url: string | null
  banner_url: string | null
  banner_title: string
  banner_subtitle: string
  currency_code: string
  footer_text: string
  updated_at: string
}

export interface Category {
  id: string
  name: string
  slug: string
  description: string
  image_url: string | null
  sort_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export const RAID_TYPES = ['any', 'legendary', 'mega', 'event'] as const
export const RAID_AVAILABILITY = ['available', 'upcoming', 'unavailable'] as const

export interface RaidInvite {
  boss: string
  type: (typeof RAID_TYPES)[number]
  /** Null means a custom invite count to be agreed with the visitor. */
  quantity: number | null
  availability: (typeof RAID_AVAILABILITY)[number]
  starts_on: string | null
  ends_on: string | null
}

export const PRODUCT_AVAILABILITY = ['available', 'reserved', 'unavailable'] as const
export type ProductAvailability = (typeof PRODUCT_AVAILABILITY)[number]

export interface Product {
  id: string
  category_id: string
  /** Additional category memberships; omitted in older catalogues. */
  additional_category_ids?: string[]
  raid?: RaidInvite | null
  availability?: ProductAvailability
  badges?: string[]
  is_new?: boolean
  inquiry_message?: string
  name: string
  slug: string
  description: string
  images: string[]
  price_type: PriceType
  price: number | null
  is_active: boolean
  is_featured: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

export interface ContactLink {
  id: string
  platform: ContactPlatform
  label: string
  value: string
  sort_order: number
  is_active: boolean
  is_primary: boolean
  created_at: string
  updated_at: string
}

export const PAYMENT_KINDS = [
  'paypal',
  'upi',
  'card',
  'bank_transfer',
  'cash',
  'venmo',
  'zelle',
  'cashapp',
  'wise',
  'crypto',
  'custom',
] as const

export type PaymentKind = (typeof PAYMENT_KINDS)[number]

/** A way the shop accepts payment. Shown to visitors only. Nothing is paid on the website. */
export interface PaymentMethod {
  id: string
  kind: PaymentKind
  label: string
  /** Short extra line, for example "India customers only". */
  note: string
  /** Optional external link for the footer badge. */
  url?: string
  sort_order: number
  is_active: boolean
}

/** Everything the website shows. Stored in the repo as public/content/store.json. */
export interface StoreData {
  settings: SiteSettings
  categories: Category[]
  products: Product[]
  contacts: ContactLink[]
  /** Texts the owner changed. Only the changed ones are stored (see labels.ts for the defaults). */
  labels?: Record<string, string>
  /** Accepted payment methods. Missing in old files: PayPal is used. */
  payments?: PaymentMethod[]
  /** Pages made of blocks. Missing in old files: a home page is built from the banner settings. */
  pages?: Page[]
  header?: HeaderConfig
  footer?: FooterConfig
  shop?: ShopConfig
}

export type PaymentMethodInput = Omit<PaymentMethod, 'id'>

// ---------------------------------------------------------------- pages, blocks, menu, footer

/** Where a menu item, button or link points. Stored by id, so renaming a slug never breaks a link. */
export type LinkTarget =
  | { type: 'home' }
  | { type: 'products' }
  | { type: 'category'; id: string }
  | { type: 'product'; id: string }
  | { type: 'page'; id: string }
  | { type: 'url'; url: string }

export const BLOCK_TYPES = [
  'hero',
  'slider',
  'search',
  'featured_products',
  'product_grid',
  'categories',
  'text',
  'image',
  'image_text',
  'faq',
  'testimonials',
  'video',
  'payment_methods',
  'contact_cta',
  'spacer',
] as const

export type BlockType = (typeof BLOCK_TYPES)[number]

/** One building piece of a page. What it shows is set by its type; the settings are in props. */
export interface Block {
  id: string
  type: BlockType
  is_active: boolean
  props: Record<string, unknown>
}

export interface Page {
  id: string
  title: string
  /** The address: /<slug>. Unused for the home page, which is always "/". */
  slug: string
  seo_description: string
  is_home: boolean
  is_active: boolean
  blocks: Block[]
}

export type PageInput = Omit<Page, 'id'>

export interface MenuItem {
  id: string
  /** Empty = use the natural name (the page title, category name, "Home"...). Required for web links. */
  label: string
  target: LinkTarget
  new_tab: boolean
  /** One level only. Items in here have no children of their own. */
  children?: MenuItem[]
}

export interface HeaderConfig {
  show_logo: boolean
  show_name: boolean
  show_search: boolean
  show_theme_toggle: boolean
  /** The bar at the bottom of a phone screen (Home, Shop, Search, Contact). */
  bottom_bar: boolean
  announcement: { is_active: boolean; text: string; target: LinkTarget | null }
  menu: MenuItem[]
}

/** How the product pages and product lists behave. */
export interface ShopConfig {
  show_category: boolean
  show_related: boolean
  show_share: boolean
  show_payments: boolean
  /** The Buy / Inquire bar fixed to the bottom of a phone screen on a product page. */
  sticky_bar: boolean
  /** Products shown first in a list, and added by each "Load more". */
  page_size: number
}

export interface FooterColumn {
  id: string
  title: string
  links: { id: string; label: string; target: LinkTarget; new_tab: boolean }[]
}

export interface FooterConfig {
  /** Short text under the store name. Empty = the one from Site settings. */
  text: string
  /** Bottom line. {year} and {site} are filled in. */
  copyright: string
  show_contacts: boolean
  show_payments: boolean
  columns: FooterColumn[]
}

export type CategoryInput = Pick<
  Category,
  'name' | 'slug' | 'description' | 'image_url' | 'sort_order' | 'is_active'
>

export type ProductInput = Pick<
  Product,
  | 'category_id'
  | 'additional_category_ids'
  | 'raid'
  | 'availability'
  | 'badges'
  | 'is_new'
  | 'inquiry_message'
  | 'name'
  | 'slug'
  | 'description'
  | 'images'
  | 'price_type'
  | 'price'
  | 'is_active'
  | 'is_featured'
  | 'sort_order'
>

export type ContactLinkInput = Pick<
  ContactLink,
  'platform' | 'label' | 'value' | 'sort_order' | 'is_active' | 'is_primary'
>

export type SiteSettingsInput = Omit<SiteSettings, 'id' | 'updated_at'>
