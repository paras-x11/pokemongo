import { describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { adminPath } from '@/lib/admin-path'
import { ADMIN_NAV, AdminSidebar } from '@/pages/admin/AdminLayout'
import { makeAuth, ownerFixture, renderWithProviders } from '@/test/utils'
import { RequireOwner } from './RequireOwner'

function Guarded() {
  return (
    <Routes>
      <Route path={adminPath('login')} element={<p>Login page</p>} />
      <Route element={<RequireOwner />}>
        <Route path={adminPath()} element={<p>Dashboard</p>} />
        <Route path={adminPath('settings')} element={<p>Settings page</p>} />
      </Route>
    </Routes>
  )
}

describe('RequireOwner', () => {
  it('sends a signed-out visitor to the login page', () => {
    renderWithProviders(<Guarded />, { route: adminPath(), auth: makeAuth({ session: null }) })
    expect(screen.getByText('Login page')).toBeInTheDocument()
    expect(screen.queryByText('Dashboard')).not.toBeInTheDocument()
  })

  it('also protects deep pages', () => {
    renderWithProviders(<Guarded />, { route: adminPath('settings'), auth: makeAuth({ session: null }) })
    expect(screen.getByText('Login page')).toBeInTheDocument()
    expect(screen.queryByText('Settings page')).not.toBeInTheDocument()
  })

  it('shows a spinner while a saved token is being checked', () => {
    renderWithProviders(<Guarded />, { route: adminPath(), auth: makeAuth({ session: null, loading: true }) })
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
    expect(screen.queryByText('Login page')).not.toBeInTheDocument()
  })

  it('lets the owner in', () => {
    renderWithProviders(<Guarded />, { route: adminPath(), auth: makeAuth() })
    expect(screen.getByText('Dashboard')).toBeInTheDocument()
  })

  it('refuses a session that is not the owner (defence in depth)', () => {
    renderWithProviders(<Guarded />, { route: adminPath(), auth: makeAuth({ session: ownerFixture, role: null }) })
    expect(screen.getByRole('heading', { name: 'Access denied' })).toBeInTheDocument()
    expect(screen.getByText(/Only the owner of this site/)).toBeInTheDocument()
    expect(screen.queryByText('Dashboard')).not.toBeInTheDocument()
  })
})

describe('admin sidebar', () => {
  it('shows every page, and no team page (there is only one owner)', () => {
    renderWithProviders(<AdminSidebar />, { auth: makeAuth() })
    const nav = screen.getByRole('navigation', { name: 'Admin' })
    for (const name of ['Dashboard', 'Products', 'Categories', 'Pages', 'Menu and header', 'Footer', 'Product page', 'Contact links', 'Payment methods', 'Texts', 'Site settings', 'Backup and restore']) {
      expect(within(nav).getByRole('link', { name })).toBeInTheDocument()
    }
    expect(within(nav).queryByRole('link', { name: /team/i })).not.toBeInTheDocument()
    expect(ADMIN_NAV).toHaveLength(12)
  })

  it('shows who is signed in and the owner badge, with a link to the deploys', () => {
    renderWithProviders(<AdminSidebar />, { auth: makeAuth() })
    expect(screen.getByText('Owner')).toBeInTheDocument()
    expect(screen.getByText('Signed in as owner')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /deploys/i })).toHaveAttribute('href', 'https://github.com/owner/my-store/actions')
  })

  it('signs out', async () => {
    const signOut = vi.fn()
    renderWithProviders(<AdminSidebar />, { auth: makeAuth({ signOut }) })
    await userEvent.setup().click(screen.getByRole('button', { name: /sign out/i }))
    expect(signOut).toHaveBeenCalledTimes(1)
  })
})
