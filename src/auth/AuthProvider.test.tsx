import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { getGitHubSession, setGitHubSession } from '@/lib/github'
// @ts-expect-error plain .mjs fixture without type declarations
import { createFakeGitHub, GOOD_TOKEN } from '../../scripts/test-fixtures/fake-github.mjs'
import { AuthProvider, useAuth } from './AuthProvider'
import { readToken, saveToken } from './token-store'

const REPO = 'owner/my-store'

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient()
  return (
    <QueryClientProvider client={qc}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  )
}

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  localStorage.setItem('store-admin-repo', REPO)
  vi.stubGlobal('fetch', createFakeGitHub().fetch)
})
afterEach(() => {
  vi.unstubAllGlobals()
  setGitHubSession(null)
})

describe('AuthProvider', () => {
  it('starts signed out when there is no saved token', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.session).toBeNull()
    expect(result.current.role).toBeNull()
  })

  it('signs the owner in again from a saved token', async () => {
    saveToken(GOOD_TOKEN, false)
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.session?.login).toBe('owner'))
    expect(result.current.role).toBe('owner')
    expect(result.current.repo).toEqual({ owner: 'owner', name: 'my-store', branch: 'main' })
    expect(getGitHubSession()?.token).toBe(GOOD_TOKEN)
  })

  it('throws away a saved token that GitHub no longer accepts', async () => {
    saveToken('fake_revoked_token', true)
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.session).toBeNull()
    expect(readToken()).toBeNull()
  })

  it('throws away a saved token that belongs to someone who is not the owner', async () => {
    saveToken('fake_friend_collaborator_token', true)
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.session).toBeNull()
    expect(readToken()).toBeNull()
  })

  it('signIn: the owner gets in, and the token is kept for this tab only', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))
    await act(() => result.current.signIn(GOOD_TOKEN, { remember: false }))
    expect(result.current.session?.login).toBe('owner')
    expect(sessionStorage.getItem('store-admin-token')).toBe(GOOD_TOKEN)
    expect(localStorage.getItem('store-admin-token')).toBeNull()
  })

  it('signIn with "remember me" keeps the token on the device', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))
    await act(() => result.current.signIn(GOOD_TOKEN, { remember: true }))
    expect(localStorage.getItem('store-admin-token')).toBe(GOOD_TOKEN)
  })

  it('signIn: nobody but the owner gets in, and nothing is stored', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))
    for (const token of ['fake_friend_collaborator_token', 'fake_stranger_token', 'fake_owner_read_only_token', 'fake_made_up_token']) {
      await expect(act(() => result.current.signIn(token, { remember: true }))).rejects.toThrow()
      expect(result.current.session).toBeNull()
      expect(readToken()).toBeNull()
      expect(getGitHubSession()).toBeNull()
    }
  })

  it('signIn asks for the repository when it cannot be worked out', async () => {
    localStorage.clear()
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))
    await expect(act(() => result.current.signIn(GOOD_TOKEN, { remember: false }))).rejects.toThrow(/repository name/)
    await act(() => result.current.signIn(GOOD_TOKEN, { remember: false, repo: REPO }))
    expect(result.current.session?.login).toBe('owner')
    expect(localStorage.getItem('store-admin-repo')).toBe(REPO) // remembered for next time
  })

  it('signOut forgets the token everywhere', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))
    await act(() => result.current.signIn(GOOD_TOKEN, { remember: true }))
    act(() => result.current.signOut())
    expect(result.current.session).toBeNull()
    expect(result.current.role).toBeNull()
    expect(readToken()).toBeNull()
    expect(getGitHubSession()).toBeNull()
  })
})
