import { productCategoryIds } from './product-categories.ts'
/**
 * Every read and write of the store data.
 *  - Public reads come from the deployed site (public/content/store.json).
 *  - Admin reads come straight from the GitHub repository, so the owner sees a change right away.
 *  - Every admin write is ONE GitHub commit (see github.ts). The site goes live after it rebuilds.
 */
import { PRODUCTS_IN_CATEGORY_MESSAGE, SLUG_USED_MESSAGE } from './content-rules'
import { ADMIN_SEGMENT } from './admin-path'
import { defaultHomePage } from './blocks'
import { compactLabels } from './labels'
import { MAX_PAGE_SLUG_LENGTH, defaultFooter, defaultHeader, defaultShop, pageSlugProblem, type LinkContext } from './links'
import { removeReferences } from './references'
import { slugify } from './slug'
import { commitChange, readStoreAt, storedToRaw } from './github'
import { DEFAULT_PAYMENTS, activePayments } from './payments'
import { fetchPublicStore, mapStoreImages, normalizeStore } from './store'
import type {
  Category,
  CategoryInput,
  ContactLink,
  ContactLinkInput,
  FooterConfig,
  HeaderConfig,
  Page,
  PageInput,
  ShopConfig,
  PaymentMethod,
  PaymentMethodInput,
  Product,
  ProductInput,
  ProductAvailability,
  SiteSettings,
  SiteSettingsInput,
  StoreData,
} from './types'

const byOrderThenName = (a: Category, b: Category) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)
const nowIso = () => new Date().toISOString()
const newId = () => crypto.randomUUID()

// ---------------------------------------------------------------- public reads

export async function fetchSiteSettings(): Promise<SiteSettings | null> {
  return (await fetchPublicStore()).settings
}

/** Active categories only. */
export async function fetchPublicCategories(): Promise<Category[]> {
  return (await fetchPublicStore()).categories.filter((c) => c.is_active).sort(byOrderThenName)
}

/** Active products with at least one active category. */
export async function fetchPublicProducts(): Promise<Product[]> {
  const store = await fetchPublicStore()
  const activeCategories = new Set(store.categories.filter((c) => c.is_active).map((c) => c.id))
  return store.products
    .filter((p) => p.is_active && productCategoryIds(p).some((id) => activeCategories.has(id)))
    .sort((a, b) => a.sort_order - b.sort_order || b.created_at.localeCompare(a.created_at))
}

export async function fetchPublicContactLinks(): Promise<ContactLink[]> {
  return (await fetchPublicStore()).contacts.filter((l) => l.is_active).sort((a, b) => a.sort_order - b.sort_order)
}

export async function fetchPublicLabels(): Promise<Record<string, string>> {
  return (await fetchPublicStore()).labels ?? {}
}

export async function fetchPublicPages(): Promise<Page[]> {
  return ((await fetchPublicStore()).pages ?? []).filter((p) => p.is_active)
}

export interface Layout {
  header: HeaderConfig
  footer: FooterConfig
  shop: ShopConfig
}

export async function fetchPublicLayout(): Promise<Layout> {
  const s = await fetchPublicStore()
  return { header: s.header ?? defaultHeader(s.categories), footer: s.footer ?? defaultFooter(), shop: s.shop ?? defaultShop() }
}

/** Names of things the menu and links can point at (only visible ones). */
export async function fetchPublicLinkContext(): Promise<LinkContext> {
  const s = await fetchPublicStore()
  return { categories: s.categories, products: s.products.filter((p) => productCategoryIds(p).some((id) => s.categories.some((c) => c.id === id && c.is_active))), pages: s.pages ?? [] }
}

export async function fetchPublicPayments(): Promise<PaymentMethod[]> {
  return activePayments((await fetchPublicStore()).payments)
}

// ---------------------------------------------------------------- admin reads (from GitHub)

let adminInflight: Promise<StoreData> | null = null

/** The store as it is in the repository now, with photos shown through raw.githubusercontent.com. */
export function fetchAdminStore(): Promise<StoreData> {
  if (!adminInflight) {
    adminInflight = readStoreAt()
      .then((store) => mapStoreImages(normalizeStore(store), (v) => storedToRaw(v)))
      .finally(() => {
        adminInflight = null
      })
  }
  return adminInflight
}

export async function fetchAdminSettings(): Promise<SiteSettings> {
  return (await fetchAdminStore()).settings
}

export async function fetchAllCategories(): Promise<Category[]> {
  return (await fetchAdminStore()).categories.sort(byOrderThenName)
}

export async function fetchAllProducts(): Promise<Product[]> {
  return (await fetchAdminStore()).products.sort((a, b) => a.sort_order - b.sort_order || b.created_at.localeCompare(a.created_at))
}

