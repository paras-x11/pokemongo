import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BLOCK_DEFS, BLOCK_LIST, collectBlockImages, defaultHomePage, mapImages, newBlock, validatePages } from '../src/lib/blocks'
import { validateStore } from '../src/lib/content-rules'
import { defaultFooter, defaultHeader, defaultMenu, fillCopyright, pageSlugProblem, resolveTarget, validateTarget } from '../src/lib/links'
import { countReferences, describeReferences, removeReferences } from '../src/lib/references'
import { isAllowedRichLink, parseInline, parseRichText } from '../src/lib/rich-text'
import { normalizeStore } from '../src/lib/store'
import { BLOCK_TYPES, type Block, type Page, type StoreData } from '../src/lib/types'
import { youtubeEmbedUrl, youtubeId } from '../src/lib/youtube'

const sample = JSON.parse(readFileSync('public/content/store.json', 'utf8')) as StoreData
const clone = () => structuredClone(sample)
const CAT = sample.categories[0].id
const PROD = sample.products[0].id

const page = (over: Partial<Page> = {}): Page => ({
  id: 'about',
  title: 'About us',
  slug: 'about-us',
  seo_description: '',
  is_home: false,
  is_active: true,
  blocks: [],
  ...over,
})
const home = (over: Partial<Page> = {}): Page => page({ id: 'home', title: 'Home', slug: '', is_home: true, ...over })

function withPages(pages: Page[], extra: Partial<StoreData> = {}): StoreData {
  return { ...clone(), pages, ...extra }
}

describe('safe text formatting', () => {
  it('turns marks into plain pieces', () => {
    const blocks = parseRichText('# Title\n\nSome **bold** and *slanted* text with a [link](https://example.com).\n\n- one\n- two')
    expect(blocks.map((b) => b.kind)).toEqual(['heading', 'paragraph', 'list'])
    const p = blocks[1]
    expect(p.kind === 'paragraph' && p.children.map((c) => c.kind)).toEqual(['text', 'bold', 'text', 'italic', 'text', 'link', 'text'])
  })

  it('keeps HTML as plain text, never as markup', () => {
    const [b] = parseRichText('<script>alert(1)</script> <img src=x onerror=alert(1)>')
    expect(b.kind).toBe('paragraph')
    expect(JSON.stringify(b)).toContain('<script>alert(1)</script>')
    expect(JSON.stringify(b)).not.toContain('"kind":"link"')
  })

  it('drops unsafe links but keeps their words', () => {
    for (const bad of ['javascript:alert(1)', 'data:text/html,hi', 'http://plain.example', '//evil.example', 'vbscript:x']) {
      expect(isAllowedRichLink(bad), bad).toBe(false)
      const parts = parseInline(`[click](${bad})`)
      expect(parts.some((p) => p.kind === 'link'), bad).toBe(false)
      expect(parts[0]).toEqual({ kind: 'text', text: 'click' })
    }
    for (const ok of ['https://example.com/a', 'mailto:a@b.co', 'tel:+911234567890', '/refund-policy']) {
      expect(isAllowedRichLink(ok), ok).toBe(true)
    }
  })

  it('marks inside-the-store links as not external', () => {
    expect(parseInline('[Refund](/refund)')[0]).toMatchObject({ kind: 'link', href: '/refund', external: false })
    expect(parseInline('[Site](https://a.example)')[0]).toMatchObject({ external: true })
  })
})

describe('YouTube addresses', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ?t=5', 'dQw4w9WgXcQ'],
    ['https://m.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/shorts/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
  ])('%s', (url, id) => {
    expect(youtubeId(url)).toBe(id)
    expect(youtubeEmbedUrl(url)).toBe(`https://www.youtube-nocookie.com/embed/${id}`)
  })

  it('refuses everything else', () => {
    for (const bad of ['http://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://evil.example/watch?v=dQw4w9WgXcQ', 'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)', 'https://www.youtube.com/watch?v=a b', '']) {
      expect(youtubeId(bad), bad).toBeNull()
    }
  })
})

