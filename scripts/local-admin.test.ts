import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLocalAdmin, hashPassword, verifyPassword } from '../vite-plugins/local-admin-core'
import { readLocalAdminHash } from '../vite-plugins/local-admin'
// @ts-expect-error plain JS helper without types
import { hashPassword as scriptHash, setEnvValue } from './local-password.mjs'
import { readSampleStore } from './test-fixtures/sample-store.mjs'

const PASSWORD = 'a-long-test-password-1'
const OK = { host: 'localhost:5173', 'x-local-admin': '1' }

let root: string
let storeText: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'local-admin-'))
  mkdirSync(join(root, 'public', 'content'), { recursive: true })
  storeText = readSampleStore()
  writeFileSync(join(root, 'public', 'content', 'store.json'), storeText)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

function setup(now = () => 1_000_000) {
  const admin = createLocalAdmin({ root, hash: hashPassword(PASSWORD), now })
  const call = (action: string, over: Partial<Parameters<typeof admin.handle>[0]> = {}) => {
    const body = action === 'save' && over.body && typeof over.body === 'object'
      ? { revision: createHash('sha256').update(storeText).digest('hex'), ...over.body }
      : over.body
    return admin.handle({ method: 'POST', action, headers: OK, remoteAddress: '127.0.0.1', ...over, body })
  }
  const login = () => (call('login', { body: { password: PASSWORD } }).json as { session: string }).session
  return { admin, call, login }
}

describe('password hashing', () => {
  it('accepts the right password and refuses a wrong one', () => {
    const h = hashPassword(PASSWORD)
    expect(verifyPassword(PASSWORD, h)).toBe(true)
    expect(verifyPassword('wrong', h)).toBe(false)
    expect(h).not.toContain(PASSWORD)
  })
  it('the setup script and the server use the same format', () => {
    expect(verifyPassword(PASSWORD, scriptHash(PASSWORD))).toBe(true)
  })
  it('reads an existing scrypt hash from the env file byte for byte', () => {
    vi.stubEnv('LOCAL_ADMIN_HASH', undefined)
    try {
      const hash = scriptHash(PASSWORD, Buffer.alloc(16, 0xab))
      writeFileSync(join(root, '.env'), setEnvValue('VITE_ADMIN_PATH=sample\n', 'LOCAL_ADMIN_HASH', hash))
      expect(readLocalAdminHash(root, 'development')).toBe(hash)
      expect(verifyPassword(PASSWORD, readLocalAdminHash(root, 'development')!)).toBe(true)
    } finally {
      vi.unstubAllEnvs()
    }
  })
  it('refuses a broken stored value', () => {
    expect(verifyPassword(PASSWORD, 'nonsense')).toBe(false)
    expect(verifyPassword(PASSWORD, '')).toBe(false)
  })
  it('setEnvValue adds or replaces one line and leaves the rest', () => {
    expect(setEnvValue('A=1\n', 'K', 'x')).toBe('A=1\nK=x\n')
    expect(setEnvValue('A=1\nK=old\nB=2\n', 'K', 'new')).toBe('A=1\nK=new\nB=2\n')
    expect(setEnvValue('A=1', 'K', 'x')).toBe('A=1\nK=x\n')
  })
})

describe('local login', () => {
  it('signs in with the right password only', () => {
    const { call } = setup()
    expect(call('login', { body: { password: 'nope' } }).status).toBe(401)
    expect(call('login', { body: { password: PASSWORD } }).status).toBe(200)
  })
  it('is switched off when no password was set up', () => {
    const admin = createLocalAdmin({ root, hash: undefined })
    const r = admin.handle({ method: 'POST', action: 'login', headers: OK, remoteAddress: '127.0.0.1', body: { password: 'x' } })
    expect(r.status).toBe(503)
  })
  it('locks for a while after 5 wrong attempts, even for the right password', () => {
    let t = 1_000_000
    const { call } = setup(() => t)
    for (let i = 0; i < 5; i++) expect(call('login', { body: { password: 'bad' } }).status).toBe(401)
    expect(call('login', { body: { password: PASSWORD } }).status).toBe(429)
    t += 6 * 60_000
    expect(call('login', { body: { password: PASSWORD } }).status).toBe(200)
  })
  it('a session expires', () => {
    let t = 1_000_000
    const { call, login } = setup(() => t)
    const s = login()
    expect(call('whoami', { method: 'GET', headers: { ...OK, 'x-local-session': s } }).status).toBe(200)
    t += 13 * 60 * 60_000
    expect(call('whoami', { method: 'GET', headers: { ...OK, 'x-local-session': s } }).status).toBe(401)
  })
})

describe('who may call it', () => {
  it('refuses callers that are not on this computer', () => {
    const { call } = setup()
    expect(call('login', { remoteAddress: '192.168.1.20', body: { password: PASSWORD } }).status).toBe(403)
    expect(call('login', { remoteAddress: undefined, body: { password: PASSWORD } }).status).toBe(403)
  })
  it('refuses another host name', () => {
    const { call } = setup()
    expect(call('login', { headers: { ...OK, host: 'evil.example' }, body: { password: PASSWORD } }).status).toBe(403)
  })
  it('refuses requests that come from another website', () => {
    const { call } = setup()
    expect(call('login', { headers: { ...OK, origin: 'https://evil.example' }, body: { password: PASSWORD } }).status).toBe(403)
    expect(call('login', { headers: { ...OK, origin: 'http://localhost:5174' }, body: { password: PASSWORD } }).status).toBe(403)
    expect(call('login', { headers: { ...OK, origin: 'http://localhost:5173' }, body: { password: PASSWORD } }).status).toBe(200)
  })
  it('needs the custom header', () => {
    const { call } = setup()
    expect(call('login', { headers: { host: 'localhost:5173' }, body: { password: PASSWORD } }).status).toBe(403)
  })
  it('reading and saving need a signed-in session', () => {
    const { call } = setup()
    expect(call('read', { method: 'GET' }).status).toBe(401)
    expect(call('save', { body: {} }).status).toBe(401)
    expect(call('read', { method: 'GET', headers: { ...OK, 'x-local-session': 'made-up' } }).status).toBe(401)
  })
})