export async function fetchAllContactLinks(): Promise<ContactLink[]> {
  return (await fetchAdminStore()).contacts.sort((a, b) => a.sort_order - b.sort_order)
}

export async function fetchAllPages(): Promise<Page[]> {
  return (await fetchAdminStore()).pages ?? []
}

export async function fetchAdminLayout(): Promise<Layout> {
  const s = await fetchAdminStore()
  return { header: s.header ?? defaultHeader(s.categories), footer: s.footer ?? defaultFooter(), shop: s.shop ?? defaultShop() }
}

export async function fetchAdminLabels(): Promise<Record<string, string>> {
  return (await fetchAdminStore()).labels ?? {}
}

export async function fetchAllPayments(): Promise<PaymentMethod[]> {
  return [...((await fetchAdminStore()).payments ?? [])].sort((a, b) => a.sort_order - b.sort_order)
}

// ---------------------------------------------------------------- helpers for writes

function rawToDisplay(store: StoreData): StoreData {
  return mapStoreImages(store, (v) => storedToRaw(v))
}

function slugTaken(items: { id: string; slug: string }[], slug: string, exceptId?: string): boolean {
  return items.some((x) => x.slug === slug && x.id !== exceptId)
}

function must<T>(item: T | undefined, what: string): T {
  if (!item) throw new Error(`That ${what} no longer exists. Reload the page.`)
  return item
}

function unsetOtherPrimaries(draft: StoreData, keepId: string) {
  for (const l of draft.contacts) if (l.id !== keepId && l.is_primary) l.is_primary = false
}

// ---------------------------------------------------------------- categories

export async function createCategory(input: CategoryInput): Promise<Category> {
  const id = newId()
  const { store } = await commitChange(`Add category: ${input.name}`, (d) => {
    if (slugTaken(d.categories, input.slug)) throw new Error(SLUG_USED_MESSAGE)
    const t = nowIso()
    d.categories.push({ ...input, id, created_at: t, updated_at: t })
  })
  return must(rawToDisplay(store).categories.find((c) => c.id === id), 'category')
}

export async function updateCategory(id: string, input: Partial<CategoryInput>): Promise<Category> {
  const { store } = await commitChange(`Update category: ${input.name ?? id}`, (d) => {
    const c = must(d.categories.find((x) => x.id === id), 'category')
    if (input.slug && slugTaken(d.categories, input.slug, id)) throw new Error(SLUG_USED_MESSAGE)
    Object.assign(c, input, { updated_at: nowIso() })
  })
  return must(rawToDisplay(store).categories.find((c) => c.id === id), 'category')
}

export async function deleteCategory(id: string): Promise<void> {
  await commitChange('Delete category', (d) => {
    const c = must(d.categories.find((x) => x.id === id), 'category')
    if (d.products.some((p) => productCategoryIds(p).includes(id))) throw new Error(PRODUCTS_IN_CATEGORY_MESSAGE)
    d.categories = d.categories.filter((x) => x.id !== c.id)
    removeReferences(d, 'category', id)
  })
}

// ---------------------------------------------------------------- products

export async function createProduct(input: ProductInput): Promise<Product> {
  const id = newId()
  const { store } = await commitChange(`Add product: ${input.name}`, (d) => {
    if (slugTaken(d.products, input.slug)) throw new Error(SLUG_USED_MESSAGE)
    const t = nowIso()
    d.products.push({ ...input, price: input.price_type === 'static' ? input.price : null, id, created_at: t, updated_at: t })
  })
  return must(rawToDisplay(store).products.find((p) => p.id === id), 'product')
}

export async function updateProduct(id: string, input: Partial<ProductInput>): Promise<Product> {
  const { store } = await commitChange(`Update product: ${input.name ?? id}`, (d) => {
    const p = must(d.products.find((x) => x.id === id), 'product')
    if (input.slug && slugTaken(d.products, input.slug, id)) throw new Error(SLUG_USED_MESSAGE)
    Object.assign(p, input, { updated_at: nowIso() })
    if (p.additional_category_ids) p.additional_category_ids = p.additional_category_ids.filter((id) => id !== p.category_id)
    if (p.price_type === 'inquiry') p.price = null
  })
  return must(rawToDisplay(store).products.find((p) => p.id === id), 'product')
}

export interface BulkProductChanges {
  is_active?: boolean
  is_featured?: boolean
  is_new?: boolean
  availability?: ProductAvailability
  category_id?: string
  price_type?: Product['price_type']
  price?: number | null
}

