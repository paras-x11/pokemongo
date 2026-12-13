import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { adminPath } from '@/lib/admin-path'
import { newBlock } from '@/lib/blocks'
import { defaultFooter, defaultHeader } from '@/lib/links'
import { discardPending, getPending, registerPending } from '@/lib/pending-images'
import type { Page } from '@/lib/types'
import { makeAuth, makeCategory, makeProduct, renderWithProviders } from '@/test/utils'

const api = vi.hoisted(() => ({
  createPage: vi.fn(),
  updatePage: vi.fn(),
  deletePage: vi.fn(),
  reorderPages: vi.fn(),
  updateHeader: vi.fn(),
  updateFooter: vi.fn(),
  fetchAdminStore: vi.fn(),
}))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<object>()), ...api }))

import { FooterPage } from './FooterPage'
import { MenuPage } from './MenuPage'
import { PageEditPage } from './PageEditPage'
import { PagesPage } from './PagesPage'

const owner = makeAuth()
const cat = makeCategory({ id: 'cat-1', name: 'Accessories', slug: 'accessories' })
const prod = makeProduct({ id: 'p1', name: 'Leather Watch', slug: 'leather-watch', category_id: 'cat-1' })

const page = (over: Partial<Page> = {}): Page => ({ id: 'about', title: 'About us', slug: 'about-us', seo_description: '', is_home: false, is_active: true, blocks: [], ...over })
const home = (over: Partial<Page> = {}) => page({ id: 'home', title: 'Home', slug: '', is_home: true, ...over })
const data = { categories: [cat], products: [prod] }

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset().mockResolvedValue(undefined))
  api.createPage.mockResolvedValue({ id: 'new-page' })
})

