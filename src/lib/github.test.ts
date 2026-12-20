// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ContentError } from './content-rules'
import {
  actionsUrl,
  commitChange,
  GitHubError,
  NotOwnerError,
  parseRepoName,
  rawMediaPrefix,
  readStoreAt,
  setGitHubSession,
  tokenCreationUrl,
  verifyOwner,
} from './github'
import { isPending, registerPending } from './pending-images'
// @ts-expect-error plain .mjs fixture without type declarations
import { createFakeGitHub, GOOD_TOKEN, OWNER, REPO } from '../../scripts/test-fixtures/fake-github.mjs'

type Fake = ReturnType<typeof createFakeGitHub>
const repo = { owner: OWNER, name: REPO, branch: 'main' }
const NAME = `${OWNER}/${REPO}`

let fake: Fake
function setup(options: Record<string, unknown> = {}) {
  fake = createFakeGitHub(options)
  vi.stubGlobal('fetch', fake.fetch)
  setGitHubSession({ token: GOOD_TOKEN, repo })
  return fake
}

beforeEach(() => {
  setup()
})
afterEach(() => {
  vi.unstubAllGlobals()
  setGitHubSession(null)
})

const photo = (bytes = [1, 2, 3, 4], type = 'image/webp') => new File([new Uint8Array(bytes)], 'p.webp', { type })

describe('verifyOwner (who may open the admin panel)', () => {
  it('lets the owner in', async () => {
    const before = fake.headSha()
    const r = await verifyOwner(GOOD_TOKEN, NAME)
    expect(r.user.login).toBe('owner')
    expect(r.repo).toEqual(repo)
    expect(fake.headSha()).toBe(before)
    expect(fake.calls.filter((c: { method: string }) => c.method !== 'GET')).toEqual([
      expect.objectContaining({ method: 'POST', url: expect.stringMatching(/\/git\/blobs$/) }),
    ])
  })

  it('refuses a collaborator who has write access but does not own the repository', async () => {
    await expect(verifyOwner('fake_friend_collaborator_token', NAME)).rejects.toBeInstanceOf(NotOwnerError)
    await expect(verifyOwner('fake_friend_collaborator_token', NAME)).rejects.toThrow(/Only the owner/)
  })

  it('refuses any other GitHub account', async () => {
    await expect(verifyOwner('fake_stranger_token', NAME)).rejects.toBeInstanceOf(NotOwnerError)
  })

  it('refuses the owner\'s own read-only token', async () => {
    const e = await verifyOwner('fake_owner_read_only_token', NAME).catch((x) => x)
    expect(e).toBeInstanceOf(GitHubError)
    expect(e.code).toBe('forbidden')
  })

  it('explains a wrong token, a wrong repository and a bad name', async () => {
    expect((await verifyOwner('fake_made_up_token', NAME).catch((x) => x)).code).toBe('bad-token')
    expect((await verifyOwner(GOOD_TOKEN, 'owner/other-repo').catch((x) => x)).code).toBe('not-found')
    expect((await verifyOwner(GOOD_TOKEN, 'not a repo').catch((x) => x)).code).toBe('not-found')
  })

  it('compares owner names without caring about capital letters', async () => {
    const fakeUpper = setup()
    const original = fakeUpper.fetch
    vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
      const res = await original(input, init)
      if (String(input).endsWith('/user')) return new Response(JSON.stringify({ login: 'OWNER', name: null, avatar_url: '' }), { status: 200, headers: { 'content-type': 'application/json' } })
      return res
    })
    expect((await verifyOwner(GOOD_TOKEN, NAME)).user.login).toBe('OWNER')
  })

  it('reports a lost connection and a rate limit clearly', async () => {
    setup({ offline: true })
    expect((await verifyOwner(GOOD_TOKEN, NAME).catch((x) => x)).code).toBe('network')
    setup({ rateLimited: true })
    expect((await verifyOwner(GOOD_TOKEN, NAME).catch((x) => x)).code).toBe('rate-limit')
  })
})

describe('parseRepoName', () => {
  it('reads owner/name and a pasted GitHub address', () => {
    expect(parseRepoName('owner/my-store')).toEqual({ owner: 'owner', name: 'my-store' })
    expect(parseRepoName('https://github.com/owner/my-store.git')).toEqual({ owner: 'owner', name: 'my-store' })
    expect(parseRepoName('owner/owner.github.io')).toEqual({ owner: 'owner', name: 'owner.github.io' })
    for (const bad of ['', 'owner', 'owner/', '/x', 'a b/c', 'owner/a/b']) expect(parseRepoName(bad), bad).toBeNull()
  })
})

