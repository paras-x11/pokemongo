import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { makeAuth, makeLink, renderWithProviders } from '@/test/utils'

const api = vi.hoisted(() => ({
  updateContactLink: vi.fn(),
  updateContactLinks: vi.fn(),
  createContactLink: vi.fn(),
  deleteContactLink: vi.fn(),
}))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<object>()), ...api }))

import { ContactsPage, reorderUpdates } from './ContactsPage'

const owner = makeAuth()

const links = [
  makeLink({ id: 'ig', label: 'Message on Instagram', is_primary: true, sort_order: 1 }),
  makeLink({ id: 'wa', platform: 'whatsapp', label: 'WhatsApp', value: '919876543210', is_primary: false, sort_order: 2 }),
  makeLink({ id: 'x', platform: 'x', label: 'X', value: 'mine', is_primary: false, sort_order: 3, is_active: false }),
]

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset().mockResolvedValue(undefined))
})

describe('ContactsPage', () => {
  it('lists links with their status and a live preview of the dialog', () => {
    renderWithProviders(<ContactsPage />, { auth: owner, data: { contacts: links } })
    expect(screen.getAllByText('Primary')).toHaveLength(1)
    expect(screen.getByText('Hidden')).toBeInTheDocument()
    // The preview only shows active links.
    const preview = screen.getByText('Live preview').parentElement!
    expect(within(preview).getByRole('link', { name: /message on instagram/i })).toBeInTheDocument()
    expect(within(preview).queryByRole('link', { name: /^x$/i })).not.toBeInTheDocument()
  })

  it('making a link primary sends is_primary=true (the save un-marks the old one)', async () => {
    const user = userEvent.setup()
    renderWithProviders(<ContactsPage />, { auth: owner, data: { contacts: links } })
    expect(screen.getByRole('button', { name: 'Make Message on Instagram primary' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Make WhatsApp primary' }))
    expect(api.updateContactLink).toHaveBeenCalledWith('wa', { is_primary: true })
  })

  it('moving a link down swaps sort orders in ONE save', async () => {
    const user = userEvent.setup()
    renderWithProviders(<ContactsPage />, { auth: owner, data: { contacts: links } })
    await user.click(screen.getByRole('button', { name: 'Move Message on Instagram down' }))
    await waitFor(() => expect(api.updateContactLinks).toHaveBeenCalledTimes(1))
    expect(api.updateContactLinks).toHaveBeenCalledWith([
      { id: 'wa', input: { sort_order: 1 } },
      { id: 'ig', input: { sort_order: 2 } },
    ])
    expect(api.updateContactLink).not.toHaveBeenCalled()
  })

  it('hides a link', async () => {
    const user = userEvent.setup()
    renderWithProviders(<ContactsPage />, { auth: owner, data: { contacts: links } })
    await user.click(screen.getByRole('button', { name: 'Hide WhatsApp' }))
    expect(api.updateContactLink).toHaveBeenCalledWith('wa', { is_active: false })
  })

  it('asks before deleting a link', async () => {
    const user = userEvent.setup()
    renderWithProviders(<ContactsPage />, { auth: owner, data: { contacts: links } })
    await user.click(screen.getByRole('button', { name: 'Delete WhatsApp' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(api.deleteContactLink).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(api.deleteContactLink).toHaveBeenCalledWith('wa'))
  })

  it('reorderUpdates only touches links whose position changed', () => {
    expect(reorderUpdates(links, 2, 1)).toEqual([
      { id: 'x', sort_order: 2 },
      { id: 'wa', sort_order: 3 },
    ])
  })
})
