import { collectImageRefs, isMediaRef, validateStore } from './content-rules.ts'
import type { StoreData } from './types.ts'

interface BackupPhoto {
  path: string
  base64: string
  sha256: string
}
export interface StoreBackup {
  version: 1
  created_at: string
  store: StoreData
  photos: BackupPhoto[]
}

export const MAX_IMAGE_BYTES = 6 * 1024 * 1024

export function photoPaths(store: StoreData): string[] {
  return [...new Set(collectImageRefs(store).filter(isMediaRef))]
}

export function checkStore(store: unknown): asserts store is StoreData {
  const problems = validateStore(store)
  if (problems.length) throw new Error(problems[0])
}

export function encode(bytes: Uint8Array): string {
  let binary = ''
  for (let start = 0; start < bytes.length; start += 0x8000) binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000))
  return btoa(binary)
}

export function decode(value: string): Uint8Array<ArrayBuffer> {
  if (value.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4 !== 0) throw new Error('Invalid backup photo encoding.')
  const binary = atob(value)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES || encode(bytes) !== value) throw new Error('Invalid backup photo size or encoding.')
  return bytes
}

export async function digest(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** Validate the entire backup before offering a restore. No writes take place here. */
export async function parseStoreBackup(text: string): Promise<StoreBackup> {
  let value: unknown
  try { value = JSON.parse(text) } catch { throw new Error('The backup is not valid JSON.') }
  if (!value || typeof value !== 'object') throw new Error('Invalid backup format.')
  const data = value as Partial<StoreBackup>
  if (data.version !== 1 || typeof data.created_at !== 'string' || !Number.isFinite(Date.parse(data.created_at)) || !Array.isArray(data.photos)) throw new Error('Unsupported backup format.')
  checkStore(data.store)
  const required = new Set(photoPaths(data.store))
  for (const photo of data.photos) {
    if (!photo || typeof photo.path !== 'string' || !required.delete(photo.path) || typeof photo.base64 !== 'string' || typeof photo.sha256 !== 'string') throw new Error('Missing, repeated or unexpected photo in backup.')
    if (await digest(decode(photo.base64)) !== photo.sha256) throw new Error('Backup photo checksum does not match: ' + photo.path)
  }
  if (required.size) throw new Error('The backup is missing referenced photos.')
  return { version: 1, created_at: data.created_at, store: data.store, photos: data.photos }
}

