// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { validateStore } from '../src/lib/content-rules'
import { resolveAdminSegment as appResolve } from '../src/lib/admin-path'
import { checkStoreFiles } from '../vite-plugins/store-plugin'
import {
  containsToken,
  daysUntil,
  findTokensInProject,
  parseArgs,
  repoFromGitConfig,
  repoFromSiteUrl,
  resolveAdminSegment,
  runDoctor,
} from './doctor.mjs'
import { createFakeGitHub, GOOD_TOKEN, OWNER, REPO, SITE } from './test-fixtures/fake-github.mjs'
import { readSampleStore } from './test-fixtures/sample-store.mjs'

type Result = { level: string; title: string; detail?: string; fix?: string }
const rules = { checkStoreFiles, validateStore }
const goodEnv = { VITE_ADMIN_PATH: 'prs-test-9' }

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'doctor-project-'))
  mkdirSync(join(root, 'public', 'content'), { recursive: true })
  mkdirSync(join(root, 'public', 'media'), { recursive: true })
  writeFileSync(join(root, 'public', 'content', 'store.json'), readSampleStore())
  writeFileSync(join(root, '.gitignore'), 'node_modules\n.env\ndocs/\n')
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

function editStore(fn: (s: any) => void) {
  const file = join(root, 'public', 'content', 'store.json')
  const s = JSON.parse(require('node:fs').readFileSync(file, 'utf8'))
  fn(s)
  writeFileSync(file, JSON.stringify(s, null, 2))
  return s
}

async function doctor(opts: { env?: Record<string, string>; args?: Record<string, unknown>; fake?: Record<string, unknown>; token?: string } = {}) {
  const fake = createFakeGitHub(opts.fake ?? {})
  const lines: string[] = []
  const out = await runDoctor({
    root,
    env: opts.env ?? goodEnv,
    args: opts.args ?? {},
    fetch: fake.fetch,
    prompt: async () => opts.token ?? '',
    log: (s: string) => lines.push(s),
    rules,
    now: () => Date.parse('2026-06-01T00:00:00Z'),
  })
  const results = out.results as Result[]
  const find = (re: RegExp) => results.find((r) => re.test(r.title))
  return { ...out, results, fails: results.filter((r) => r.level === 'fail'), warns: results.filter((r) => r.level === 'warn'), find, fake, text: lines.join('\n') }
}

describe('helpers', () => {
  it('reads the repository from the live address', () => {
    expect(repoFromSiteUrl('https://owner.github.io/my-store/')).toEqual({ owner: 'owner', repo: 'my-store', root: false })
    expect(repoFromSiteUrl('owner.github.io/my-store')).toEqual({ owner: 'owner', repo: 'my-store', root: false })
    expect(repoFromSiteUrl('https://owner.github.io/')).toEqual({ owner: 'owner', repo: 'owner.github.io', root: true })
    expect(repoFromSiteUrl('https://example.com/shop/')).toBeNull()
    expect(repoFromSiteUrl('not a url at all')).toBeNull()
  })

  it('reads the repository from the git config', () => {
    const https = '[core]\n\tbare = false\n[remote "origin"]\n\turl = https://github.com/owner/my-store.git\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n'
    expect(repoFromGitConfig(https)).toEqual({ owner: 'owner', repo: 'my-store' })
    expect(repoFromGitConfig('[remote "origin"]\n\turl = git@github.com:owner/my-store.git\n')).toEqual({ owner: 'owner', repo: 'my-store' })
    expect(repoFromGitConfig('[core]\n\tbare = false\n')).toBeNull()
    expect(repoFromGitConfig('[remote "origin"]\n\turl = https://gitlab.com/o/r.git\n')).toBeNull()
  })

  it('reads command-line arguments the way Windows passes them through npm', () => {
    expect(parseArgs(['https://owner.github.io/my-store/', '--token'])).toMatchObject({ site: 'https://owner.github.io/my-store/', token: true, unknown: [] })
    expect(parseArgs(['owner.github.io/my-store'])).toMatchObject({ site: 'owner.github.io/my-store' })
    expect(parseArgs(['--site=https://x.github.io/r/']).site).toBe('https://x.github.io/r/')
    expect(parseArgs(['--help']).help).toBe(true)
    expect(parseArgs(['banana']).unknown).toEqual(['banana'])
  })

  it('counts the days left on a token', () => {
    const now = Date.parse('2026-06-01T00:00:00Z')
    expect(daysUntil('2026-06-11 00:00:00 UTC', now)).toBe(10)
    expect(daysUntil('2026-05-30 00:00:00 UTC', now)).toBe(-2)
    expect(daysUntil(null, now)).toBeNull()
    expect(daysUntil('soon', now)).toBeNull()
  })

  it('recognises GitHub tokens in text', () => {
    expect(containsToken('x = github_pat_' + '11ABCDEFG0abcdefghijklmnopqrstuvwxyz')).toBe(true)
    expect(containsToken('token ghp_' + 'abcdefghijklmnopqrstuvwxyz0123456789')).toBe(true)
    expect(containsToken('github_pat_ is how a token starts')).toBe(false)
    expect(containsToken('just words')).toBe(false)
  })

  it('uses exactly the same admin address rules as the website', () => {
    const warn = console.warn
    console.warn = () => {}
    for (const v of ['prs-test-9', 'Admin-2', '/x9/', '', '  ', 'bad name', 'a/b', '--x', 'x--y', 'a'.repeat(40), 'a'.repeat(41)]) {
      expect(resolveAdminSegment(v).segment, v).toBe(appResolve(v))
    }
    console.warn = warn
  })
})

