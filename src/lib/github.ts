/**
 * Talks to the GitHub API with the owner's token.
 *
 * The token goes ONLY to https://api.github.com (the address below is fixed in code), and is never
 * logged or put in a URL. A save is one Git commit that changes public/content/store.json and the
 * photos in public/media, so the site rebuilds and goes live by itself.
 */
import { mapImagesAsync } from './blocks'
import { MEDIA_DIR, STORE_FILE, ContentError, collectImageRefs, isMediaRef, validateStore } from './content-rules'
import { forgetPending, getPending, isPending } from './pending-images'
import type { StoreData } from './types'

export const GITHUB_API = 'https://api.github.com'
export const RAW_HOST = 'https://raw.githubusercontent.com'
const TIMEOUT_MS = 30_000

export type GitHubErrorCode = 'bad-token' | 'forbidden' | 'rate-limit' | 'not-found' | 'conflict' | 'invalid' | 'network' | 'other'

export class GitHubError extends Error {
  status: number
  code: GitHubErrorCode
  constructor(code: GitHubErrorCode, status: number, message: string) {
    super(message)
    this.name = 'GitHubError'
    this.code = code
    this.status = status
  }
}

/** The signed-in person is not the owner of the repository. */
export class NotOwnerError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'NotOwnerError'
  }
}

export interface RepoRef {
  owner: string
  name: string
  branch: string
}

export interface GitHubUser {
  login: string
  name: string | null
  avatarUrl: string
}

// ------------------------------------------------------------------ the current login (kept in memory)

let session: { token: string; repo: RepoRef } | null = null

export function setGitHubSession(next: { token: string; repo: RepoRef } | null): void {
  session = next
}

export function getGitHubSession(): { token: string; repo: RepoRef } | null {
  return session
}

function requireSession() {
  if (!session) throw new GitHubError('bad-token', 401, 'You are not signed in. Open the admin page and sign in with your GitHub token.')
  return session
}

// ------------------------------------------------------------------ low-level request

/** AbortSignal.timeout does not exist in older browsers (Safari before 16), so fall back by hand. */
function timeoutSignal(ms: number): AbortSignal {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms)
  const controller = new AbortController()
  setTimeout(() => controller.abort(), ms)
  return controller.signal
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH'
  body?: unknown
  token?: string
  accept?: string
  binary?: boolean
  /** For the final branch update: a 422 means "someone else committed first". */
  conflictOn422?: boolean
}

