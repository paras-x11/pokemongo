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

import { resolveAdminSegment } from './admin-segment'
export { DEFAULT_ADMIN_SEGMENT, resolveAdminSegment } from './admin-segment'

/** The admin address segment, e.g. "my-admin-1234" (no slashes). */
export const ADMIN_SEGMENT = resolveAdminSegment(import.meta.env.VITE_ADMIN_PATH)

/** Build an admin link: adminPath() -> "/<segment>", adminPath('products') -> "/<segment>/products". */
export function adminPath(sub = ''): string {
  const clean = sub.replace(/^\/+/, '')
  return clean ? `/${ADMIN_SEGMENT}/${clean}` : `/${ADMIN_SEGMENT}`
}
