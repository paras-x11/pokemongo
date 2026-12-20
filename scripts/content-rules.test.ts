// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { collectImageRefs, isAllowedImageRef, isMediaRef, validateStore } from '../src/lib/content-rules'
import type { StoreData } from '../src/lib/types'
import { readSampleStore } from './test-fixtures/sample-store.mjs'

const sample = (): StoreData => JSON.parse(readSampleStore())
const edit = (fn: (s: StoreData) => void) => {
  const s = sample()
  fn(s)
  return validateStore(s)
}

describe('the sample catalogue', () => {
  it('is valid', () => {
    expect(validateStore(sample())).toEqual([])
  })

  it('has neutral starting content (the owner sets the real name in Site settings)', () => {
    const s = sample()
    expect(s.settings.site_name).toBe('My Store')
    expect(s.products.length).toBeGreaterThan(0)
    expect(s.categories.length).toBeGreaterThan(0)
  })

  it('has one product of each price type, so both buttons can be seen', () => {
    const types = new Set(sample().products.map((p) => p.price_type))
    expect(types).toEqual(new Set(['static', 'inquiry']))
  })
})

describe('additional category validation', () => {
  it('accepts old single-category listings and valid additional categories', () => {
    expect(edit(s => { s.products[0].additional_category_ids = [s.categories[1].id] })).toEqual([])
  })
  it('rejects nonexistent and repeated categories', () => {
    expect(edit(s => { s.products[0].additional_category_ids = ['missing'] })[0]).toMatch(/additional category does not exist/)
    expect(edit(s => { s.products[0].additional_category_ids = [s.products[0].category_id] })[0]).toMatch(/assigned twice/)
  })
})

describe('photo addresses', () => {
  it('accepts photos from this site and https links only', () => {
    for (const ok of ['media/a1b2.webp', 'media/My-photo_2.JPG'.toLowerCase(), 'https://images.example.com/a.webp']) {
      expect(isAllowedImageRef(ok), ok).toBe(true)
    }
    for (const bad of [
      'http://insecure.example/a.webp',
      'javascript:alert(1)',
      'data:image/png;base64,AAAA',
      'blob:https://x/1',
      'media/../secret.webp',
      'media/a.svg',
      '../media/a.webp',
      '/media/a.webp',
      'media/',
      '',
    ]) {
      expect(isAllowedImageRef(bad), bad).toBe(false)
    }
    expect(isMediaRef('media/x.webp')).toBe(true)
    expect(isMediaRef('https://x/media/x.webp')).toBe(false)
  })

  it('lists every photo used anywhere', () => {
    const s = sample()
    s.settings.logo_url = 'media/logo.webp'
    s.settings.banner_url = 'https://x.example/b.webp'
    s.products[0].images = ['media/one.webp', 'media/two.webp']
    const refs = collectImageRefs(s)
    expect(refs).toEqual(expect.arrayContaining(['media/logo.webp', 'https://x.example/b.webp', 'media/one.webp', 'media/two.webp']))
  })
})

describe('settings rules', () => {
  it('needs a store name', () => {
    expect(edit((s) => (s.settings.site_name = '   '))[0]).toMatch(/site name cannot be empty/)
    expect(edit((s) => (s.settings.site_name = 'x'.repeat(81)))[0]).toMatch(/at most 80/)
  })

  it('needs a 3-letter currency code', () => {
    expect(edit((s) => (s.settings.currency_code = 'xx'))[0]).toMatch(/currency/)
    expect(edit((s) => (s.settings.currency_code = 'USD'))).toEqual([])
  })

  it('refuses an unsafe logo address', () => {
    expect(edit((s) => (s.settings.logo_url = 'javascript:alert(1)'))[0]).toMatch(/logo/)
    expect(edit((s) => (s.settings.banner_url = 'http://x.example/a.png'))[0]).toMatch(/banner/)
  })
})

