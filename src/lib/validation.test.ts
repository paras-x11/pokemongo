import { describe, expect, it } from 'vitest'
import {
  categoryFormSchema,
  contactFormSchema,
  productFormSchema,
  toContactInput,
  toProductInput,
  type ProductFormValues,
} from './validation'

const baseProduct: ProductFormValues = {
  category_id: 'cat-1',
  name: 'Watch',
  slug: 'watch',
  description: '',
  images: [],
  price_type: 'static',
  price: '2499',
  is_active: true,
  is_featured: false,
  sort_order: '0',
}

function priceError(v: ProductFormValues) {
  const r = productFormSchema.safeParse(v)
  return r.success ? null : r.error.issues.find((i) => i.path[0] === 'price')?.message ?? null
}

describe('product form', () => {
  it('static products need a price above 0', () => {
    expect(priceError({ ...baseProduct, price: '' })).toBe('Enter a price above 0.')
    expect(priceError({ ...baseProduct, price: '0' })).toBe('Enter a price above 0.')
    expect(priceError({ ...baseProduct, price: '-5' })).toBe('Enter a price above 0.')
    expect(priceError({ ...baseProduct, price: 'abc' })).toBe('Enter a price above 0.')
    expect(priceError({ ...baseProduct, price: '9.999' })).toBe('Use up to 2 decimal places.')
    expect(priceError({ ...baseProduct, price: '799.50' })).toBeNull()
  })

  it('inquiry products need no price, and never store one', () => {
    const v = { ...baseProduct, price_type: 'inquiry' as const, price: '123' }
    expect(productFormSchema.safeParse(v).success).toBe(true)
    expect(toProductInput(v).price).toBeNull()
  })

  it('converts strings to numbers for the database', () => {
    const input = toProductInput({ ...baseProduct, price: '799.50', sort_order: '3' })
    expect(input.price).toBe(799.5)
    expect(input.sort_order).toBe(3)
  })

  it('requires a valid slug and category', () => {
    const r = productFormSchema.safeParse({ ...baseProduct, slug: 'Bad Slug', category_id: '' })
    expect(r.success).toBe(false)
    const paths = r.success ? [] : r.error.issues.map((i) => i.path[0])
    expect(paths).toContain('slug')
    expect(paths).toContain('category_id')
  })
})

describe('category form', () => {
  it('accepts a valid category', () => {
    expect(
      categoryFormSchema.safeParse({
        name: 'Home',
        slug: 'home',
        description: '',
        image_url: null,
        sort_order: '1',
        is_active: true,
      }).success,
    ).toBe(true)
  })

  it('rejects an empty name and non-numeric sort order', () => {
    const r = categoryFormSchema.safeParse({
      name: ' ',
      slug: 'home',
      description: '',
      image_url: null,
      sort_order: 'first',
      is_active: true,
    })
    expect(r.success).toBe(false)
  })
})

describe('contact form', () => {
  const base = { label: 'Chat', sort_order: '1', is_active: true, is_primary: false }

  it('validates the value for the chosen platform', () => {
    expect(contactFormSchema.safeParse({ ...base, platform: 'instagram', value: '@my.store' }).success).toBe(true)
    expect(contactFormSchema.safeParse({ ...base, platform: 'instagram', value: 'has space' }).success).toBe(false)
    expect(contactFormSchema.safeParse({ ...base, platform: 'whatsapp', value: '+91 98765 43210' }).success).toBe(true)
    expect(contactFormSchema.safeParse({ ...base, platform: 'whatsapp', value: '12' }).success).toBe(false)
    expect(contactFormSchema.safeParse({ ...base, platform: 'email', value: 'x@y.z' }).success).toBe(true)
    expect(contactFormSchema.safeParse({ ...base, platform: 'custom', value: 'http://insecure.com' }).success).toBe(false)
  })

  it('stores the cleaned-up value', () => {
    expect(toContactInput({ ...base, platform: 'instagram', value: ' @my.store ' }).value).toBe('my.store')
    expect(toContactInput({ ...base, platform: 'whatsapp', value: '+91 98765-43210' }).value).toBe('919876543210')
  })
})
