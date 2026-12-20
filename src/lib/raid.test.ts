import { describe, expect, it } from 'vitest'
import { raidQuantityLabel, raidStatus, validateRaid } from './raid'
import { buildProductMessage } from './contact'
import type { RaidInvite } from './types'

const raid: RaidInvite = { boss: 'Rayquaza', type: 'mega', quantity: 5, availability: 'available', starts_on: '2026-12-21', ends_on: '2026-12-23' }
describe('raid listings', () => {
  it('supports older products and custom invite quantities', () => {
    expect(validateRaid(undefined)).toBeNull()
    expect(validateRaid(raid)).toBeNull()
    expect(validateRaid({ ...raid, quantity: null })).toBeNull()
    expect(raidQuantityLabel({ ...raid, quantity: null })).toBe('Custom invite bundle')
    expect(raidQuantityLabel(raid)).toBe('5 raid invites')
  })
  it('rejects invalid counts, dates and types', () => {
    for (const quantity of [0, -1, 2.5, 1000, '5']) expect(validateRaid({ ...raid, quantity })).not.toBeNull()
    expect(validateRaid({ ...raid, starts_on: '2026-02-30' })).not.toBeNull()
    expect(validateRaid({ ...raid, ends_on: '2026-12-20' })).not.toBeNull()
    expect(validateRaid({ ...raid, type: 'invalid' })).not.toBeNull()
  })
  it('evaluates UTC event dates and manual availability', () => {
    expect(raidStatus(raid, '2026-12-20')).toBe('upcoming')
    expect(raidStatus(raid, '2026-12-21')).toBe('available')
    expect(raidStatus(raid, '2026-12-23')).toBe('available')
    expect(raidStatus(raid, '2026-12-24')).toBe('unavailable')
    expect(raidStatus({ ...raid, availability: 'unavailable' }, '2026-12-22')).toBe('unavailable')
  })
  it('includes relevant raid details in the inquiry text', () => {
    const message = buildProductMessage({ name: 'Raid bundle', price_type: 'inquiry', price: null, raid }, null, 'https://example.com')
    expect(message).toContain('5 raid invites - Mega raid - Rayquaza')
    expect(message).toContain('https://example.com')
  })
})
