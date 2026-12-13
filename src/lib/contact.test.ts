import { describe, expect, it } from 'vitest'
import {
  buildContactUrl,
  buildProductMessage,
  normalizeContactValue,
  orderContactLinks,
  validateContactValue,
} from './contact'

const msg = 'Hi! I\'m interested in "Mug & Cup" (₹799).\nhttps://x.github.io/store/p/mug?a=1#b'

describe('buildContactUrl', () => {
  it('instagram opens a DM via ig.me', () => {
    expect(buildContactUrl({ platform: 'instagram', value: 'my.store' }, msg)).toBe('https://ig.me/m/my.store')
  })

  it('instagram accepts @name and pasted profile URLs', () => {
    expect(buildContactUrl({ platform: 'instagram', value: '@my.store' })).toBe('https://ig.me/m/my.store')
    expect(buildContactUrl({ platform: 'instagram', value: 'https://www.instagram.com/my.store/' })).toBe(
      'https://ig.me/m/my.store',
    )
  })

  it('whatsapp prefills the encoded message', () => {
    const url = buildContactUrl({ platform: 'whatsapp', value: '+91 98765-43210' }, msg)!
    expect(url.startsWith('https://wa.me/919876543210?text=')).toBe(true)
    const text = new URL(url).searchParams.get('text')
    expect(text).toBe(msg)
    // Special characters must be encoded so they can't break the URL.
    expect(url).not.toContain('&')
    expect(url).not.toContain('#')
    expect(url).not.toContain('\n')
  })

  it('whatsapp without a message has no text parameter', () => {
    expect(buildContactUrl({ platform: 'whatsapp', value: '919876543210' })).toBe('https://wa.me/919876543210')
  })

  it('telegram, x and facebook build profile/chat links', () => {
    expect(buildContactUrl({ platform: 'telegram', value: '@mystore' })).toBe('https://t.me/mystore')
    expect(buildContactUrl({ platform: 'x', value: 'my_store' })).toBe('https://x.com/my_store')
    expect(buildContactUrl({ platform: 'facebook', value: 'my.store' })).toBe('https://m.me/my.store')
  })

  it('email uses mailto with an encoded subject and body', () => {
    const url = buildContactUrl({ platform: 'email', value: 'Hello@Example.com' }, msg)!
    expect(url.startsWith('mailto:hello@example.com?subject=')).toBe(true)
    const params = new URLSearchParams(url.split('?')[1])
    expect(params.get('body')).toBe(msg)
    expect(params.get('subject')).toBe(msg.split('\n')[0])
  })

  it('phone uses tel:', () => {
    expect(buildContactUrl({ platform: 'phone', value: '+91 98765 43210' })).toBe('tel:+919876543210')
  })

  it('custom links must be https', () => {
    expect(buildContactUrl({ platform: 'custom', value: 'https://example.com/contact' })).toBe(
      'https://example.com/contact',
    )
    expect(buildContactUrl({ platform: 'custom', value: 'http://example.com' })).toBeNull()
    expect(buildContactUrl({ platform: 'custom', value: 'javascript:alert(1)' })).toBeNull()
  })

  it('returns null for unusable values', () => {
    expect(buildContactUrl({ platform: 'instagram', value: 'bad name!' })).toBeNull()
    expect(buildContactUrl({ platform: 'whatsapp', value: '123' })).toBeNull()
    expect(buildContactUrl({ platform: 'email', value: 'nope' })).toBeNull()
  })
})

describe('normalizeContactValue / validateContactValue', () => {
  it('strips @ from usernames', () => {
    expect(normalizeContactValue('x', '@@mine')).toBe('mine')
  })

  it('keeps only digits for WhatsApp', () => {
    expect(normalizeContactValue('whatsapp', '+1 (555) 010-9999')).toBe('15550109999')
  })

  it('validates each platform', () => {
    expect(validateContactValue('instagram', 'my.store')).toBeNull()
    expect(validateContactValue('instagram', 'a'.repeat(31))).not.toBeNull()
    expect(validateContactValue('telegram', 'abc')).not.toBeNull()
    expect(validateContactValue('whatsapp', '919876543210')).toBeNull()
    expect(validateContactValue('whatsapp', '98-76')).not.toBeNull()
    expect(validateContactValue('email', 'a@b.co')).toBeNull()
    expect(validateContactValue('custom', 'https://ok.example')).toBeNull()
    expect(validateContactValue('custom', 'ftp://no.example')).not.toBeNull()
    expect(validateContactValue('instagram', '')).toBe('Enter a value.')
  })
})

describe('buildProductMessage', () => {
  it('includes name, formatted price and URL for static products', () => {
    const m = buildProductMessage(
      { name: 'Watch', price_type: 'static', price: 2499 },
      { currency_code: 'INR' },
      'https://site/p/watch',
    )
    expect(m).toContain('"Watch"')
    expect(m).toContain('₹')
    expect(m.split('\n')[1]).toBe('https://site/p/watch')
  })

  it('says "price on request" for inquiry products', () => {
    const m = buildProductMessage({ name: 'Bracelet', price_type: 'inquiry', price: null }, null, 'u')
    expect(m).toContain('(price on request)')
  })
})

describe('orderContactLinks', () => {
  it('hides inactive links and puts the primary first, then by sort order', () => {
    const links = [
      { id: 'a', is_active: true, is_primary: false, sort_order: 1 },
      { id: 'b', is_active: false, is_primary: false, sort_order: 0 },
      { id: 'c', is_active: true, is_primary: true, sort_order: 5 },
      { id: 'd', is_active: true, is_primary: false, sort_order: 2 },
    ]
    expect(orderContactLinks(links).map((l) => l.id)).toEqual(['c', 'a', 'd'])
  })
})
