import { commitChange, isLocalMode, readStoreAt, readStoredPhoto } from './github'
import { discardPending, registerPending } from './pending-images'
import { mapStoreImages } from './store'
import type { StoreData } from './types'

import { checkStore, photoPaths, encode, decode, digest, parseStoreBackup, MAX_IMAGE_BYTES, type StoreBackup } from './backup-format'
export { parseStoreBackup, type StoreBackup } from './backup-format'

const MAX_LOCAL_RESTORE_BYTES = 38 * 1024 * 1024

async function fetchPhoto(path: string): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = await readStoredPhoto(path)
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) throw new Error('Photo is empty or exceeds 6 MB: ' + path)
  return bytes
}

export async function createStoreBackup(): Promise<StoreBackup> {
  const store = await readStoreAt()
  checkStore(store)
  const photos: StoreBackup['photos'] = []
  for (const path of photoPaths(store)) {
    const bytes = await fetchPhoto(path)
    photos.push({ path, base64: encode(bytes), sha256: await digest(bytes) })
  }
  if (JSON.stringify(await readStoreAt()) !== JSON.stringify(store)) throw new Error('The catalogue changed during backup. Try again.')
  return { version: 1, created_at: new Date().toISOString(), store, photos }
}

function imageType(path: string): string {
  if (path.endsWith('.webp')) return 'image/webp'
  if (path.endsWith('.png')) return 'image/png'
  return 'image/jpeg'
}

/** Restore in one save, using unchanged existing images and uploading missing ones. */
export async function restoreStoreBackup(backup: StoreBackup, expected: StoreData): Promise<boolean> {
  const checked = await parseStoreBackup(JSON.stringify(backup))
  const currentPaths = new Set(photoPaths(expected))
  const pending = new Map<string, string>()
  let uploadBytes = 0
  try {
    for (const photo of checked.photos) {
      if (currentPaths.has(photo.path)) {
        try {
          if (await digest(await fetchPhoto(photo.path)) === photo.sha256) continue
        } catch { /* Use the verified backup when the current image cannot be read. */ }
      }
      uploadBytes += photo.base64.length
      const bytes = decode(photo.base64)
      const file = new File([bytes], photo.path.slice('media/'.length), { type: imageType(photo.path) })
      pending.set(photo.path, registerPending(file))
    }
    const replacement = mapStoreImages(checked.store, (path) => pending.get(path) ?? path)
    if (isLocalMode() && uploadBytes + new TextEncoder().encode(JSON.stringify(replacement)).length > MAX_LOCAL_RESTORE_BYTES) {
      throw new Error('This restore exceeds the local server request limit. Use the large-backup restore command in your private guide.')
    }
    const result = await commitChange('Restore catalogue backup', (draft) => {
      if (JSON.stringify(draft) !== JSON.stringify(expected)) throw new Error('The catalogue changed after you reviewed the backup. Review it again before restoring.')
      Object.keys(draft).forEach((key) => Reflect.deleteProperty(draft, key))
      for (const [key, value] of Object.entries(structuredClone(replacement))) {
        Object.defineProperty(draft, key, { value, enumerable: true, writable: true, configurable: true })
      }
    })
    return result.changed
  } finally {
    const urls = [...pending.values()]
    discardPending(urls)
    urls.forEach((url) => URL.revokeObjectURL(url))
  }
}
