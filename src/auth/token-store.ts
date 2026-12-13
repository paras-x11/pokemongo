/**
 * Where the owner's GitHub token is kept in the browser.
 *  - Default: sessionStorage. It is forgotten when the browser tab/window is closed.
 *  - "Remember on this device": localStorage. Only choose this on your own device.
 * The token is never put in a URL, never logged and only ever sent to api.github.com.
 */
const TOKEN_KEY = 'store-admin-token'
const REPO_KEY = 'store-admin-repo'

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn()
  } catch {
    return fallback // storage can be blocked (private mode)
  }
}

export function readToken(): string | null {
  return safe(() => sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY), null)
}

export function saveToken(token: string, remember: boolean): void {
  clearToken()
  safe(() => (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token), undefined)
}

export function clearToken(): void {
  safe(() => sessionStorage.removeItem(TOKEN_KEY), undefined)
  safe(() => localStorage.removeItem(TOKEN_KEY), undefined)
}

export function isTokenRemembered(): boolean {
  return safe(() => Boolean(localStorage.getItem(TOKEN_KEY)), false)
}

export function readSavedRepo(): string | null {
  return safe(() => localStorage.getItem(REPO_KEY), null)
}

export function saveRepo(repo: string): void {
  safe(() => localStorage.setItem(REPO_KEY, repo), undefined)
}

/**
 * On GitHub Pages the repository can be worked out from the address:
 *   https://owner.github.io/repo/  ->  owner/repo
 *   https://owner.github.io/       ->  owner/owner.github.io
 */
export function inferRepoFromLocation(hostname: string, baseUrl: string): string | null {
  const m = /^([a-z0-9-]+)\.github\.io$/i.exec(hostname)
  if (!m) return null
  const segment = baseUrl.replace(/^\/+|\/+$/g, '').split('/')[0]
  return segment ? `${m[1]}/${segment}` : `${m[1]}/${hostname}`
}

/** The repository this site belongs to, or null if it must be typed in once. */
export function resolveRepoName(): string | null {
  const fromBuild = (import.meta.env.VITE_GITHUB_REPO as string | undefined)?.trim()
  if (fromBuild) return fromBuild
  const inferred = typeof window !== 'undefined' ? inferRepoFromLocation(window.location.hostname, import.meta.env.BASE_URL) : null
  return inferred ?? readSavedRepo()
}
