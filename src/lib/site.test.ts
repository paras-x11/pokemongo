import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_SITE_NAME, displaySiteName, loadCachedSettings, saveCachedSettings } from './site'
import { settingsFixture } from '@/test/utils'

describe('site name helpers', () => {
  beforeEach(() => localStorage.clear())

  it('shows the saved name, and a neutral default only for an empty one', () => {
    expect(displaySiteName({ site_name: 'Sunny Shop' })).toBe('Sunny Shop')
    expect(displaySiteName({ site_name: '   ' })).toBe(DEFAULT_SITE_NAME)
    expect(displaySiteName(null)).toBe(DEFAULT_SITE_NAME)
    expect(DEFAULT_SITE_NAME).toBe('My Store')
  })

  it('remembers the last settings for the next visit', () => {
    expect(loadCachedSettings()).toBeUndefined()
    saveCachedSettings({ ...settingsFixture, site_name: 'Remembered' })
    expect(loadCachedSettings()?.site_name).toBe('Remembered')
  })

  it('ignores a damaged cache', () => {
    localStorage.setItem('site-settings-cache-v1', '{not json')
    expect(loadCachedSettings()).toBeUndefined()
    localStorage.setItem('site-settings-cache-v1', JSON.stringify({ foo: 1 }))
    expect(loadCachedSettings()).toBeUndefined()
  })
})
