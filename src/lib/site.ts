import type { SiteSettings } from './types'

/**
 * Neutral name used only when the database has no name at all (for example the
 * settings row is missing). The real name always comes from Admin > Site settings.
 */
export const DEFAULT_SITE_NAME = 'My Store'

const CACHE_KEY = 'site-settings-cache-v1'

/** The last settings we loaded, so a returning visitor sees the right name before the network answers. */
export function loadCachedSettings(): SiteSettings | undefined {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return undefined
    const parsed = JSON.parse(raw) as Partial<SiteSettings>
    if (typeof parsed?.site_name !== 'string') return undefined
    return parsed as SiteSettings
  } catch {
    return undefined
  }
}

export function saveCachedSettings(settings: SiteSettings | null): void {
  try {
    if (settings) localStorage.setItem(CACHE_KEY, JSON.stringify(settings))
  } catch {
    /* private mode or storage full: the cache is only an optimisation */
  }
}

/** Name to display, falling back to the neutral default for an empty value. */
export function displaySiteName(settings: Pick<SiteSettings, 'site_name'> | null | undefined): string {
  return settings?.site_name?.trim() || DEFAULT_SITE_NAME
}