describe('the project on this PC', () => {
  it('a healthy project passes', async () => {
    const d = await doctor()
    expect(d.fails).toEqual([])
    expect(d.exitCode).toBe(0)
    expect(d.find(/Store data is valid: 4 product/)?.level).toBe('pass')
    expect(d.find(/Admin address: \/prs-test-9/)?.level).toBe('pass')
    expect(d.find(/\.env is kept out of GitHub/)?.level).toBe('pass')
    expect(d.find(/docs\/ is kept out/)?.level).toBe('pass')
    expect(d.find(/No GitHub token is written/)?.level).toBe('pass')
  })

  it('points out the starting name and the sample Instagram username', async () => {
    const d = await doctor()
    expect(d.find(/starting name "My Store"/)?.level).toBe('info')
    expect(d.find(/your_instagram_username/)?.level).toBe('warn')
    editStore((s) => {
      s.settings.site_name = 'Sunny Shop'
      s.contacts[0].value = 'sunny.shop'
    })
    const d2 = await doctor()
    expect(d2.find(/Store name shown in the header: "Sunny Shop"/)?.level).toBe('pass')
    expect(d2.find(/your_instagram_username/)).toBeUndefined()
  })

  it('a store file that breaks a rule stops everything, with the fix', async () => {
    editStore((s) => (s.products[0].price = null))
    const d = await doctor()
    expect(d.fails[0].title).toMatch(/store data has problems/)
    expect(d.fails[0].detail).toMatch(/needs a price above 0/)
    expect(d.fails[0].fix).toMatch(/History/)
    expect(d.exitCode).toBe(1)
  })

  it('a damaged or missing store file is explained', async () => {
    writeFileSync(join(root, 'public', 'content', 'store.json'), '{ nope')
    expect((await doctor()).fails[0].detail).toMatch(/not valid JSON/)
    rmSync(join(root, 'public', 'content', 'store.json'))
    expect((await doctor()).fails[0].detail).toMatch(/was not found/)
  })

  it('a photo that is named but missing is a problem', async () => {
    editStore((s) => (s.settings.logo_url = 'media/ghost.webp'))
    const d = await doctor()
    expect(d.fails[0].detail).toMatch(/ghost\.webp.*does not exist/)
    writeFileSync(join(root, 'public', 'media', 'ghost.webp'), 'x')
    expect((await doctor()).fails).toEqual([])
  })

  it('warns when there is nothing to show or no way to contact', async () => {
    editStore((s) => {
      s.products.forEach((p: any) => (p.is_active = false))
      s.contacts[0].is_active = false
    })
    const d = await doctor()
    expect(d.find(/No products are visible/)?.level).toBe('warn')
    expect(d.find(/No visible contact links/)?.level).toBe('warn')
  })

  it.each([
    ['', 'warn', /VITE_ADMIN_PATH is not set/],
    ['bad name', 'fail', /invalid or reserved/],
    ['products', 'fail', /invalid or reserved/],
  ])('admin address %j', async (value, level, title) => {
    const d = await doctor({ env: { VITE_ADMIN_PATH: value } })
    expect(d.find(title)?.level).toBe(level)
  })

  it('refuses to be happy when .env or docs/ could be uploaded', async () => {
    writeFileSync(join(root, '.gitignore'), 'node_modules\n')
    const d = await doctor()
    expect(d.find(/\.env is NOT in \.gitignore/)?.level).toBe('fail')
    expect(d.find(/docs\/ is NOT in \.gitignore/)?.fix).toMatch(/Add a line "docs\/"/)
  })

  it('finds a token written in a project file, names the file and never prints the token', async () => {
    const secret = 'github_pat_' + '11ABCDEFG0abcdefghijklmnopqrstuvwxyz1234'
    mkdirSync(join(root, 'src'), { recursive: true })
    writeFileSync(join(root, 'src', 'oops.ts'), `export const t = '${secret}'`)
    writeFileSync(join(root, '.env'), `GITHUB_TOKEN=${secret}\n`)
    const d = await doctor()
    const f = d.find(/token is written inside the project/)!
    expect(f.level).toBe('fail')
    expect(f.title).toContain('src/oops.ts')
    expect(f.title).toContain('.env')
    expect(f.fix).toMatch(/revoke/)
    expect(d.text).not.toContain(secret)
    expect(findTokensInProject(root).sort()).toEqual(['.env', 'src/oops.ts'])
  })

  it('does not look inside node_modules, dist or .git', async () => {
    const secret = 'github_pat_' + '11ABCDEFG0abcdefghijklmnopqrstuvwxyz1234'
    for (const dir of ['node_modules/x', 'dist', '.git']) {
      mkdirSync(join(root, dir), { recursive: true })
      writeFileSync(join(root, dir, 'a.txt'), secret)
    }
    expect(findTokensInProject(root)).toEqual([])
  })

  it('reads the GitHub connection and warns about the wrong branch', async () => {
    mkdirSync(join(root, '.git'))
    writeFileSync(join(root, '.git', 'config'), '[remote "origin"]\n\turl = https://github.com/owner/my-store.git\n')
    writeFileSync(join(root, '.git', 'HEAD'), 'ref: refs/heads/master\n')
    const d = await doctor()
    expect(d.find(/Connected to GitHub repository owner\/my-store/)?.level).toBe('pass')
    expect(d.find(/local branch is "master"/)?.fix).toMatch(/git branch -M main/)
  })
})

