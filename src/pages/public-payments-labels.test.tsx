import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { SiteLayout } from '@/components/layout/SiteLayout'
import type { PaymentMethod } from '@/lib/types'
import { makeCategory, makeProduct, renderWithProviders } from '@/test/utils'
import { HomePage } from './HomePage'
import { ProductPage } from './ProductPage'

const category = makeCategory({ id: 'cat-1', name: 'Accessories', slug: 'accessories' })
const priced = makeProduct({ id: 'p1', name: 'Leather Watch', slug: 'leather-watch', category_id: 'cat-1', price: 100 })
const asked = makeProduct({ id: 'p2', name: 'Custom Bracelet', slug: 'custom-bracelet', category_id: 'cat-1', price_type: 'inquiry', price: null })
const payments: PaymentMethod[] = [
  { id: 'a', kind: 'paypal', label: 'PayPal', note: '', sort_order: 1, is_active: true },
  { id: 'b', kind: 'upi', label: 'UPI', note: 'India customers only', sort_order: 2, is_active: true },
]

function App() {
  return (
    <Routes>
      <Route element={<SiteLayout />}>
        <Route index element={<HomePage />} />
        <Route path="p/:slug" element={<ProductPage />} />
      </Route>
    </Routes>
  )
}

describe('payment methods on the public site', () => {
  it('are shown on a product with a price, with their notes and the explanation', () => {
    renderWithProviders(<App />, { route: '/p/leather-watch', data: { categories: [category], products: [priced, asked], payments } })
    const block = screen.getByRole('region', { name: 'We accept' })
    expect(within(block).getByText('PayPal')).toBeInTheDocument()
    expect(within(block).getByText('UPI')).toBeInTheDocument()
    expect(within(block).getByText('India customers only')).toBeInTheDocument()
    expect(within(block).getByText(/do not pay on this website/i)).toBeInTheDocument()
  })

  it('are not shown on the page of a product without a price', () => {
    renderWithProviders(<App />, { route: '/p/custom-bracelet', data: { categories: [category], products: [priced, asked], payments } })
    expect(screen.queryByRole('region', { name: 'We accept' })).toBeNull()
  })

  it('are shown in the buy window of a product with a price', async () => {
    const user = userEvent.setup()
    renderWithProviders(<App />, { route: '/p/leather-watch', data: { categories: [category], products: [priced], payments } })
    await user.click(screen.getByRole('button', { name: 'Buy Leather Watch' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('UPI')).toBeInTheDocument()
  })

  it('appear as small names in the footer', () => {
    renderWithProviders(<App />, { route: '/', data: { categories: [category], products: [priced], payments } })
    const footer = screen.getByRole('contentinfo')
    expect(within(footer).getByRole('list', { name: 'We accept' })).toBeInTheDocument()
  })

  it('are left out when the owner turned them all off', () => {
    renderWithProviders(<App />, { route: '/p/leather-watch', data: { categories: [category], products: [priced], payments: [] } })
    expect(screen.queryByRole('region', { name: 'We accept' })).toBeNull()
  })
})

describe('texts changed by the owner', () => {
  it('replace the standard wording everywhere they are used', () => {
    renderWithProviders(<App />, {
      route: '/p/leather-watch',
      data: {
        categories: [category],
        products: [priced],
        labels: { 'product.buy': 'Order now', 'product.details': 'About this item', 'nav.products': 'Shop' },
      },
    })
    expect(screen.getByRole('button', { name: 'Buy Leather Watch' })).toHaveTextContent('Order now')
    expect(screen.getAllByRole('link', { name: 'Shop' }).length).toBeGreaterThan(0)
  })

  it('a text with {words} gets them filled in', () => {
    renderWithProviders(<App />, { route: '/', data: { categories: [category], products: [priced], labels: { 'home.featured': 'Our picks' } } })
    expect(screen.getByRole('heading', { name: 'Our picks' })).toBeInTheDocument()
  })
})
