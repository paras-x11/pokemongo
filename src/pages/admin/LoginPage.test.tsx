import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { adminPath } from '@/lib/admin-path'
import { GitHubError, NotOwnerError } from '@/lib/github'
import { makeAuth, renderWithProviders } from '@/test/utils'
import { LoginPage } from './LoginPage'

const TOKEN = 'github_pat_' + 'a'.repeat(40)

function renderLogin(signIn = vi.fn().mockResolvedValue(undefined), session: ReturnType<typeof makeAuth>['session'] = null) {
  renderWithProviders(
    <Routes>
      <Route path={adminPath('login')} element={<LoginPage />} />
      <Route path={adminPath()} element={<p>Dashboard</p>} />
    </Routes>,
    { route: adminPath('login'), auth: makeAuth({ session, signIn }) },
  )
  return signIn
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.stubEnv('DEV', false)
})
afterEach(() => vi.unstubAllEnvs())

describe('LoginPage', () => {
  it('explains how to get the token and links to a pre-filled GitHub page', () => {
    localStorage.setItem('store-admin-repo', 'owner/my-store')
    renderLogin()
    expect(screen.getByRole('heading', { name: 'Admin sign in' })).toBeInTheDocument()
    expect(screen.getByText(/Only the owner of this site can sign in/)).toBeInTheDocument()
    const link = screen.getByRole('link', { name: /open github's token page/i })
    const url = new URL(link.getAttribute('href')!)
    expect(url.origin + url.pathname).toBe('https://github.com/settings/personal-access-tokens/new')
    expect(url.searchParams.get('contents')).toBe('write')
    expect(url.searchParams.get('target_name')).toBe('owner')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('hides the token while typing', () => {
    renderLogin()
    expect(screen.getByLabelText('GitHub token')).toHaveAttribute('type', 'password')
  })

  it('does not ask for the repository when the site already knows it', () => {
    localStorage.setItem('store-admin-repo', 'owner/my-store')
    renderLogin()
    expect(screen.queryByLabelText('Repository')).not.toBeInTheDocument()
  })

  it('asks for the repository when it cannot be worked out, and checks its format', async () => {
    const user = userEvent.setup()
    const signIn = renderLogin()
    await user.type(screen.getByLabelText('Repository'), 'not a repo')
    await user.type(screen.getByLabelText('GitHub token'), TOKEN)
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByRole('alert')).toHaveTextContent('owner/name')
    expect(signIn).not.toHaveBeenCalled()
  })

  it('rejects a token that is obviously incomplete, without contacting GitHub', async () => {
    localStorage.setItem('store-admin-repo', 'owner/my-store')
    const user = userEvent.setup()
    const signIn = renderLogin()
    await user.type(screen.getByLabelText('GitHub token'), 'github_pat_abc')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/Paste the whole token/)
    expect(signIn).not.toHaveBeenCalled()
  })

  it('signs in and opens the dashboard', async () => {
    localStorage.setItem('store-admin-repo', 'owner/my-store')
    const user = userEvent.setup()
    const signIn = renderLogin()
    await user.type(screen.getByLabelText('GitHub token'), TOKEN)
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(signIn).toHaveBeenCalledWith(TOKEN, { remember: false, repo: undefined })
    expect(await screen.findByText('Dashboard')).toBeInTheDocument()
  })

  it('passes the typed repository and the "remember me" choice', async () => {
    const user = userEvent.setup()
    const signIn = renderLogin()
    await user.type(screen.getByLabelText('Repository'), 'owner/my-store')
    await user.type(screen.getByLabelText('GitHub token'), TOKEN)
    await user.click(screen.getByRole('checkbox', { name: /remember me on this device/i }))
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(signIn).toHaveBeenCalledWith(TOKEN, { remember: true, repo: 'owner/my-store' })
  })

  it('tells someone who is not the owner that only the owner can sign in', async () => {
    localStorage.setItem('store-admin-repo', 'owner/my-store')
    const user = userEvent.setup()
    renderLogin(vi.fn().mockRejectedValue(new NotOwnerError('Only the owner of this site can use the admin panel. You are signed in as friend, but the repository belongs to owner.')))
    await user.type(screen.getByLabelText('GitHub token'), TOKEN)
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Only the owner of this site/)
    expect(screen.queryByText('Dashboard')).not.toBeInTheDocument()
  })

  it.each([
    ['bad-token', 401, /does not accept this token/],
    ['not-found', 404, /cannot find owner\/my-store/],
    ['forbidden', 403, /can only read the repository/],
    ['rate-limit', 403, /limiting requests/],
  ] as const)('explains a %s problem', async (code, status, message) => {
    localStorage.setItem('store-admin-repo', 'owner/my-store')
    const user = userEvent.setup()
    renderLogin(vi.fn().mockRejectedValue(new GitHubError(code, status, 'x')))
    await user.type(screen.getByLabelText('GitHub token'), TOKEN)
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
  })

  it('keeps the page usable after an error', async () => {
    localStorage.setItem('store-admin-repo', 'owner/my-store')
    const user = userEvent.setup()
    renderLogin(vi.fn().mockRejectedValue(new GitHubError('network', 0, 'Could not reach GitHub.')))
    await user.type(screen.getByLabelText('GitHub token'), TOKEN)
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    await screen.findByRole('alert')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled())
  })

  it('sends someone who is already signed in to the dashboard', () => {
    renderLogin(undefined, { login: 'owner', name: null, avatarUrl: '' })
    expect(screen.getByText('Dashboard')).toBeInTheDocument()
  })

  describe('local password (dev server only)', () => {
    beforeEach(() => vi.stubEnv('DEV', true))
    function renderWithLocal(signInLocal: (password: string) => Promise<void>, signIn = vi.fn()) {
      renderWithProviders(
        <Routes>
          <Route path={adminPath('login')} element={<LoginPage />} />
          <Route path={adminPath()} element={<p>Dashboard</p>} />
        </Routes>,
        { route: adminPath('login'), auth: makeAuth({ session: null, signIn, signInLocal }) },
      )
    }

    it('uses the local password field by default and accepts token-like passwords unchanged', async () => {
      const user = userEvent.setup()
      const signInLocal = vi.fn<(password: string) => Promise<void>>().mockResolvedValue(undefined)
      const signIn = vi.fn()
      renderWithLocal(signInLocal, signIn)
      await user.type(screen.getByLabelText('Local password'), 'github_pat_local_password')
      await user.click(screen.getByRole('button', { name: 'Sign in' }))
      await screen.findByText('Dashboard')
      expect(signInLocal).toHaveBeenCalledWith('github_pat_local_password')
      expect(signIn).not.toHaveBeenCalled()
    })

    it('a GitHub token never goes to the local login', async () => {
      localStorage.setItem('store-admin-repo', 'owner/my-store')
      const user = userEvent.setup()
      const signInLocal = vi.fn<(password: string) => Promise<void>>()
      renderWithLocal(signInLocal, vi.fn().mockResolvedValue(undefined))
      await user.click(screen.getByRole('button', { name: 'Use GitHub token' }))
      await user.type(screen.getByLabelText('GitHub token'), TOKEN)
      await user.click(screen.getByRole('button', { name: 'Sign in' }))
      expect(signInLocal).not.toHaveBeenCalled()
    })

    it('shows the reason when the local password is wrong', async () => {
      const user = userEvent.setup()
      renderWithLocal(vi.fn().mockRejectedValue(new Error('Wrong password.')))
      await user.type(screen.getByLabelText('Local password'), 'not the password')
      await user.click(screen.getByRole('button', { name: 'Sign in' }))
      expect(await screen.findByText('Wrong password.')).toBeInTheDocument()
    })
  })
})