export async function bulkUpdateProducts(ids: string[], changes: BulkProductChanges): Promise<void> {
  const unique = [...new Set(ids)]
  if (!unique.length || !Object.keys(changes).length) return
  await commitChange('Update ' + unique.length + ' products', (d) => {
    for (const id of unique) {
      const p = must(d.products.find((item) => item.id === id), 'product')
      const { availability, ...rest } = changes
      Object.assign(p, rest, { updated_at: nowIso() })
      if (availability) {
        if (p.raid) {
          if (availability === 'reserved') throw new Error('Raid invitations cannot be marked Reserved. Choose another status or select only regular products.')
          p.raid.availability = availability
        } else p.availability = availability
      }
      if (p.additional_category_ids) p.additional_category_ids = p.additional_category_ids.filter((categoryId) => categoryId !== p.category_id)
      if (p.price_type === 'inquiry') p.price = null
    }
  })
}

export async function duplicateProduct(sourceId: string): Promise<Product> {
  const id = newId()
  const { store } = await commitChange('Duplicate product', (d) => {
    const source = must(d.products.find((p) => p.id === sourceId), 'product')
    let suffix = '-copy'
    let number = 2
    const slugFor = () => source.slug.slice(0, 80 - suffix.length).replace(/-+$/, '') + suffix
    while (slugTaken(d.products, slugFor())) suffix = '-copy-' + number++
    const date = nowIso()
    d.products.push({
      ...structuredClone(source),
      id, name: source.name.slice(0, 113) + ' (copy)', slug: slugFor(),
      is_active: false, is_featured: false, is_new: false,
      created_at: date, updated_at: date,
    })
  })
  return must(rawToDisplay(store).products.find((p) => p.id === id), 'product')
}

export async function deleteProduct(id: string): Promise<void> {
  await commitChange('Delete product', (d) => {
    must(d.products.find((x) => x.id === id), 'product')
    d.products = d.products.filter((x) => x.id !== id)
    removeReferences(d, 'product', id)
  })
}

// ---------------------------------------------------------------- contact links

export async function createContactLink(input: ContactLinkInput): Promise<ContactLink> {
  const id = newId()
  const { store } = await commitChange(`Add contact link: ${input.label}`, (d) => {
    const t = nowIso()
    d.contacts.push({ ...input, id, created_at: t, updated_at: t })
    if (input.is_primary) unsetOtherPrimaries(d, id)
  })
  return must(store.contacts.find((l) => l.id === id), 'contact link')
}

export async function updateContactLink(id: string, input: Partial<ContactLinkInput>): Promise<ContactLink> {
  const { store } = await commitChange(`Update contact link: ${input.label ?? id}`, (d) => {
    const l = must(d.contacts.find((x) => x.id === id), 'contact link')
    Object.assign(l, input, { updated_at: nowIso() })
    if (input.is_primary) unsetOtherPrimaries(d, id)
  })
  return must(store.contacts.find((l) => l.id === id), 'contact link')
}

/** Several contact link changes (like re-ordering) saved as one commit. */
export async function updateContactLinks(changes: { id: string; input: Partial<ContactLinkInput> }[]): Promise<void> {
  await commitChange('Update contact links', (d) => {
    for (const { id, input } of changes) {
      const l = must(d.contacts.find((x) => x.id === id), 'contact link')
      Object.assign(l, input, { updated_at: nowIso() })
    }
  })
}

export async function deleteContactLink(id: string): Promise<void> {
  await commitChange('Delete contact link', (d) => {
    must(d.contacts.find((x) => x.id === id), 'contact link')
    d.contacts = d.contacts.filter((x) => x.id !== id)
  })
}

// ---------------------------------------------------------------- site settings

export async function updateSiteSettings(input: SiteSettingsInput): Promise<SiteSettings> {
  const { store } = await commitChange('Update site settings', (d) => {
    Object.assign(d.settings, input, { updated_at: nowIso() })
  })
  return rawToDisplay(store).settings
}

// ---------------------------------------------------------------- texts (labels)

/** Save the texts the owner changed. Texts left empty or equal to the default are not stored. */
export async function updateLabels(values: Record<string, string>): Promise<void> {
  await commitChange('Update website texts', (d) => {
    d.labels = compactLabels(values)
  })
}

// ---------------------------------------------------------------- payment methods

/** The payment methods in a draft. An old file without any starts from the default (PayPal). */
function paymentsOf(d: StoreData): PaymentMethod[] {
  return d.payments ?? structuredClone(DEFAULT_PAYMENTS)
}

export async function createPaymentMethod(input: PaymentMethodInput): Promise<PaymentMethod> {
  const id = newId()
  await commitChange(`Add payment method: ${input.label}`, (d) => {
    d.payments = [...(paymentsOf(d)), { ...input, id }]
  })
  return { ...input, id }
}