describe('PagesPage', () => {
  it('lists the pages with their address and block count', () => {
    renderWithProviders(<PagesPage />, { auth: owner, data: { ...data, allPages: [home({ blocks: [newBlock('hero')] }), page({ is_active: false })] } })
    expect(screen.getByText('Home page')).toBeInTheDocument()
    expect(screen.getByText('Hidden')).toBeInTheDocument()
    expect(screen.getByText('/about-us · 0 blocks')).toBeInTheDocument()
    expect(screen.getByText('/ · 1 block')).toBeInTheDocument()
  })

  it('creates a page with an address made from the title, then opens it', async () => {
    const user = userEvent.setup()
    renderWithProviders(<PagesPage />, { auth: owner, data: { ...data, allPages: [home()] } })
    await user.click(screen.getByRole('button', { name: /add page/i }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Page title'), 'Refund policy')
    expect(within(dialog).getByLabelText('Page address')).toHaveValue('refund-policy')
    await user.click(within(dialog).getByRole('button', { name: 'Create page' }))
    await waitFor(() => expect(api.createPage).toHaveBeenCalledTimes(1))
    expect(api.createPage).toHaveBeenCalledWith(expect.objectContaining({ title: 'Refund policy', slug: 'refund-policy', is_home: false, blocks: [] }))
  })

  it('does not allow a reserved address', async () => {
    const user = userEvent.setup()
    renderWithProviders(<PagesPage />, { auth: owner, data: { ...data, allPages: [home()] } })
    await user.click(screen.getByRole('button', { name: /add page/i }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Page title'), 'Products')
    expect(within(dialog).getByText(/used by the site itself/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Create page' })).toBeDisabled()
  })

  it('the home page cannot be deleted', () => {
    renderWithProviders(<PagesPage />, { auth: owner, data: { ...data, allPages: [home(), page()] } })
    expect(screen.getByRole('button', { name: 'Delete Home' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Delete About us' })).toBeEnabled()
  })

  it('asks before deleting a page', async () => {
    const user = userEvent.setup()
    api.fetchAdminStore.mockResolvedValue({ pages: [], categories: [], products: [], contacts: [] })
    renderWithProviders(<PagesPage />, { auth: owner, data: { ...data, allPages: [home(), page()] } })
    await user.click(screen.getByRole('button', { name: 'Delete About us' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(api.deletePage).not.toHaveBeenCalled()
    await user.click(within(confirm).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(api.deletePage).toHaveBeenCalledWith('about'))
  })

  it('re-orders in one save', async () => {
    const user = userEvent.setup()
    renderWithProviders(<PagesPage />, { auth: owner, data: { ...data, allPages: [home(), page()] } })
    await user.click(screen.getByRole('button', { name: 'Move Home down' }))
    await waitFor(() => expect(api.reorderPages).toHaveBeenCalledWith(['about', 'home']))
  })
})

function editor(pages: Page[], id = 'about') {
  return renderWithProviders(
    <Routes>
      <Route path={adminPath('pages/:id')} element={<PageEditPage />} />
    </Routes>,
    { auth: owner, route: adminPath(`pages/${id}`), data: { ...data, allPages: pages } },
  )
}

describe('PageEditPage', () => {
  it('starts with nothing to save, and Save becomes available after a change', async () => {
    const user = userEvent.setup()
    editor([home(), page()])
    expect(screen.getByRole('button', { name: 'Save page' })).toBeDisabled()
    await user.type(screen.getByLabelText('Page title'), ' now')
    expect(screen.getByRole('button', { name: 'Save page' })).toBeEnabled()
    expect(screen.getByText('You have unsaved changes.')).toBeInTheDocument()
  })

  it('adds a block from the list and saves the whole page in one call', async () => {
    const user = userEvent.setup()
    editor([home(), page()])
    await user.click(screen.getByRole('button', { name: /add a block/i }))
    const picker = await screen.findByRole('dialog')
    expect(within(picker).getByText('YouTube video')).toBeInTheDocument()
    await user.click(within(picker).getByRole('button', { name: /^Text/ }))
    await user.click(screen.getByRole('button', { name: 'Save page' }))
    await waitFor(() => expect(api.updatePage).toHaveBeenCalledTimes(1))
    const [id, saved] = api.updatePage.mock.calls[0] as [string, Page]
    expect(id).toBe('about')
    expect(saved.blocks.map((b) => b.type)).toEqual(['text'])
    expect(saved.slug).toBe('about-us')
  })

  it('edits a block, moves it, hides it and deletes it', async () => {
    const user = userEvent.setup()
    const a = newBlock('text', 'a')
    const b = newBlock('spacer', 'b')
    editor([home(), page({ blocks: [a, b] })])
    await user.click(screen.getByRole('button', { name: /Edit block 1: Text/ }))
    await user.type(screen.getByLabelText('Title (optional)'), 'Hello')
    await user.click(screen.getByRole('button', { name: 'Move block 1 down' }))
    await user.click(screen.getByRole('button', { name: 'Hide block 1' })) // the spacer is first now
    await user.click(screen.getByRole('button', { name: 'Save page' }))
    await waitFor(() => expect(api.updatePage).toHaveBeenCalledTimes(1))
    const saved = api.updatePage.mock.calls[0][1] as Page
    expect(saved.blocks.map((x) => x.id)).toEqual(['b', 'a'])
    expect(saved.blocks[0].is_active).toBe(false)
    expect(saved.blocks[1].props.title).toBe('Hello')
  })

  it('deletes a block', async () => {
    const user = userEvent.setup()
    editor([home(), page({ blocks: [newBlock('text', 'a')] })])
    await user.click(screen.getByRole('button', { name: 'Delete block 1' }))
    expect(screen.getByText(/no blocks yet/i)).toBeInTheDocument()
  })

  it('keeps the copied photo when removing the original pending photo', async () => {
    const user = userEvent.setup()
    const photo = new File(['image'], 'photo.webp', { type: 'image/webp' })
    let count = 0
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL() { return `blob:page-photo-${++count}` }
      static revokeObjectURL() {}
    })

    try {
      const original = newBlock('image', 'photo')
      original.props.image = registerPending(photo)
      editor([home(), page({ blocks: [original] })])
      await user.click(screen.getByRole('button', { name: 'Duplicate block 1' }))
      await user.click(screen.getByRole('button', { name: /Edit block 1/ }))
      await user.click(screen.getByRole('button', { name: 'Remove' }))
      await user.click(screen.getByRole('button', { name: 'Save page' }))
      await waitFor(() => expect(api.updatePage).toHaveBeenCalledTimes(1))
      const saved = api.updatePage.mock.calls[0][1] as Page
      expect(saved.blocks[0].props.image).toBeNull()
      expect(getPending(String(saved.blocks[1].props.image))).toBe(photo)
    } finally {
      discardPending(['blob:page-photo-1', 'blob:page-photo-2'])
      vi.unstubAllGlobals()
    }
  })

  it('explains each block when it is opened', async () => {
    const user = userEvent.setup()
    editor([home(), page({ blocks: [newBlock('video', 'v')] })])
    await user.click(screen.getByRole('button', { name: /Edit block 1: YouTube video/ }))
    expect(screen.getByText(/Only YouTube is allowed/)).toBeInTheDocument()
  })

  it('does not save a reserved address', async () => {
    const user = userEvent.setup()
    editor([home(), page()])
    const slug = screen.getByLabelText('Page address')
    await user.clear(slug)
    await user.type(slug, 'products')
    expect(screen.getByText(/used by the site itself/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save page' }))
    expect(api.updatePage).not.toHaveBeenCalled()
  })

  it('making a page the home page is sent in the save', async () => {
    const user = userEvent.setup()
    editor([home(), page()])
    await user.click(screen.getByRole('switch', { name: /make this the home page/i }))
    await user.click(screen.getByRole('button', { name: 'Save page' }))
    await waitFor(() => expect(api.updatePage).toHaveBeenCalled())
    expect(api.updatePage.mock.calls[0][1]).toMatchObject({ is_home: true, is_active: true, slug: '' })
  })

  it('shows a phone preview with the unsaved blocks', async () => {
    const user = userEvent.setup()
    editor([home(), page({ blocks: [newBlock('text', 'a')] })])
    await user.click(screen.getByRole('button', { name: /Edit block 1/ }))
    await user.type(screen.getByLabelText('Text'), 'Preview words')
    await user.click(screen.getByRole('button', { name: 'Preview on phone' }))
    expect(screen.getByText('Preview words')).toBeInTheDocument()
  })

  it('a page that no longer exists says so', () => {
    editor([home()], 'missing')
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })
})

describe('MenuPage', () => {
  const layout = { header: defaultHeader([cat]), footer: defaultFooter() }

  it('saves the header with a new menu item and a sub-item in one call', async () => {
    const user = userEvent.setup()
    renderWithProviders(<MenuPage />, { auth: owner, data: { ...data, layout } })
    expect(screen.getByRole('button', { name: 'Save menu and header' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Add a menu item' }))
    await user.type(screen.getByLabelText('Name of menu item 4'), 'Deals')
    await user.click(screen.getByRole('button', { name: 'Add a sub-item to menu item 4' }))
    await user.click(screen.getByRole('button', { name: 'Save menu and header' }))
    await waitFor(() => expect(api.updateHeader).toHaveBeenCalledTimes(1))
    const header = api.updateHeader.mock.calls[0][0]
    expect(header.menu).toHaveLength(4)
    expect(header.menu[3]).toMatchObject({ label: 'Deals' })
    expect(header.menu[3].children).toHaveLength(1)
  })

  it('moves and deletes menu items', async () => {
    const user = userEvent.setup()
    renderWithProviders(<MenuPage />, { auth: owner, data: { ...data, layout } })
    await user.click(screen.getByRole('button', { name: 'Move menu item 1 down' }))
    await user.click(screen.getByRole('button', { name: 'Delete menu item 3' }))
    await user.click(screen.getByRole('button', { name: 'Save menu and header' }))
    await waitFor(() => expect(api.updateHeader).toHaveBeenCalled())
    const menu = api.updateHeader.mock.calls[0][0].menu
    expect(menu.map((m: { target: { type: string } }) => m.target.type)).toEqual(['products', 'home'])
  })

  it('turns options on and off, and sets an announcement', async () => {
    const user = userEvent.setup()
    renderWithProviders(<MenuPage />, { auth: owner, data: { ...data, layout } })
    await user.click(screen.getByRole('switch', { name: 'Show the search box' }))
    await user.click(screen.getByRole('switch', { name: /bar at the bottom of phone screens/i }))
    await user.click(screen.getByRole('switch', { name: 'Show the announcement' }))
    await user.type(screen.getByLabelText('Announcement text'), 'Free delivery')
    await user.click(screen.getByRole('button', { name: 'Save menu and header' }))
    await waitFor(() => expect(api.updateHeader).toHaveBeenCalled())
    expect(api.updateHeader.mock.calls[0][0]).toMatchObject({ show_search: false, bottom_bar: true, announcement: { is_active: true, text: 'Free delivery' } })
  })

  it('will not save an announcement that is on without text', async () => {
    const user = userEvent.setup()
    renderWithProviders(<MenuPage />, { auth: owner, data: { ...data, layout } })
    await user.click(screen.getByRole('switch', { name: 'Show the announcement' }))
    await user.click(screen.getByRole('button', { name: 'Save menu and header' }))
    expect(api.updateHeader).not.toHaveBeenCalled()
  })

  it('will not save a web address without a name', async () => {
    const user = userEvent.setup()
    renderWithProviders(<MenuPage />, { auth: owner, data: { ...data, layout } })
    await user.click(screen.getByRole('button', { name: 'Add a menu item' }))
    await user.selectOptions(screen.getAllByLabelText('Leads to')[3], 'url')
    await user.click(screen.getByRole('button', { name: 'Save menu and header' }))
    expect(api.updateHeader).not.toHaveBeenCalled()
  })
})

describe('FooterPage', () => {
  const layout = { header: defaultHeader([cat]), footer: defaultFooter() }

  it('adds a column with a link to a page, and saves it', async () => {
    const user = userEvent.setup()
    renderWithProviders(<FooterPage />, { auth: owner, data: { ...data, allPages: [home(), page()], layout } })
    await user.click(screen.getByRole('button', { name: 'Add a column' }))
    await user.type(screen.getByLabelText('Column 1 title'), 'Information')
    await user.click(screen.getByRole('button', { name: 'Add a link to column 1' }))
    await user.type(screen.getByLabelText('Name of link 1 of column 1'), 'About')
    await user.selectOptions(screen.getAllByLabelText('Leads to')[0], 'page')
    await user.click(screen.getByRole('button', { name: 'Save footer' }))
    await waitFor(() => expect(api.updateFooter).toHaveBeenCalledTimes(1))
    const footer = api.updateFooter.mock.calls[0][0]
    expect(footer.columns[0]).toMatchObject({ title: 'Information' })
    expect(footer.columns[0].links[0]).toMatchObject({ label: 'About', target: { type: 'page', id: 'about' } })
  })

  it('will not save a column without a title', async () => {
    const user = userEvent.setup()
    renderWithProviders(<FooterPage />, { auth: owner, data: { ...data, layout } })
    await user.click(screen.getByRole('button', { name: 'Add a column' }))
    await user.click(screen.getByRole('button', { name: 'Save footer' }))
    expect(api.updateFooter).not.toHaveBeenCalled()
  })

  it('shows what the bottom line will read, and turns options off', async () => {
    const user = userEvent.setup()
    renderWithProviders(<FooterPage />, { auth: owner, data: { ...data, layout } })
    expect(screen.getByText(/Now it reads: © \d{4} My Store/)).toBeInTheDocument()
    await user.click(screen.getByRole('switch', { name: 'Show contact and social links' }))
    await user.click(screen.getByRole('button', { name: 'Save footer' }))
    await waitFor(() => expect(api.updateFooter).toHaveBeenCalled())
    expect(api.updateFooter.mock.calls[0][0]).toMatchObject({ show_contacts: false, show_payments: true })
  })
})