describe('category rules', () => {
  it('slugs must be valid and unique', () => {
    expect(edit((s) => (s.categories[0].slug = 'Bad Slug'))[0]).toMatch(/slug must be lowercase/)
    expect(edit((s) => (s.categories[1].slug = s.categories[0].slug))[0]).toMatch(/slug is already used/)
  })

  it('ids must be unique and names present', () => {
    expect(edit((s) => (s.categories[1].id = s.categories[0].id))[0]).toMatch(/id is used twice/)
    expect(edit((s) => (s.categories[0].name = ''))[0]).toMatch(/name must be 1 to 80/)
  })

  it('a category image must be a safe address', () => {
    expect(edit((s) => (s.categories[0].image_url = 'ftp://x/a.png'))[0]).toMatch(/image/)
  })
})

describe('product rules', () => {
  it('a product needs an existing category', () => {
    expect(edit((s) => (s.products[0].category_id = 'nope'))[0]).toMatch(/category does not exist/)
  })

  it('a fixed-price product needs a price above 0 with at most 2 decimals', () => {
    const fixed = (price: unknown) => edit((s) => { s.products[0].price_type = 'static'; (s.products[0] as unknown as { price: unknown }).price = price })
    expect(fixed(null)[0]).toMatch(/needs a price above 0/)
    expect(fixed(0)[0]).toMatch(/needs a price above 0/)
    expect(fixed(-5)[0]).toMatch(/needs a price above 0/)
    expect(fixed('12')[0]).toMatch(/needs a price above 0/)
    expect(fixed(9.999)[0]).toMatch(/2 decimals/)
    expect(fixed(799.5)).toEqual([])
  })

  it('an inquiry product must not store a price', () => {
    expect(edit((s) => { s.products[1].price_type = 'inquiry'; s.products[1].price = 100 })[0]).toMatch(/must not have a price/)
  })

  it('slugs are unique across products, and at most 10 photos', () => {
    expect(edit((s) => (s.products[1].slug = s.products[0].slug))[0]).toMatch(/slug is already used/)
    expect(edit((s) => (s.products[0].images = Array.from({ length: 11 }, (_, i) => `media/p${i}.webp`)))[0]).toMatch(/at most 10/)
  })

  it('a photo must be safe', () => {
    expect(edit((s) => (s.products[0].images = ['data:image/png;base64,AAAA']))[0]).toMatch(/every image/)
  })
})

describe('contact link rules', () => {
  it('validates the value for each platform', () => {
    expect(edit((s) => (s.contacts[0].value = 'has space'))[0]).toMatch(/Instagram usernames/)
    expect(edit((s) => { s.contacts[0].platform = 'whatsapp'; s.contacts[0].value = '12' })[0]).toMatch(/digits/)
    expect(edit((s) => { s.contacts[0].platform = 'custom'; s.contacts[0].value = 'http://insecure.example' })[0]).toMatch(/https/)
    expect(edit((s) => { s.contacts[0].platform = 'custom'; s.contacts[0].value = 'javascript:alert(1)' })[0]).toMatch(/https/)
    expect(edit((s) => (s.contacts[0].platform = 'myspace' as never))[0]).toMatch(/platform must be one of/)
  })

  it('only one link can be primary', () => {
    expect(
      edit((s) => {
        s.contacts.push({ ...s.contacts[0], id: 'other', is_primary: true })
      })[0],
    ).toMatch(/Only one contact link can be the primary/)
  })
})

describe('broken files', () => {
  it('explains a file that is not the right shape', () => {
    expect(validateStore(null)[0]).toMatch(/JSON object/)
    expect(validateStore([])[0]).toMatch(/JSON object/)
    expect(validateStore({})).toEqual(expect.arrayContaining(['"settings" is missing or is not an object.', '"products" is missing or is not a list.']))
    expect(validateStore({ settings: {}, categories: 'x', products: [], contacts: [] })[0]).toMatch(/categories/)
  })

  it('reports every problem, not just the first', () => {
    const problems = edit((s) => {
      s.settings.site_name = ''
      s.products[0].slug = 'Bad'
      s.contacts[0].value = ''
    })
    expect(problems.length).toBeGreaterThanOrEqual(3)
  })
})
