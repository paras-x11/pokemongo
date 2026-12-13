import { describe, expect, it } from 'vitest'
import { LABEL_DEFS, MAX_LABEL_LENGTH, compactLabels, defaultLabel, labelText, validateLabels } from '../src/lib/labels'
import { activePayments, DEFAULT_PAYMENTS } from '../src/lib/payments'
import { buildContactUrl, normalizeContactValue, validateContactValue } from '../src/lib/contact'
import { normalizeStore } from '../src/lib/store'
import { validateStore } from '../src/lib/content-rules'
import type { PaymentMethod, StoreData } from '../src/lib/types'
import { readSampleStore } from './test-fixtures/sample-store.mjs'

describe('texts (labels)', () => {
  it('uses the default unless the owner set a text', () => {
    expect(labelText(undefined, 'product.buy')).toBe('Buy now')
    expect(labelText({ 'product.buy': 'Order now' }, 'product.buy')).toBe('Order now')
    expect(labelText({ 'product.buy': '   ' }, 'product.buy')).toBe('Buy now')
  })

  it('fills in {words}', () => {
    expect(labelText(undefined, 'list.load_more', { left: 5 })).toBe('Load more (5 left)')
    expect(labelText({ 'list.load_more': '{left} more' }, 'list.load_more', { left: 5 })).toBe('5 more')
  })

  it('every default is unique and every {word} in it is listed', () => {
    const keys = LABEL_DEFS.map((d) => d.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const d of LABEL_DEFS) {
      const words = [...d.text.matchAll(/\{(\w+)\}/g)].map((m) => m[1])
      const declared: readonly string[] = 'vars' in d ? d.vars : []
      expect(words.every((w) => declared.includes(w)), d.key).toBe(true)
      expect(d.text.length).toBeLessThanOrEqual(MAX_LABEL_LENGTH)
    }
  })

  it('compactLabels drops empty values, defaults and unknown keys', () => {
    expect(
      compactLabels({ 'product.buy': ' Order now ', 'product.inquire': defaultLabel('product.inquire'), 'nav.home': '', nope: 'x' }),
    ).toEqual({ 'product.buy': 'Order now' })
  })

  it('validateLabels refuses unknown keys, non-text and long text', () => {
    expect(validateLabels(undefined)).toEqual([])
    expect(validateLabels({ 'product.buy': 'ok' })).toEqual([])
    expect(validateLabels({ nope: 'x' })[0]).toMatch(/not a known text/)
    expect(validateLabels({ 'product.buy': 5 })[0]).toMatch(/must be text/)
    expect(validateLabels({ 'product.buy': 'x'.repeat(MAX_LABEL_LENGTH + 1) })[0]).toMatch(/at most/)
    expect(validateLabels([])[0]).toMatch(/object/)
  })
})

const sample = JSON.parse(readSampleStore()) as StoreData

