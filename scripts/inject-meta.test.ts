import { describe, expect, it } from 'vitest'
import { escapeHtml, injectMeta } from '../vite-plugins/inject-meta'
import { CSP, addCsp, pagesUrl } from '../vite-plugins/store-plugin'

const html = `<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <meta name="theme-color" content="#7c3aed" />
    <meta name="description" content="Browse our products and message us to order." />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="Online store" />
    <meta property="og:description" content="Browse our products and message us to order." />
    <meta name="twitter:card" content="summary" />
    <title>Online store</title>
  </head>
  <body><div id="root"></div></body>
</html>`

describe('injectMeta (link previews show the real store name)', () => {
  it('writes the store name into the title and preview tags', () => {
    const out = injectMeta(html, { name: 'Chai Ghar', tagline: 'Nice things' })
    expect(out).toContain('<title>Chai Ghar</title>')
    expect(out).toContain('<meta property="og:title" content="Chai Ghar" />')
    expect(out).toContain('<meta name="description" content="Nice things" />')
    expect(out).not.toContain('Online store')
  })

  it('does not duplicate tags and keeps unrelated ones', () => {
    const out = injectMeta(html, { name: 'A' })
    for (const tag of ['<title>', 'og:title', 'og:description', 'name="description"', 'twitter:card']) {
      expect(out.split(tag).length - 1).toBe(1)
    }
    expect(out).toContain('name="theme-color"')
    expect(out).toContain('<div id="root"></div>')
  })

  it('running it twice gives the same result', () => {
    const once = injectMeta(html, { name: 'A', tagline: 'B' })
    expect(injectMeta(once, { name: 'A', tagline: 'B' })).toBe(once)
  })

  it('escapes special characters so a name cannot break the page', () => {
    const out = injectMeta(html, { name: `Tom & "Jerry" <script>alert(1)</script>`, tagline: `It's <b>good</b>` })
    expect(out).not.toContain('<script>')
    expect(out).not.toContain('<b>')
    expect(out).toContain('Tom &amp; &quot;Jerry&quot; &lt;script&gt;')
    expect(escapeHtml(`'`)).toBe('&#39;')
  })

  it('adds an image tag only when there is an image', () => {
    expect(injectMeta(html, { name: 'A' })).not.toContain('og:image')
    const out = injectMeta(html, { name: 'A', imageUrl: 'https://owner.github.io/my-store/media/b.webp' })
    expect(out).toContain('og:image')
    expect(out).toContain('summary_large_image')
  })

  it('fails clearly on HTML without a head', () => {
    expect(() => injectMeta('<html></html>', { name: 'A' })).toThrow(/head/)
  })
})

describe('security policy', () => {
  it('only allows scripts from the site itself, and only talks to itself and the GitHub API', () => {
    expect(CSP).toContain("script-src 'self'")
    expect(CSP).not.toMatch(/script-src[^;]*unsafe/)
    expect(CSP).toContain("connect-src 'self' https://api.github.com")
    expect(CSP).toContain("object-src 'none'")
  // the only site allowed inside a frame is YouTube (privacy mode), for the video block
  expect(CSP).toContain('frame-src https://www.youtube-nocookie.com')
  expect(CSP).not.toMatch(/frame-src[^;]*\*/)
    expect(CSP).toContain("base-uri 'self'")
    // Nothing may be loaded from any other script or connection host.
    const connect = CSP.split(';').find((p) => p.trim().startsWith('connect-src'))!
    expect(connect.trim().split(/\s+/).slice(1)).toEqual(["'self'", 'https://api.github.com'])
  })

  it('is added once, at the top of the page head', () => {
    const out = addCsp(html)
    expect(out.indexOf('Content-Security-Policy')).toBeGreaterThan(0)
    expect(out.indexOf('Content-Security-Policy')).toBeLessThan(out.indexOf('charset'))
    expect(addCsp(out)).toBe(out)
  })
})

describe('pagesUrl', () => {
  it('works out the GitHub Pages address from owner/repo', () => {
    expect(pagesUrl('owner/my-store')).toBe('https://owner.github.io/my-store/')
    expect(pagesUrl('Owner/Owner.github.io')).toBe('https://Owner.github.io/')
    expect(pagesUrl('')).toBeNull()
    expect(pagesUrl(undefined)).toBeNull()
    expect(pagesUrl('nonsense')).toBeNull()
  })
})
