import { describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { SiteLayout } from '@/components/layout/SiteLayout'
import { makeCategory, makeLink, makeProduct, renderWithProviders, settingsFixture } from '@/test/utils'
import { CategoryPage } from './CategoryPage'
import { HomePage } from './HomePage'
import { ProductPage } from './ProductPage'
import { ProductsPage } from './ProductsPage'

const categories = [
  makeCategory({ id: 'cat-1', name: 'Accessories', slug: 'accessories' }),
  makeCategory({ id: 'cat-2', name: 'Home Decor', slug: 'home-decor' }),
]
const products = [
  makeProduct({ id: 'p1', name: 'Leather Watch', slug: 'leather-watch', category_id: 'cat-1', is_featured: true }),
  makeProduct({
    id: 'p2',
    name: 'Custom Bracelet',
    slug: 'custom-bracelet',
    category_id: 'cat-1',
    price_type: 'inquiry',
    price: null,
  }),
  makeProduct({ id: 'p3', name: 'Ceramic Pot', slug: 'ceramic-pot', category_id: 'cat-2', price: 799 }),
]
const contacts = [makeLink()]

function App() {
  return (
    <Routes>
      <Route element={<SiteLayout />}>
        <Route index element={<HomePage />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="c/:slug" element={<CategoryPage />} />
        <Route path="p/:slug" element={<ProductPage />} />
      </Route>
    </Routes>
  )
}

const data = { categories, products, contacts }

describe('combined catalogue filters', () => {
  it('selects one category at a time with availability and badge filters and clears filters', async () => {
    const user = userEvent.setup()
    const sample = [
      { ...products[0], additional_category_ids: ['cat-2'], badges: ['Shiny'], availability: 'available' as const },
      { ...products[1], additional_category_ids: ['cat-2'], badges: ['Shiny'], availability: 'reserved' as const },
      { ...products[2], badges: ['Legendary'] },
    ]
    renderWithProviders(<App />, { route: '/products', data: { ...data, products: sample } })
    const group = screen.getByRole('group', { name: 'Filter by category' })
    const accessories = within(group).getByRole('button', { name: 'Accessories' })
    const decor = within(group).getByRole('button', { name: 'Home Decor' })
    await user.click(accessories)
    expect(screen.getAllByRole('article')).toHaveLength(2)
    await user.click(decor)
    expect(accessories).toHaveAttribute('aria-pressed', 'false')
    expect(decor).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByRole('article')).toHaveLength(3)
    await user.selectOptions(screen.getByLabelText('Filter by availability'), 'available')
    expect(screen.getAllByRole('article')).toHaveLength(2)
    await user.selectOptions(screen.getByLabelText('Filter by badge'), 'Shiny')
    expect(screen.getAllByRole('article')).toHaveLength(1)
    await user.click(decor)
    expect(decor).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByRole('article')).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getAllByRole('article')).toHaveLength(3)
  })
})

describe('site layout', () => {
  it('renders the header, navigation and footer', () => {
    renderWithProviders(<App />, { data })
    expect(screen.getAllByRole('link', { name: /test store home/i }).length).toBeGreaterThan(0)
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'All products' })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Home Decor' })).toHaveAttribute('href', '/c/home-decor')
    const footer = screen.getByRole('contentinfo')
    expect(footer).toHaveTextContent(`© ${new Date().getFullYear()} Test Store`)
    expect(within(footer).getByRole('link', { name: 'Message on Instagram' })).toHaveAttribute(
      'href',
      'https://ig.me/m/my.store',
    )
  })
})

describe('dynamic site name', () => {
  it('header, footer and tab title all show the name from settings', async () => {
    renderWithProviders(<App />, { data: { ...data, settings: { ...settingsFixture, site_name: 'Sunny Shop' } } })
    expect(screen.getAllByRole('link', { name: 'Sunny Shop home' }).length).toBeGreaterThan(0)
    expect(screen.getByRole('contentinfo')).toHaveTextContent(`© ${new Date().getFullYear()} Sunny Shop`)
    await waitFor(() => expect(document.title).toBe('Sunny Shop'))
  })

  it('uses the neutral default, never a fixed brand, when the name is empty', () => {
    renderWithProviders(<App />, { data: { ...data, settings: { ...settingsFixture, site_name: '' } } })
    expect(screen.getAllByRole('link', { name: 'My Store home' }).length).toBeGreaterThan(0)
  })

  it('product page titles use the site name', async () => {
    renderWithProviders(<App />, { route: '/p/leather-watch', data })
    await waitFor(() => expect(document.title).toBe('Leather Watch · Test Store'))
  })
})