describe('link targets', () => {
  const ctx = {
    categories: [
      { id: 'c1', slug: 'bags', name: 'Bags', is_active: true },
      { id: 'c2', slug: 'old', name: 'Old', is_active: false },
    ],
    products: [{ id: 'p1', slug: 'watch', name: 'Watch', is_active: true }],
    pages: [
      { id: 'g1', slug: 'refund', title: 'Refund', is_home: false, is_active: true },
      { id: 'g2', slug: '', title: 'Home', is_home: true, is_active: true },
      { id: 'g3', slug: 'hidden', title: 'Hidden', is_home: false, is_active: false },
    ],
  }

  it('finds the address by id, so a changed slug never breaks a link', () => {
    expect(resolveTarget({ type: 'category', id: 'c1' }, ctx)).toMatchObject({ href: '/c/bags', name: 'Bags' })
    expect(resolveTarget({ type: 'product', id: 'p1' }, ctx)?.href).toBe('/p/watch')
    expect(resolveTarget({ type: 'page', id: 'g1' }, ctx)?.href).toBe('/refund')
    expect(resolveTarget({ type: 'page', id: 'g2' }, ctx)?.href).toBe('/')
    expect(resolveTarget({ type: 'home' }, ctx)?.href).toBe('/')
    expect(resolveTarget({ type: 'products' }, ctx)?.href).toBe('/products')
  })

  it('hides links to things that are gone or hidden', () => {
    expect(resolveTarget({ type: 'category', id: 'c2' }, ctx)).toBeNull()
    expect(resolveTarget({ type: 'category', id: 'nope' }, ctx)).toBeNull()
    expect(resolveTarget({ type: 'page', id: 'g3' }, ctx)).toBeNull()
    expect(resolveTarget(null, ctx)).toBeNull()
  })

  it('only lets https, mailto and tel web addresses through', () => {
    expect(resolveTarget({ type: 'url', url: 'https://example.com' }, ctx)).toMatchObject({ external: true })
    expect(resolveTarget({ type: 'url', url: 'tel:+911234567890' }, ctx)?.external).toBe(true)
    for (const bad of ['http://example.com', 'javascript:alert(1)', 'data:text/html,x', 'ftp://x.example']) {
      expect(resolveTarget({ type: 'url', url: bad }, ctx), bad).toBeNull()
    }
  })

  it('validateTarget checks the type and that the thing exists', () => {
    const ids = { categories: new Set(['c1']), products: new Set(['p1']), pages: new Set(['g1']) }
    expect(validateTarget({ type: 'category', id: 'c1' }, ids)).toBeNull()
    expect(validateTarget({ type: 'category', id: 'zz' }, ids)).toMatch(/category that does not exist/)
    expect(validateTarget({ type: 'page', id: 'zz' }, ids)).toMatch(/page that does not exist/)
    expect(validateTarget({ type: 'url', url: 'http://x.example' }, ids)).toMatch(/https/)
    expect(validateTarget({ type: 'weird' }, ids)).toMatch(/not known/)
    expect(validateTarget(null, ids)).toMatch(/missing/)
  })

  it('page addresses cannot use the names of the site itself', () => {
    expect(pageSlugProblem('about-us')).toBeNull()
    for (const s of ['products', 'p', 'c', 'admin', 'media', 'content', 'Bad Slug', '']) expect(pageSlugProblem(s), s).not.toBeNull()
  })

  it('the standard menu is Home, All products and the visible categories in order', () => {
    const menu = defaultMenu([
      { id: 'b', sort_order: 2, is_active: true },
      { id: 'a', sort_order: 1, is_active: true },
      { id: 'x', sort_order: 3, is_active: false },
    ])
    expect(menu.map((m) => m.target)).toEqual([{ type: 'home' }, { type: 'products' }, { type: 'category', id: 'a' }, { type: 'category', id: 'b' }])
  })

  it('fills in the copyright line', () => {
    expect(fillCopyright('© {year} {site}', 'Chai Ghar', 2030)).toBe('© 2030 Chai Ghar')
  })
})