describe('commitChange: one save is one commit', () => {
  it('adds a product in exactly one commit that changes only store.json', async () => {
    const before = fake.history.length
    const r = await commitChange('Add product: Mug', (d) => {
      d.products.push({ ...d.products[0], id: 'new-1', slug: 'mug', name: 'Mug' })
    })
    expect(r.changed).toBe(true)
    expect(fake.history.length).toBe(before + 1)
    expect(fake.commitMessage(fake.headSha())).toBe('Add product: Mug')
    expect(fake.commitParents(fake.headSha())).toEqual([fake.history[before - 1]])
    expect(fake.diff(fake.headSha())).toEqual({ added: [], changed: ['public/content/store.json'], removed: [] })
    expect(fake.readStore().products.some((p: { slug: string }) => p.slug === 'mug')).toBe(true)
    expect(r.commitUrl).toContain(fake.headSha())
  })

  it('writes readable JSON ending with a newline, and keeps non-English text intact', async () => {
    await commitChange('Rename', (d) => {
      d.settings.site_name = 'Chai Ghar ₹ 🍵'
    })
    const text = fake.readText('public/content/store.json') as string
    expect(text.endsWith('}\n')).toBe(true)
    expect(text).toContain('\n  "settings": {')
    expect(JSON.parse(text).settings.site_name).toBe('Chai Ghar ₹ 🍵')
  })

  it('makes no commit when nothing changed', async () => {
    const head = fake.headSha()
    const r = await commitChange('Nothing', () => {})
    expect(r.changed).toBe(false)
    expect(fake.headSha()).toBe(head)
  })

  it('does not commit when a rule is broken', async () => {
    const head = fake.headSha()
    const e = await commitChange('Bad', (d) => (d.products[0].slug = 'Bad Slug')).catch((x) => x)
    expect(e).toBeInstanceOf(ContentError)
    expect(e.message).toMatch(/slug must be lowercase/)
    expect(fake.headSha()).toBe(head)
  })

  it('does not commit when the change function itself refuses', async () => {
    const head = fake.headSha()
    await expect(commitChange('x', () => { throw new Error('Not allowed') })).rejects.toThrow('Not allowed')
    expect(fake.headSha()).toBe(head)
  })
})

describe('commitChange: photos', () => {
  it('saves a new photo and the data in the same commit', async () => {
    const url = registerPending(photo([9, 8, 7, 6]))
    expect(isPending(url)).toBe(true)
    await commitChange('Add product with photo', (d) => {
      d.products.push({ ...d.products[0], id: 'new-2', slug: 'vase', name: 'Vase', images: [url] })
    })
    const d = fake.diff(fake.headSha())
    expect(d.changed).toEqual(['public/content/store.json'])
    expect(d.added).toHaveLength(1)
    expect(d.added[0]).toMatch(/^public\/media\/[0-9a-f-]{36}\.webp$/)
    expect(Array.from(fake.readBytes(d.added[0]))).toEqual([9, 8, 7, 6])
    const stored = fake.readStore().products.find((p: { slug: string }) => p.slug === 'vase')
    expect(stored.images).toEqual([`media/${d.added[0].split('/').pop()}`])
    expect(isPending(url)).toBe(false) // no longer tracked once it is saved
  })

  it('deletes photos nothing uses any more, in the same commit', async () => {
    const url = registerPending(photo())
    await commitChange('Add logo', (d) => (d.settings.logo_url = url))
    const logoRef = fake.readStore().settings.logo_url as string
    expect(logoRef).toMatch(/^media\/.+\.webp$/)

    const replacement = registerPending(photo([5, 5, 5]))
    await commitChange('Replace logo', (d) => (d.settings.logo_url = replacement))
    const d = fake.diff(fake.headSha())
    expect(d.removed).toEqual([`public/${logoRef}`])
    expect(d.added).toHaveLength(1)
    expect(fake.paths()).not.toContain(`public/${logoRef}`)
  })

  it('keeps a photo that is still used somewhere else', async () => {
    const url = registerPending(photo())
    await commitChange('Add', (d) => {
      d.categories[0].image_url = url
    })
    const ref = fake.readStore().categories[0].image_url as string
    await commitChange('Use it on a product too', (d) => {
      d.products[0].images = [ref]
    })
    await commitChange('Remove it from the category', (d) => {
      d.categories[0].image_url = null
    })
    expect(fake.paths()).toContain(`public/${ref}`) // the product still uses it
  })

  it('understands photo addresses the admin page shows (raw.githubusercontent.com)', async () => {
    const url = registerPending(photo())
    await commitChange('Add', (d) => (d.settings.banner_url = url))
    const ref = fake.readStore().settings.banner_url as string
    const shown = `${rawMediaPrefix(repo)}${ref.slice('media/'.length)}`
    await commitChange('Edit with the shown address', (d) => {
      d.settings.banner_url = shown
      d.settings.tagline = 'edited'
    })
    expect(fake.readStore().settings.banner_url).toBe(ref)
    expect(fake.diff(fake.headSha()).removed).toEqual([])
  })

  it('refuses missing referenced photos before committing', async () => {
    const head = fake.headSha()
    await expect(commitChange('Missing photo', (d) => { d.settings.logo_url = 'media/ghost.webp' })).rejects.toThrow(/Referenced photo is missing/)
    expect(fake.headSha()).toBe(head)
  })

  it('never deletes a photo file that is not there (GitHub would refuse the whole commit)', async () => {
    const store = fake.readStore()
    store.settings.logo_url = 'media/ghost.webp'
    setup({ storeText: JSON.stringify(store) })
    await commitChange('Remove the reference', (d) => {
      d.settings.logo_url = null
    })
    expect(fake.readStore().settings.logo_url).toBeNull()
  })

  it('refuses a photo type it cannot store, and an unsafe address', async () => {
    const gif = registerPending(photo([1], 'image/gif'))
    expect((await commitChange('x', (d) => (d.settings.logo_url = gif)).catch((e) => e)).message).toMatch(/Only WebP, JPEG and PNG/)
    const e = await commitChange('x', (d) => (d.settings.logo_url = 'javascript:alert(1)')).catch((x) => x)
    expect(e).toBeInstanceOf(ContentError)
  })

  it('uses the same new file when the same photo appears twice', async () => {
    const url = registerPending(photo([7]))
    await commitChange('Twice', (d) => {
      d.products[0].images = [url]
      d.categories[0].image_url = url
    })
    expect(fake.diff(fake.headSha()).added).toHaveLength(1)
    const s = fake.readStore()
    expect(s.products[0].images[0]).toBe(s.categories[0].image_url)
  })
})

