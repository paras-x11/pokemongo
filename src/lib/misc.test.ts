import { describe, expect, it } from 'vitest'
import { ContentError } from './content-rules'
import { friendlyError } from './errors'
import { GitHubError, NotOwnerError } from './github'
import { filterProducts } from './filter'
import { moveItem } from './list'
import { makeProduct } from '@/test/utils'

describe('filterProducts', () => {
  const products = [
    makeProduct({ id: '1', name: 'Leather Watch', description: 'brown strap', category_id: 'a' }),
    makeProduct({ id: '2', name: 'Ceramic Pot', description: 'for plants', category_id: 'b' }),
    makeProduct({ id: '3', name: 'Café Mug', description: 'ceramic', category_id: 'b' }),
  ]

  it('matches every word in name or description, ignoring case and accents', () => {
    expect(filterProducts(products, { q: 'ceramic' }).map((p) => p.id)).toEqual(['2', '3'])
    expect(filterProducts(products, { q: 'CAFE mug' }).map((p) => p.id)).toEqual(['3'])
    expect(filterProducts(products, { q: 'watch plants' })).toEqual([])
  })

  it('finds one listing by either category and searches additional category names', () => {
    const p = makeProduct({ category_id: 'shiny', additional_category_ids: ['background'] })
    const categories = [{ id: 'shiny', name: 'Shiny' }, { id: 'background', name: 'Special Background' }]
    expect(filterProducts([p], { categoryId: 'shiny' })).toEqual([p])
    expect(filterProducts([p], { categoryId: 'background' })).toEqual([p])
    expect(filterProducts([p], { q: 'shiny background', categories })).toEqual([p])
  })

  it('filters by category', () => {
    expect(filterProducts(products, { categoryId: 'b' }).map((p) => p.id)).toEqual(['2', '3'])
    expect(filterProducts(products, { q: 'pot', categoryId: 'a' })).toEqual([])
  })
})

describe('moveItem', () => {
  it('moves an item and returns a new array', () => {
    const list = ['a', 'b', 'c']
    expect(moveItem(list, 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveItem(list, 2, 1)).toEqual(['a', 'c', 'b'])
    expect(list).toEqual(['a', 'b', 'c'])
  })

  it('ignores out-of-range moves', () => {
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b'])
    expect(moveItem(['a', 'b'], 1, 2)).toEqual(['a', 'b'])
  })
})

describe('friendlyError', () => {
  it('passes through messages about the data rules unchanged', () => {
    expect(friendlyError(new ContentError(['Product "Mug": slug is already used.']))).toBe('Product "Mug": slug is already used.')
    expect(friendlyError(new Error('This category still has products. Move or delete its products first.'))).toBe(
      'This category still has products. Move or delete its products first.',
    )
  })

  it.each([
    ['bad-token', 401, /token is not valid or has expired/],
    ['forbidden', 403, /Contents: Read and write/],
    ['rate-limit', 403, /limiting requests/],
    ['not-found', 404, /could not find this repository/],
    ['conflict', 409, /changed while you were saving/],
    ['invalid', 422, /did not accept the change: boom/],
    ['network', 0, /Could not reach GitHub/],
  ] as const)('explains a GitHub %s problem in plain words', (code, status, expected) => {
    const message = code === 'network' ? 'Could not reach GitHub. Check your internet connection and try again.' : 'boom'
    expect(friendlyError(new GitHubError(code, status, message))).toMatch(expected)
  })

  it('names the missing store file when that is the reason', () => {
    expect(friendlyError(new GitHubError('not-found', 404, 'The file public/content/store.json was not found in the repository.'))).toMatch(/store\.json was not found/)
  })

  it('explains the owner-only rule', () => {
    expect(friendlyError(new NotOwnerError('Only the owner of this site can use the admin panel.'))).toBe(
      'Only the owner of this site can use the admin panel.',
    )
  })

  it('handles plain browser network errors and empty values', () => {
    expect(friendlyError(new TypeError('Failed to fetch'))).toMatch(/Network error/)
    expect(friendlyError(undefined)).toBe('Something went wrong.')
    expect(friendlyError('just text')).toBe('just text')
  })
})
