import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearToken,
  inferRepoFromLocation,
  isTokenRemembered,
  readSavedRepo,
  readToken,
  resolveRepoName,
  saveRepo,
  saveToken,
} from './token-store'

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
})
afterEach(() => vi.unstubAllEnvs())

describe('where the token is kept', () => {
  it('by default only for this browser tab (forgotten when it closes)', () => {
    saveToken('github_pat_abc', false)
    expect(readToken()).toBe('github_pat_abc')
    expect(sessionStorage.getItem('store-admin-token')).toBe('github_pat_abc')
    expect(localStorage.getItem('store-admin-token')).toBeNull()
    expect(isTokenRemembered()).toBe(false)
  })

  it('on this device only when "remember me" is chosen', () => {
    saveToken('github_pat_abc', true)
    expect(localStorage.getItem('store-admin-token')).toBe('github_pat_abc')
    expect(sessionStorage.getItem('store-admin-token')).toBeNull()
    expect(isTokenRemembered()).toBe(true)
    sessionStorage.clear() // a new browser session still finds it
    expect(readToken()).toBe('github_pat_abc')
  })

  it('a new choice replaces the old one everywhere', () => {
    saveToken('old', true)
    saveToken('new', false)
    expect(localStorage.getItem('store-admin-token')).toBeNull()
    expect(readToken()).toBe('new')
  })

  it('signing out removes it from both places', () => {
    saveToken('a', true)
    sessionStorage.setItem('store-admin-token', 'b')
    clearToken()
    expect(readToken()).toBeNull()
  })

  it('still works when the browser blocks storage', () => {
    const blocked = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(readToken()).toBeNull()
    blocked.mockRestore()
  })
})

describe('which repository this site belongs to', () => {
  it('is worked out from a GitHub Pages address', () => {
    expect(inferRepoFromLocation('owner.github.io', '/my-store/')).toBe('owner/my-store')
    expect(inferRepoFromLocation('Owner.GitHub.io', '/my-store/')).toBe('Owner/my-store')
    expect(inferRepoFromLocation('owner.github.io', '/')).toBe('owner/owner.github.io')
    expect(inferRepoFromLocation('localhost', '/')).toBeNull()
    expect(inferRepoFromLocation('shop.example.com', '/my-store/')).toBeNull()
    expect(inferRepoFromLocation('evilgithub.io', '/x/')).toBeNull()
  })

  it('prefers the value set when the site was built, then the address, then what was typed once', () => {
    saveRepo('typed/repo')
    expect(readSavedRepo()).toBe('typed/repo')
    expect(resolveRepoName()).toBe('typed/repo') // localhost: cannot be inferred
    vi.stubEnv('VITE_GITHUB_REPO', 'built/in')
    expect(resolveRepoName()).toBe('built/in')
  })

  it('is null when nothing is known, so the login page asks for it', () => {
    expect(resolveRepoName()).toBeNull()
  })
})
