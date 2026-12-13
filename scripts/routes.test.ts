import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { newBlock } from '../src/lib/blocks'
import type { Page, StoreData } from '../src/lib/types'
import { absoluteImage, buildSitemap, listRoutes } from '../vite-plugins/routes'
import { readSampleStore } from './test-fixtures/sample-store.mjs'

const sample = JSON.parse(readSampleStore()) as StoreData
const page = (over: Partial<Page> = {}): Page => ({ id: 'p1', title: 'Refund policy', slug: 'refund-policy', seo_description: 'How refunds work', is_home: false, is_active: true, blocks: [], ...over })
const home = (): Page => page({ id: 'home', title: 'Home', slug: '', is_home: true, seo_description: 'The best store', blocks: [newBlock('hero')] })

function store(extra: Partial<StoreData> = {}): StoreData {
  const s = structuredClone(sample)
  s.categories[2].is_active = false // Gadgets hidden
  return { ...s, ...extra }
}

describe('public addresses', () => {
  it('lists the home page, all products, categories, products and pages', () => {
    const routes = listRoutes(store({ pages: [home(), page()] }))
    const paths = routes.map((r) => r.path)
    expect(paths[0]).toBe('')
    expect(paths).toContain('products')
    expect(paths).toContain('c/accessories')
    expect(paths).toContain('p/classic-leather-watch')
    expect(paths).toContain('refund-policy')
  })

  it('leaves out hidden categories, their products, hidden products and hidden pages', () => {
    const s = store({ pages: [home(), page({ is_active: false })] })
    s.products[0].is_active = false
    const paths = listRoutes(s).map((r) => r.path)
    expect(paths).not.toContain('c/gadgets')
    expect(paths).not.toContain('p/wireless-earbuds') // its category is hidden
    expect(paths).not.toContain('p/classic-leather-watch')
    expect(paths).not.toContain('refund-policy')
  })

  it('gives every address its own title, description and photo', () => {
    const routes = listRoutes(store({ pages: [home(), page()] }))
    const product = routes.find((r) => r.path === 'p/classic-leather-watch')!
    expect(product.title).toBe('Classic Leather Watch · My Store')
    expect(product.description).toMatch(/analog watch/)
    expect(product.image).toMatch(/^https:\/\//)
    const policy = routes.find((r) => r.path === 'refund-policy')!
    expect(policy).toMatchObject({ title: 'Refund policy · My Store', description: 'How refunds work' })
    expect(routes[0].description).toBe('The best store')
  })

  it('never lists the admin panel', () => {
    for (const r of listRoutes(store({ pages: [home()] }))) expect(r.path).not.toMatch(/admin|prs-/)
  })

  it('makes full photo addresses', () => {
    expect(absoluteImage('https://img.example/a.webp', null)).toBe('https://img.example/a.webp')
    expect(absoluteImage('media/a.webp', 'https://me.github.io/shop')).toBe('https://me.github.io/shop/media/a.webp')
    expect(absoluteImage('media/a.webp', null)).toBe('')
    expect(absoluteImage('', 'https://x.example/')).toBe('')
  })

  it('builds a sitemap with one address per page, escaped', () => {
    const xml = buildSitemap([{ path: '', title: '', description: '', image: '' }, { path: 'p/a-b', title: '', description: '', image: '' }], 'https://me.github.io/shop')
    expect(xml).toContain('<loc>https://me.github.io/shop/</loc>')
    expect(xml).toContain('<loc>https://me.github.io/shop/p/a-b/</loc>')
    expect(buildSitemap([{ path: 'a&b', title: '', description: '', image: '' }], 'https://x.example/')).toContain('a&amp;b')
  })
})

describe('the built site', () => {
  const out = mkdtempSync(join(tmpdir(), 'routes-build-'))
  afterAll(() => rmSync(out, { recursive: true, force: true }))

  function build(storeData: StoreData, extraEnv: Record<string, string> = {}) {
    // Build a copy of the project's data in a temporary folder: the real store.json is never touched.
    const work = mkdtempSync(join(tmpdir(), 'routes-src-'))
    for (const f of ['index.html', 'package.json', 'tsconfig.json', 'tsconfig.app.json', 'tsconfig.node.json', 'vite.config.ts']) cpSync(f, join(work, f))
    for (const d of ['src', 'vite-plugins']) cpSync(d, join(work, d), { recursive: true })
    mkdirSync(join(work, 'public', 'content'), { recursive: true })
    for (const f of ['favicon.svg', 'theme.js']) cpSync(join('public', f), join(work, 'public', f))
    symlinkSync(join(process.cwd(), 'node_modules'), join(work, 'node_modules'), 'junction')
    writeFileSync(join(work, 'public', 'content', 'store.json'), JSON.stringify(storeData, null, 2))
    const env = { ...process.env, NODE_ENV: 'production', VITE_GITHUB_REPO: 'me/shop', BASE_PATH: 'shop', VITE_ADMIN_PATH: 'secret-door', ...extraEnv }
    delete env.VITEST
    try {
      execFileSync(process.execPath, [join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js'), 'build', work, '--outDir', out, '--emptyOutDir'], { env, stdio: 'pipe', cwd: process.cwd() })
    } finally {
      const dependencyLink = join(work, 'node_modules')
      if (process.platform === 'win32') rmdirSync(dependencyLink)
      else unlinkSync(dependencyLink)
      rmSync(work, { recursive: true, force: true })
    }
  }

  it('has a file for every address, with its own title and preview, and a sitemap', () => {
    build(store({ pages: [home(), page()] }))
    const html = (p: string) => readFileSync(join(out, p, 'index.html'), 'utf8')
    expect(html('p/classic-leather-watch')).toContain('<title>Classic Leather Watch · My Store</title>')
    expect(html('p/classic-leather-watch')).toContain('property="og:image"')
    expect(html('refund-policy')).toContain('<title>Refund policy · My Store</title>')
    expect(html('c/accessories')).toContain('<title>Accessories · My Store</title>')
    expect(html('')).toContain('<title>My Store</title>')
    expect(readFileSync(join(out, '404.html'), 'utf8')).toContain('<title>My Store</title>')
    expect(existsSync(join(out, 'p', 'wireless-earbuds'))).toBe(false) // its category is hidden
    const sitemap = readFileSync(join(out, 'sitemap.xml'), 'utf8')
    expect(sitemap).toContain('https://me.github.io/shop/p/classic-leather-watch/')
    expect(sitemap).toContain('https://me.github.io/shop/refund-policy/')
  }, 120_000)

  it('keeps the security policy and never writes the admin address', () => {
    build(store({ pages: [home(), page()] }))
    const all = ['', 'p/classic-leather-watch', 'refund-policy'].map((p) => readFileSync(join(out, p, 'index.html'), 'utf8')).join('\n') + readFileSync(join(out, 'sitemap.xml'), 'utf8')
    expect(all).toContain('Content-Security-Policy')
    expect(all).not.toContain('secret-door')
  }, 120_000)

  it('refuses to build when a page takes the address of the admin panel', () => {
    let message = ''
    try {
      build(store({ pages: [home(), page({ slug: 'secret-door' })] }), { VITE_ADMIN_PATH: ' /Secret-Door/ ' })
    } catch (e) {
      message = String((e as { stderr?: Buffer }).stderr ?? e)
    }
    expect(message).toMatch(/address of the admin panel/)
  }, 120_000)
})
