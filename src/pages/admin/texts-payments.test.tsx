import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { PaymentMethod } from '@/lib/types'
import { makeAuth, renderWithProviders } from '@/test/utils'

const api = vi.hoisted(() => ({
  updateLabels: vi.fn(),
  createPaymentMethod: vi.fn(),
  updatePaymentMethod: vi.fn(),
  updatePaymentMethods: vi.fn(),
  deletePaymentMethod: vi.fn(),
}))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<object>()), ...api }))

import { PaymentsPage, paymentReorderUpdates } from './PaymentsPage'
import { TextsPage, groupLabels } from './TextsPage'
import { LABEL_DEFS } from '@/lib/labels'

const owner = makeAuth()
const pm = (over: Partial<PaymentMethod>): PaymentMethod => ({
  id: 'x',
  kind: 'paypal',
  label: 'PayPal',
  note: '',
  sort_order: 1,
  is_active: true,
  ...over,
})
const methods = [
  pm({ id: 'pp', sort_order: 1 }),
  pm({ id: 'upi', kind: 'upi', label: 'UPI', note: 'India only', sort_order: 2 }),
  pm({ id: 'cash', kind: 'cash', label: 'Cash', sort_order: 3, is_active: false }),
]

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset().mockResolvedValue(undefined))
})

describe('TextsPage', () => {
  it('shows every text with its standard wording as a hint', () => {
    renderWithProviders(<TextsPage />, { auth: owner })
    expect(screen.getByLabelText('Button on products that have a fixed price')).toHaveAttribute('placeholder', 'Buy now')
    expect(screen.getByRole('heading', { name: 'Contact window' })).toBeInTheDocument()
  })

  it('saves only the texts that differ from the standard, in one call', async () => {
    const user = userEvent.setup()
    renderWithProviders(<TextsPage />, { auth: owner })
    expect(screen.getByRole('button', { name: 'Save texts' })).toBeDisabled()
    await user.type(screen.getByLabelText('Button on products that have a fixed price'), 'Order now')
    await user.type(screen.getByLabelText('Button on products without a price'), 'Inquire') // same as standard
    await user.click(screen.getByRole('button', { name: 'Save texts' }))
    await waitFor(() => expect(api.updateLabels).toHaveBeenCalledTimes(1))
    const sent = api.updateLabels.mock.calls[0][0] as Record<string, string>
    expect(sent['product.buy']).toBe('Order now')
  })

  it('shows texts already changed and lets you go back to the standard one', async () => {
    const user = userEvent.setup()
    renderWithProviders(<TextsPage />, { auth: owner, data: { labels: { 'product.buy': 'Order now' } } })
    const box = screen.getByLabelText('Button on products that have a fixed price')
    expect(box).toHaveValue('Order now')
    await user.click(screen.getByRole('button', { name: 'Use the standard text for: Button on products that have a fixed price' }))
    expect(box).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Save texts' })).toBeEnabled()
  })

  it('finds texts with the search box', async () => {
    const user = userEvent.setup()
    renderWithProviders(<TextsPage />, { auth: owner })
    await user.type(screen.getByRole('searchbox', { name: 'Find a text' }), 'footer')
    expect(screen.queryByRole('heading', { name: 'Contact window' })).toBeNull()
  })

  it('groupLabels keeps the order and drops empty groups', () => {
    const all = groupLabels(LABEL_DEFS, '')
    expect(all[0][0]).toBe('Header and menu')
    expect(groupLabels(LABEL_DEFS, 'zzzzqq')).toEqual([])
  })
})

describe('PaymentsPage', () => {
  it('lists the methods with their state', () => {
    renderWithProviders(<PaymentsPage />, { auth: owner, data: { payments: methods } })
    expect(screen.getAllByText('PayPal').length).toBeGreaterThan(0)
    expect(screen.getByText(/India only/)).toBeInTheDocument()
    expect(screen.getByText('Hidden')).toBeInTheDocument()
    expect(screen.getByText(/do not pay on the website/i)).toBeInTheDocument()
  })

  it('moving a method down changes the order in ONE save', async () => {
    const user = userEvent.setup()
    renderWithProviders(<PaymentsPage />, { auth: owner, data: { payments: methods } })
    await user.click(screen.getByRole('button', { name: 'Move PayPal down' }))
    await waitFor(() => expect(api.updatePaymentMethods).toHaveBeenCalledTimes(1))
    expect(api.updatePaymentMethods).toHaveBeenCalledWith([
      { id: 'upi', input: { sort_order: 1 } },
      { id: 'pp', input: { sort_order: 2 } },
    ])
  })

  it('adds a new method', async () => {
    const user = userEvent.setup()
    renderWithProviders(<PaymentsPage />, { auth: owner, data: { payments: methods } })
    await user.click(screen.getByRole('button', { name: /add payment method/i }))
    const dialog = await screen.findByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('Type'), 'venmo')
    expect(within(dialog).getByLabelText('Name shown to visitors')).toHaveValue('Venmo')
    await user.type(within(dialog).getByLabelText('Note (optional)'), 'US only')
    await user.type(within(dialog).getByLabelText('Footer link (optional)'), 'https://payment.example/venmo')
    await user.click(within(dialog).getByRole('button', { name: 'Save payment method' }))
    await waitFor(() => expect(api.createPaymentMethod).toHaveBeenCalledTimes(1))
    expect(api.createPaymentMethod).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'venmo', label: 'Venmo', note: 'US only', url: 'https://payment.example/venmo', is_active: true, sort_order: 4 }),
    )
  })

  it('refuses an empty name', async () => {
    const user = userEvent.setup()
    renderWithProviders(<PaymentsPage />, { auth: owner, data: { payments: methods } })
    await user.click(screen.getByRole('button', { name: /add payment method/i }))
    const dialog = await screen.findByRole('dialog')
    await user.clear(within(dialog).getByLabelText('Name shown to visitors'))
    await user.click(within(dialog).getByRole('button', { name: 'Save payment method' }))
    expect(await within(dialog).findByText('Enter a name.')).toBeInTheDocument()
    expect(api.createPaymentMethod).not.toHaveBeenCalled()
  })

  it('hides a method', async () => {
    const user = userEvent.setup()
    renderWithProviders(<PaymentsPage />, { auth: owner, data: { payments: methods } })
    await user.click(screen.getByRole('button', { name: 'Hide UPI' }))
    expect(api.updatePaymentMethod).toHaveBeenCalledWith('upi', { is_active: false })
  })

  it('asks before deleting', async () => {
    const user = userEvent.setup()
    renderWithProviders(<PaymentsPage />, { auth: owner, data: { payments: methods } })
    await user.click(screen.getByRole('button', { name: 'Delete UPI' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(api.deletePaymentMethod).not.toHaveBeenCalled()
    await user.click(within(confirm).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(api.deletePaymentMethod).toHaveBeenCalledWith('upi'))
  })

  it('paymentReorderUpdates only touches methods whose position changed', () => {
    expect(paymentReorderUpdates(methods, 2, 1)).toEqual([
      { id: 'cash', sort_order: 2 },
      { id: 'upi', sort_order: 3 },
    ])
  })
})