export async function gh<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
  const token = options.token ?? requireSession().token
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: options.accept ?? 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  }
  let body: string | undefined
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }

  let res: Response
  try {
    res = await fetch(`${GITHUB_API}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body,
      cache: 'no-store',
      signal: timeoutSignal(TIMEOUT_MS),
    })
  } catch {
    throw new GitHubError('network', 0, 'Could not reach GitHub. Check your internet connection and try again.')
  }

  if (res.ok) {
    if (res.status === 204) return undefined as T
    if (options.binary) return (await res.arrayBuffer()) as T
    const type = res.headers.get('content-type') ?? ''
    return (type.includes('json') && !options.accept?.includes('raw') ? await res.json() : await res.text()) as T
  }

  let message = ''
  try {
    const data = (await res.clone().json()) as { message?: string }
    message = data.message ?? ''
  } catch {
    /* not JSON */
  }
  const rateLimited = res.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(message)
  if (res.status === 401) throw new GitHubError('bad-token', 401, message || 'Bad credentials')
  if (res.status === 403 || res.status === 429) {
    throw new GitHubError(rateLimited || res.status === 429 ? 'rate-limit' : 'forbidden', res.status, message || 'Forbidden')
  }
  if (res.status === 404) throw new GitHubError('not-found', 404, message || 'Not found')
  if (res.status === 409 || (res.status === 422 && options.conflictOn422)) throw new GitHubError('conflict', res.status, message || 'Conflict')
  if (res.status === 422) throw new GitHubError('invalid', 422, message || 'Validation failed')
  throw new GitHubError('other', res.status, message || `GitHub answered ${res.status}`)
}

// ------------------------------------------------------------------ who is signed in

interface ApiRepo {
  full_name: string
  default_branch: string
  private: boolean
  owner: { login: string; type?: string }
  permissions?: { admin?: boolean; push?: boolean; pull?: boolean }
}

export function parseRepoName(value: string): { owner: string; name: string } | null {
  const m = /^\s*(?:https?:\/\/github\.com\/)?([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?\/?\s*$/.exec(value)
  return m ? { owner: m[1], name: m[2] } : null
}

/**
 * Check the token and that its person OWNS the repository. Anyone else, including people who were
 * given write access, is refused: the admin panel is for the owner only.
 */
export async function verifyOwner(token: string, repoName: string): Promise<{ user: GitHubUser; repo: RepoRef }> {
  const parsed = parseRepoName(repoName)
  if (!parsed) throw new GitHubError('not-found', 404, 'The repository name must look like owner/name.')
  const viewer = await gh<{ login: string; name: string | null; avatar_url: string }>('/user', { token })
  const repo = await gh<ApiRepo>(`/repos/${parsed.owner}/${parsed.name}`, { token })
  if (repo.owner.login.toLowerCase() !== viewer.login.toLowerCase()) {
    throw new NotOwnerError(
      `Only the owner of this site can use the admin panel. You are signed in as ${viewer.login}, but the repository belongs to ${repo.owner.login}.`,
    )
  }
  if (repo.permissions && repo.permissions.push === false) {
    throw new GitHubError('forbidden', 403, 'This token can only read the repository. Create a token with "Contents: Read and write".')
  }
  // Repository permissions describe the account. A fine-grained token can have less access.
  // Reuse the existing store bytes to verify Contents: write without changing a file or branch.
  const base = `/repos/${repo.owner.login}/${parsed.name}`
  const content = await gh<string>(`${base}/contents/${STORE_FILE}`, { token, accept: 'application/vnd.github.raw+json' })
  await gh(`${base}/git/blobs`, { method: 'POST', token, body: { content, encoding: 'utf-8' } })
  return {
    user: { login: viewer.login, name: viewer.name, avatarUrl: viewer.avatar_url },
    repo: { owner: repo.owner.login, name: parsed.name, branch: repo.default_branch },
  }
}

// ------------------------------------------------------------------ reading the store

export function rawMediaPrefix(repo?: RepoRef): string {
  if (!repo && isLocalMode()) return `${import.meta.env.BASE_URL}media/` // served by the dev server from public/media
  const r = repo ?? requireSession().repo
  return `${RAW_HOST}/${r.owner}/${r.name}/${r.branch}/${MEDIA_DIR}/`
}

/** The store as it is in the repository right now (photo paths still in stored form: media/x.webp). */
export async function readStoreAt(ref?: string): Promise<StoreData> {
  if (import.meta.env.DEV && localMode) return (await import('./local-admin')).localRead()
  const { repo } = requireSession()
  let text: string
  try {
    text = await gh<string>(`/repos/${repo.owner}/${repo.name}/contents/${STORE_FILE}?ref=${encodeURIComponent(ref ?? repo.branch)}`, {
      accept: 'application/vnd.github.raw+json',
    })
  } catch (e) {
    if (e instanceof GitHubError && e.code === 'not-found') {
      throw new GitHubError('not-found', 404, `The file ${STORE_FILE} was not found in the repository. Check the repository name and that the project was pushed.`)
    }
    throw e
  }
  try {
    return JSON.parse(text) as StoreData
  } catch {
    throw new ContentError([`${STORE_FILE} in the repository is not valid JSON. Fix it on github.com, then try again.`])
  }
}

/** Read an uploaded photo through the same trusted API as catalogue data. */
export async function readStoredPhoto(path: string): Promise<Uint8Array<ArrayBuffer>> {
  if (!isMediaRef(path)) throw new ContentError(['Invalid stored photo address.'])
  if (import.meta.env.DEV && localMode) {
    const response = await fetch(storedToRaw(path), { cache: 'no-store', signal: timeoutSignal(TIMEOUT_MS) })
    if (!response.ok) throw new Error('Could not read photo ' + path + '.')
    return new Uint8Array(await response.arrayBuffer())
  }
  const { repo } = requireSession()
  const bytes = await gh<ArrayBuffer>('/repos/' + repo.owner + '/' + repo.name + '/contents/public/' + path + '?ref=' + encodeURIComponent(repo.branch), {
    accept: 'application/vnd.github.raw+json', binary: true,
  })
  return new Uint8Array(bytes)
}

/** Photo file names that currently exist in the repository. */
async function listMedia(ref: string): Promise<Set<string>> {
  const { repo } = requireSession()
  try {
    const items = await gh<{ name: string; type: string }[]>(`/repos/${repo.owner}/${repo.name}/contents/${MEDIA_DIR}?ref=${encodeURIComponent(ref)}`)
    return new Set(items.filter((i) => i.type === 'file').map((i) => i.name))
  } catch (e) {
    if (e instanceof GitHubError && e.code === 'not-found') return new Set()
    throw e
  }
}

// ------------------------------------------------------------------ converting photo addresses

/** Stored form (media/x.webp) -> something an <img> can load right now. */
export function storedToRaw(value: string, repo?: RepoRef): string {
  return isMediaRef(value) ? `${rawMediaPrefix(repo)}${value.slice('media/'.length)}` : value
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  return btoa(binary)
}

const EXT_BY_TYPE: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' }

// ------------------------------------------------------------------ saving

export interface CommitResult {
  store: StoreData
  commitSha: string
  commitUrl: string
  /** False when nothing changed, so no commit was made. */
  changed: boolean
}

const serialize = (store: StoreData) => `${JSON.stringify(store, null, 2)}\n`

/** Turn every photo address in the store into its stored form (media/x.webp), using `toStored`. */
async function convertPhotos(next: StoreData, toStored: (value: string) => Promise<string>): Promise<void> {
  // The same pending photo used twice (it should not happen) must become the same file.
  const converted = new Map<string, string>()
  const convert = async (value: string | null): Promise<string | null> => {
    if (!value) return value
    if (!converted.has(value)) converted.set(value, await toStored(value))
    return converted.get(value)!
  }
  next.settings.logo_url = await convert(next.settings.logo_url)
  next.settings.banner_url = await convert(next.settings.banner_url)
  for (const c of next.categories) c.image_url = await convert(c.image_url)
  for (const p of next.products) {
    const images: string[] = []
    for (const image of p.images) images.push((await convert(image)) as string)
    p.images = images
  }
  for (const page of next.pages ?? []) {
    for (const block of page.blocks) {
      await mapImagesAsync(block.props, async (image) => (await convert(image)) as string)
    }
  }
}

// ------------------------------------------------------------------ local mode (npm run dev only)

let localMode = false

/** Switch the admin to the local files (only possible on the dev server). */
export function setLocalMode(on: boolean): void {
  localMode = on && import.meta.env.DEV
}

export function isLocalMode(): boolean {
  return import.meta.env.DEV && localMode
}

async function commitLocal(mutate: (draft: StoreData) => void): Promise<CommitResult> {
  const { localSnapshot, localSave } = await import('./local-admin')
  const { store: before, revision } = await localSnapshot()
  const next = structuredClone(before)
  mutate(next)

  const files: { name: string; base64: string }[] = []
  const usedPending: string[] = []
  const toStored = async (value: string): Promise<string> => {
    if (isMediaRef(value)) return value
    if (isPending(value)) {
      const file = getPending(value)!
      const ext = EXT_BY_TYPE[file.type]
      if (!ext) throw new ContentError(['Only WebP, JPEG and PNG photos can be saved.'])
      const name = `${crypto.randomUUID()}.${ext}`
      files.push({ name, base64: toBase64(new Uint8Array(await file.arrayBuffer())) })
      usedPending.push(value)
      return `media/${name}`
    }
    const own = `${import.meta.env.BASE_URL}media/`
    if (value.startsWith(own)) return `media/${value.slice(own.length)}`
    return value
  }
  await convertPhotos(next, toStored)

  const problems = validateStore(next)
  if (problems.length > 0) throw new ContentError(problems)

  const stillUsed = new Set(collectImageRefs(next))
  const removed = [...new Set(collectImageRefs(before).filter((r) => isMediaRef(r) && !stillUsed.has(r)))].map((r) => r.slice('media/'.length))

  const changed = serialize(next) !== serialize(before) || files.length > 0 || removed.length > 0
  if (!changed) return { store: next, commitSha: '', commitUrl: '', changed: false }

  await localSave(revision, next, files, removed)
  forgetPending(usedPending)
  return { store: next, commitSha: '', commitUrl: '', changed: true }
}

/**
 * Apply a change and save it as ONE commit.
 * `mutate` edits a copy of the store as it is in the repo right now. Photos may be given as
 * temporary blob: addresses, raw.githubusercontent.com addresses or media/ paths; they are
 * normalised here. Retries (up to 3 times) when something else was committed in between.
 */
export async function commitChange(message: string, mutate: (draft: StoreData) => void): Promise<CommitResult> {
  if (import.meta.env.DEV && localMode) return commitLocal(mutate)
  const uploaded = new Map<string, string>() // pending blob URL -> blob sha, reused if we retry
  let lastError: unknown
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await attemptCommit(message, mutate, uploaded)
    } catch (e) {
      lastError = e
      if (e instanceof GitHubError && e.code === 'conflict') continue
      throw e
    }
  }
  throw lastError
}

async function attemptCommit(message: string, mutate: (draft: StoreData) => void, uploaded: Map<string, string>): Promise<CommitResult> {
  const { repo } = requireSession()
  const base = `/repos/${repo.owner}/${repo.name}`

  const ref = await gh<{ object: { sha: string } }>(`${base}/git/ref/heads/${repo.branch}`)
  const headSha = ref.object.sha
  const headCommit = await gh<{ tree: { sha: string } }>(`${base}/git/commits/${headSha}`)

  const before = await readStoreAt(headSha)
  const next = structuredClone(before)
  mutate(next)

  // Turn every photo into its stored form, uploading the new ones.
  const newFiles: { path: string; sha: string }[] = []
  const usedPending: string[] = []
  const toStored = async (value: string): Promise<string> => {
    if (isMediaRef(value)) return value
    if (isPending(value)) {
      const file = getPending(value)!
      const ext = EXT_BY_TYPE[file.type]
      if (!ext) throw new ContentError(['Only WebP, JPEG and PNG photos can be saved.'])
      let sha = uploaded.get(value)
      if (!sha) {
        const bytes = new Uint8Array(await file.arrayBuffer())
        const blob = await gh<{ sha: string }>(`${base}/git/blobs`, { method: 'POST', body: { content: toBase64(bytes), encoding: 'base64' } })
        sha = blob.sha
        uploaded.set(value, sha)
      }
      const name = `${crypto.randomUUID()}.${ext}`
      newFiles.push({ path: `${MEDIA_DIR}/${name}`, sha })
      usedPending.push(value)
      return `media/${name}`
    }
    const prefix = rawMediaPrefix(repo)
    if (value.startsWith(prefix)) return `media/${value.slice(prefix.length)}`
    const own = `${import.meta.env.BASE_URL}media/`
    if (value.startsWith(own)) return `media/${value.slice(own.length)}`
    return value // https link (validated below) or something invalid (rejected below)
  }

  await convertPhotos(next, toStored)

  const problems = validateStore(next)
  if (problems.length > 0) throw new ContentError(problems)

  // Photos that nothing uses any more get deleted in the same commit (only if they exist).
  const stillUsed = new Set(collectImageRefs(next))
  const wasUsed = collectImageRefs(before).filter((r) => isMediaRef(r) && !stillUsed.has(r))
  const newPaths = new Set(newFiles.map((f) => f.path))
  const existingRefs = [...stillUsed].filter((ref) => isMediaRef(ref) && !newPaths.has('public/' + ref))
  const existing = existingRefs.length || wasUsed.length ? await listMedia(headSha) : new Set<string>()
  // A large directory listing can omit files. Confirm absent names individually before rejecting or removing.
  async function photoExists(ref: string): Promise<boolean> {
    const name = ref.slice('media/'.length)
    if (existing.has(name)) return true
    try {
      await gh(base + '/contents/public/' + ref + '?ref=' + encodeURIComponent(headSha))
      existing.add(name)
      return true
    } catch (e) {
      if (e instanceof GitHubError && e.code === 'not-found') return false
      throw e
    }
  }
  for (const ref of existingRefs) {
    if (!await photoExists(ref)) throw new ContentError(['Referenced photo is missing: ' + ref])
  }
  const removed: string[] = []
  for (const ref of new Set(wasUsed)) if (await photoExists(ref)) removed.push(ref)

  const changed = serialize(next) !== serialize(before) || newFiles.length > 0 || removed.length > 0
  if (!changed) return { store: next, commitSha: headSha, commitUrl: '', changed: false }

  const entries: Record<string, unknown>[] = [{ path: STORE_FILE, mode: '100644', type: 'blob', content: serialize(next) }]
  for (const f of newFiles) entries.push({ path: f.path, mode: '100644', type: 'blob', sha: f.sha })
  for (const r of removed) entries.push({ path: `${MEDIA_DIR}/${r.slice('media/'.length)}`, mode: '100644', type: 'blob', sha: null })

  const tree = await gh<{ sha: string }>(`${base}/git/trees`, { method: 'POST', body: { base_tree: headCommit.tree.sha, tree: entries } })
  const commit = await gh<{ sha: string; html_url?: string }>(`${base}/git/commits`, {
    method: 'POST',
    body: { message, tree: tree.sha, parents: [headSha] },
  })
  await gh(`${base}/git/refs/heads/${repo.branch}`, { method: 'PATCH', body: { sha: commit.sha, force: false }, conflictOn422: true })

  forgetPending(usedPending)
  return {
    store: next,
    commitSha: commit.sha,
    commitUrl: commit.html_url ?? `https://github.com/${repo.owner}/${repo.name}/commit/${commit.sha}`,
    changed: true,
  }
}

/** The page where the owner can watch the site being rebuilt after a save. */
export function actionsUrl(repo: RepoRef | null = session?.repo ?? null): string | null {
  return repo ? `https://github.com/${repo.owner}/${repo.name}/actions` : null
}

/** Link that opens GitHub's "create token" form, already filled in for this site. */
export function tokenCreationUrl(owner?: string): string {
  const q = new URLSearchParams({
    name: 'Store admin panel',
    description: 'Lets the admin panel of my store save products and photos. Only this repository, Contents: write.',
    expires_in: '90',
    contents: 'write',
  })
  if (owner) q.set('target_name', owner)
  return `https://github.com/settings/personal-access-tokens/new?${q.toString().replace(/\+/g, '%20')}`
}