describe('commitChange: conflicts', () => {
  it('tries again when something else was committed in between, and keeps both changes', async () => {
    setup({ interfereOnce: true })
    const mutate = vi.fn((d) => {
      d.settings.tagline = 'mine'
    })
    const r = await commitChange('Mine', mutate)
    expect(r.changed).toBe(true)
    expect(mutate).toHaveBeenCalledTimes(2) // re-applied on top of the other commit
    expect(fake.history.length).toBe(3) // initial + the other person's + mine
    expect(fake.paths()).toContain('NOTES.md') // the other person's file survived
    expect(fake.readStore().settings.tagline).toBe('mine')
  })

  it('gives up with a clear error after 3 conflicts', async () => {
    setup({ interfereAlways: true })
    const e = await commitChange('Mine', (d) => (d.settings.tagline = 'x')).catch((err) => err)
    expect(e).toBeInstanceOf(GitHubError)
    expect(e.code).toBe('conflict')
    expect(fake.readStore().settings.tagline).not.toBe('x')
  })
})

describe('commitChange: errors', () => {
  it('needs a signed-in session', async () => {
    setGitHubSession(null)
    const e = await commitChange('x', () => {}).catch((err) => err)
    expect(e.code).toBe('bad-token')
  })

  it('a collaborator\'s token cannot write (GitHub says so)', async () => {
    setGitHubSession({ token: 'fake_stranger_token', repo })
    const e = await commitChange('x', (d) => (d.settings.tagline = 'hack')).catch((err) => err)
    expect(e).toBeInstanceOf(GitHubError)
    expect(fake.readStore().settings.tagline).not.toBe('hack')
  })

  it('a revoked or expired token', async () => {
    setGitHubSession({ token: 'fake_revoked_token', repo })
    expect((await commitChange('x', () => {}).catch((err) => err)).code).toBe('bad-token')
  })

  it('explains a missing store file', async () => {
    const f = createFakeGitHub({ storeText: '' })
    vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
      if (String(input).includes('/contents/public/content/store.json')) return new Response('{"message":"Not Found"}', { status: 404, headers: { 'content-type': 'application/json' } })
      return f.fetch(input, init)
    })
    const e = await readStoreAt().catch((err) => err)
    expect(e.message).toMatch(/store\.json was not found/)
  })

  it('explains a damaged store file instead of overwriting it', async () => {
    setup({ storeText: '{ not json' })
    const e = await commitChange('x', () => {}).catch((err) => err)
    expect(e).toBeInstanceOf(ContentError)
    expect(e.message).toMatch(/not valid JSON/)
  })
})

describe('the token stays safe', () => {
  it('is sent only to api.github.com, in a header, never in an address', async () => {
    await commitChange('Add', (d) => {
      d.settings.tagline = 'secret check'
    })
    await readStoreAt()
    expect(fake.calls.length).toBeGreaterThan(5)
    for (const c of fake.calls as { url: string; headers: Record<string, string> }[]) {
      expect(new URL(c.url).origin).toBe('https://api.github.com')
      expect(c.headers.Authorization).toBe(`Bearer ${GOOD_TOKEN}`)
      expect(c.url).not.toContain(GOOD_TOKEN)
    }
  })
})

describe('helpers', () => {
  it('builds the token page link, pre-filled with only what is needed', () => {
    const url = new URL(tokenCreationUrl('owner'))
    expect(url.origin + url.pathname).toBe('https://github.com/settings/personal-access-tokens/new')
    expect(url.searchParams.get('contents')).toBe('write')
    expect(url.searchParams.get('expires_in')).toBe('90')
    expect(url.searchParams.get('target_name')).toBe('owner')
    expect([...url.searchParams.keys()].sort()).toEqual(['contents', 'description', 'expires_in', 'name', 'target_name'])
    expect(new URL(tokenCreationUrl()).searchParams.has('target_name')).toBe(false)
  })

  it('links to the deploy progress page', () => {
    expect(actionsUrl(repo)).toBe('https://github.com/owner/my-store/actions')
  })
})
