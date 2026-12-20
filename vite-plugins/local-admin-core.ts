/**
 * Local-only admin login for `npm run dev`.
 *
 * The password is never stored anywhere in the project. `.env` holds only a one-way hash
 * (LOCAL_ADMIN_HASH, no VITE_ prefix, so it can never reach the browser). This code exists only in
 * the dev server: the production build does not contain it.
 *
 * All the rules live here as plain functions so they can be tested without a server.
 */
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { MEDIA_DIR, STORE_FILE, collectImageRefs, isMediaRef, validateStore } from '../src/lib/content-rules.ts'
import type { StoreData } from '../src/lib/types.ts'

export const MIN_PASSWORD_LENGTH = 12
const SCRYPT = { N: 16384, r: 8, p: 1 }
const MAX_ATTEMPTS = 5
const LOCK_MS = 5 * 60_000
const SESSION_MS = 12 * 60 * 60_000
const MAX_FILE_BYTES = 6 * 1024 * 1024
const MEDIA_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*\.(?:webp|jpe?g|png)$/
const storeRevision = (text: string) => createHash('sha256').update(text).digest('hex')

/** One-way hash of a password: `scrypt$<salt hex>$<hash hex>`. */
export function hashPassword(password: string, salt = randomBytes(16)): string {
  const hash = scryptSync(password, salt, 64, SCRYPT)
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const m = /^scrypt\$([0-9a-f]{32})\$([0-9a-f]{128})$/.exec(stored.trim())
  if (!m) return false
  const expected = Buffer.from(m[2], 'hex')
  const actual = scryptSync(password, Buffer.from(m[1], 'hex'), 64, SCRYPT)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

export interface LocalRequest {
  method: string
  /** Path after /__local-admin/, for example "login". */
  action: string
  headers: Record<string, string | undefined>
  remoteAddress: string | undefined
  body: unknown
}

export interface LocalResponse {
  status: number
  json: unknown
}

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])

