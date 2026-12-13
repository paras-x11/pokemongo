/**
 * Every text of the public website that the owner can change in Admin > Texts.
 *
 * Only the texts the owner changed are stored in store.json ("labels"). Everything else uses the
 * default written here. Words in {curly braces} are filled in by the site (for example {left}).
 */

export interface LabelDef {
  key: string
  /** The text used when the owner has not changed it. */
  text: string
  group: string
  /** Where visitors see it. Shown as help in the admin. */
  where: string
  /** The {words} this text may contain. */
  vars?: readonly string[]
}

export const LABEL_DEFS = [
  // ---- Header and menu
  { key: 'nav.home', text: 'Home', group: 'Header and menu', where: 'Menu link to the home page' },
  { key: 'nav.products', text: 'All products', group: 'Header and menu', where: 'Menu link to the full product list' },
  { key: 'search.placeholder', text: 'Search products', group: 'Header and menu', where: 'Grey hint inside every search box' },
  { key: 'search.button', text: 'Search', group: 'Header and menu', where: 'Search button (read by screen readers on phones)' },
  // ---- Home page
  { key: 'home.browse', text: 'Browse products', group: 'Home page', where: 'White button on the home banner' },
  { key: 'home.featured', text: 'Featured', group: 'Home page', where: 'Featured products heading' },
  { key: 'home.categories', text: 'Shop by category', group: 'Home page', where: 'Shop by category heading' },
  { key: 'home.view_all', text: 'View all', group: 'Home page', where: 'Link next to a section title' },
  { key: 'home.no_products_title', text: 'No products yet', group: 'Home page', where: 'Shown when the shop has no products' },
  { key: 'home.no_products_text', text: 'New products are on the way. Check back soon.', group: 'Home page', where: 'Under "No products yet"' },
  // ---- Product cards and product page
  { key: 'product.buy', text: 'Buy now', group: 'Products', where: 'Button on products that have a fixed price' },
  { key: 'product.inquire', text: 'Inquire', group: 'Products', where: 'Button on products without a price' },
  { key: 'product.price_on_request', text: 'Price on request', group: 'Products', where: 'Small tag on product cards without a price' },
  { key: 'product.price_on_request_long', text: 'Price on request. Message us for details.', group: 'Products', where: 'Product page, products without a price' },
  { key: 'product.featured_badge', text: 'Featured', group: 'Products', where: 'Badge on featured product photos' },
  { key: 'product.details', text: 'Details', group: 'Products', where: 'Title above the product description' },
  { key: 'product.related', text: 'You may also like', group: 'Products', where: 'Title above similar products' },
  { key: 'product.share', text: 'Share', group: 'Products', where: 'Share button on the product page' },
  // ---- Product lists
  { key: 'list.products_title', text: 'All products', group: 'Product lists', where: 'Heading of the product list page' },
  { key: 'list.search_placeholder', text: 'Search by name, description or category', group: 'Product lists', where: 'Search box on the product list page' },
  { key: 'list.load_more', text: 'Load more ({left} left)', group: 'Product lists', where: 'Button at the end of a long list', vars: ['left'] },
  { key: 'list.showing', text: 'Showing {shown} of {total}', group: 'Product lists', where: 'Small text under the Load more button', vars: ['shown', 'total'] },
  { key: 'list.none_title', text: 'No products found', group: 'Product lists', where: 'When a search or category has no products' },
  { key: 'list.none_text', text: 'Nothing here yet.', group: 'Product lists', where: 'Under "No products found" when nobody searched' },
  // ---- Contact window
  { key: 'contact.title_buy', text: 'Order this product', group: 'Contact window', where: 'Title of the window for fixed-price products' },
  { key: 'contact.title_inquire', text: 'Ask about this product', group: 'Contact window', where: 'Title of the window for products without a price' },
  { key: 'contact.subtitle', text: "Send us a message and we'll reply as soon as we can.", group: 'Contact window', where: 'Under the window title' },
  { key: 'contact.others', text: 'Or reach us on', group: 'Contact window', where: 'Above the smaller contact buttons' },
  { key: 'contact.message_title', text: 'Your message', group: 'Contact window', where: 'Title of the ready-made message box' },
  { key: 'contact.copy', text: 'Copy message', group: 'Contact window', where: 'Button that copies the message' },
  { key: 'contact.copy_hint', text: "Instagram can't fill in messages for you. We copy it when you tap the button, so just paste it in the chat.", group: 'Contact window', where: 'Help text under the Copy button' },
  // ---- Footer
  { key: 'footer.contacts', text: 'Contact us', group: 'Footer', where: 'Heading above the footer contact links' },
  { key: 'footer.social', text: 'Social media', group: 'Footer', where: 'Heading above the footer profile links' },
  // ---- Payments
  { key: 'payments.title', text: 'We accept', group: 'Payments', where: 'Title above the list of payment methods' },
  { key: 'payments.note', text: 'You do not pay on this website. Message us and we will arrange the payment with you in the chat.', group: 'Payments', where: 'Under the payment methods in the contact window and on the product page' },
  // ---- Page not found
  { key: 'notfound.title', text: 'Page not found', group: 'Page not found', where: 'Heading when an address does not exist' },
  { key: 'notfound.text', text: "The page you're looking for doesn't exist or has moved.", group: 'Page not found', where: 'Under the heading' },
  { key: 'notfound.go_home', text: 'Go home', group: 'Page not found', where: 'Button on the not-found page' },
] as const satisfies readonly LabelDef[]