export async function updatePaymentMethod(id: string, input: Partial<PaymentMethodInput>): Promise<void> {
  await commitChange(`Update payment method: ${input.label ?? id}`, (d) => {
    const list = paymentsOf(d)
    const m = must(list.find((x) => x.id === id), 'payment method')
    Object.assign(m, input)
    d.payments = list
  })
}

/** Several payment method changes (like re-ordering) saved as one commit. */
export async function updatePaymentMethods(changes: { id: string; input: Partial<PaymentMethodInput> }[]): Promise<void> {
  await commitChange('Update payment methods', (d) => {
    const list = paymentsOf(d)
    for (const { id, input } of changes) Object.assign(must(list.find((x) => x.id === id), 'payment method'), input)
    d.payments = list
  })
}

export async function deletePaymentMethod(id: string): Promise<void> {
  await commitChange('Delete payment method', (d) => {
    const list = paymentsOf(d)
    must(list.find((x) => x.id === id), 'payment method')
    d.payments = list.filter((x) => x.id !== id)
  })
}

// ---------------------------------------------------------------- pages

/** The pages in a draft. An old file without any starts from the home page it always had. */
function pagesOf(d: StoreData): Page[] {
  if (!d.pages || d.pages.length === 0) d.pages = [defaultHomePage(d)]
  return d.pages
}

/** A page that stops being the home page needs an address of its own (from its title). */
function demoteHome(pages: Page[], exceptId?: string): void {
  for (const p of pages) {
    if (!p.is_home || p.id === exceptId) continue
    p.is_home = false
    const base = slugify(p.title, MAX_PAGE_SLUG_LENGTH) || 'home'
    let slug = base
    for (let suffix = 2; pageSlugProblem(slug) || slug === ADMIN_SEGMENT || slugOfPageTaken(pages, slug, p.id); suffix++) {
      const ending = `-${suffix}`
      slug = `${slugify(base, MAX_PAGE_SLUG_LENGTH - ending.length)}${ending}`
    }
    p.slug = slug
  }
}

function slugOfPageTaken(pages: Page[], slug: string, exceptId?: string): boolean {
  return pages.some((p) => !p.is_home && p.slug === slug && p.id !== exceptId)
}

function validatePageAddress(pages: Page[], slug: string, exceptId?: string): void {
  const problem = pageSlugProblem(slug)
  if (problem) throw new Error(problem)
  if (slug === ADMIN_SEGMENT) throw new Error('This address is reserved for the admin panel. Choose another.')
  if (slugOfPageTaken(pages, slug, exceptId)) throw new Error('That page address is already used. Choose a different one.')
}

export async function createPage(input: PageInput): Promise<Page> {
  const id = newId()
  await commitChange(`Add page: ${input.title}`, (d) => {
    const pages = pagesOf(d)
    if (!input.is_home) validatePageAddress(pages, input.slug)
    if (input.is_home) demoteHome(pages)
    pages.push({ ...input, id })
  })
  return { ...input, id }
}

/** Replace one page (its title, address, blocks...). */
export async function updatePage(id: string, input: PageInput): Promise<void> {
  await commitChange(`Update page: ${input.title}`, (d) => {
    const pages = pagesOf(d)
    const i = pages.findIndex((p) => p.id === id)
    if (i < 0) throw new Error('That page no longer exists. Reload the page.')
    if (!input.is_home) validatePageAddress(pages, input.slug, id)
    if (input.is_home) demoteHome(pages, id)
    pages[i] = { ...input, id }
    // there must always be a home page
    if (!pages.some((p) => p.is_home)) pages[0].is_home = true
  })
}

export async function deletePage(id: string): Promise<void> {
  await commitChange('Delete page', (d) => {
    const pages = pagesOf(d)
    const page = must(pages.find((p) => p.id === id), 'page')
    if (page.is_home) throw new Error('The home page cannot be deleted. Make another page the home page first.')
    d.pages = pages.filter((p) => p.id !== id)
    removeReferences(d, 'page', id)
  })
}

/** Save the order of the pages (a list of page ids) as one commit. */
export async function reorderPages(order: string[]): Promise<void> {
  await commitChange('Re-order pages', (d) => {
    const pages = pagesOf(d)
    d.pages = [...pages].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
  })
}

// ---------------------------------------------------------------- header and footer

export async function updateHeader(header: HeaderConfig): Promise<void> {
  await commitChange('Update header and menu', (d) => {
    d.header = header
  })
}

export async function updateShop(shop: ShopConfig): Promise<void> {
  await commitChange('Update product page settings', (d) => {
    d.shop = shop
  })
}

export async function updateFooter(footer: FooterConfig): Promise<void> {
  await commitChange('Update footer', (d) => {
    d.footer = footer
  })
}
