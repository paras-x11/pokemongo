import { describe, expect, it } from 'vitest'
import { SLUG_PATTERN, slugify } from './slug'

describe('slugify', () => {
  it.each([
    ['Home Decor', 'home-decor'],
    ['  Café Mugs & Cups!  ', 'cafe-mugs-and-cups'],
    ['Wireless   Earbuds -- Pro', 'wireless-earbuds-pro'],
    ['100% Cotton T-Shirt', '100-cotton-t-shirt'],
    ['---', ''],
  ])('%s -> %s', (input, expected) => {
    expect(slugify(input)).toBe(expected)
  })

  it('always produces a value matching the database slug pattern', () => {
    for (const s of ['Hello World', 'Ünïcödé Name', 'a/b\\c?d', 'X'.repeat(200)]) {
      const slug = slugify(s)
      expect(slug).toMatch(SLUG_PATTERN)
      expect(slug.length).toBeLessThanOrEqual(80)
    }
  })
})
