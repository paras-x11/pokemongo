import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_ADMIN_SEGMENT, resolveAdminSegment } from './admin-path'

describe('resolveAdminSegment', () => {
  it('accepts a valid address and cleans it up', () => {
    expect(resolveAdminSegment('my-admin-1234')).toBe('my-admin-1234')
    expect(resolveAdminSegment('Admin-2')).toBe('admin-2') // lowercased
    expect(resolveAdminSegment('/my-admin-1234/')).toBe('my-admin-1234') // slashes stripped
    expect(resolveAdminSegment('  x9  ')).toBe('x9')
  })

  it('falls back to "admin" when empty or missing', () => {
    expect(DEFAULT_ADMIN_SEGMENT).toBe('admin')
    expect(resolveAdminSegment('')).toBe('admin')
    expect(resolveAdminSegment('   ')).toBe('admin')
    expect(resolveAdminSegment(undefined)).toBe('admin')
    expect(resolveAdminSegment(null)).toBe('admin')
  })

  it('rejects invalid values and warns', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    for (const bad of ['bad name', 'a/b', '--x', 'x--y', '-x', 'x-', 'Ünï', 'a_b', 'a'.repeat(41)]) {
      expect(resolveAdminSegment(bad)).toBe('admin')
    }
    expect(warn).toHaveBeenCalledTimes(9)
    // An empty value is "not set", not "invalid", so it does not warn.
    warn.mockClear()
    resolveAdminSegment('')
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('accepts exactly 40 characters', () => {
    expect(resolveAdminSegment('a'.repeat(40))).toBe('a'.repeat(40))
  })

  it('keeps public routes and asset directories available', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(resolveAdminSegment('/Products/')).toBe('admin')
    expect(resolveAdminSegment('assets')).toBe('admin')
    warn.mockRestore()
  })
})

describe('adminPath (reads VITE_ADMIN_PATH when the app loads)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('uses /admin by default', async () => {
    vi.stubEnv('VITE_ADMIN_PATH', '')
    vi.resetModules()
    const m = await import('./admin-path')
    expect(m.ADMIN_SEGMENT).toBe('admin')
    expect(m.adminPath()).toBe('/admin')
    expect(m.adminPath('products')).toBe('/admin/products')
  })

  it('uses the configured address everywhere', async () => {
    vi.stubEnv('VITE_ADMIN_PATH', 'prs-test-9')
    vi.resetModules()
    const m = await import('./admin-path')
    expect(m.ADMIN_SEGMENT).toBe('prs-test-9')
    expect(m.adminPath()).toBe('/prs-test-9')
    expect(m.adminPath('products')).toBe('/prs-test-9/products')
    expect(m.adminPath('/products/new')).toBe('/prs-test-9/products/new')
  })
})
