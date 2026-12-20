import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeCategory, makeProduct, renderWithProviders } from '@/test/utils'
import { ProductPage } from './ProductPage'

const category = makeCategory({ id: 'cat-1', name: 'Accessories', slug: 'accessories' })
const watch = makeProduct({
  id: 'p1',
  name: 'Leather Watch',
  slug: 'leather-watch',
  category_id: 'cat-1',
  price: 2499,
  images: ['https://img.example/a.webp', 'https://img.example/b.webp', 'https://img.example/c.webp'],
})
const data = { categories: [category], products: [watch] }

function show(product = watch) {
  return renderWithProviders(
    <Routes>
      <Route path="/p/:slug" element={<ProductPage />} />
    </Routes>,
    { route: '/p/leather-watch', data: { ...data, products: [product] } },
  )
}

afterEach(() => vi.restoreAllMocks())

describe('product page', () => {
  it('shows every photo in a swipe row and thumbnails to jump to one', async () => {
    const user = userEvent.setup()
    show()
    expect(screen.getByRole('img', { name: 'Leather Watch, image 1 of 3' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Leather Watch, image 3 of 3' })).toBeInTheDocument()
    const thumbs = screen.getByRole('group', { name: 'Choose image' })
    await user.click(thumbs.querySelectorAll('button')[2])
    expect(thumbs.querySelectorAll('button')[2]).toHaveAttribute('aria-current', 'true')
  })

  it('has one buy button that opens the contact dialog', async () => {
    const user = userEvent.setup()
    show()
    const buttons = screen.getAllByRole('button', { name: 'Buy Leather Watch' })
    expect(buttons).toHaveLength(1)
    await user.click(buttons[0])
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('shows raid details and allows inquiries for an available invite listing', async () => {
    const user = userEvent.setup()
    show({ ...watch, raid: { boss: 'Rayquaza', type: 'mega', quantity: 5, availability: 'available', starts_on: null, ends_on: null } })
    expect(screen.getByText('5 raid invites')).toBeInTheDocument()
    expect(screen.getByText('Rayquaza')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Inquire about Leather Watch' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('disables inquiry after a raid event has ended', () => {
    show({ ...watch, raid: { boss: 'Rayquaza', type: 'mega', quantity: 5, availability: 'available', starts_on: null, ends_on: '2000-01-01' } })
    expect(screen.getByRole('button', { name: 'Unavailable' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Inquire about Leather Watch' })).not.toBeInTheDocument()
  })

  it('shows product badges and disables a reserved listing', () => {
    show({ ...watch, badges: ['Shiny', 'Special Background'], is_new: true, availability: 'reserved' })
    expect(screen.getByText('Shiny')).toBeInTheDocument()
    expect(screen.getByText('Special Background')).toBeInTheDocument()
    expect(screen.getByText('New Arrival')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reserved' })).toBeDisabled()
  })

  it('shows the price in the buy bar for phones', () => {
    show()
    expect(screen.getAllByText(/2,499/)).toHaveLength(2) // the price in the page and in the bottom bar
  })

  it('shares with the phone share sheet when there is one', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    const user = userEvent.setup()
    show()
    await user.click(screen.getByRole('button', { name: 'Share Leather Watch' }))
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ title: 'Leather Watch' }))
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
  })

  it('copies the link when sharing is not available', async () => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
    const user = userEvent.setup() // installs its own clipboard, so ours goes in after it
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    show()
    await user.click(screen.getByRole('button', { name: 'Share Leather Watch' }))
    await waitFor(() => expect(writeText).toHaveBeenCalled())
  })
})
