// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  bulkUpdateProducts,
  duplicateProduct,
  createCategory,
  createContactLink,
  createPage,
  createPaymentMethod,
  createProduct,
  deleteCategory,
  deletePage,
  deletePaymentMethod,
  deleteProduct,
  fetchAdminStore,
  fetchAllCategories,
  fetchAdminLayout,
  fetchAllPayments,
  fetchAllProducts,
  fetchPublicCategories,
  fetchPublicContactLinks,
  fetchPublicLayout,
  fetchPublicPages,
  fetchPublicPayments,
  fetchPublicProducts,
  updateCategory,
  updateContactLink,
  reorderPages,
  updateContactLinks,
  updateFooter,
  updateHeader,
  updateLabels,
  updatePage,
  updatePaymentMethod,
  updatePaymentMethods,
  updateProduct,
  updateSiteSettings,
} from './api'
import { PRODUCTS_IN_CATEGORY_MESSAGE, SLUG_USED_MESSAGE } from './content-rules'
import { newBlock } from './blocks'
import { friendlyError } from './errors'
import { setGitHubSession } from './github'
import { registerPending } from './pending-images'
import type { StoreData } from './types'
// @ts-expect-error plain .mjs fixture without type declarations
import { createFakeGitHub, GOOD_TOKEN, OWNER, REPO } from '../../scripts/test-fixtures/fake-github.mjs'
// @ts-expect-error plain .mjs fixture without type declarations
import { readSampleStore } from '../../scripts/test-fixtures/sample-store.mjs'

type Fake = ReturnType<typeof createFakeGitHub>
let fake: Fake

function setup(mutateStore?: (s: StoreData) => void) {
  const store = JSON.parse(readSampleStore()) as StoreData
  mutateStore?.(store)
  fake = createFakeGitHub({ storeText: `${JSON.stringify(store, null, 2)}\n` })
  vi.stubGlobal('fetch', fake.fetch)
  setGitHubSession({ token: GOOD_TOKEN, repo: { owner: OWNER, name: REPO, branch: 'main' } })
}

beforeEach(() => setup())
afterEach(() => {
  vi.unstubAllGlobals()
  setGitHubSession(null)
})

const category = (over = {}) => ({ name: 'Toys', slug: 'toys', description: '', image_url: null, sort_order: 9, is_active: true, ...over })
const product = (categoryId: string, over = {}) => ({
  category_id: categoryId,
  name: 'Kite',
  slug: 'kite',
  description: '',
  images: [],
  price_type: 'static' as const,
  price: 150,
  is_active: true,
  is_featured: false,
  sort_order: 5,
  ...over,
})

describe('what visitors see (read from the deployed site)', () => {
  it('shows only active categories, products and contact links', async () => {
    setup((s) => {
      s.categories[1].is_active = false // Home Decor hidden
      s.products[0].is_active = false // Watch hidden
      s.contacts.push({ ...s.contacts[0], id: 'hidden-link', is_active: false, is_primary: false, sort_order: 9 })
    })
    expect((await fetchPublicCategories()).map((c) => c.slug)).toEqual(['accessories', 'gadgets'])
    const products = await fetchPublicProducts()
    expect(products.map((p) => p.slug).sort()).toEqual(['custom-name-bracelet', 'wireless-earbuds'])
    expect((await fetchPublicContactLinks()).map((l) => l.id)).not.toContain('hidden-link')
  })

  it('hides the products of a hidden category', async () => {
    setup((s) => (s.categories[0].is_active = false))
    expect((await fetchPublicProducts()).every((p) => p.category_id !== s0Id())).toBe(true)
    function s0Id() {
      return '00000000-0000-4000-8000-00000000c001'
    }
  })

  it('keeps a product visible through an active additional category', async () => {
    setup((s) => {
      s.products[0].additional_category_ids = [s.categories[1].id]
      s.categories[0].is_active = false
    })
    expect((await fetchPublicProducts()).some((p) => p.slug === 'classic-leather-watch')).toBe(true)
    setup((s) => {
      s.products[0].additional_category_ids = [s.categories[1].id]
      s.categories[0].is_active = false
      s.categories[1].is_active = false
    })
    expect((await fetchPublicProducts()).some((p) => p.slug === 'classic-leather-watch')).toBe(false)
  })

  it('points photos stored in the repo to the deployed site, and leaves https links alone', async () => {
    setup((s) => {
      s.categories[0].image_url = 'media/cat.webp'
      s.products[0].images = ['media/a.webp', 'https://cdn.example.com/b.webp']
    })
    expect((await fetchPublicCategories())[0].image_url).toBe('/media/cat.webp')
    const watch = (await fetchPublicProducts()).find((p) => p.slug === 'classic-leather-watch')!
    expect(watch.images).toEqual(['/media/a.webp', 'https://cdn.example.com/b.webp'])
  })

  it('a damaged file shows an error instead of a half-broken site', async () => {
    setup((s) => (s.products[0].slug = 'Bad Slug'))
    await expect(fetchPublicProducts()).rejects.toThrow(/store data is not valid/)
  })
})

