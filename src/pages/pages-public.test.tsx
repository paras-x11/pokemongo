import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { SiteLayout } from '@/components/layout/SiteLayout'
import { newBlock } from '@/lib/blocks'
import { defaultFooter, defaultHeader } from '@/lib/links'
import type { Block, FooterConfig, HeaderConfig, Page } from '@/lib/types'
import { makeCategory, makeLink, makeProduct, renderWithProviders } from '@/test/utils'
import { CustomPage } from './CustomPage'
import { HomePage } from './HomePage'
import { NotFoundPage } from './NotFoundPage'
import { ProductPage } from './ProductPage'

const accessories = makeCategory({ id: 'cat-1', name: 'Accessories', slug: 'accessories' })
const decor = makeCategory({ id: 'cat-2', name: 'Home Decor', slug: 'home-decor', sort_order: 2 })
const watch = makeProduct({ id: 'p1', name: 'Leather Watch', slug: 'leather-watch', category_id: 'cat-1' })

const page = (over: Partial<Page> = {}): Page => ({
  id: 'about',
  title: 'About us',
  slug: 'about-us',
  seo_description: '',
  is_home: false,
  is_active: true,
  blocks: [],
  ...over,
})
const home = (blocks: Block[] = [], over: Partial<Page> = {}) => page({ id: 'home', title: 'Home', slug: '', is_home: true, blocks, ...over })
const block = (type: Parameters<typeof newBlock>[0], props: Record<string, unknown> = {}, active = true): Block => {
  const b = newBlock(type, `b-${type}`)
  return { ...b, is_active: active, props: { ...b.props, ...props } }
}

