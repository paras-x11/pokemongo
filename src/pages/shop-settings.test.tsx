import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { PagedProductGrid } from '@/components/ProductCard'
import { defaultFooter, defaultHeader, defaultShop } from '@/lib/links'
import type { ShopConfig } from '@/lib/types'
import { makeAuth, makeCategory, makeProduct, renderWithProviders } from '@/test/utils'

const api = vi.hoisted(() => ({ updateShop: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<object>()), ...api }))

import { ShopPage } from './admin/ShopPage'
import { ProductPage } from './ProductPage'

const cat = makeCategory({ id: 'cat-1', name: 'Accessories', slug: 'accessories' })
const watch = makeProduct({ id: 'p1', name: 'Leather Watch', slug: 'leather-watch', category_id: 'cat-1', price: 100 })
const other = makeProduct({ id: 'p2', name: 'Silk Scarf', slug: 'silk-scarf', category_id: 'cat-1', price: 50 })
const payments = [{ id: 'a', kind: 'paypal' as const, label: 'PayPal', note: '', sort_order: 1, is_active: true }]

function product(shop: Partial<ShopConfig>) {
  return renderWithProviders(
    <Routes>
      <Route path="/p/:slug" element={<ProductPage />} />
    </Routes>,
    {
      route: '/p/leather-watch',
      data: {
        categories: [cat],
        products: [watch, other],
        payments,
        layout: { header: defaultHeader([cat]), footer: defaultFooter(), shop: { ...defaultShop(), ...shop } },
      },
    },
  )
}

beforeEach(() => api.updateShop.mockReset().mockResolvedValue(undefined))

describe('product page settings on the public site', () => {
  it('show everything by default', () => {
    product({})
    expect(screen.getAllByRole('link', { name: 'Accessories' })).toHaveLength(2) // the path at the top and the tag
    expect(screen.getByRole('heading', { name: 'You may also like' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Share Leather Watch' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'We accept' })).toBeInTheDocument()
  })

  it('each part can be turned off', () => {
    product({ show_related: false, show_share: false, show_payments: false })
    expect(screen.queryByRole('heading', { name: 'You may also like' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Share Leather Watch' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'We accept' })).toBeNull()
  })

  it('the category tag can be hidden', () => {
    product({ show_category: false })
    expect(screen.getAllByRole('link', { name: 'Accessories' })).toHaveLength(1) // only the path at the top
  })

  it('the Buy button is not fixed to the bottom when the bar is off', () => {
    product({ sticky_bar: false })
    const button = screen.getByRole('button', { name: 'Buy Leather Watch' })
    expect(button.parentElement?.className ?? '').not.toContain('max-md:fixed')
  })

  it('the Buy button is fixed to the bottom on phones by default', () => {
    product({})
    expect(screen.getByRole('button', { name: 'Buy Leather Watch' }).parentElement?.className).toContain('max-md:fixed')
  })
})

describe('list length', () => {
  const many = Array.from({ length: 30 }, (_, i) => makeProduct({ id: `p${i}`, slug: `p-${i}`, name: `Item ${i + 1}`, category_id: 'cat-1' }))

  it('uses the number set by the owner', () => {
    renderWithProviders(<PagedProductGrid products={many} />, { data: { categories: [cat], layout: { header: defaultHeader([]), footer: defaultFooter(), shop: { ...defaultShop(), page_size: 6 } } } })
    expect(screen.getAllByRole('article')).toHaveLength(6)
    expect(screen.getByRole('button', { name: 'Load more (24 left)' })).toBeInTheDocument()
  })

  it('a block can use its own number', () => {
    renderWithProviders(<PagedProductGrid products={many} pageSize={9} />, { data: { categories: [cat] } })
    expect(screen.getAllByRole('article')).toHaveLength(9)
  })
})

describe('ShopPage (admin)', () => {
  const layout = { header: defaultHeader([cat]), footer: defaultFooter(), shop: defaultShop() }

  it('saves the changed settings in one call', async () => {
    const user = userEvent.setup()
    renderWithProviders(<ShopPage />, { auth: makeAuth(), data: { categories: [cat], layout } })
    expect(screen.getByRole('button', { name: 'Save product page settings' })).toBeDisabled()
    await user.click(screen.getByRole('switch', { name: 'Show the Share button' }))
    const size = screen.getByLabelText('Products shown first')
    await user.clear(size)
    await user.type(size, '24')
    await user.click(screen.getByRole('button', { name: 'Save product page settings' }))
    await waitFor(() => expect(api.updateShop).toHaveBeenCalledTimes(1))
    expect(api.updateShop.mock.calls[0][0]).toMatchObject({ show_share: false, page_size: 24, sticky_bar: true })
  })

  it('will not save a number outside 6 to 48', async () => {
    const user = userEvent.setup()
    renderWithProviders(<ShopPage />, { auth: makeAuth(), data: { categories: [cat], layout } })
    const size = screen.getByLabelText('Products shown first')
    await user.clear(size)
    await user.type(size, '100')
    await user.click(screen.getByRole('button', { name: 'Save product page settings' }))
    expect(api.updateShop).not.toHaveBeenCalled()
  })
})