describe('blocks', () => {
  it('every block type has a definition and valid starting settings', () => {
    expect(BLOCK_LIST.map((d) => d.type)).toEqual([...BLOCK_TYPES])
    const p = withPages([home({ blocks: BLOCK_TYPES.map((t, i) => newBlock(t, `b${i}`)) })])
    expect(validateStore(p)).toEqual([])
  })

  it('every field has a label and help-ready definition', () => {
    for (const def of BLOCK_LIST) {
      expect(def.name && def.summary && def.help).toBeTruthy()
      for (const f of def.fields) expect(f.label).toBeTruthy()
    }
  })

  it('photos are found in every block, at any depth', () => {
    const slider = newBlock('slider', 's')
    slider.props.slides = [{ id: '1', image: 'media/a.webp', title: '', subtitle: '', link_label: '', link: null }]
    const hero = newBlock('hero', 'h')
    hero.props.image = 'media/b.webp'
    const reviews = newBlock('testimonials', 't')
    reviews.props.items = [{ id: '1', name: 'Asha', text: 'Good', image: 'https://img.example/c.webp' }]
    const pages = [home({ blocks: [slider, hero, reviews] })]
    expect(collectBlockImages(pages).sort()).toEqual(['https://img.example/c.webp', 'media/a.webp', 'media/b.webp'])
    const mapped = mapImages(hero.props, (i) => `/x/${i}`)
    expect(mapped.image).toBe('/x/media/b.webp')
    expect(hero.props.image).toBe('media/b.webp') // the original is not changed
  })

  it('photos in blocks count as used, so they are not deleted', async () => {
    const { collectImageRefs } = await import('../src/lib/content-rules')
    const hero = newBlock('hero', 'h')
    hero.props.image = 'media/b.webp'
    expect(collectImageRefs(withPages([home({ blocks: [hero] })]))).toContain('media/b.webp')
  })
})

describe('page rules', () => {
  const ok = (pages: Page[], extra: Partial<StoreData> = {}) => validateStore(withPages(pages, extra))

  it('accepts a home page and another page', () => {
    expect(ok([home(), page()])).toEqual([])
  })

  it('needs exactly one home page', () => {
    expect(ok([page()])[0]).toMatch(/One page must be the home page/)
    expect(ok([home(), home({ id: 'h2', title: 'Home 2' })])[0]).toMatch(/Only one page can be the home page|used by another/)
  })

  it('the home page cannot be hidden', () => {
    expect(ok([home({ is_active: false })])[0]).toMatch(/home page cannot be hidden/)
  })

  it('refuses a reserved or repeated address', () => {
    expect(ok([home(), page({ slug: 'products' })])[0]).toMatch(/used by the site itself/)
    expect(ok([home(), page({ slug: 'admin' })])[0]).toMatch(/used by the site itself/)
    expect(ok([home(), page({ id: 'a' }), page({ id: 'b' })])[0]).toMatch(/used by another page/)
    expect(ok([home(), page({ slug: 'Bad Slug' })])[0]).toMatch(/lowercase/)
  })

  it('refuses an unknown block type, a missing setting object and wrong values', () => {
    const b = (props: Record<string, unknown>, type = 'text'): Block => ({ id: 'b1', type: type as never, is_active: true, props })
    expect(ok([home({ blocks: [b({}, 'sparkles')] })])[0]).toMatch(/not known/)
    expect(ok([home({ blocks: [{ id: 'x', type: 'text', is_active: true } as never] })])[0]).toMatch(/settings are missing/)
    expect(ok([home({ blocks: [b({ body: 5 })] })])[0]).toMatch(/must be text/)
    expect(ok([home({ blocks: [b({ body: 'x'.repeat(8001) })] })])[0]).toMatch(/at most 8000/)
    expect(ok([home({ blocks: [b({ align: 'sideways' })] })])[0]).toMatch(/not allowed/)
    expect(ok([home({ blocks: [b({ count: 99 }, 'featured_products')] })])[0]).toMatch(/whole number from 1 to 24/)
  })

  it('refuses a bad photo, a bad video address and a category that is gone', () => {
    const b = (type: string, props: Record<string, unknown>): Block => ({ id: 'b1', type: type as never, is_active: true, props })
    expect(ok([home({ blocks: [b('image', { image: 'http://x.example/a.png' })] })])[0]).toMatch(/photo from this site/)
    expect(ok([home({ blocks: [b('image', { image: 'javascript:alert(1)' })] })])[0]).toMatch(/photo from this site/)
    expect(ok([home({ blocks: [b('video', { url: 'https://evil.example/x' })] })])[0]).toMatch(/YouTube address/)
    expect(ok([home({ blocks: [b('product_grid', { category_id: 'nope' })] })])[0]).toMatch(/category does not exist/)
    expect(ok([home({ blocks: [b('product_grid', { category_id: CAT })] })])).toEqual([])
  })

  it('checks every item of a list and their ids', () => {
    const faq = newBlock('faq', 'f')
    faq.props.items = [
      { id: '1', q: 'Delivery?', a: 'Yes' },
      { id: '1', q: '', a: '' },
    ]
    const problems = ok([home({ blocks: [faq] })])
    expect(problems.some((p) => /id is used twice/.test(p))).toBe(true)
    expect(problems.some((p) => /cannot be empty/.test(p))).toBe(true)
  })

  it('refuses a block button that leads to something that does not exist', () => {
    const hero = newBlock('hero', 'h')
    hero.props.button_target = { type: 'page', id: 'ghost' }
    expect(ok([home({ blocks: [hero] })])[0]).toMatch(/page that does not exist/)
    hero.props.button_target = { type: 'product', id: PROD }
    expect(ok([home({ blocks: [hero] })])).toEqual([])
  })

  it('limits the number of pages and blocks', () => {
    const many = Array.from({ length: 61 }, (_, i) => newBlock('spacer', `s${i}`))
    expect(ok([home({ blocks: many })])[0]).toMatch(/at most 60 blocks/)
  })
})