export type LabelKey = (typeof LABEL_DEFS)[number]['key']

export const MAX_LABEL_LENGTH = 300

const DEFAULTS = new Map<string, string>(LABEL_DEFS.map((d) => [d.key, d.text]))

export function isLabelKey(key: string): key is LabelKey {
  return DEFAULTS.has(key)
}

export function defaultLabel(key: LabelKey): string {
  return DEFAULTS.get(key) ?? key
}

/** The text to show: the owner's text when set, otherwise the default. {words} are filled in. */
export function labelText(overrides: Record<string, string> | undefined, key: LabelKey, vars?: Record<string, string | number>): string {
  const custom = overrides?.[key]
  let text = typeof custom === 'string' && custom.trim() !== '' ? custom : defaultLabel(key)
  if (vars) for (const [k, v] of Object.entries(vars)) text = text.split(`{${k}}`).join(String(v))
  return text
}

/** Problems with a set of overrides, in plain language (empty list = fine). */
export function validateLabels(input: unknown): string[] {
  if (input === undefined) return []
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return ['"labels" must be an object.']
  const problems: string[] = []
  for (const [key, value] of Object.entries(input)) {
    if (!isLabelKey(key)) problems.push(`Text "${key}" is not a known text.`)
    else if (typeof value !== 'string') problems.push(`Text "${key}" must be text.`)
    else if (value.length > MAX_LABEL_LENGTH) problems.push(`Text "${key}" must be at most ${MAX_LABEL_LENGTH} characters.`)
  }
  return problems
}

/** The overrides without empty ones and without ones equal to the default. */
export function compactLabels(values: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(values)) {
    if (isLabelKey(key) && value.trim() !== '' && value !== defaultLabel(key)) out[key] = value.trim()
  }
  return out
}

// ---- remembering the last texts, so a returning visitor does not see the defaults flash first

const CACHE_KEY = 'site-labels-cache-v1'

export function loadCachedLabels(): Record<string, string> | undefined {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return undefined
    const parsed: unknown = JSON.parse(raw)
    return validateLabels(parsed).length === 0 ? (parsed as Record<string, string>) : undefined
  } catch {
    return undefined
  }
}

export function saveCachedLabels(labels: Record<string, string>): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(labels))
  } catch {
    // private mode or storage full: only an optimisation
  }
}