describe('the live site', () => {
  const live = { site: SITE }

  it('a deployed site passes every check', async () => {
    const d = await doctor({ args: live })
    expect(d.fails).toEqual([])
    for (const re of [
      /live site opens/,
      /security policy \(CSP\) is in place/,
      /live store data is valid/,
      /Link previews .* "My Store"/,
      /site files load/,
      /live admin panel is at .*prs-test-9/,
      /Direct links and page refresh work/,
      /repository is public/,
    ]) {
      expect(d.find(re)?.level, String(re)).toBe('pass')
    }
  })

  it('only reads from GitHub: no writes, and no token is needed or sent', async () => {
    const d = await doctor({ args: live })
    expect(d.fake.calls.every((c: { method: string }) => c.method === 'GET')).toBe(true)
    expect(d.fake.calls.every((c: { headers: Record<string, string> }) => !c.headers.Authorization)).toBe(true)
  })

  it('site not deployed or Pages not turned on', async () => {
    const d = await doctor({ args: live, fake: { site: { deployed: false } } })
    expect(d.find(/404 not found/)?.fix).toMatch(/GitHub Actions/)
  })

  it('an address that is not GitHub Pages', async () => {
    const d = await doctor({ args: { site: 'https://example.com/shop/' } })
    expect(d.fails[0].title).toMatch(/not a GitHub Pages address/)
  })

  it('security policy missing', async () => {
    const d = await doctor({ args: live, fake: { site: { csp: false } } })
    expect(d.find(/security policy \(CSP\) is missing/)?.level).toBe('fail')
  })

  it('an inline script (which the policy would block)', async () => {
    const d = await doctor({ args: live, fake: { site: { inlineScript: true } } })
    expect(d.find(/inline script/)?.level).toBe('fail')
  })

  it('deployed without the admin address secret', async () => {
    const d = await doctor({ args: live, fake: { site: { adminPath: '' } } })
    const f = d.find(/built without your admin address/)
    expect(f?.level).toBe('fail')
    expect(f?.fix).toMatch(/VITE_ADMIN_PATH/)
  })

  it('no 404.html fallback', async () => {
    const d = await doctor({ args: live, fake: { site: { fallback404: false } } })
    expect(d.find(/Direct links show GitHub/)?.level).toBe('fail')
  })

  it('link preview still shows the old name after a rename', async () => {
    const d = await doctor({ args: live, fake: { site: { title: 'Old Name' } } })
    expect(d.find(/Link previews show "Old Name"/)?.level).toBe('warn')
  })

  it('local data differs from the live data', async () => {
    editStore((s) => (s.settings.tagline = 'edited on this PC'))
    const d = await doctor({ args: live })
    expect(d.find(/different from the live one/)?.fix).toMatch(/git pull/)
  })

  it('live store data that breaks a rule', async () => {
    const bad = JSON.parse(createFakeGitHub().readText('public/content/store.json'))
    bad.products[0].slug = 'Bad Slug'
    const d = await doctor({ args: live, fake: { site: { storeJson: JSON.stringify(bad) } } })
    expect(d.find(/live store data has problems/)?.level).toBe('fail')
  })

  it('a private repository or a different default branch', async () => {
    expect((await doctor({ args: live, fake: { repoPrivate: true } })).find(/repository is private|no public repository/)?.level).toBe('fail')
  })

  it('cannot reach the site', async () => {
    const d = await doctor({ args: live, fake: { offline: true } })
    expect(d.fails[0].title).toMatch(/Cannot open/)
  })
})