function hostName(value: string | undefined): string {
  if (!value) return ''
  try {
    return new URL(value.includes('://') ? value : `http://${value}`).hostname.replace(/^\[|\]$/g, '')
  } catch {
    return ''
  }
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1'])

export interface LocalAdminOptions {
  root: string
  /** The stored hash (LOCAL_ADMIN_HASH). Empty means local login is switched off. */
  hash: string | undefined
  now?: () => number
}

export function createLocalAdmin({ root, hash, now = Date.now }: LocalAdminOptions) {
  const sessions = new Map<string, number>() // id -> expires at
  let failures = 0
  let lockedUntil = 0
  const storeFile = join(root, STORE_FILE)
  const mediaDir = resolve(root, MEDIA_DIR)

  const reply = (status: number, json: unknown): LocalResponse => ({ status, json })
  const fail = (status: number, message: string) => reply(status, { error: message })

  function sessionOk(id: string | undefined): boolean {
    if (!id) return false
    const exp = sessions.get(id)
    if (!exp) return false
    if (exp < now()) {
      sessions.delete(id)
      return false
    }
    return true
  }

  function login(body: unknown): LocalResponse {
    if (!hash) return fail(503, 'Local login is not set up. Run "npm run local-password" first.')
    if (now() < lockedUntil) return fail(429, 'Too many wrong attempts. Wait a few minutes and try again.')
    const password = typeof body === 'object' && body !== null ? (body as { password?: unknown }).password : undefined
    if (typeof password !== 'string' || password.length === 0 || password.length > 200 || !verifyPassword(password, hash)) {
      failures++
      if (failures >= MAX_ATTEMPTS) {
        lockedUntil = now() + LOCK_MS
        failures = 0
      }
      return fail(401, 'Wrong password.')
    }
    failures = 0
    const id = randomBytes(32).toString('hex')
    sessions.set(id, now() + SESSION_MS)
    return reply(200, { session: id })
  }

  function readStore(): LocalResponse {
    if (!existsSync(storeFile)) return fail(404, `${STORE_FILE} was not found.`)
    try {
      const text = readFileSync(storeFile, 'utf8')
      return reply(200, { store: JSON.parse(text), revision: storeRevision(text) })
    } catch {
      return fail(500, `${STORE_FILE} is not valid JSON.`)
    }
  }

  function save(body: unknown): LocalResponse {
    const b = (typeof body === 'object' && body !== null ? body : {}) as {
      store?: unknown
      revision?: unknown
      files?: { name?: unknown; base64?: unknown }[]
      remove?: unknown[]
    }
    const problems = validateStore(b.store)
    if (problems.length > 0) return reply(422, { error: problems[0], problems })
    if (!existsSync(storeFile) || b.revision !== storeRevision(readFileSync(storeFile, 'utf8'))) {
      return fail(409, 'The store changed while you were saving. Reload the page and try again.')
    }
    const store = b.store as StoreData

    const writes: { path: string; bytes: Buffer }[] = []
    const newPaths = new Set<string>()
    for (const f of Array.isArray(b.files) ? b.files : []) {
      if (typeof f.name !== 'string' || !MEDIA_NAME.test(f.name)) return fail(422, 'A photo has an invalid file name.')
      if (typeof f.base64 !== 'string') return fail(422, 'A photo has no data.')
      const bytes = Buffer.from(f.base64, 'base64')
      if (bytes.length === 0 || bytes.length > MAX_FILE_BYTES) return fail(422, 'A photo is empty or larger than 6 MB.')
      const path = resolve(mediaDir, f.name)
      if (!path.startsWith(mediaDir + sep)) return fail(422, 'A photo has an invalid file name.')
      if (newPaths.has(path) || existsSync(path)) return fail(422, 'A new photo must use a unique file name.')
      newPaths.add(path)
      writes.push({ path, bytes })
    }

    const stillUsed = new Set(collectImageRefs(store))
    for (const ref of stillUsed) {
      if (!isMediaRef(ref)) continue
      const path = resolve(mediaDir, ref.slice('media/'.length))
      if (!newPaths.has(path) && (!existsSync(path) || !statSync(path).isFile())) return fail(422, 'Referenced photo is missing: ' + ref)
    }
    const removals: string[] = []
    for (const name of Array.isArray(b.remove) ? b.remove : []) {
      if (typeof name !== 'string' || !MEDIA_NAME.test(name)) return fail(422, 'A photo to delete has an invalid file name.')
      if (stillUsed.has(`media/${name}`)) continue // still in use: keep it
      const path = resolve(mediaDir, name)
      if (!path.startsWith(mediaDir + sep)) return fail(422, 'A photo to delete has an invalid file name.')
      removals.push(path)
    }

    mkdirSync(mediaDir, { recursive: true })
    const created: string[] = []
    const tmp = storeFile + '.tmp-' + randomBytes(8).toString('hex')
    try {
      for (const w of writes) {
        writeFileSync(w.path, w.bytes, { flag: 'wx' })
        created.push(w.path)
      }
      writeFileSync(tmp, JSON.stringify(store, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' })
      renameSync(tmp, storeFile)
    } catch {
      for (const p of [...created, tmp]) {
        try { rmSync(p, { force: true }) } catch { /* A leftover file is safer than replacing catalogue data. */ }
      }
      return fail(500, 'Could not save catalogue files. Check disk space and file permissions, then try again.')
    }
    for (const p of removals) {
      try { rmSync(p, { force: true }) } catch { console.warn('Saved catalogue, but could not remove an unused photo: ' + p) }
    }
    return reply(200, { ok: true })
  }

  /** Returns the answer to one request. Every check that protects the endpoint is here. */
  function handle(req: LocalRequest): LocalResponse {
    // 1. only this computer
    if (!req.remoteAddress || !LOOPBACK.has(req.remoteAddress)) return fail(403, 'Local login works only on this computer.')
    const host = hostName(req.headers.host)
    if (!LOCAL_HOSTS.has(host)) return fail(403, 'Local login works only on localhost.')
    // 2. only pages of this same local site (stops other websites from calling it)
    const origin = req.headers.origin
    if (origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`) {
      return fail(403, 'Request from another site refused.')
    }
    if (req.headers['x-local-admin'] !== '1') return fail(403, 'Missing header.')

    if (req.action === 'login') {
      return req.method === 'POST' ? login(req.body) : fail(405, 'Use POST.')
    }
    if (!sessionOk(req.headers['x-local-session'])) return fail(401, 'Not signed in.')

    if (req.action === 'whoami') return req.method === 'GET' ? reply(200, { ok: true }) : fail(405, 'Use GET.')
    if (req.action === 'read') return req.method === 'GET' ? readStore() : fail(405, 'Use GET.')
    if (req.action === 'save') return req.method === 'POST' ? save(req.body) : fail(405, 'Use POST.')
    if (req.action === 'logout') {
      sessions.delete(req.headers['x-local-session']!)
      return reply(200, { ok: true })
    }
    return fail(404, 'Unknown action.')
  }

  return { handle }
}
