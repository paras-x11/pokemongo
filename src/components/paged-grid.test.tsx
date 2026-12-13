import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useNavigate } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { makeProduct, renderWithProviders } from '@/test/utils'
import { PagedProductGrid } from './ProductCard'

const products = Array.from({ length: 30 }, (_, i) =>
  makeProduct({ id: `p${i}`, slug: `p-${i}`, name: `Item ${i + 1}`, sort_order: i }),
)

function Page() {
  const navigate = useNavigate()
  return (
    <>
      <PagedProductGrid products={products} />
      <button onClick={() => navigate('/other')}>go</button>
      <button onClick={() => navigate(-1)}>back</button>
    </>
  )
}

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/" element={<Page />} />
      <Route path="/other" element={<Page />} />
    </Routes>,
  )
}

beforeEach(() => sessionStorage.clear())

describe('PagedProductGrid', () => {
  it('shows a first page and a Load more button with the count left', () => {
    renderPage()
    expect(screen.getAllByRole('article')).toHaveLength(12)
    expect(screen.getByRole('button', { name: 'Load more (18 left)' })).toBeInTheDocument()
    expect(screen.getByText('Showing 12 of 30')).toBeInTheDocument()
  })

  it('adds a page at a time and the button disappears at the end', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: /Load more/ }))
    expect(screen.getAllByRole('article')).toHaveLength(24)
    await user.click(screen.getByRole('button', { name: /Load more/ }))
    expect(screen.getAllByRole('article')).toHaveLength(30)
    expect(screen.queryByRole('button', { name: /Load more/ })).toBeNull()
  })

  it('has no button when everything fits on the first page', () => {
    renderWithProviders(<PagedProductGrid products={products.slice(0, 5)} />)
    expect(screen.getAllByRole('article')).toHaveLength(5)
    expect(screen.queryByRole('button', { name: /Load more/ })).toBeNull()
  })

  it('keeps the loaded pages after leaving and pressing Back', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: /Load more/ }))
    expect(screen.getAllByRole('article')).toHaveLength(24)
    await user.click(screen.getByText('go'))
    expect(screen.getAllByRole('article')).toHaveLength(12) // a new page starts fresh
    await user.click(screen.getByText('back'))
    expect(screen.getAllByRole('article')).toHaveLength(24)
  })
})