describe('what the owner sees in the admin panel (read from GitHub)', () => {
  it('includes hidden items and shows repo photos through raw.githubusercontent.com', async () => {
    setup((s) => {
      s.products[0].is_active = false
      s.products[0].images = ['media/a.webp']
    })
    const products = await fetchAllProducts()
    expect(products).toHaveLength(4)
    expect(products.find((p) => p.slug === 'classic-leather-watch')!.images[0]).toBe(
      `https://raw.githubusercontent.com/${OWNER}/${REPO}/main/public/media/a.webp`,
    )
    expect((await fetchAllCategories())).toHaveLength(3)
  })

  it('shares one request when several parts of a page ask at the same time', async () => {
    const before = fake.calls.length
    await Promise.all([fetchAdminStore(), fetchAdminStore(), fetchAdminStore()])
    expect(fake.calls.length - before).toBe(1)
  })
})

describe('categories', () => {
  it('creates, edits and deletes with one commit each', async () => {
    const n = fake.history.length
    const created = await createCategory(category())
    expect(created.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(fake.history.length).toBe(n + 1)
    expect(fake.commitMessage(fake.headSha())).toBe('Add category: Toys')

    await updateCategory(created.id, { name: 'Toys & Games' })
    expect(fake.readStore().categories.find((c: { id: string }) => c.id === created.id).name).toBe('Toys & Games')
    expect(fake.history.length).toBe(n + 2)

    await deleteCategory(created.id)
    expect(fake.readStore().categories.some((c: { id: string }) => c.id === created.id)).toBe(false)
    expect(fake.history.length).toBe(n + 3)
  })

  it('refuses a duplicate slug and saves nothing', async () => {
    const head = fake.headSha()
    const e = await createCategory(category({ slug: 'accessories' })).catch((x) => x)
    expect(e.message).toBe(SLUG_USED_MESSAGE)
    expect(friendlyError(e)).toBe(SLUG_USED_MESSAGE)
    expect(fake.headSha()).toBe(head)
  })

  it('cannot delete a category that still has products', async () => {
    const head = fake.headSha()
    const e = await deleteCategory('00000000-0000-4000-8000-00000000c001').catch((x) => x)
    expect(e.message).toBe(PRODUCTS_IN_CATEGORY_MESSAGE)
    expect(fake.headSha()).toBe(head)
  })

  it('blocks deleting a category assigned as an additional membership', async () => {
    const c = await createCategory(category())
    const p = await createProduct(product('00000000-0000-4000-8000-00000000c001', { additional_category_ids: [c.id] }))
    await expect(deleteCategory(c.id)).rejects.toThrow(PRODUCTS_IN_CATEGORY_MESSAGE)
    await updateProduct(p.id, { additional_category_ids: [] })
    await expect(deleteCategory(c.id)).resolves.toBeUndefined()
  })

  it('says so when the category was already deleted elsewhere', async () => {
    const e = await updateCategory('missing-id', { name: 'x' }).catch((x) => x)
    expect(e.message).toMatch(/no longer exists/)
  })
})

describe('products', () => {
  it('persists and updates raid details through the product API', async () => {
    const input = product('00000000-0000-4000-8000-00000000c001', {
      raid: { boss: 'Rayquaza', type: 'mega', quantity: 5, availability: 'available', starts_on: null, ends_on: null },
    })
    const p = await createProduct(input)
    expect(p.raid).toMatchObject({ quantity: 5, boss: 'Rayquaza' })
    await updateProduct(p.id, { raid: { ...p.raid!, quantity: 10, availability: 'unavailable' } })
    expect((await fetchAllProducts()).find((x) => x.id === p.id)?.raid).toMatchObject({ quantity: 10, availability: 'unavailable' })
    await updateProduct(p.id, { raid: null })
    expect((await fetchAllProducts()).find((x) => x.id === p.id)?.raid).toBeNull()
  })

  it('persists catalogue fields and retains them after another edit', async () => {
    const p = await createProduct(product('00000000-0000-4000-8000-00000000c001', {
      badges: ['Shiny', 'Lucky'], is_new: true, availability: 'reserved', inquiry_message: 'Please contact me first.',
    }))
    const saved = await updateProduct(p.id, { name: 'Updated listing' })
    expect(saved).toMatchObject({ badges: ['Shiny', 'Lucky'], is_new: true, availability: 'reserved', inquiry_message: 'Please contact me first.' })
    await expect(updateProduct(p.id, { badges: ['Shiny', 'shiny'] })).rejects.toThrow(/unique/)
    expect((await fetchAllProducts()).find((item) => item.id === p.id)?.badges).toEqual(['Shiny', 'Lucky'])
  })

  it('bulk edits selected products in a single commit and rolls back invalid changes', async () => {
    const original = await fetchAllProducts()
    const selected = original.slice(0, 2).map((p) => p.id)
    const count = fake.history.length
    await bulkUpdateProducts(selected, { is_active: false, availability: 'reserved' })
    expect(fake.history.length).toBe(count + 1)
    const updated = await fetchAllProducts()
    expect(updated.filter((p) => selected.includes(p.id)).every((p) => !p.is_active && p.availability === 'reserved')).toBe(true)
    expect(updated.find((p) => p.id === original[2].id)?.is_active).toBe(original[2].is_active)
    const head = fake.headSha()
    await expect(bulkUpdateProducts([selected[0], 'missing'], { is_active: true })).rejects.toThrow()
    expect(fake.headSha()).toBe(head)
  })

  it('duplicates as hidden with unique slugs and preserves catalogue data', async () => {
    const original = (await fetchAllProducts())[0]
    const first = await duplicateProduct(original.id)
    const second = await duplicateProduct(original.id)
    expect(first.id).not.toBe(original.id)
    expect(first.slug).not.toBe(second.slug)
    expect(first).toMatchObject({ is_active: false, is_featured: false, category_id: original.category_id, images: original.images })
    expect(second.is_active).toBe(false)
    await deleteProduct(first.id)
    expect((await fetchAllProducts()).find((p) => p.id === original.id)?.images).toEqual(original.images)
  })

  it('creates a fixed-price product and an inquiry product', async () => {
    const cat = '00000000-0000-4000-8000-00000000c001'
    const a = await createProduct(product(cat))
    expect(a.price).toBe(150)
    const b = await createProduct(product(cat, { slug: 'poster', name: 'Poster', price_type: 'inquiry', price: 999 }))
    expect(b.price).toBeNull() // an inquiry product never stores a price
    const stored = fake.readStore().products
    expect(stored.find((p: { slug: string }) => p.slug === 'poster').price).toBeNull()
  })

  it('refuses a duplicate slug, a missing category and a missing price', async () => {
    const cat = '00000000-0000-4000-8000-00000000c001'
    expect((await createProduct(product(cat, { slug: 'wireless-earbuds' })).catch((x) => x)).message).toBe(SLUG_USED_MESSAGE)
    expect((await createProduct(product('nope')).catch((x) => x)).message).toMatch(/category does not exist/)
    expect((await createProduct(product(cat, { price: null })).catch((x) => x)).message).toMatch(/needs a price above 0/)
  })

  it('switching to inquiry clears the price', async () => {
    const id = '00000000-0000-4000-8000-00000000a001'
    await updateProduct(id, { price_type: 'inquiry' })
    expect(fake.readStore().products.find((p: { id: string }) => p.id === id).price).toBeNull()
  })

  it('hides and shows a product', async () => {
    const id = '00000000-0000-4000-8000-00000000a003'
    await updateProduct(id, { is_active: false })
    expect((await fetchAllProducts()).find((p) => p.id === id)!.is_active).toBe(false)
  })

  it('deletes a product, and its photos go with it in the same commit', async () => {
    const id = '00000000-0000-4000-8000-00000000a001'
    setup((s) => (s.products[0].images = ['media/watch.webp']))
    // Give the file a real existence in the fake repo.
    fake = createFakeGitHub({
      storeText: fake.readText('public/content/store.json') as string,
      files: { 'public/media/watch.webp': new Uint8Array([1, 2, 3]) },
    })
    vi.stubGlobal('fetch', fake.fetch)
    await deleteProduct(id)
    expect(fake.diff(fake.headSha()).removed).toEqual(['public/media/watch.webp'])
  })
})

describe('contact links', () => {
  it('making a link primary un-marks the old one', async () => {
    const wa = await createContactLink({ platform: 'whatsapp', label: 'WhatsApp', value: '919876543210', sort_order: 2, is_active: true, is_primary: false })
    await updateContactLink(wa.id, { is_primary: true })
    const links = fake.readStore().contacts
    expect(links.filter((l: { is_primary: boolean }) => l.is_primary).map((l: { platform: string }) => l.platform)).toEqual(['whatsapp'])
  })

  it('adding a primary link replaces the old primary', async () => {
    await createContactLink({ platform: 'telegram', label: 'Telegram', value: 'mystore1', sort_order: 3, is_active: true, is_primary: true })
    expect(fake.readStore().contacts.filter((l: { is_primary: boolean }) => l.is_primary)).toHaveLength(1)
  })

  it('re-ordering several links is ONE commit', async () => {
    const a = await createContactLink({ platform: 'email', label: 'Email', value: 'hi@example.com', sort_order: 2, is_active: true, is_primary: false })
    const b = await createContactLink({ platform: 'phone', label: 'Call', value: '+919876543210', sort_order: 3, is_active: true, is_primary: false })
    const n = fake.history.length
    await updateContactLinks([
      { id: a.id, input: { sort_order: 3 } },
      { id: b.id, input: { sort_order: 2 } },
    ])
    expect(fake.history.length).toBe(n + 1)
    const sorted = fake.readStore().contacts.sort((x: { sort_order: number }, y: { sort_order: number }) => x.sort_order - y.sort_order)
    expect(sorted.slice(1).map((l: { id: string }) => l.id)).toEqual([b.id, a.id])
  })

  it('refuses an invalid value', async () => {
    const e = await createContactLink({ platform: 'whatsapp', label: 'WA', value: '12', sort_order: 2, is_active: true, is_primary: false }).catch((x) => x)
    expect(e.message).toMatch(/digits/)
  })
})

describe('site settings', () => {
  it('changes the store name in one commit', async () => {
    const n = fake.history.length
    const saved = await updateSiteSettings({
      site_name: 'Chai Ghar',
      tagline: 't',
      logo_url: null,
      banner_url: null,
      banner_title: '',
      banner_subtitle: '',
      currency_code: 'USD',
      footer_text: '',
    })
    expect(saved.site_name).toBe('Chai Ghar')
    expect(fake.history.length).toBe(n + 1)
    expect(fake.readStore().settings.currency_code).toBe('USD')
    expect(fake.readStore().settings.id).toBe(1)
  })

  it('refuses an empty name', async () => {
    const e = await updateSiteSettings({ site_name: ' ', tagline: '', logo_url: null, banner_url: null, banner_title: '', banner_subtitle: '', currency_code: 'INR', footer_text: '' }).catch((x) => x)
    expect(e.message).toMatch(/site name cannot be empty/)
  })
})

describe('texts and payment methods', () => {
  it('saves only the changed texts, in one commit', async () => {
    const n = fake.history.length
    await updateLabels({ 'product.buy': 'Order now', 'product.inquire': 'Inquire', 'nav.home': '' })
    expect(fake.history.length).toBe(n + 1)
    expect(fake.readStore().labels).toEqual({ 'product.buy': 'Order now' })
  })

  it('an unknown text is ignored and nothing is saved', async () => {
    const n = fake.history.length
    await updateLabels({ 'made.up': 'x' })
    expect(fake.history.length).toBe(n)
  })

  it('a file without payments shows PayPal and editing it keeps working', async () => {
    const all = await fetchAllPayments()
    expect(all.map((p) => p.kind)).toEqual(['paypal', 'upi'])
    // the sample file has its own list: remove it to behave like an old file
    setup((s) => {
      delete s.payments
    })
    expect((await fetchAllPayments()).map((p) => p.id)).toEqual(['default-paypal'])
    await updatePaymentMethod('default-paypal', { note: 'Goods and services' })
    expect(fake.readStore().payments[0]).toMatchObject({ kind: 'paypal', note: 'Goods and services' })
  })

  it('adds, re-orders (one commit) and deletes a payment method', async () => {
    const created = await createPaymentMethod({ kind: 'venmo', label: 'Venmo', note: 'US only', sort_order: 3, is_active: true })
    expect(fake.readStore().payments.map((p: { label: string }) => p.label)).toEqual(['PayPal', 'UPI', 'Venmo'])
    const n = fake.history.length
    await updatePaymentMethods([
      { id: created.id, input: { sort_order: 1 } },
      { id: fake.readStore().payments[0].id, input: { sort_order: 3 } },
    ])
    expect(fake.history.length).toBe(n + 1)
    await deletePaymentMethod(created.id)
    expect(fake.readStore().payments.map((p: { label: string }) => p.label)).toEqual(['PayPal', 'UPI'])
  })

  it('refuses an invalid payment method', async () => {
    const e = await createPaymentMethod({ kind: 'paypal', label: '', note: '', sort_order: 1, is_active: true }).catch((x) => x)
    expect(e.message).toMatch(/name must be 1 to 40/)
  })

  it('the public site shows only the active methods in order', async () => {
    setup((s) => {
      s.payments = [
        { id: 'b', kind: 'upi', label: 'UPI', note: '', sort_order: 2, is_active: true },
        { id: 'a', kind: 'paypal', label: 'PayPal', note: '', sort_order: 1, is_active: true },
        { id: 'c', kind: 'cash', label: 'Cash', note: '', sort_order: 3, is_active: false },
      ]
    })
    expect((await fetchPublicPayments()).map((p) => p.id)).toEqual(['a', 'b'])
  })
})

describe('pages, menu and footer', () => {
  const pageInput = (over = {}) => ({ title: 'Refund policy', slug: 'refund-policy', seo_description: '', is_home: false, is_active: true, blocks: [], ...over })

  it('an old file without pages starts from its home page when the first page is added', async () => {
    setup((s) => {
      delete s.pages
    })
    const n = fake.history.length
    const created = await createPage(pageInput())
    expect(fake.history.length).toBe(n + 1)
    const pages = fake.readStore().pages
    expect(pages.map((p: { id: string }) => p.id)).toEqual(['default-home', created.id])
    expect(pages[0]).toMatchObject({ is_home: true })
    expect(pages[0].blocks.map((b: { type: string }) => b.type)).toEqual(['hero', 'search', 'featured_products', 'categories'])
  })

  it('refuses a repeated or reserved address', async () => {
    await createPage(pageInput())
    expect((await createPage(pageInput({ title: 'Other' })).catch((e) => e)).message).toMatch(/already used/)
    expect((await createPage(pageInput({ title: 'P', slug: 'products' })).catch((e) => e)).message).toMatch(/used by the site itself/)
  })

  it('saves a page and its blocks, and the photo of a block is uploaded in the same commit', async () => {
    const created = await createPage(pageInput())
    const url = registerPending(new File([new Uint8Array([1, 2, 3])], 'a.webp', { type: 'image/webp' }))
    const hero = newBlock('hero', 'h1')
    hero.props.image = url
    const n = fake.history.length
    await updatePage(created.id, pageInput({ blocks: [hero] }))
    expect(fake.history.length).toBe(n + 1)
    const saved = fake.readStore().pages.find((p: { id: string }) => p.id === created.id)
    expect(saved.blocks[0].props.image).toMatch(/^media\/[0-9a-f-]+\.webp$/)
    expect(fake.paths().some((f: string) => f.startsWith('public/media/'))).toBe(true)
  })

  it('a photo of a block is deleted when the block no longer uses it, and kept while it does', async () => {
    const created = await createPage(pageInput())
    const url = registerPending(new File([new Uint8Array([1, 2, 3])], 'a.webp', { type: 'image/webp' }))
    const hero = newBlock('hero', 'h1')
    hero.props.image = url
    await updatePage(created.id, pageInput({ blocks: [hero] }))
    const stored = fake.readStore().pages.find((p: { id: string }) => p.id === created.id).blocks[0].props.image as string
    // another save that still uses it keeps the file
    await updatePage(created.id, pageInput({ title: 'Refunds', blocks: [{ ...hero, props: { ...hero.props, image: stored } }] }))
    expect(fake.paths()).toContain(`public/${stored}`)
    // removing the photo from the block deletes the file
    await updatePage(created.id, pageInput({ title: 'Refunds', blocks: [{ ...hero, props: { ...hero.props, image: null } }] }))
    expect(fake.paths()).not.toContain(`public/${stored}`)
  })

  it('there is always exactly one home page', async () => {
    const created = await createPage(pageInput())
    await updatePage(created.id, pageInput({ is_home: true, slug: '' }))
    const pages = fake.readStore().pages
    expect(pages.filter((p: { is_home: boolean }) => p.is_home)).toHaveLength(1)
    expect(pages.find((p: { id: string }) => p.id === created.id).is_home).toBe(true)
    // the old home page got an address of its own
    expect(pages.find((p: { id: string; is_home: boolean }) => p.id !== created.id && !p.is_home)?.slug ?? 'home').toMatch(/^home/)
  })

  it('gives a former home page a valid unique address when its title is long', async () => {
    const title = 'A'.repeat(80)
    const occupied = 'a'.repeat(60)
    const page = await createPage(pageInput({ slug: occupied }))
    await updatePage('default-home', pageInput({ title, is_home: true, slug: '' }))
    await updatePage(page.id, pageInput({ is_home: true, slug: '' }))
    expect(fake.readStore().pages[0]).toMatchObject({
      id: 'default-home',
      is_home: false,
      slug: `${'a'.repeat(58)}-2`,
    })
  })

  it('the home page cannot be deleted', async () => {
    const homeId = fake.readStore().pages?.find((p: { is_home: boolean }) => p.is_home)?.id ?? 'default-home'
    expect((await deletePage(homeId).catch((e) => e)).message).toMatch(/home page cannot be deleted/)
  })

  it('deleting a page removes menu items, footer links and buttons that led to it', async () => {
    const created = await createPage(pageInput())
    const hero = newBlock('hero', 'h1')
    hero.props.button_target = { type: 'page', id: created.id }
    await updatePage(created.id, pageInput({ blocks: [] }))
    const homeId = fake.readStore().pages.find((p: { is_home: boolean }) => p.is_home).id
    const home = fake.readStore().pages.find((p: { id: string }) => p.id === homeId)
    await updatePage(homeId, { ...home, blocks: [hero] })
    const header = { ...(await fetchAdminLayout()).header }
    header.menu = [...header.menu, { id: 'm', label: 'Refunds', target: { type: 'page', id: created.id }, new_tab: false }]
    await updateHeader(header)
    const footer = { ...(await fetchAdminLayout()).footer, columns: [{ id: 'c', title: 'Info', links: [{ id: 'l', label: 'Refunds', target: { type: 'page', id: created.id } as const, new_tab: false }] }] }
    await updateFooter(footer)

    const n = fake.history.length
    await deletePage(created.id)
    expect(fake.history.length).toBe(n + 1) // one commit does everything
    const s = fake.readStore()
    expect(JSON.stringify(s)).not.toContain(created.id)
    expect(s.pages.find((p: { id: string }) => p.id === homeId).blocks[0].props.button_target).toBeNull()
  })

  it('deleting a category or product also cleans up the menu', async () => {
    const header = (await fetchAdminLayout()).header
    await updateHeader(header)
    const s0 = fake.readStore()
    expect(JSON.stringify(s0.header)).toContain(s0.categories[2].id)
    const empty = s0.categories[2].id
    for (const p of s0.products.filter((x: { category_id: string }) => x.category_id === empty)) await deleteProduct(p.id)
    await deleteCategory(empty)
    expect(JSON.stringify(fake.readStore().header)).not.toContain(empty)
  })

  it('re-orders the pages in one commit', async () => {
    const a = await createPage(pageInput())
    const b = await createPage(pageInput({ title: 'Shipping', slug: 'shipping' }))
    const ids = fake.readStore().pages.map((p: { id: string }) => p.id)
    const n = fake.history.length
    await reorderPages([b.id, a.id, ...ids.filter((i: string) => i !== a.id && i !== b.id)])
    expect(fake.history.length).toBe(n + 1)
    expect(fake.readStore().pages[0].id).toBe(b.id)
  })

  it('saves the header and the footer, and refuses a bad one', async () => {
    const layout = await fetchAdminLayout()
    const header = { ...layout.header, announcement: { is_active: true, text: 'Sale', target: null } }
    await updateHeader(header)
    expect(fake.readStore().header.announcement.text).toBe('Sale')
    await updateFooter({ ...layout.footer, text: 'Hello' })
    expect(fake.readStore().footer.text).toBe('Hello')
    const bad = { ...layout.header, menu: [{ id: 'x', label: '', target: { type: 'page', id: 'ghost' } as const, new_tab: false }] }
    expect((await updateHeader(bad).catch((e) => e)).message).toMatch(/page that does not exist/)
  })

  it('the public site shows only active pages and the standard layout for an old file', async () => {
    setup((s) => {
      s.pages = [
        { id: 'h', title: 'Home', slug: '', seo_description: '', is_home: true, is_active: true, blocks: [] },
        { id: 'x', title: 'Hidden', slug: 'hidden', seo_description: '', is_home: false, is_active: false, blocks: [] },
      ]
      delete s.header
      delete s.footer
    })
    expect((await fetchPublicPages()).map((p) => p.id)).toEqual(['h'])
    const layout = await fetchPublicLayout()
    expect(layout.header.menu[0].target).toEqual({ type: 'home' })
    expect(layout.footer.show_payments).toBe(true)
  })
})
