// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { publicMediaUrl, fetchPublicStore, mapStoreImages } from './store'
import type { StoreData } from './types'
// @ts-expect-error plain .mjs fixture without type declarations
import { createFakeGitHub } from '../../scripts/test-fixtures/fake-github.mjs'
// @ts-expect-error plain .mjs fixture without type declarations
import { readSampleStore } from '../../scripts/test-fixtures/sample-store.mjs'

afterEach(() => vi.unstubAllGlobals())

describe('loading the store for visitors', () => {
  it('reads public/content/store.json from the deployed site, without any token', async () => {
    const fake = createFakeGitHub()
    vi.stubGlobal('fetch', fake.fetch)
    const store = await fetchPublicStore()
    expect(store.settings.site_name).toBe('My Store')
    expect(fake.calls).toHaveLength(1)
    expect(fake.calls[0].url).toContain('/content/store.json')
    expect(fake.calls[0].headers.Authorization).toBeUndefined()
  })

  it('shares one request between parts of a page that ask at the same moment', async () => {
    const fake = createFakeGitHub()
    vi.stubGlobal('fetch', fake.fetch)
    await Promise.all([fetchPublicStore(), fetchPublicStore(), fetchPublicStore()])
    expect(fake.calls).toHaveLength(1)
  })

  it('asks the browser to check for a newer copy', async () => {
    const seen: RequestInit[] = []
    vi.stubGlobal('fetch', async (_input: string, init: RequestInit) => {
      seen.push(init)
      return new Response(readSampleStore(), { status: 200 })
    })
    await fetchPublicStore()
    expect(seen[0].cache).toBe('no-cache')
  })

  it('explains when the file cannot be loaded or is damaged', async () => {
    vi.stubGlobal('fetch', async () => new Response('nope', { status: 404 }))
    await expect(fetchPublicStore()).rejects.toThrow(/error 404/)
    vi.stubGlobal('fetch', async () => new Response('{ not json', { status: 200 }))
    await expect(fetchPublicStore()).rejects.toThrow(/not valid JSON/)
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('fetch failed')
    })
    await expect(fetchPublicStore()).rejects.toThrow(/internet connection/)
  })

  it('a later request after a failure tries again', async () => {
    vi.stubGlobal('fetch', async () => new Response('nope', { status: 500 }))
    await expect(fetchPublicStore()).rejects.toThrow()
    vi.stubGlobal('fetch', createFakeGitHub().fetch)
    await expect(fetchPublicStore()).resolves.toBeTruthy()
  })
})

describe('photo addresses', () => {
  it('mapStoreImages changes every photo field and nothing else', () => {
    const store = JSON.parse(readSampleStore()) as StoreData
    store.settings.logo_url = 'media/logo.webp'
    store.products[0].images = ['media/a.webp', 'https://x.example/b.webp']
    const mapped = mapStoreImages(store, (v) => `<${v}>`)
    expect(mapped.settings.logo_url).toBe('<media/logo.webp>')
    expect(mapped.settings.banner_url).toBeNull()
    expect(mapped.products[0].images).toEqual(['<media/a.webp>', '<https://x.example/b.webp>'])
    expect(mapped.products[0].name).toBe(store.products[0].name)
    expect(store.settings.logo_url).toBe('media/logo.webp') // the original is untouched
  })

  it('a photo stored in the repo is served from the same place as the site', () => {
    expect(publicMediaUrl('media/a.webp')).toBe('/media/a.webp')
  })
})