describe('store file with labels and payments', () => {
  it('the sample file is valid', () => {
    expect(validateStore(sample)).toEqual([])
  })

  it('an old file without labels or payments still works and gets PayPal', () => {
    const old: StoreData = { ...sample }
    delete old.labels
    delete old.payments
    expect(validateStore(old)).toEqual([])
    const n = normalizeStore(old)
    expect(n.labels).toEqual({})
    expect(n.payments).toEqual(DEFAULT_PAYMENTS)
    expect(n.payments?.[0].kind).toBe('paypal')
  })

  it('refuses a broken text or payment method', () => {
    expect(validateStore({ ...sample, labels: { nope: 'x' } })[0]).toMatch(/not a known text/)
    const bad = (m: Partial<PaymentMethod>) => validateStore({ ...sample, payments: [{ id: 'a', kind: 'paypal', label: 'PayPal', note: '', sort_order: 1, is_active: true, ...m }] })
    expect(bad({})).toEqual([])
    expect(bad({ kind: 'bitpay' as never })[0]).toMatch(/kind must be one of/)
    expect(bad({ label: '' })[0]).toMatch(/name must be 1 to 40/)
    expect(bad({ note: 'x'.repeat(121) })[0]).toMatch(/note/)
    expect(bad({ url: 'https://payment.example/owner' })).toEqual([])
    expect(bad({ url: 'http://payment.example/owner' })[0]).toMatch(/valid HTTPS link/)
    expect(bad({ id: '' })[0]).toMatch(/id is missing/)
    expect(validateStore({ ...sample, payments: 'paypal' })[0]).toMatch(/must be a list/)
  })

  it('refuses a repeated payment id', () => {
    const one = { id: 'a', kind: 'paypal', label: 'PayPal', note: '', sort_order: 1, is_active: true }
    expect(validateStore({ ...sample, payments: [one, { ...one, kind: 'upi' }] })[0]).toMatch(/used twice/)
  })

  it('activePayments hides inactive ones and sorts', () => {
    const list: PaymentMethod[] = [
      { id: 'b', kind: 'upi', label: 'UPI', note: '', sort_order: 2, is_active: true },
      { id: 'a', kind: 'paypal', label: 'PayPal', note: '', sort_order: 1, is_active: true },
      { id: 'c', kind: 'cash', label: 'Cash', note: '', sort_order: 3, is_active: false },
    ]
    expect(activePayments(list).map((p) => p.id)).toEqual(['a', 'b'])
    expect(activePayments(undefined)).toEqual(DEFAULT_PAYMENTS)
  })

  it('the sample file offers PayPal first and UPI, with dollars', () => {
    expect(sample.payments?.map((p) => p.kind)).toEqual(['paypal', 'upi'])
    expect(sample.settings.currency_code).toBe('USD')
  })
})

describe('new contact platforms', () => {
  const cases: [Parameters<typeof buildContactUrl>[0]['platform'], string, string][] = [
    ['snapchat', 'my_shop', 'https://www.snapchat.com/add/my_shop'],
    ['tiktok', 'my.shop', 'https://www.tiktok.com/@my.shop'],
    ['threads', 'my.shop', 'https://www.threads.com/@my.shop'],
    ['youtube', 'myshop', 'https://www.youtube.com/@myshop'],
    ['linkedin', 'my-shop-123', 'https://www.linkedin.com/in/my-shop-123'],
  ]

  it.each(cases)('%s builds the right link', (platform, value, url) => {
    expect(buildContactUrl({ platform, value })).toBe(url)
  })

  it.each([
    ['snapchat', 'https://www.snapchat.com/add/my_shop', 'my_shop'],
    ['tiktok', 'https://www.tiktok.com/@my.shop?lang=en', 'my.shop'],
    ['threads', 'https://www.threads.net/@my.shop', 'my.shop'],
    ['youtube', 'https://youtube.com/@myshop/videos', 'myshop'],
    ['youtube', 'https://youtube.com/channel/UCmyShop?si=example', 'https://www.youtube.com/channel/UCmyShop'],
    ['linkedin', 'https://www.linkedin.com/in/my-shop-123/', 'my-shop-123'],
    ['tiktok', '@my.shop', 'my.shop'],
  ] as const)('%s accepts a pasted profile address', (platform, pasted, clean) => {
    expect(normalizeContactValue(platform, pasted)).toBe(clean)
  })

  it('refuses unusable values', () => {
    expect(validateContactValue('snapchat', '1abc')).toMatch(/Snapchat/)
    expect(validateContactValue('tiktok', 'a')).toMatch(/TikTok/)
    expect(validateContactValue('youtube', 'a b')).toMatch(/YouTube/)
    expect(buildContactUrl({ platform: 'youtube', value: 'https://youtube.com/watch?v=sample' })).toBeNull()
    expect(buildContactUrl({ platform: 'linkedin', value: 'x' })).toBeNull()
  })
})