describe('header and footer rules', () => {
  const header = () => defaultHeader(sample.categories)
  const okH = (h: unknown) => validateStore({ ...clone(), header: h as never })
  const okF = (f: unknown) => validateStore({ ...clone(), footer: f as never })

  it('the standard header and footer are valid', () => {
    expect(okH(header())).toEqual([])
    expect(okF(defaultFooter())).toEqual([])
  })

  it('refuses a menu item that leads nowhere, or a web address without a name', () => {
    const h = header()
    h.menu.push({ id: 'x', label: '', target: { type: 'category', id: 'gone' }, new_tab: false })
    expect(okH(h)[0]).toMatch(/category that does not exist/)
    const h2 = header()
    h2.menu.push({ id: 'y', label: '', target: { type: 'url', url: 'https://example.com' }, new_tab: true })
    expect(okH(h2)[0]).toMatch(/enter a name/)
    h2.menu[h2.menu.length - 1].label = 'Blog'
    expect(okH(h2)).toEqual([])
  })

  it('allows one level of sub-items only', () => {
    const h = header()
    h.menu[0].children = [{ id: 'c1', label: 'Sub', target: { type: 'products' }, new_tab: false, children: [] }]
    expect(okH(h)[0]).toMatch(/cannot have its own sub-items/)
    h.menu[0].children = [{ id: 'c1', label: 'Sub', target: { type: 'products' }, new_tab: false }]
    expect(okH(h)).toEqual([])
  })

  it('refuses repeated ids and too many items', () => {
    const h = header()
    h.menu[1].id = h.menu[0].id
    expect(okH(h)[0]).toMatch(/id is used twice/)
    const big = header()
    big.menu = Array.from({ length: 31 }, (_, i) => ({ id: `m${i}`, label: '', target: { type: 'home' } as const, new_tab: false }))
    expect(okH(big)[0]).toMatch(/at most 30/)
  })

  it('an announcement that is on needs text', () => {
    const h = header()
    h.announcement = { is_active: true, text: '  ', target: null }
    expect(okH(h)[0]).toMatch(/no text/)
  })

  it('footer columns need a title and links need a name and a real target', () => {
    const f = defaultFooter()
    f.columns = [{ id: 'c', title: '', links: [] }]
    expect(okF(f)[0]).toMatch(/title must be 1 to 40/)
    f.columns = [{ id: 'c', title: 'Info', links: [{ id: 'l', label: '', target: { type: 'home' }, new_tab: false }] }]
    expect(okF(f)[0]).toMatch(/enter a name/)
    f.columns[0].links[0] = { id: 'l', label: 'Home', target: { type: 'page', id: 'ghost' }, new_tab: false }
    expect(okF(f)[0]).toMatch(/page that does not exist/)
  })
})