describe('home page', () => {
  it('shows the banner from settings, featured products and categories', () => {
    renderWithProviders(<App />, { data })
    expect(screen.getByRole('heading', { level: 1, name: settingsFixture.banner_title })).toBeInTheDocument()
    expect(screen.getByText(settingsFixture.banner_subtitle)).toBeInTheDocument()
    const featured = screen.getByRole('region', { name: 'Featured products' })
    expect(within(featured).getByText('Leather Watch')).toBeInTheDocument()
    // Only featured products are shown when some are featured.
    expect(within(featured).queryByText('Ceramic Pot')).not.toBeInTheDocument()
    const cats = screen.getByRole('region', { name: 'Categories' })
    expect(within(cats).getByRole('link', { name: /accessories/i })).toHaveTextContent('2 products')
    expect(within(cats).getByRole('link', { name: /home decor/i })).toHaveTextContent('1 product')
  })

  it('shows an empty state when there are no products', () => {
    renderWithProviders(<App />, { data: { ...data, products: [] } })
    expect(screen.getByText('No products yet')).toBeInTheDocument()
  })
})

describe('products page', () => {
  it('search narrows the list', async () => {
    const user = userEvent.setup()
    renderWithProviders(<App />, { route: '/products', data })
    expect(screen.getAllByRole('article')).toHaveLength(3)
    await user.type(screen.getByRole('searchbox', { name: 'Filter products' }), 'ceramic')
    expect(screen.getAllByRole('article')).toHaveLength(1)
    expect(screen.getByText('Ceramic Pot')).toBeInTheDocument()
  })
  it('header search has a Search button and opens the results', async () => {
    const user = userEvent.setup()
    renderWithProviders(<App />, { route: '/', data })
    const box = screen.getAllByRole('searchbox', { name: 'Search products' })[0]
    await user.type(box, 'ceramic')
    await user.click(screen.getAllByRole('button', { name: 'Search' }).find((b) => b.getAttribute('type') === 'submit')!)
    expect(await screen.findByRole('searchbox', { name: 'Filter products' })).toHaveValue('ceramic')
    expect(screen.getAllByRole('article')).toHaveLength(1)
  })
  it('the home page has its own search box', async () => {
    const user = userEvent.setup()
    renderWithProviders(<App />, { route: '/', data })
    await user.type(screen.getByRole('searchbox', { name: 'Search the store' }), 'ceramic{Enter}')
    expect(await screen.findByRole('searchbox', { name: 'Filter products' })).toHaveValue('ceramic')
  })
  it('on phones the search icon opens a search box', async () => {
    const user = userEvent.setup()
    renderWithProviders(<App />, { route: '/', data })
    const before = screen.getAllByRole('searchbox', { name: 'Search products' }).length
    const icon = screen.getAllByRole('button', { name: 'Search' }).find((b) => b.hasAttribute('aria-expanded'))!
    await user.click(icon)
    expect(screen.getAllByRole('searchbox', { name: 'Search products' }).length).toBe(before + 1)
  })
  it('search also matches the category name', () => {
    renderWithProviders(<App />, { route: '/products?q=decor', data })
    expect(screen.getAllByRole('article')).toHaveLength(1)
  })

  it('category filter narrows the list and reads from the URL', async () => {
    const user = userEvent.setup()
    renderWithProviders(<App />, { route: '/products?category=accessories&category=home-decor', data })
    expect(screen.getAllByRole('article')).toHaveLength(2)
    const group = screen.getByRole('group', { name: 'Filter by category' })
    await user.click(within(group).getByRole('button', { name: 'Home Decor' }))
    expect(screen.getAllByRole('article')).toHaveLength(1)
    expect(within(group).getByRole('button', { name: 'Accessories' })).toHaveAttribute('aria-pressed', 'false')
    await user.click(within(group).getByRole('button', { name: 'Accessories' }))
    expect(screen.getAllByRole('article')).toHaveLength(2)
    await user.click(within(group).getByRole('button', { name: 'All' }))
    expect(screen.getAllByRole('article')).toHaveLength(3)
  })

  it('shows an empty state when nothing matches', () => {
    renderWithProviders(<App />, { route: '/products?q=zzz', data })
    expect(screen.getByText('No products found')).toBeInTheDocument()
  })
})

describe('category and product pages', () => {
  it('category page lists only that category', () => {
    renderWithProviders(<App />, { route: '/c/home-decor', data })
    expect(screen.getByRole('heading', { level: 1, name: 'Home Decor' })).toBeInTheDocument()
    expect(screen.getAllByRole('article')).toHaveLength(1)
  })

  it('product page shows details and the right action', () => {
    renderWithProviders(<App />, { route: '/p/custom-bracelet', data })
    expect(screen.getByRole('heading', { level: 1, name: 'Custom Bracelet' })).toBeInTheDocument()
    expect(screen.getByText(/price on request\. message us/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Inquire about Custom Bracelet' })).toBeInTheDocument()
  })

  it('unknown slugs show a not-found state', () => {
    const { unmount } = renderWithProviders(<App />, { route: '/p/does-not-exist', data })
    expect(screen.getByRole('heading', { name: 'Product not found' })).toBeInTheDocument()
    unmount()
    renderWithProviders(<App />, { route: '/c/nope', data })
    expect(screen.getByRole('heading', { name: 'Category not found' })).toBeInTheDocument()
  })
})