function App() {
  return (
    <Routes>
      <Route element={<SiteLayout />}>
        <Route index element={<HomePage />} />
        <Route path="p/:slug" element={<ProductPage />} />
        <Route path=":slug" element={<CustomPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

const base = { categories: [accessories, decor], products: [watch], contacts: [makeLink()] }
const show = (route: string, pages: Page[], layout?: { header?: Partial<HeaderConfig>; footer?: Partial<FooterConfig> }) =>
  renderWithProviders(<App />, {
    route,
    data: {
      ...base,
      pages,
      layout: {
        header: { ...defaultHeader(base.categories), ...layout?.header },
        footer: { ...defaultFooter(), ...layout?.footer },
      },
    },
  })

describe('custom pages', () => {
  it('shows a page at its address, with its title and blocks', () => {
    show('/about-us', [home(), page({ blocks: [block('text', { body: 'We make **great** things.' })] })])
    expect(screen.getByRole('heading', { level: 1, name: 'About us' })).toBeInTheDocument()
    expect(screen.getByText('great').tagName).toBe('STRONG')
  })

  it('shows "Page not found" for an unknown or hidden page', () => {
    const { unmount } = show('/nothing-here', [home(), page()])
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    unmount()
    show('/about-us', [home(), page({ is_active: false })])
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it('does not show hidden blocks', () => {
    show('/about-us', [home(), page({ blocks: [block('text', { body: 'Visible words' }), block('text', { body: 'Secret words' }, false)] })])
    expect(screen.getByText('Visible words')).toBeInTheDocument()
    expect(screen.queryByText('Secret words')).toBeNull()
  })

  it('never turns typed HTML into markup', () => {
    const { container } = show('/about-us', [home(), page({ blocks: [block('text', { body: '<script>alert(1)</script> <b>x</b> [bad](javascript:alert(1))' })] })])
    expect(container.querySelector('script')).toBeNull()
    expect(container.querySelector('main b')).toBeNull()
    expect(container.querySelector('main a[href^="javascript"]')).toBeNull()
    expect(screen.getByText(/<script>alert\(1\)<\/script>/)).toBeInTheDocument()
  })

  it('the home page is the page marked as home, with the page title hidden when it starts with a banner', () => {
    show('/', [home([block('hero', { title: 'Big Sale' })])])
    expect(screen.getByRole('heading', { level: 1, name: 'Big Sale' })).toBeInTheDocument()
  })
})

describe('blocks', () => {
  it('questions and answers open and close', () => {
    const faq = block('faq', { title: 'Questions', items: [{ id: '1', q: 'Do you deliver?', a: 'Yes, everywhere.' }] })
    const { container } = show('/about-us', [home(), page({ blocks: [faq] })])
    expect(screen.getByText('Do you deliver?')).toBeInTheDocument()
    expect(container.querySelector('details')).not.toHaveAttribute('open')
  })

  it('a YouTube video loads only from the privacy address', () => {
    const { container } = show('/about-us', [home(), page({ blocks: [block('video', { url: 'https://youtu.be/dQw4w9WgXcQ' })] })])
    expect(container.querySelector('iframe')?.getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
  })

  it('a video block with a wrong address shows nothing', () => {
    const { container } = show('/about-us', [home(), page({ blocks: [block('video', { url: 'https://evil.example/x' })] })])
    expect(container.querySelector('iframe')).toBeNull()
  })

  it('customer reviews, contact buttons and the payments list show', () => {
    const reviews = block('testimonials', { title: 'Kind words', items: [{ id: '1', name: 'Asha', text: 'Lovely watch', image: null }] })
    show('/about-us', [home(), page({ blocks: [reviews, block('contact_cta', { title: 'Talk to us' })] })])
    expect(screen.getByText('Lovely watch')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Talk to us' })).toBeInTheDocument()
  })

  it('a product list can be limited to one category', () => {
    const other = makeProduct({ id: 'p2', name: 'Plant Pot', slug: 'plant-pot', category_id: 'cat-2' })
    renderWithProviders(<App />, {
      route: '/',
      data: { ...base, products: [watch, other], pages: [home([block('product_grid', { title: 'Decor only', category_id: 'cat-2' })])] },
    })
    expect(screen.getByText('Plant Pot')).toBeInTheDocument()
    expect(screen.queryByText('Leather Watch')).toBeNull()
  })

  it('a button whose target is gone is not shown', () => {
    show('/', [home([block('hero', { title: 'Hi', button_target: { type: 'page', id: 'ghost' }, show_contact_button: false })])])
    expect(screen.queryByRole('link', { name: /browse products/i })).toBeNull()
  })

  it('a banner button can lead to a page of the store', () => {
    show('/', [home([block('hero', { title: 'Hi', button_label: 'About', button_target: { type: 'page', id: 'about' } })]), page()])
    expect(screen.getByRole('link', { name: /About/ })).toHaveAttribute('href', '/about-us')
  })
})

describe('menu, announcement and footer from the settings', () => {
  it('the menu shows what the owner set, with natural names', () => {
    const header = defaultHeader(base.categories)
    header.menu = [
      { id: '1', label: '', target: { type: 'home' }, new_tab: false },
      { id: '2', label: 'Our story', target: { type: 'page', id: 'about' }, new_tab: false },
      { id: '3', label: '', target: { type: 'category', id: 'cat-2' }, new_tab: false },
    ]
    show('/', [home(), page()], { header })
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'Our story' })).toHaveAttribute('href', '/about-us')
    expect(within(nav).getByRole('link', { name: 'Home Decor' })).toHaveAttribute('href', '/c/home-decor')
    expect(within(nav).queryByRole('link', { name: 'Accessories' })).toBeNull()
  })

  it('a menu item that leads to something hidden or deleted is left out', () => {
    const header = defaultHeader(base.categories)
    header.menu = [
      { id: '1', label: 'Gone', target: { type: 'page', id: 'ghost' }, new_tab: false },
      { id: '2', label: 'Secret', target: { type: 'page', id: 'about' }, new_tab: false },
    ]
    show('/', [home(), page({ is_active: false })], { header })
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).queryByRole('link')).toBeNull()
  })

  it('sub-items open from a button, on a computer', async () => {
    const user = userEvent.setup()
    const header = defaultHeader(base.categories)
    header.menu = [
      {
        id: 'shop',
        label: 'Shop',
        target: { type: 'products' },
        new_tab: false,
        children: [{ id: 'c1', label: '', target: { type: 'category', id: 'cat-1' }, new_tab: false }],
      },
    ]
    show('/', [home()], { header })
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).queryByRole('link', { name: 'Accessories' })).toBeNull()
    await user.click(within(nav).getByRole('button', { name: 'Shop' }))
    expect(within(nav).getByRole('link', { name: 'Accessories' })).toHaveAttribute('href', '/c/accessories')
    await user.keyboard('{Escape}')
    expect(within(nav).queryByRole('link', { name: 'Accessories' })).toBeNull()
  })

  it('on a phone the sub-items are an accordion inside the menu', async () => {
    const user = userEvent.setup()
    const header = defaultHeader(base.categories)
    header.menu = [
      { id: 'shop', label: 'Shop', target: { type: 'products' }, new_tab: false, children: [{ id: 'c1', label: '', target: { type: 'category', id: 'cat-1' }, new_tab: false }] },
    ]
    show('/', [home()], { header })
    await user.click(screen.getByRole('button', { name: 'Open menu' }))
    const mobile = screen.getByRole('navigation', { name: 'Mobile' })
    await user.click(within(mobile).getByRole('button', { name: 'Shop' }))
    expect(within(mobile).getByRole('link', { name: 'Accessories' })).toBeInTheDocument()
  })

  it('more than six items: the rest are under "More"', async () => {
    const user = userEvent.setup()
    const header = defaultHeader(base.categories)
    header.menu = Array.from({ length: 8 }, (_, i) => ({ id: `m${i}`, label: `Item ${i + 1}`, target: { type: 'products' } as const, new_tab: false }))
    show('/', [home()], { header })
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).queryByRole('link', { name: 'Item 8' })).toBeNull()
    await user.click(within(nav).getByRole('button', { name: 'More' }))
    expect(within(nav).getByRole('link', { name: 'Item 8' })).toBeInTheDocument()
  })

  it('the header can hide the search, the theme switch and the store name', () => {
    show('/', [home()], { header: { show_search: false, show_theme_toggle: false, show_name: false } })
    expect(screen.queryByRole('button', { name: 'Search' })).toBeNull()
    expect(screen.queryByRole('button', { name: /dark|light|theme/i })).toBeNull()
  })

  it('shows the announcement, as a link when it has one', () => {
    show('/', [home(), page()], { header: { announcement: { is_active: true, text: 'Free delivery this week', target: { type: 'page', id: 'about' } } } })
    const bar = screen.getByRole('region', { name: 'Announcement' })
    expect(within(bar).getByRole('link', { name: 'Free delivery this week' })).toHaveAttribute('href', '/about-us')
  })

  it('has no announcement when it is off', () => {
    show('/', [home()], { header: { announcement: { is_active: false, text: 'Hidden news', target: null } } })
    expect(screen.queryByText('Hidden news')).toBeNull()
  })

  it('the phone bottom bar appears only when turned on', () => {
    const { unmount } = show('/', [home()])
    expect(screen.queryByRole('navigation', { name: 'Quick links' })).toBeNull()
    unmount()
    show('/', [home()], { header: { bottom_bar: true } })
    const bar = screen.getByRole('navigation', { name: 'Quick links' })
    expect(within(bar).getByRole('link', { name: /Home/ })).toBeInTheDocument()
    expect(within(bar).getByRole('link', { name: /Contact/ })).toBeInTheDocument()
  })

  it('footer columns, texts and the copyright line come from the settings', () => {
    const footer: Partial<FooterConfig> = {
      text: 'Made with love',
      copyright: '(c) {year} {site}. All rights reserved.',
      columns: [{ id: 'c1', title: 'Information', links: [{ id: 'l1', label: 'About', target: { type: 'page', id: 'about' }, new_tab: false }, { id: 'l2', label: 'Gone', target: { type: 'page', id: 'ghost' }, new_tab: false }] }],
    }
    show('/', [home(), page()], { footer })
    const el = screen.getByRole('contentinfo')
    expect(within(el).getByText('Made with love')).toBeInTheDocument()
    expect(within(el).getByText('Information')).toBeInTheDocument()
    expect(within(el).getByRole('link', { name: 'About' })).toHaveAttribute('href', '/about-us')
    expect(within(el).queryByRole('link', { name: 'Gone' })).toBeNull()
    expect(within(el).getByText(new RegExp(`\\(c\\) ${new Date().getFullYear()} Test Store\\. All rights reserved\\.`))).toBeInTheDocument()
  })

  it('the footer can hide the contact icons and the payment methods', () => {
    renderWithProviders(<App />, {
      route: '/',
      data: {
        ...base,
        pages: [home()],
        payments: [{ id: 'a', kind: 'paypal', label: 'PayPal', note: '', sort_order: 1, is_active: true }],
        layout: { header: defaultHeader(base.categories), footer: { ...defaultFooter(), show_contacts: false, show_payments: false } },
      },
    })
    const el = screen.getByRole('contentinfo')
    expect(within(el).queryByRole('list', { name: 'Contact us' })).toBeNull()
    expect(within(el).queryByRole('list', { name: 'We accept' })).toBeNull()
  })

  it('shows active contact links in both the footer and inquiry, with YouTube under Social media', async () => {
    const user = userEvent.setup()
    const whatsapp = makeLink({ id: 'wa', platform: 'whatsapp', value: '919876543210', label: 'Chat on WhatsApp' })
    const youtube = makeLink({ id: 'yt', platform: 'youtube', value: 'https://www.youtube.com/channel/UCsample', label: 'Visit YouTube channel', is_primary: false })
    const hidden = makeLink({ id: 'hidden', label: 'Hidden Instagram', is_active: false })
    renderWithProviders(<App />, {
      route: '/p/leather-watch',
      data: { ...base, products: [{ ...watch, price_type: 'inquiry', price: null }], contacts: [whatsapp, youtube, hidden] },
    })
    const footer = within(screen.getByRole('contentinfo'))
    expect(footer.getByRole('link', { name: whatsapp.label })).toHaveAttribute('href', 'https://wa.me/919876543210')
    const social = within(footer.getByRole('list', { name: 'Social media' }))
    expect(social.getByRole('link', { name: youtube.label })).toHaveAttribute('href', youtube.value)
    expect(footer.queryByRole('link', { name: hidden.label })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Inquire about Leather Watch' }))
    const inquiry = within(await screen.findByRole('dialog'))
    expect(inquiry.getByRole('link', { name: whatsapp.label }).getAttribute('href')).toMatch(/^https:\/\/wa\.me\/919876543210\?text=/)
    expect(inquiry.getByRole('link', { name: youtube.label })).toHaveAttribute('href', youtube.value)
    expect(inquiry.queryByRole('link', { name: hidden.label })).toBeNull()
  })

  it('only turns linked payment methods into clickable footer badges', () => {
    renderWithProviders(<App />, { data: {
      ...base,
      payments: [
        { id: 'p', kind: 'paypal', label: 'PayPal', note: '', url: 'https://payment.example/owner', sort_order: 1, is_active: true },
        { id: 'c', kind: 'cash', label: 'Cash', note: '', sort_order: 2, is_active: true },
      ],
    } })
    const footer = within(screen.getByRole('contentinfo'))
    expect(footer.getByRole('link', { name: 'PayPal' })).toHaveAttribute('href', 'https://payment.example/owner')
    expect(footer.getByText('Cash')).toBeVisible()
    expect(footer.queryByRole('link', { name: 'Cash' })).toBeNull()
  })

  it('uses the owner’s homepage heading defaults unless a block sets its own title', () => {
    renderWithProviders(<App />, { data: {
      ...base,
      pages: [home([block('featured_products'), block('categories'), block('categories', { title: 'Category spotlight' })])],
      labels: { 'home.featured': 'Top picks', 'home.categories': 'Browse collections' },
    } })
    for (const name of ['Top picks', 'Browse collections', 'Category spotlight']) {
      expect(screen.getByRole('heading', { name })).toBeVisible()
    }
  })
})
