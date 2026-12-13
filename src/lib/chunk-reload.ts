/**
 * After every deploy the file names of the site's scripts change. A tab that was opened before the
 * deploy then asks for a script that no longer exists. Vite reports this as `vite:preloadError`.
 * We reload the page once so it picks up the new version. The flag stops a reload loop.
 */
const FLAG = 'chunk-reload-at'
const WINDOW_MS = 10_000

export function handlePreloadError(event: { preventDefault: () => void }, now = Date.now()): boolean {
  let last = 0
  try {
    last = Number(sessionStorage.getItem(FLAG) ?? 0)
  } catch {
    // storage blocked: reload once anyway
  }
  if (now - last < WINDOW_MS) return false // we just reloaded and it still fails: let the error show
  try {
    sessionStorage.setItem(FLAG, String(now))
  } catch {
    // ignore
  }
  event.preventDefault()
  window.location.reload()
  return true
}

export function installChunkReload(): void {
  window.addEventListener('vite:preloadError', (e) => handlePreloadError(e))
}
