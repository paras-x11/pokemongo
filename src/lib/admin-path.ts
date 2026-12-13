/**
 * The address of the admin panel, in ONE place.
 *
 * It comes from the build-time value VITE_ADMIN_PATH (in .env locally, and the GitHub
 * secret of the same name when deploying). If it is empty or invalid, it falls back to "admin".
 *
 * This only makes the address harder to guess. It is NOT security: the value is visible in
 * the site's JavaScript. Real security is that only the owner's GitHub token can change anything
 * (and only the repository owner is let into the panel). Never write "/admin..." in app code.
 * Use adminPath() instead.
 */

const SEGMENT_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/
const MAX_LENGTH = 40
export const DEFAULT_ADMIN_SEGMENT = 'admin'

/** Clean up a raw value. Returns the default for anything empty or invalid. */
export function resolveAdminSegment(raw: string | undefined | null): string {
  const value = (raw ?? '').trim().toLowerCase().replace(/^\/+|\/+$/g, '')
  if (!value) return DEFAULT_ADMIN_SEGMENT
  if (value.length > MAX_LENGTH || !SEGMENT_PATTERN.test(value)) {
    console.warn(
      `VITE_ADMIN_PATH "${raw}" is not valid (use lowercase letters, numbers and single dashes, max ${MAX_LENGTH}). Using "${DEFAULT_ADMIN_SEGMENT}".`,
    )
    return DEFAULT_ADMIN_SEGMENT
  }
  return value
}

/** The admin address segment, e.g. "my-admin-1234" (no slashes). */
export const ADMIN_SEGMENT = resolveAdminSegment(import.meta.env.VITE_ADMIN_PATH)

/** Build an admin link: adminPath() -> "/<segment>", adminPath('products') -> "/<segment>/products". */
export function adminPath(sub = ''): string {
  const clean = sub.replace(/^\/+/, '')
  return clean ? `/${ADMIN_SEGMENT}/${clean}` : `/${ADMIN_SEGMENT}`
}
