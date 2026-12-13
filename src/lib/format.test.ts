import { describe, expect, it } from 'vitest'
import { formatPrice, productPriceLabel } from './format'

describe('formatPrice', () => {
  it('formats INR with the rupee sign and grouping', () => {
    const out = formatPrice(2499, 'INR')
    expect(out).toContain('₹')
    expect(out.replace(/[^\d]/g, '')).toBe('2499')
  })

  it('keeps up to two decimals and drops trailing zeros', () => {
    expect(formatPrice(19.5, 'USD')).toMatch(/19\.5/)
    expect(formatPrice(20, 'USD')).not.toMatch(/\.00/)
  })

  it('accepts numeric strings (Postgres numeric comes back as a string)', () => {
    expect(formatPrice('799.00', 'INR').replace(/[^\d]/g, '')).toBe('799')
  })

  it('returns an empty string for missing or invalid amounts', () => {
    expect(formatPrice(null)).toBe('')
    expect(formatPrice(undefined)).toBe('')
    expect(formatPrice('abc')).toBe('')
  })

  it('falls back gracefully for an unknown currency code', () => {
    expect(formatPrice(10, 'ZZZZ')).toContain('10')
  })
})

describe('productPriceLabel', () => {
  it('shows the price for static products', () => {
    expect(productPriceLabel({ price_type: 'static', price: 100 }, 'USD')).toMatch(/\$100/)
  })

  it('shows "Price on request" for inquiry products', () => {
    expect(productPriceLabel({ price_type: 'inquiry', price: null }, 'USD')).toBe('Price on request')
  })
})
