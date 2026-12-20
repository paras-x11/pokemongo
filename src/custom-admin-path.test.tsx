import { describe, expect, it, vi } from 'vitest'

// Must run before the app code is imported, so the custom address is picked up.
vi.hoisted(() => {
  vi.stubEnv('VITE_ADMIN_PATH', 'prs-test-9')
})

import { screen, within } from '@testing-library/react'
import { AppRoutes } from '@/App'
import { ADMIN_SEGMENT, adminPath } from '@/lib/admin-path'
import { AdminSidebar } from '@/pages/admin/AdminLayout'
import { makeAuth, renderWithProviders } from '@/test/utils'

describe('custom admin address (VITE_ADMIN_PATH=prs-test-9)', () => {
  it('is picked up from the environment', () => {
    expect(ADMIN_SEGMENT).toBe('prs-test-9')
    expect(adminPath('products')).toBe('/prs-test-9/products')
  })

  it('the default /admin address now shows "Page not found"', () => {
    renderWithProviders(<AppRoutes />, { route: '/admin' })
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Admin sign in' })).not.toBeInTheDocument()
  })

  it('/admin/login and other old admin pages are also not found', () => {
    renderWithProviders(<AppRoutes />, { route: '/admin/login' })
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it('the custom address sends a signed-out visitor to the sign-in page there', async () => {
    renderWithProviders(<AppRoutes />, { route: '/prs-test-9' })
    expect(await screen.findByRole('heading', { name: 'Admin sign in' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Page not found' })).not.toBeInTheDocument()
  })

  it('admin pages ask search engines not to list them, and clean up afterwards', async () => {
    const { unmount } = renderWithProviders(<AppRoutes />, { route: '/prs-test-9/login' })
    await screen.findByRole('heading', { name: 'Admin sign in' })
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex,nofollow')
    unmount()
    expect(document.querySelector('meta[name="robots"]')).toBeNull()
  })

  it('every sidebar link uses the custom address', () => {
    renderWithProviders(<AdminSidebar />, { auth: makeAuth() })
    const nav = screen.getByRole('navigation', { name: 'Admin' })
    const hrefs = within(nav)
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual([
      '/prs-test-9',
      '/prs-test-9/products',
      '/prs-test-9/categories',
      '/prs-test-9/pages',
      '/prs-test-9/menu',
      '/prs-test-9/footer',
      '/prs-test-9/shop',
      '/prs-test-9/contacts',
      '/prs-test-9/payments',
      '/prs-test-9/texts',
      '/prs-test-9/settings',
      '/prs-test-9/backup',
    ])
  })

  it('the public site never links to the admin address', () => {
    renderWithProviders(<AppRoutes />, { route: '/' })
    const links = screen.getAllByRole('link').map((a) => a.getAttribute('href') ?? '')
    expect(links.some((h) => h.includes('prs-test-9') || h.includes('/admin'))).toBe(false)
  })
})
