/**
 * Browser side of the local-only admin login (`npm run dev`). Every use of this file sits behind
 * `import.meta.env.DEV`, so the production build drops it completely.
 */
import type { StoreData } from './types'

const BASE = `${import.meta.env.BASE_URL}__local-admin/`
const SESSION_KEY = 'local-admin-session'

export class LocalAdminError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'LocalAdminError'
    this.status = status
  }
}

let sessionId: string | null = null

export function getLocalSessionId(): string | null {
  if (sessionId) return sessionId
  try {
    sessionId = sessionStorage.getItem(SESSION_KEY)
  } catch {
    // storage blocked
  }
  return sessionId
}

function setLocalSessionId(id: string | null) {
  sessionId = id
  try {
    if (id) sessionStorage.setItem(SESSION_KEY, id)
    else sessionStorage.removeItem(SESSION_KEY)
  } catch {
    // storage blocked
  }
}

async function call<T>(action: string, method: 'GET' | 'POST', body?: unknown): Promise<T> {
  const headers: Record<string, string> = { 'X-Local-Admin': '1' }
  if (sessionId) headers['X-Local-Session'] = sessionId
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  let res: Response
  try {
    res = await fetch(`${BASE}${action}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store' })
  } catch {
    throw new LocalAdminError(0, 'Could not reach the local server. Is "npm run dev" running?')
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string }
  if (!res.ok) throw new LocalAdminError(res.status, data.error ?? `The local server answered ${res.status}.`)
  return data as T
}

export async function localLogin(password: string): Promise<void> {
  const { session } = await call<{ session: string }>('login', 'POST', { password })
  setLocalSessionId(session)
}

/** True if a saved local session is still accepted by the dev server. */
export async function localStillSignedIn(): Promise<boolean> {
  if (!getLocalSessionId()) return false
  try {
    await call('whoami', 'GET')
    return true
  } catch {
    setLocalSessionId(null)
    return false
  }
}

export async function localLogout(): Promise<void> {
  if (sessionId) await call('logout', 'POST', {}).catch(() => undefined)
  setLocalSessionId(null)
}

export async function localRead(): Promise<StoreData> {
  return (await localSnapshot()).store
}

export function localSnapshot(): Promise<{ store: StoreData; revision: string }> {
  return call('read', 'GET')
}

export async function localSave(revision: string, store: StoreData, files: { name: string; base64: string }[], remove: string[]): Promise<void> {
  await call('save', 'POST', { revision, store, files, remove })
}