describe('reading and saving', () => {
  it('rejects a stale save and keeps the first change', () => {
    const { call, login } = setup()
    const headers = { ...OK, 'x-local-session': login() }
    const { store, revision } = call('read', { method: 'GET', headers }).json as { store: { settings: { site_name: string } }; revision: string }
    const first = { ...store, settings: { ...store.settings, site_name: 'First change' } }
    const stale = { ...store, settings: { ...store.settings, site_name: 'Stale change' } }
    expect(call('save', { headers, body: { revision, store: first } }).status).toBe(200)
    expect(call('save', { headers, body: { revision, store: stale } }).status).toBe(409)
    expect(call('read', { method: 'GET', headers }).json).toMatchObject({ store: first })
  })
  const authed = (s: string) => ({ ...OK, 'x-local-session': s })

  it('reads the store file', () => {
    const { call, login } = setup()
    const r = call('read', { method: 'GET', headers: authed(login()) })
    expect(r.status).toBe(200)
    expect((r.json as { store: { settings: { site_name: string } } }).store.settings.site_name).toBe('My Store')
  })

  it('saves a valid store and a photo', () => {
    const { call, login } = setup()
    const s = login()
    const store = JSON.parse(storeText)
    store.settings.site_name = 'Changed Name'
    store.categories[0].image_url = 'media/new-photo.webp'
    const r = call('save', {
      headers: authed(s),
      body: { store, files: [{ name: 'new-photo.webp', base64: Buffer.from('fake image bytes').toString('base64') }], remove: [] },
    })
    expect(r.status).toBe(200)
    expect(JSON.parse(readFileSync(join(root, 'public', 'content', 'store.json'), 'utf8')).settings.site_name).toBe('Changed Name')
    expect(readFileSync(join(root, 'public', 'media', 'new-photo.webp'), 'utf8')).toBe('fake image bytes')
  })

  it('refuses a store that breaks the rules and leaves the file unchanged', () => {
    const { call, login } = setup()
    const store = JSON.parse(storeText)
    store.settings.site_name = ''
    const r = call('save', { headers: authed(login()), body: { store, files: [], remove: [] } })
    expect(r.status).toBe(422)
    expect(readFileSync(join(root, 'public', 'content', 'store.json'), 'utf8')).toBe(storeText)
  })

  it('refuses photo names that try to leave the media folder', () => {
    const { call, login } = setup()
    const s = login()
    const store = JSON.parse(storeText)
    for (const name of ['../evil.webp', '..\\evil.webp', 'a/b.webp', 'evil.exe', '.hidden.webp', '']) {
      const r = call('save', { headers: authed(s), body: { store, files: [{ name, base64: 'AAAA' }], remove: [] } })
      expect(r.status, name).toBe(422)
    }
    expect(existsSync(join(root, 'public', 'evil.webp'))).toBe(false)
    const del = call('save', { headers: authed(s), body: { store, files: [], remove: ['../content/store.json'] } })
    expect(del.status).toBe(422)
    expect(readFileSync(join(root, 'public', 'content', 'store.json'), 'utf8')).toBe(storeText)
  })

  it('rejects missing referenced images and does not overwrite existing files', () => {
    const { call, login } = setup()
    const session = login()
    const store = JSON.parse(storeText)
    store.categories[0].image_url = 'media/missing.webp'
    expect(call('save', { headers: authed(session), body: { store, files: [], remove: [] } }).status).toBe(422)
    expect(readFileSync(join(root, 'public/content/store.json'), 'utf8')).toBe(storeText)
    expect(call('save', { headers: authed(session), body: { store, files: [{ name: 'missing.webp', base64: 'AAAA' }], remove: [] } }).status).toBe(200)
    const { revision } = call('read', { method: 'GET', headers: authed(session) }).json as { revision: string }
    expect(call('save', { headers: authed(session), body: { revision, store, files: [{ name: 'missing.webp', base64: 'AQID' }], remove: [] } }).status).toBe(422)
    expect(readFileSync(join(root, 'public/media/missing.webp')).toString('base64')).toBe('AAAA')
  })

  it('does not delete a photo that the store still uses', () => {
    const { call, login } = setup()
    const s = login()
    const store = JSON.parse(storeText)
    store.categories[0].image_url = 'media/keep.webp'
    expect(call('save', { headers: authed(s), body: { store, files: [{ name: 'keep.webp', base64: 'AAAA' }], remove: [] } }).status).toBe(200)
    const { revision } = call('read', { method: 'GET', headers: authed(s) }).json as { revision: string }
    expect(call('save', { headers: authed(s), body: { revision, store, files: [], remove: ['keep.webp'] } }).status).toBe(200)
    expect(existsSync(join(root, 'public', 'media', 'keep.webp'))).toBe(true)
    store.categories[0].image_url = null
    expect(call('save', { headers: authed(s), body: { revision, store, files: [], remove: ['keep.webp'] } }).status).toBe(200)
    expect(existsSync(join(root, 'public', 'media', 'keep.webp'))).toBe(false)
  })

  it('signing out ends the session', () => {
    const { call, login } = setup()
    const s = login()
    call('logout', { headers: authed(s) })
    expect(call('read', { method: 'GET', headers: authed(s) }).status).toBe(401)
  })
})