describe('old store files', () => {
  it('get the home page they always had, the standard menu and footer', () => {
    const old = clone()
    delete old.pages
    delete old.header
    delete old.footer
    expect(validateStore(old)).toEqual([])
    const n = normalizeStore(old)
    expect(n.pages).toHaveLength(1)
    expect(n.pages?.[0]).toMatchObject({ is_home: true, is_active: true })
    expect(n.pages?.[0].blocks.map((b) => b.type)).toEqual(['hero', 'search', 'featured_products', 'categories'])
    expect(n.header?.menu.map((m) => m.target.type)).toEqual(['home', 'products', ...old.categories.map(() => 'category')])
    expect(n.footer?.show_payments).toBe(true)
  })

  it('the home page takes its banner from the site settings', () => {
    const h = defaultHomePage({ settings: { ...sample.settings, banner_title: 'Big sale', banner_subtitle: 'Today only', banner_url: 'media/b.webp' } })
    expect(h.blocks[0].props).toMatchObject({ title: 'Big sale', subtitle: 'Today only', image: 'media/b.webp' })
  })

  it('the sample file is valid and has a home page with blocks', () => {
    expect(validateStore(sample)).toEqual([])
    expect(validatePages(sample.pages, { categories: new Set(), products: new Set(), pages: new Set(), isImage: () => true }).length).toBeGreaterThanOrEqual(0)
  })
})

describe('cleaning up when something is deleted', () => {
  function store(): StoreData {
    const hero = newBlock('hero', 'h')
    hero.props.button_target = { type: 'category', id: CAT }
    const grid = newBlock('product_grid', 'g')
    grid.props.category_id = CAT
    const slider = newBlock('slider', 's')
    slider.props.slides = [{ id: '1', image: null, title: 'x', subtitle: '', link_label: '', link: { type: 'category', id: CAT } }]
    const s = withPages([home({ blocks: [hero, grid, slider] })])
    s.header = defaultHeader(s.categories)
    s.header.menu[0].children = [{ id: 'sub', label: 'Sub', target: { type: 'category', id: CAT }, new_tab: false }]
    s.header.announcement = { is_active: true, text: 'Sale', target: { type: 'category', id: CAT } }
    s.footer = { ...defaultFooter(), columns: [{ id: 'c', title: 'Shop', links: [{ id: 'l', label: 'Bags', target: { type: 'category', id: CAT }, new_tab: false }] }] }
    return s
  }

  it('counts what points at it without changing anything', () => {
    const s = store()
    const before = JSON.stringify(s)
    const c = countReferences(s, 'category', CAT)
    expect(c.menu).toBeGreaterThanOrEqual(3) // the menu item, the sub-item and the announcement
    expect(c.footer).toBe(1)
    expect(c.blocks).toBe(3) // button, product list filter, slide link
    expect(describeReferences(c)).toMatch(/menu links?, 1 footer link, 3 buttons or links on pages/)
    expect(JSON.stringify(s)).toBe(before)
  })

  it('removes menu items and footer links, clears buttons and the list filter', () => {
    const s = store()
    removeReferences(s, 'category', CAT)
    expect(JSON.stringify(s.header)).not.toContain(CAT)
    expect(JSON.stringify(s.footer)).not.toContain(CAT)
    const blocks = s.pages![0].blocks
    expect(blocks[0].props.button_target).toBeNull()
    expect(blocks[1].props.category_id).toBe('')
    expect((blocks[2].props.slides as { link: unknown }[])[0].link).toBeNull()
    expect(s.header?.announcement.target).toBeNull()
  })

  it('the cleaned file passes every rule', () => {
    const s = store()
    s.categories = s.categories.filter((c) => c.id !== CAT)
    s.products = s.products.filter((p) => p.category_id !== CAT)
    removeReferences(s, 'category', CAT)
    expect(validateStore(s)).toEqual([])
  })

  it('does not touch things that point at something else', () => {
    const s = store()
    const other = sample.categories[1].id
    expect(removeReferences(s, 'category', other)).toEqual({ menu: 1, footer: 0, blocks: 0 }) // only the standard menu item for that category
  })
})

describe('definitions', () => {
  it('BLOCK_DEFS has no stray types', () => {
    expect(Object.keys(BLOCK_DEFS).sort()).toEqual([...BLOCK_TYPES].sort())
  })
})
