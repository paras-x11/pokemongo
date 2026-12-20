// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createLocalAdmin, hashPassword } from '../vite-plugins/local-admin-core'
import { localLogin, localLogout } from '../src/lib/local-admin'
import { createStoreBackup, parseStoreBackup, restoreStoreBackup } from '../src/lib/backup'
import { readStoreAt, readStoredPhoto, setGitHubSession, setLocalMode } from '../src/lib/github'
import { deleteProduct, updateProduct } from '../src/lib/api'
import { pendingCount } from '../src/lib/pending-images'
import type { StoreData } from '../src/lib/types'
// @ts-expect-error plain JS fixture
import { createFakeGitHub, GOOD_TOKEN, OWNER, REPO } from './test-fixtures/fake-github.mjs'
// @ts-expect-error plain JS fixture
import { readSampleStore } from './test-fixtures/sample-store.mjs'

function setup() {
  const store: StoreData = JSON.parse(readSampleStore())
  store.products[0].images = ['media/backup.webp']
  const bytes = Uint8Array.of(0, 1, 127, 128, 255)
  const fake = createFakeGitHub({ storeText: JSON.stringify(store), files: { 'public/media/backup.webp': bytes } })
  vi.stubGlobal('fetch', fake.fetch)
  setGitHubSession({ token: GOOD_TOKEN, repo: { owner: OWNER, name: REPO, branch: 'main' } })
  return { store, fake, bytes }
}
afterEach(() => { vi.unstubAllGlobals(); setGitHubSession(null); setLocalMode(false) })

describe('catalogue backup and restore', () => {
  it('restores a deleted product and photo through the real local admin save handler', async () => {
    const root = mkdtempSync(join(tmpdir(), 'catalogue-backup-test-'))
    try {
      mkdirSync(join(root, 'public', 'content'), { recursive: true })
      mkdirSync(join(root, 'public', 'media'), { recursive: true })
      const store: StoreData = JSON.parse(readSampleStore())
      const bytes = Uint8Array.of(0, 128, 255)
      store.products[0].images = ['media/local-test.webp']
      writeFileSync(join(root, 'public/content/store.json'), JSON.stringify(store))
      writeFileSync(join(root, 'public/media/local-test.webp'), bytes)
      const password = 'local-test-password'
      const admin = createLocalAdmin({ root, hash: hashPassword(password) })
      vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
        const url = new URL(input, 'http://localhost:5173')
        if (url.pathname.startsWith('/media/')) {
          const path = join(root, 'public', url.pathname)
          return existsSync(path) ? new Response(readFileSync(path)) : new Response('', { status: 404 })
        }
        const headers = Object.fromEntries(new Headers(init.headers).entries())
        const result = admin.handle({ method: init.method ?? 'GET', action: url.pathname.split('/').at(-1)!, headers: { ...headers, host: 'localhost:5173' }, remoteAddress: '127.0.0.1', body: init.body ? JSON.parse(String(init.body)) : undefined })
        return new Response(JSON.stringify(result.json), { status: result.status })
      })
      setLocalMode(true)
      await localLogin(password)
      const backup = await createStoreBackup()
      await deleteProduct(store.products[0].id)
      expect(existsSync(join(root, 'public/media/local-test.webp'))).toBe(false)
      await restoreStoreBackup(backup, await readStoreAt())
      const restored = JSON.parse(readFileSync(join(root, 'public/content/store.json'), 'utf8')) as StoreData
      expect(restored.products[0].id).toBe(store.products[0].id)
      expect(await readStoredPhoto(restored.products[0].images[0])).toEqual(bytes)
      await localLogout()
    } finally { rmSync(root, { recursive: true, force: true }) }
  })

  it('backs up uploaded bytes and restores deleted products and photos in one commit', async () => {
    const { store, fake, bytes } = setup()
    const backup = await createStoreBackup()
    expect(backup.photos).toHaveLength(1)
    expect(backup.store.products).toEqual(store.products)
    expect(await parseStoreBackup(JSON.stringify(backup))).toEqual(backup)
    await deleteProduct(store.products[0].id)
    const count = fake.history.length
    const current = await readStoreAt()
    expect(await restoreStoreBackup(backup, current)).toBe(true)
    expect(fake.history.length).toBe(count + 1)
    const restored = await readStoreAt()
    expect(restored.products[0].id).toBe(store.products[0].id)
    expect(await readStoredPhoto(restored.products[0].images[0])).toEqual(bytes)
    expect(restored.settings).toEqual(store.settings)
    expect(pendingCount()).toBe(0)
  })
  it('keeps unchanged photo paths and refuses stale review or tampered data', async () => {
    const { store, fake } = setup()
    const backup = await createStoreBackup()
    const bad = structuredClone(backup)
    bad.photos[0].base64 = 'YQ=='
    await expect(parseStoreBackup(JSON.stringify(bad))).rejects.toThrow(/checksum/)
    await expect(parseStoreBackup(JSON.stringify({ ...backup, photos: [] }))).rejects.toThrow(/missing referenced photos/)
    await updateProduct(store.products[0].id, { name: 'Edited after backup' })
    const head = fake.headSha()
    await expect(restoreStoreBackup(backup, store)).rejects.toThrow(/changed after/)
    expect(fake.headSha()).toBe(head)
    await restoreStoreBackup(backup, await readStoreAt())
    expect((await readStoreAt()).products[0].images).toEqual(['media/backup.webp'])
    expect(pendingCount()).toBe(0)
  })
})
