import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MultiImageUpload } from '@/components/ImageUpload'
import { makeCategory, makeProduct, renderWithProviders, settingsFixture } from '@/test/utils'
import { CategoryForm } from './CategoryForm'
import { ContactForm } from './ContactForm'
import { ProductForm } from './ProductForm'
import { SettingsForm } from './SettingsPage'

describe('CategoryForm', () => {
  it('fills the slug from the name and submits database-ready values', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    renderWithProviders(<CategoryForm onSubmit={onSubmit} onCancel={() => {}} />)

    await user.type(screen.getByLabelText('Name'), 'Home Decor')
    expect(screen.getByLabelText('URL slug')).toHaveValue('home-decor')
    await user.type(screen.getByLabelText('Description'), 'Nice things')
    await user.clear(screen.getByLabelText('Sort order'))
    await user.type(screen.getByLabelText('Sort order'), '3')
    await user.click(screen.getByRole('switch', { name: 'Visible on the site' }))
    await user.click(screen.getByRole('button', { name: 'Save category' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit.mock.calls[0][0]).toEqual({
      name: 'Home Decor',
      slug: 'home-decor',
      description: 'Nice things',
      image_url: null,
      sort_order: 3,
      is_active: false,
    })
  })

  it('keeps a manually edited slug and validates it', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    renderWithProviders(<CategoryForm onSubmit={onSubmit} onCancel={() => {}} />)
    await user.type(screen.getByLabelText('URL slug'), 'Bad Slug')
    await user.type(screen.getByLabelText('Name'), 'Gadgets')
    expect(screen.getByLabelText('URL slug')).toHaveValue('Bad Slug')
    await user.click(screen.getByRole('button', { name: 'Save category' }))
    expect(await screen.findByText('Use lowercase letters, numbers and dashes only.')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('does not overwrite the slug when editing an existing category', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <CategoryForm initial={makeCategory({ name: 'Old', slug: 'old' })} onSubmit={vi.fn()} onCancel={() => {}} />,
    )
    await user.type(screen.getByLabelText('Name'), ' Name')
    expect(screen.getByLabelText('URL slug')).toHaveValue('old')
  })
})

describe('ProductForm', () => {
  const categories = [makeCategory({ id: 'cat-1', name: 'Accessories' })]

  function renderForm(onSubmit = vi.fn(), initial?: ReturnType<typeof makeProduct>) {
    renderWithProviders(
      <ProductForm initial={initial} categories={categories} currency="INR" onSubmit={onSubmit} onCancel={() => {}} />,
    )
    return onSubmit
  }

  it('static products require a price above 0', async () => {
    const user = userEvent.setup()
    const onSubmit = renderForm()
    await user.type(screen.getByLabelText('Name'), 'Watch')
    await user.click(screen.getByRole('button', { name: 'Save product' }))
    expect(await screen.findByText('Enter a price above 0.')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Price (INR)'), '0')
    await user.click(screen.getByRole('button', { name: 'Save product' }))
    expect(await screen.findByText('Enter a price above 0.')).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Price (INR)'))
    await user.type(screen.getByLabelText('Price (INR)'), '2499.50')
    await user.click(screen.getByRole('button', { name: 'Save product' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      name: 'Watch',
      slug: 'watch',
      category_id: 'cat-1',
      price_type: 'static',
      price: 2499.5,
      is_active: true,
      is_featured: false,
    })
  })

  it('inquiry hides the price field and saves no price', async () => {
    const user = userEvent.setup()
    const onSubmit = renderForm()
    await user.type(screen.getByLabelText('Name'), 'Bracelet')
    await user.type(screen.getByLabelText('Price (INR)'), '500')

    await user.click(screen.getByRole('radio', { name: /inquiry/i }))
    expect(screen.queryByLabelText('Price (INR)')).not.toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /inquiry/i })).toHaveAttribute('aria-checked', 'true')

    await user.click(screen.getByRole('button', { name: 'Save product' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ price_type: 'inquiry', price: null })

    // Switching back to a fixed price starts with an empty price.
    await user.click(screen.getByRole('radio', { name: /fixed price/i }))
    expect(screen.getByLabelText('Price (INR)')).toHaveValue('')
  })

  it('saves and removes additional category memberships', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    renderWithProviders(<ProductForm initial={makeProduct({ price: 100, additional_category_ids: ['cat-2'] })}
      categories={[...categories, makeCategory({ id: 'cat-2', name: 'Special Background' }), makeCategory({ id: 'cat-3', name: 'Legendary' })]}
      currency="INR" onSubmit={onSubmit} onCancel={() => {}} />)
    expect(screen.getByRole('checkbox', { name: 'Special Background' })).toBeChecked()
    await user.click(screen.getByRole('checkbox', { name: 'Special Background' }))
    await user.click(screen.getByRole('checkbox', { name: 'Legendary' }))
    await user.click(screen.getByRole('button', { name: 'Save product' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ category_id: 'cat-1', additional_category_ids: ['cat-3'] })))
  })

  it('creates a raid bundle with the raid category, count and optional price', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    renderWithProviders(<ProductForm newRaid categories={[...categories, makeCategory({ id: 'raid', slug: 'raid-invites', name: 'Raid Invites' })]}
      currency="INR" onSubmit={onSubmit} onCancel={() => {}} />)
    await user.type(screen.getByLabelText('Name'), 'Raid bundle')
    await user.type(screen.getByLabelText('Raid boss'), 'Rayquaza')
    await user.selectOptions(screen.getByLabelText('Raid type'), 'mega')
    await user.click(screen.getByRole('button', { name: '10' }))
    await user.click(screen.getByRole('button', { name: 'Save product' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      category_id: 'raid', price: null, raid: expect.objectContaining({ quantity: 10, boss: 'Rayquaza', type: 'mega' }),
    })))
  })

  it('clears raid details when switching an existing product back to a normal listing', async () => {
    const user = userEvent.setup()
    const onSubmit = renderForm(vi.fn(), makeProduct({ name: 'Raid', raid: { boss: '', type: 'any', quantity: 5, availability: 'available', starts_on: null, ends_on: null } }))
    await user.click(screen.getByRole('switch', { name: 'Raid invite listing' }))
    expect(screen.queryByLabelText('Raid boss')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save product' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ raid: null })))
  })

  it('saves availability, badge presets, a custom badge, New Arrival and inquiry text', async () => {
    const user = userEvent.setup()
    const onSubmit = renderForm(vi.fn(), makeProduct({ name: 'Rayquaza', price: 100 }))
    await user.selectOptions(screen.getByLabelText('Availability'), 'reserved')
    await user.type(screen.getByLabelText('Product badges'), 'Location card')
    await user.click(screen.getByRole('button', { name: 'Shiny' }))
    await user.click(screen.getByRole('switch', { name: 'New Arrival' }))
    await user.type(screen.getByLabelText('Custom inquiry message'), 'Please tell me your preferred time.')
    await user.click(screen.getByRole('button', { name: 'Save product' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      availability: 'reserved', badges: ['Location card', 'Shiny'], is_new: true, inquiry_message: 'Please tell me your preferred time.',
    })))
  })

  it('previews unsaved product details without saving the listing', async () => {
    const user = userEvent.setup()
    const onSubmit = renderForm(vi.fn(), makeProduct({ name: 'Preview Pokemon', price: 100 }))
    await user.clear(screen.getByLabelText('Name'))
    await user.type(screen.getByLabelText('Name'), 'Updated preview')
    await user.click(screen.getByRole('button', { name: 'Shiny' }))
    await user.click(screen.getByRole('button', { name: 'Preview product' }))
    const dialog = await screen.findByRole('dialog', { name: 'Unsaved product preview' })
    expect(within(dialog).getByText('Updated preview')).toBeInTheDocument()
    expect(within(dialog).getByText('Shiny')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(screen.getByLabelText('Name')).toHaveValue('Updated preview')
  })

  it('loads an existing product', () => {
    renderForm(vi.fn(), makeProduct({ name: 'Pot', slug: 'pot', price: 799 }))
    expect(screen.getByLabelText('Name')).toHaveValue('Pot')
    expect(screen.getByLabelText('Price (INR)')).toHaveValue('799')
  })
})

