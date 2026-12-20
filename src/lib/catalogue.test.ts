import { describe, expect, it } from 'vitest'
import { catalogueStatus, productBadges, validateCatalogueFields } from './catalogue'
import { buildProductMessage } from './contact'

describe('catalogue fields', () => {
  it('supports legacy products and explicit availability', () => {
    expect(validateCatalogueFields({})).toBeNull()
    expect(catalogueStatus({})).toBe('available')
    expect(catalogueStatus({ availability: 'reserved' })).toBe('reserved')
    expect(catalogueStatus({ availability: 'unavailable' })).toBe('unavailable')
  })
  it('handles New Arrival without a repeated badge', () => {
    expect(productBadges({ is_new: true, badges: ['Shiny', 'new arrival'] })).toEqual(['New Arrival', 'Shiny'])
  })
  it('validates custom fields before saving', () => {
    expect(validateCatalogueFields({ badges: ['Shiny', 'Legendary'], availability: 'available', is_new: true })).toBeNull()
    for (const fields of [{ badges: ['Shiny', 'shiny'] }, { badges: [''] }, { badges: ['x'.repeat(33)] }, { availability: 'sold' }, { is_new: 'yes' }, { inquiry_message: 'x'.repeat(501) }]) {
      expect(validateCatalogueFields(fields)).not.toBeNull()
    }
  })
  it('appends custom inquiry text while retaining listing name and URL', () => {
    const message = buildProductMessage({ name: 'Collection listing', price_type: 'inquiry', price: null, inquiry_message: 'Please confirm your time.' }, null, 'https://example.com')
    expect(message).toContain('Collection listing')
    expect(message).toContain('Please confirm your time.')
    expect(message).toContain('https://example.com')
  })
})
