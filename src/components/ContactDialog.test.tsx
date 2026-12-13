import { describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { makeLink, makeProduct, renderWithProviders } from '@/test/utils'
import { ProductCard } from './ProductCard'

const links = [
  makeLink({ id: 'wa', platform: 'whatsapp', label: 'WhatsApp', value: '919876543210', is_primary: false, sort_order: 2 }),
  makeLink({ id: 'ig', platform: 'instagram', label: 'Message on Instagram', value: 'my.store', is_primary: true, sort_order: 9 }),
  makeLink({ id: 'hidden', platform: 'telegram', label: 'Telegram', value: 'mystore', is_active: false, is_primary: false }),
  makeLink({ id: 'mail', platform: 'email', label: 'Email us', value: 'hi@example.com', is_primary: false, sort_order: 1 }),
]

describe('ProductCard', () => {
  it('static products show the price and a Buy now button', () => {
    renderWithProviders(<ProductCard product={makeProduct({ price: 2499 })} />)
    const card = screen.getByRole('article')
    expect(card).toHaveTextContent('₹2,499')
    expect(within(card).getByRole('button', { name: 'Buy Leather Watch' })).toHaveTextContent('Buy now')
    expect(card).not.toHaveTextContent('Price on request')
  })

  it('inquiry products show "Price on request" and an Inquire button', () => {
    renderWithProviders(<ProductCard product={makeProduct({ price_type: 'inquiry', price: null })} />)
    const card = screen.getByRole('article')
    expect(card).toHaveTextContent('Price on request')
    expect(within(card).getByRole('button', { name: 'Inquire about Leather Watch' })).toHaveTextContent('Inquire')
    expect(card).not.toHaveTextContent('₹')
  })

  it('links the card to the product page', () => {
    renderWithProviders(<ProductCard product={makeProduct()} />)
    expect(screen.getAllByRole('link', { name: 'Leather Watch' })[0]).toHaveAttribute('href', '/p/leather-watch')
  })
})

describe('ContactDialog', () => {
  async function openDialog(product = makeProduct({ price_type: 'inquiry', price: null })) {
    const user = userEvent.setup()
    renderWithProviders(<ProductCard product={product} />, { data: { contacts: links } })
    await user.click(screen.getByRole('button', { name: /inquire about|buy/i }))
    return { user, dialog: await screen.findByRole('dialog') }
  }

  it('both price types open the same dialog', async () => {
    const { dialog } = await openDialog(makeProduct({ price: 100 }))
    expect(within(dialog).getByRole('heading', { name: 'Order this product' })).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: /message on instagram/i })).toBeInTheDocument()
  })

  it('shows only active links, with the primary (Instagram) first', async () => {
    const { dialog } = await openDialog()
    const names = within(dialog)
      .getAllByRole('link')
      .map((a) => a.textContent?.trim())
    expect(names).toEqual(['Message on Instagram', 'Email us', 'WhatsApp'])
    expect(within(dialog).queryByText('Telegram')).not.toBeInTheDocument()
  })

  it('opens Instagram DMs and prefills WhatsApp with the product message', async () => {
    const { dialog } = await openDialog()
    const ig = within(dialog).getByRole('link', { name: /message on instagram/i })
    expect(ig).toHaveAttribute('href', 'https://ig.me/m/my.store')
    expect(ig).toHaveAttribute('target', '_blank')
    expect(ig).toHaveAttribute('rel', 'noopener noreferrer')

    const wa = within(dialog).getByRole('link', { name: /whatsapp/i })
    const text = new URL(wa.getAttribute('href')!).searchParams.get('text')
    expect(text).toContain('"Leather Watch" (price on request)')
    expect(text).toContain('/p/leather-watch')
  })

  it('"Copy message" copies the product message to the clipboard', async () => {
    const { user, dialog } = await openDialog()
    const spy = vi.spyOn(navigator.clipboard, 'writeText')
    await user.click(within(dialog).getByRole('button', { name: 'Copy message' }))
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy.mock.calls[0][0]).toContain('"Leather Watch"')
    expect(await within(dialog).findByRole('button', { name: 'Copied' })).toBeInTheDocument()
  })

  it('copies the message automatically when opening Instagram', async () => {
    const { user, dialog } = await openDialog()
    const spy = vi.spyOn(navigator.clipboard, 'writeText')
    const ig = within(dialog).getByRole('link', { name: /message on instagram/i })
    // Don't actually navigate in jsdom.
    ig.addEventListener('click', (e) => e.preventDefault())
    await user.click(ig)
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('shows a friendly message when no contact links exist', async () => {
    const user = userEvent.setup()
    renderWithProviders(<ProductCard product={makeProduct()} />, { data: { contacts: [] } })
    await user.click(screen.getByRole('button', { name: /buy/i }))
    expect(await screen.findByText('Contact options are coming soon.')).toBeInTheDocument()
  })
})
