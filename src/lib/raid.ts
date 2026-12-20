import { RAID_AVAILABILITY, RAID_TYPES, type RaidInvite } from './types.ts'

export const RAID_TYPE_LABELS: Record<RaidInvite['type'], string> = {
  any: 'Any raid', legendary: 'Legendary raid', mega: 'Mega raid', event: 'Event raid',
}

function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function validateRaid(value: unknown): string | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'object' || Array.isArray(value)) return 'Raid details must be an object.'
  const raid = value as Record<string, unknown>
  if (typeof raid.boss !== 'string' || raid.boss.length > 120) return 'Enter a raid boss name of up to 120 characters.'
  if (!(RAID_TYPES as readonly unknown[]).includes(raid.type)) return 'Choose a raid type.'
  if (raid.quantity !== null && (typeof raid.quantity !== 'number' || !Number.isInteger(raid.quantity) || raid.quantity < 1 || raid.quantity > 999)) return 'Enter an invite quantity from 1 to 999, or leave it blank for a custom bundle.'
  if (!(RAID_AVAILABILITY as readonly unknown[]).includes(raid.availability)) return 'Choose a raid availability.'
  if (raid.starts_on !== null && !isDate(raid.starts_on)) return 'Enter a valid start date.'
  if (raid.ends_on !== null && !isDate(raid.ends_on)) return 'Enter a valid end date.'
  if (typeof raid.starts_on === 'string' && typeof raid.ends_on === 'string' && raid.starts_on > raid.ends_on) return 'The end date must be on or after the start date.'
  return null
}

export function raidStatus(raid: RaidInvite, today = new Date().toISOString().slice(0, 10)): RaidInvite['availability'] {
  if (raid.availability === 'unavailable' || (raid.ends_on && raid.ends_on < today)) return 'unavailable'
  if (raid.availability === 'upcoming' || (raid.starts_on && raid.starts_on > today)) return 'upcoming'
  return 'available'
}

export const RAID_STATUS_LABELS: Record<RaidInvite['availability'], string> = {
  available: 'Available', upcoming: 'Upcoming', unavailable: 'Unavailable',
}

export function raidQuantityLabel(raid: RaidInvite): string {
  return raid.quantity === null ? 'Custom invite bundle' : raid.quantity === 1 ? '1 raid invite' : `${raid.quantity} raid invites`
}