describe('MultiImageUpload', () => {
  const urls = ['https://x/1.webp', 'https://x/2.webp', 'https://x/3.webp']

  it('reorders images and marks the first one as cover', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    renderWithProviders(<MultiImageUpload value={urls} onChange={onChange} />)
    expect(screen.getAllByText('Cover')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Move image 1 left' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Move image 1 right' }))
    expect(onChange).toHaveBeenLastCalledWith(['https://x/2.webp', 'https://x/1.webp', 'https://x/3.webp'])

    await user.click(screen.getByRole('button', { name: 'Move image 3 left' }))
    expect(onChange).toHaveBeenLastCalledWith(['https://x/1.webp', 'https://x/3.webp', 'https://x/2.webp'])
  })

  it('removes an image', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    renderWithProviders(<MultiImageUpload value={urls} onChange={onChange} />)
    await user.click(screen.getByRole('button', { name: 'Remove image 2' }))
    expect(onChange).toHaveBeenLastCalledWith(['https://x/1.webp', 'https://x/3.webp'])
  })
})

describe('ContactForm', () => {
  it('validates the value for each platform and updates the default label', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    renderWithProviders(<ContactForm onSubmit={onSubmit} onCancel={() => {}} nextSort={2} />)

    expect(screen.getByLabelText('Button label')).toHaveValue('Message on Instagram')
    await user.selectOptions(screen.getByLabelText('Platform'), 'whatsapp')
    expect(screen.getByLabelText('Button label')).toHaveValue('Chat on WhatsApp')

    await user.type(screen.getByLabelText('Username / number'), '12')
    await user.click(screen.getByRole('button', { name: 'Save link' }))
    expect(await screen.findByText(/8 to 15 digits/)).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText('Username / number'))
    await user.type(screen.getByLabelText('Username / number'), '+91 98765 43210')
    await user.click(screen.getByRole('button', { name: 'Save link' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit.mock.calls[0][0]).toEqual({
      platform: 'whatsapp',
      label: 'Chat on WhatsApp',
      value: '919876543210',
      sort_order: 2,
      is_active: true,
      is_primary: false,
    })
  })

  it('strips @ from Instagram usernames and shows the link it will open', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    renderWithProviders(<ContactForm onSubmit={onSubmit} onCancel={() => {}} />)
    await user.type(screen.getByLabelText('Username / number'), '@my.store')
    expect(screen.getByText('https://ig.me/m/my.store')).toBeInTheDocument()
    await user.click(screen.getByRole('switch', { name: /primary/i }))
    await user.click(screen.getByRole('button', { name: 'Save link' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ value: 'my.store', is_primary: true })
  })

  it('custom links must use https', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    renderWithProviders(<ContactForm onSubmit={onSubmit} onCancel={() => {}} />)
    await user.selectOptions(screen.getByLabelText('Platform'), 'custom')
    await user.type(screen.getByLabelText('Link'), 'javascript:alert(1)')
    await user.click(screen.getByRole('button', { name: 'Save link' }))
    expect(await screen.findByText('Enter a full link starting with https://')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })
})

describe('SettingsForm', () => {
  it('saves changed settings and stays disabled until something changes', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    renderWithProviders(<SettingsForm initial={settingsFixture} onSubmit={onSubmit} />)

    const save = screen.getByRole('button', { name: 'Save settings' })
    expect(save).toBeDisabled()

    await user.clear(screen.getByLabelText('Site name'))
    await user.type(screen.getByLabelText('Site name'), '  My Shop ')
    await user.selectOptions(screen.getByLabelText('Currency'), 'USD')
    await user.click(save)

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      site_name: 'My Shop',
      currency_code: 'USD',
      banner_title: settingsFixture.banner_title,
    })
  })

  it('requires a site name', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    renderWithProviders(<SettingsForm initial={settingsFixture} onSubmit={onSubmit} />)
    await user.clear(screen.getByLabelText('Site name'))
    await user.click(screen.getByRole('button', { name: 'Save settings' }))
    expect(await screen.findByText('Enter the site name.')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })
})
