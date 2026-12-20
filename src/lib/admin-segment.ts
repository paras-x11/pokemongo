import { RESERVED_PAGE_SLUGS } from './links.ts'

const SEGMENT_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/
const MAX_LENGTH = 40
export const DEFAULT_ADMIN_SEGMENT = 'admin'

/** Shared by the browser router and the build's route collision check. */
export function resolveAdminSegment(raw: string | undefined | null): string {
  const value = (raw ?? '').trim().toLowerCase().replace(/^\/+|\/+$/g, '')
  if (!value || value === DEFAULT_ADMIN_SEGMENT) return DEFAULT_ADMIN_SEGMENT
  if (value.length > MAX_LENGTH || !SEGMENT_PATTERN.test(value) || RESERVED_PAGE_SLUGS.includes(value)) {
    console.warn(
      `VITE_ADMIN_PATH "${raw}" is invalid or reserved (use lowercase letters, numbers and single dashes, max ${MAX_LENGTH}). Using "${DEFAULT_ADMIN_SEGMENT}".`,
    )
    return DEFAULT_ADMIN_SEGMENT
  }
  return value
}