describe('your admin token (--token)', () => {
  const withToken = (token: string, fake: Record<string, unknown> = {}) => doctor({ args: { site: SITE, token: true }, token, fake })

  it('the owner\'s proper token passes', async () => {
    const d = await withToken(GOOD_TOKEN)
    expect(d.fails).toEqual([])
    for (const re of [
      /token is valid and belongs to owner/,
      /belongs to the owner of the repository/,
      /expires in \d+ day/,
      /Nobody else has write access/,
    ]) {
      expect(d.find(re)?.level, String(re)).toBe('pass')
    }
    expect(d.find(/Verify Contents: Read and write by signing in/)?.level).toBe('info')
  })

  it('never prints the token and only sends it to api.github.com', async () => {
    const d = await withToken(GOOD_TOKEN)
    expect(d.text).not.toContain(GOOD_TOKEN)
    const withAuth = d.fake.calls.filter((c: { headers: Record<string, string> }) => c.headers.Authorization)
    expect(withAuth.length).toBeGreaterThan(2)
    expect(withAuth.every((c: { url: string }) => new URL(c.url).origin === 'https://api.github.com')).toBe(true)
    expect(d.fake.calls.every((c: { method: string }) => c.method === 'GET')).toBe(true)
  })

  it('flags non-owner and invalid tokens and defers token write checks to sign-in', async () => {
    expect((await withToken('fake_friend_collaborator_token')).find(/belongs to friend, but the repository/)?.level).toBe('fail')
    expect((await withToken('fake_owner_read_only_token')).find(/Verify Contents: Read and write by signing in/)?.level).toBe('info')
    expect((await withToken('fake_made_up_token')).find(/does not accept this token/)?.level).toBe('fail')
  })

  it('warns about a token that reaches other repositories', async () => {
    const d = await withToken(GOOD_TOKEN, { extraRepos: ['owner/old-project', 'owner/diary'] })
    const w = d.find(/lists 2 other repositories with account write access/)
    expect(w?.level).toBe('warn')
    expect(w?.title).toContain('owner/old-project')
  })

  it('warns when the token is about to expire, and when it already has', async () => {
    expect((await withToken(GOOD_TOKEN, { tokenExpires: '2026-06-10 00:00:00 UTC' })).find(/expires in 9 day/)?.level).toBe('warn')
    expect((await withToken(GOOD_TOKEN, { tokenExpires: '2026-05-01 00:00:00 UTC' })).find(/has expired/)?.level).toBe('fail')
    expect((await withToken(GOOD_TOKEN, { tokenExpires: null })).find(/did not report an expiry/)?.level).toBe('info')
  })

  it('warns when other people can write to the repository', async () => {
    const d = await withToken(GOOD_TOKEN, { collaborators: [OWNER, 'friend'] })
    const w = d.find(/Other people have write access to the repository: friend/)
    expect(w?.level).toBe('warn')
    expect(w?.fix).toMatch(/Collaborators/)
  })

  it('skips politely when nothing is pasted, or the repository is unknown', async () => {
    expect((await withToken('')).find(/No token entered/)?.level).toBe('skip')
    const d = await doctor({ args: { token: true }, token: GOOD_TOKEN })
    expect(d.find(/repository is not known/)?.level).toBe('skip')
  })

  it('uses the repository from the git config when no site address is given', async () => {
    mkdirSync(join(root, '.git'))
    writeFileSync(join(root, '.git', 'config'), `[remote "origin"]\n\turl = https://github.com/${OWNER}/${REPO}.git\n`)
    const d = await doctor({ args: { token: true }, token: GOOD_TOKEN })
    expect(d.find(/belongs to the owner of the repository/)?.level).toBe('pass')
  })
})

describe('output', () => {
  it('prints only plain ASCII, so the Windows console shows it correctly', async () => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync('scripts/doctor.mjs', 'utf8')
    expect([...src].filter((c) => c.charCodeAt(0) > 126)).toEqual([])
  })

  it('ends with a clear verdict', async () => {
    expect((await doctor()).text).toMatch(/passed, \d+ warning\(s\), 0 problem\(s\)/)
    editStore((s) => (s.settings.site_name = ''))
    expect((await doctor()).text).toMatch(/Fix the FIRST problem above/)
  })
})
