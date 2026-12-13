/**
 * Photos the owner picked but has not saved yet. They live only in the browser until "Save":
 * the admin forms show them through a temporary blob: address, and the save step turns each one
 * into a file in the repository (public/media/<id>.webp).
 */
const pending = new Map<string, File>()

/** Remember a compressed photo and return a temporary address the page can show. */
export function registerPending(file: File): string {
  const url = URL.createObjectURL(file)
  pending.set(url, file)
  return url
}

export function isPending(url: string | null | undefined): boolean {
  return Boolean(url) && pending.has(url as string)
}

export function getPending(url: string): File | undefined {
  return pending.get(url)
}

/** Throw away photos that were picked but never saved (form cancelled or photo removed). */
export function discardPending(urls: (string | null | undefined)[]): void {
  for (const url of urls) {
    if (url && pending.delete(url)) URL.revokeObjectURL(url)
  }
}

/** After a successful save the photos are in the repo. The temporary addresses just stop being tracked. */
export function forgetPending(urls: string[]): void {
  for (const url of urls) pending.delete(url)
}

export function pendingCount(): number {
  return pending.size
}
