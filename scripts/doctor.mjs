// Store doctor: checks this project, your GitHub setup and the live site, and says in plain words
// what is wrong and how to fix it.
//
//   npm run doctor                                  the project on this PC (data, settings, safety)
//   npm run doctor -- https://user.github.io/repo/  + the live site
//   npm run doctor -- https://user.github.io/repo/ --token   + your admin token (you paste it)
//   npm run doctor -- --help
//
// It only READS. It never changes anything on GitHub. A token you paste is only sent to
// api.github.com and is never printed.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'

const TIMEOUT_MS = 20_000

// ------------------------------------------------------------------ pure helpers (unit tested)

/** Same rules as src/lib/admin-path.ts. */
export function resolveAdminSegment(raw) {
  const value = String(raw ?? '').trim().toLowerCase().replace(/^\/+|\/+$/g, '')
  if (!value) return { segment: 'admin', status: 'unset' }
  if (value.length > 40 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(value)) return { segment: 'admin', status: 'invalid' }
  return { segment: value, status: 'ok' }
}

/** https://owner.github.io/repo/ -> { owner, repo }.  https://owner.github.io/ -> owner/owner.github.io */
export function repoFromSiteUrl(raw) {
  let u
  try {
    u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
  } catch {
    return null
  }
  const m = /^([a-z0-9-]+)\.github\.io$/i.exec(u.hostname)
  if (!m) return null
  const segment = u.pathname.split('/').filter(Boolean)[0]
  return { owner: m[1], repo: segment ?? `${m[1]}.github.io`, root: !segment }
}

/** owner/repo from the "origin" address in a .git/config file. */
export function repoFromGitConfig(text) {
  const m = /\[remote "origin"\][^[]*?url\s*=\s*(\S+)/s.exec(text)
  if (!m) return null
  const g = /github\.com[:/]([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?\s*$/.exec(m[1])
  return g ? { owner: g[1], repo: g[2] } : null
}

export function parseArgs(argv) {
  const out = { site: '', token: false, help: false, unknown: [] }
  for (const a of argv) {
    if (a === '--help' || a === '-h') out.help = true
    else if (a === '--token') out.token = true
    else if (a.startsWith('--site=')) out.site = a.slice('--site='.length)
    else if (!a.startsWith('-') && (/^https?:\/\//i.test(a) || /\.github\.io/i.test(a))) out.site ||= a
    else out.unknown.push(a)
  }
  return out
}

/** Whole days from now until a GitHub token expiry header such as "2026-03-01 00:00:00 UTC". */
export function daysUntil(header, now = Date.now()) {
  if (!header) return null
  const t = Date.parse(String(header).replace(' UTC', 'Z').replace(' ', 'T'))
  return Number.isFinite(t) ? Math.floor((t - now) / 86_400_000) : null
}

const TOKEN_PATTERN = /\b(github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{30,})\b/

/** True when text contains something that looks like a GitHub token. */
export function containsToken(text) {
  return TOKEN_PATTERN.test(text)
}

const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', 'coverage'])
const SKIP_EXT = /\.(webp|png|jpe?g|gif|ico|woff2?|ttf|zip|lock)$/i

/** Files in the project that contain a token-like text (relative paths). */
export function findTokensInProject(root) {
  const hits = []
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (SKIP_DIRS.has(name)) continue
      const full = join(dir, name)
      const st = statSync(full)
      if (st.isDirectory()) walk(full)
      else if (st.size < 1_000_000 && !SKIP_EXT.test(name) && name !== 'package-lock.json') {
        let text = ''
        try {
          text = readFileSync(full, 'utf8')
        } catch {
          continue
        }
        if (containsToken(text)) hits.push(relative(root, full).replaceAll('\\', '/'))
      }
    }
  }
  walk(root)
  return hits
}

export function mediaSizeBytes(root) {
  const dir = join(root, 'public', 'media')
  if (!existsSync(dir)) return 0
  return readdirSync(dir).reduce((sum, n) => sum + statSync(join(dir, n)).size, 0)
}

// ------------------------------------------------------------------ report

const LABEL = { pass: '[PASS]', warn: '[WARN]', fail: '[FAIL]', info: '[INFO]', skip: '[SKIP]' }

function createReport(log) {
  const results = []
  return {
    results,
    add(level, title, { detail, fix } = {}) {
      results.push({ level, title, detail, fix })
      log(`${LABEL[level]} ${title}`)
      if (detail) log(`       ${detail}`)
      if (fix && level !== 'pass') log(`       Fix: ${fix}`)
    },
    section(name) {
      log(`\n== ${name} ==`)
    },
  }
}

async function getPage(f, url) {
  try {
    const res = await f(url, { signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'follow' })
    return { status: res.status, ok: res.ok, text: await res.text() }
  } catch (e) {
    return { status: 0, ok: false, text: '', error: e?.cause?.message || e?.message || String(e) }
  }
}

async function github(f, path, token) {
  const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
  if (token) headers.Authorization = `Bearer ${token}`
  try {
    const res = await f(`https://api.github.com${path}`, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) })
    let data = null
    try {
      data = await res.json()
    } catch {
      /* no JSON body */
    }
    return { status: res.status, ok: res.ok, data, expires: res.headers.get('github-authentication-token-expiration') }
  } catch (e) {
    return { status: 0, ok: false, data: { message: e?.cause?.message || e?.message || String(e) }, expires: null }
  }
}

function decodeEntities(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
}

// ------------------------------------------------------------------ the checks

export async function runDoctor({
  root = process.cwd(),
  env = process.env,
  args = {},
  fetch: f = globalThis.fetch,
  prompt = async () => '',
  log = console.log,
  rules, // { checkStoreFiles(root), validateStore(data) }
  now = Date.now,
} = {}) {
  const r = createReport(log)
  log('Store doctor: checking your project and setup. It only reads, it never changes anything on GitHub.')

  // ---------------------------------------------------------------- 1. store data
  r.section('1. Your store data (public/content/store.json)')
  const check = rules.checkStoreFiles(root)
  let store = null
  if (check.errors.length > 0) {
    r.add('fail', 'The store data has problems, so the site cannot be built', {
      detail: check.errors.slice(0, 6).join(' | '),
      fix: 'Fix public/content/store.json, or restore the last good version from the GitHub history (History button on the file). The deploy refuses to publish broken data, so the live site is unchanged.',
    })
  } else {
    store = check.store
    const active = store.products.filter((p) => p.is_active).length
    r.add('pass', `Store data is valid: ${store.products.length} product(s) (${active} visible), ${store.categories.length} categor${store.categories.length === 1 ? 'y' : 'ies'}, ${store.contacts.length} contact link(s)`)
    const name = store.settings.site_name.trim()
    if (name === 'My Store') r.add('info', 'The store name is still the starting name "My Store". Change it in the admin panel: Site settings > Site name.')
    else r.add('pass', `Store name shown in the header: "${name}"`)
    if (store.contacts.some((c) => /your_instagram_username/i.test(c.value))) {
      r.add('warn', 'The Instagram link still uses the sample username "your_instagram_username"', { fix: 'Admin panel > Contact links > edit the Instagram link and type your real username.' })
    }
    if (!store.contacts.some((c) => c.is_active)) {
      r.add('warn', 'No visible contact links: the Buy now / Inquire dialog says "Contact options are coming soon"', { fix: 'Admin panel > Contact links > Add link.' })
    }
    if (active === 0) r.add('warn', 'No products are visible yet', { fix: 'Add products in the admin panel.' })
    const mb = mediaSizeBytes(root) / (1024 * 1024)
    if (mb > 700) r.add('warn', `Your photos use ${Math.round(mb)} MB. GitHub recommends keeping a repository under 1 GB`, { fix: 'Delete products or photos you no longer need.' })
  }

  // ---------------------------------------------------------------- 2. settings
  r.section('2. Settings on this PC')
  const admin = resolveAdminSegment(env.VITE_ADMIN_PATH)
  if (admin.status === 'unset') {
    r.add('warn', 'VITE_ADMIN_PATH is not set, so the admin panel is at /admin', { fix: 'Add VITE_ADMIN_PATH=<your-admin-path> to .env and as a GitHub secret.' })
  } else if (admin.status === 'invalid') {
    r.add('fail', 'VITE_ADMIN_PATH is not valid, so the site falls back to /admin', { fix: 'Use only lowercase letters, numbers and single dashes, up to 40 characters.' })
  } else {
    r.add('pass', `Admin address: /${admin.segment}`)
  }

  // ---------------------------------------------------------------- 3. safety
  r.section('3. Safety')
  const gitignore = existsSync(join(root, '.gitignore')) ? readFileSync(join(root, '.gitignore'), 'utf8') : ''
  for (const [entry, why] of [['.env', 'your private settings'], ['docs/', 'your private notes and credentials list']]) {
    const listed = gitignore.split(/\r?\n/).some((l) => l.trim() === entry)
    if (listed) r.add('pass', `${entry} is kept out of GitHub (.gitignore)`)
    else r.add('fail', `${entry} is NOT in .gitignore, so ${why} could be uploaded to the public repository`, { fix: `Add a line "${entry}" to .gitignore.` })
  }
  const leaked = findTokensInProject(root)
  if (leaked.length > 0) {
    r.add('fail', `A GitHub token is written inside the project: ${leaked.join(', ')}`, {
      detail: 'Anyone who can read this file could change your site.',
      fix: 'Delete the token from that file. Then open https://github.com/settings/personal-access-tokens and delete (revoke) that token, and create a new one. If the file was already pushed to GitHub, treat the token as stolen.',
    })
  } else {
    r.add('pass', 'No GitHub token is written anywhere in the project files')
  }

  const gitDir = join(root, '.git')
  let gitRepo = null
  if (existsSync(join(gitDir, 'config'))) {
    gitRepo = repoFromGitConfig(readFileSync(join(gitDir, 'config'), 'utf8'))
    if (gitRepo) r.add('pass', `Connected to GitHub repository ${gitRepo.owner}/${gitRepo.repo}`)
    else r.add('info', 'This folder is a git repository but has no GitHub "origin" yet', { fix: 'git remote add origin https://github.com/<you>/<repo>.git' })
    const head = existsSync(join(gitDir, 'HEAD')) ? readFileSync(join(gitDir, 'HEAD'), 'utf8').trim() : ''
    if (head && head !== 'ref: refs/heads/main') r.add('warn', `Your local branch is "${head.replace('ref: refs/heads/', '')}". The site deploys from "main"`, { fix: 'git branch -M main' })
  } else {
    r.add('info', 'This folder is not a git repository yet (that is fine until you upload it to GitHub)')
  }

  // ---------------------------------------------------------------- 4. live site
  const site = args.site ? repoFromSiteUrl(args.site) : null
  if (args.site && !site) r.add('fail', `"${args.site}" is not a GitHub Pages address`, { fix: 'Use https://<your-username>.github.io/<repository>/' })
  const repo = site ?? gitRepo
  if (args.site && site) await siteChecks({ r, f, site, siteArg: args.site, localStore: store, rules, admin, env })

  // ---------------------------------------------------------------- 5. token
  if (args.token) {
    r.section('5. Your admin token')
    if (!repo) {
      r.add('skip', 'Token check skipped: the repository is not known. Add the live site address to the command.')
    } else {
      const token = String(await prompt('  Paste your admin token and press Enter (it is only sent to api.github.com): ')).trim()
      if (!token) r.add('skip', 'No token entered.')
      else await tokenChecks({ r, f, repo, token, now })
    }
  }

  // ---------------------------------------------------------------- summary
  r.section('Summary')
  if (!args.site) r.add('info', 'Not checked yet: the live site. After deploying, run: npm run doctor -- https://<user>.github.io/<repo>/')
  if (!args.token) r.add('info', 'Not checked yet: your admin token. To check it: npm run doctor -- https://<user>.github.io/<repo>/ --token')
  const count = (lvl) => r.results.filter((x) => x.level === lvl).length
  const fails = count('fail')
  log(`\n${count('pass')} passed, ${count('warn')} warning(s), ${fails} problem(s).`)
  if (fails) log('Fix the FIRST problem above, then run the doctor again. Later problems often go away with it.')
  else if (count('warn')) log('No blocking problems. Read the warnings above.')
  else log('Everything that was checked is OK.')
  return { results: r.results, exitCode: fails ? 1 : 0 }
}

async function siteChecks({ r, f, site, siteArg, localStore, rules, admin, env }) {
  r.section('4. Live site')
  let url = String(siteArg).trim()
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`
  if (!url.endsWith('/')) url += '/'

  const home = await getPage(f, url)
  if (home.status === 0) {
    r.add('fail', `Cannot open ${url}`, { detail: home.error, fix: 'Check the address and your internet.' })
    return
  }
  if (home.status === 404) {
    r.add('fail', `${url} shows "404 not found"`, {
      fix: 'On GitHub: Settings > Pages > Source must be "GitHub Actions". Then open the Actions tab and check the last "Deploy to GitHub Pages" run is green (run it again with "Run workflow").',
    })
  } else if (!home.ok || !/id="root"/.test(home.text)) {
    r.add('fail', 'The address opens, but it is not this website', { fix: 'GitHub > Settings > Pages > Source must be "GitHub Actions", then re-run "Deploy to GitHub Pages".' })
    return
  } else {
    r.add('pass', `The live site opens: ${url}`)
  }

  if (home.ok) {
    // Security policy and scripts
    if (/http-equiv="Content-Security-Policy"[^>]*connect-src 'self' https:\/\/api\.github\.com/i.test(home.text)) {
      r.add('pass', 'The security policy (CSP) is in place: the page can only talk to itself and the GitHub API')
    } else {
      r.add('fail', 'The security policy (CSP) is missing from the live page', { fix: 'Re-run "Deploy to GitHub Pages". The build adds it automatically.' })
    }
    if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(home.text)) {
      r.add('fail', 'The live page contains an inline script, which the security policy blocks', { fix: 'Move the code into a file under public/ and load it with <script src=...>.' })
    }

    // The deployed store file
    const deployed = await getPage(f, `${url}content/store.json`)
    let deployedStore = null
    if (!deployed.ok) {
      r.add('fail', 'The live site has no content/store.json', { fix: 'Re-run the deploy. The file public/content/store.json must be in the repository.' })
    } else {
      try {
        deployedStore = JSON.parse(deployed.text)
        const problems = rules.validateStore(deployedStore)
        if (problems.length) r.add('fail', 'The live store data has problems', { detail: problems.slice(0, 4).join(' | ') })
        else r.add('pass', 'The live store data is valid')
      } catch {
        r.add('fail', 'The live content/store.json is not valid JSON')
      }
    }

    // Title / link preview
    const title = decodeEntities(home.text.match(/<title>([^<]*)<\/title>/i)?.[1]?.trim() ?? '')
    const liveName = String(deployedStore?.settings?.site_name ?? '').trim()
    if (liveName && title === liveName) r.add('pass', `Link previews (WhatsApp, Instagram) show the store name "${liveName}"`)
    else if (liveName) {
      r.add('warn', `Link previews show "${title || '(nothing)'}", but the store name is "${liveName}"`, {
        fix: 'Previews are written at deploy time. After the next deploy (GitHub > Actions) they match. WhatsApp also remembers old previews for a while.',
      })
    }

    // Local copy vs live copy
    if (localStore && deployedStore && JSON.stringify(localStore) !== JSON.stringify(deployedStore)) {
      r.add('warn', 'Your local store.json is different from the live one', {
        fix: 'Either a deploy is still running, or you saved in the admin panel after your last pull. Run "git pull" before you change anything on this PC, or your next push will be rejected.',
      })
    }

    // The JavaScript bundle
    const src = home.text.match(/<script[^>]+type="module"[^>]+src="([^"]+)"/i)?.[1] ?? home.text.match(/<script[^>]+src="([^"]+\.js)"/i)?.[1]
    if (!src) {
      r.add('warn', 'Could not find the site script in the page')
    } else {
      const js = await getPage(f, new URL(src, url).href)
      if (!js.ok) {
        r.add('fail', 'The page loads but its files do not (wrong base path)', { fix: 'Re-run the deploy. The base path is taken from the repository name automatically.' })
      } else {
        r.add('pass', 'The site files load (base path is right)')
        if (/supabase\.co|supabase-js/i.test(js.text)) {
          r.add('warn', 'The live site still contains old Supabase code', { fix: 'Re-run "Deploy to GitHub Pages" so the live site is built from the current project.' })
        }
        if (admin.status === 'ok' && admin.segment !== 'admin') {
          const quoted = new RegExp(`["'\`]${admin.segment.replace(/-/g, '\\-')}["'\`]`)
          if (quoted.test(js.text)) r.add('pass', `The live admin panel is at ${url}${admin.segment}`)
          else {
            r.add('fail', `The live site was built without your admin address, so ${url}${admin.segment} shows "Page not found"`, {
              fix: 'GitHub > Settings > Secrets and variables > Actions: add a secret named VITE_ADMIN_PATH with the same value as in .env, then re-run "Deploy to GitHub Pages".',
            })
          }
        }
      }
    }

    // Direct links / refresh
    const deep = await getPage(f, `${url}p/doctor-check-direct-link`)
    if (/id="root"/.test(deep.text)) r.add('pass', 'Direct links and page refresh work (404.html fallback)')
    else r.add('fail', "Direct links show GitHub's own 404 page", { fix: 'The build must create dist/404.html (it does automatically). Re-run the deploy.' })
  }

  // The repository itself (public information, no token)
  const meta = await github(f, `/repos/${site.owner}/${site.repo}`)
  if (meta.status === 0) r.add('warn', 'Could not ask GitHub about the repository', { detail: meta.data?.message })
  else if (meta.status === 404) {
    r.add('fail', `GitHub has no public repository ${site.owner}/${site.repo}`, { fix: 'Free GitHub Pages needs a PUBLIC repository. Check the name, and Settings > General > Danger zone > visibility.' })
  } else if (meta.ok) {
    if (meta.data.private) r.add('fail', 'The repository is private', { fix: 'Free GitHub Pages needs a public repository.' })
    else r.add('pass', 'The repository is public (needed for free GitHub Pages)')
    if (meta.data.default_branch && meta.data.default_branch !== 'main') {
      r.add('warn', `The default branch is "${meta.data.default_branch}", but the deploy runs on "main"`, { fix: 'Rename the branch to main (Settings > Branches).' })
    }
  } else if (meta.status === 403) {
    r.add('info', 'GitHub is limiting anonymous requests right now, so the repository check was skipped.')
  }
  void env
}

async function tokenChecks({ r, f, repo, token, now }) {
  const user = await github(f, '/user', token)
  if (user.status === 0) return r.add('fail', 'Cannot reach GitHub', { detail: user.data?.message })
  if (user.status === 401) return r.add('fail', 'GitHub does not accept this token (mistyped, expired or deleted)', { fix: 'Create a new token from the admin sign-in page.' })
  if (!user.ok) return r.add('fail', `GitHub answered ${user.status} for this token`, { detail: user.data?.message })
  r.add('pass', `The token is valid and belongs to ${user.data.login}`)

  const info = await github(f, `/repos/${repo.owner}/${repo.repo}`, token)
  if (info.status === 404) {
    return r.add('fail', 'This token cannot see the repository', { fix: 'When creating the token choose "Only select repositories" and pick this repository.' })
  }
  if (!info.ok) return r.add('fail', `GitHub answered ${info.status} for the repository`, { detail: info.data?.message })

  if (info.data.owner?.login?.toLowerCase() === user.data.login.toLowerCase()) r.add('pass', 'This token belongs to the owner of the repository, so the admin panel will accept it')
  else r.add('fail', `This token belongs to ${user.data.login}, but the repository belongs to ${info.data.owner?.login}. The admin panel only accepts the owner`, { fix: 'Sign in to GitHub as the owner and create the token there.' })

  if (info.data.permissions?.push) r.add('pass', 'The token can write to the repository (Contents: Read and write)')
  else r.add('fail', 'The token can only READ the repository, so saving would fail', { fix: 'Create a new token with "Contents: Read and write".' })

  const days = daysUntil(info.expires, now())
  if (days === null) r.add('info', 'GitHub did not report an expiry date for this token. Tokens without an expiry are riskier: prefer one that expires in 90 days.')
  else if (days < 0) r.add('fail', 'This token has expired', { fix: 'Create a new token from the admin sign-in page.' })
  else if (days <= 14) r.add('warn', `This token expires in ${days} day(s)`, { fix: 'Create a new token before then, from the admin sign-in page.' })
  else r.add('pass', `The token expires in ${days} day(s)`)

  const repos = await github(f, '/user/repos?per_page=100&affiliation=owner', token)
  if (repos.ok && Array.isArray(repos.data)) {
    const others = repos.data.filter((x) => x.full_name?.toLowerCase() !== `${repo.owner}/${repo.repo}`.toLowerCase() && x.permissions?.push)
    if (others.length > 0) {
      r.add('warn', `This token can also write to ${others.length} other repositor${others.length === 1 ? 'y' : 'ies'}: ${others.slice(0, 3).map((x) => x.full_name).join(', ')}`, {
        fix: 'A stolen token could change those too. Create a new token with "Only select repositories" and pick just this one, then delete the broad token on GitHub.',
      })
    } else r.add('pass', 'The token can write to this repository only')
  }

  const collab = await github(f, `/repos/${repo.owner}/${repo.repo}/collaborators?per_page=100`, token)
  if (collab.ok && Array.isArray(collab.data)) {
    const extra = collab.data.map((c) => c.login).filter((l) => l.toLowerCase() !== repo.owner.toLowerCase())
    if (extra.length > 0) {
      r.add('warn', `Other people have write access to the repository: ${extra.join(', ')}`, {
        detail: 'The admin panel still only lets the owner in, but they can change the site with git.',
        fix: 'Remove them: GitHub > repository Settings > Collaborators.',
      })
    } else r.add('pass', 'Nobody else has write access to the repository')
  }
}

// ------------------------------------------------------------------ CLI

const HELP = `Store doctor: checks your project, GitHub setup and live site.

  npm run doctor                                    the project on this PC
  npm run doctor -- https://user.github.io/repo/    + the live site
  npm run doctor -- https://user.github.io/repo/ --token   + your admin token (you paste it)

It only reads. It never changes anything on GitHub. Exit code 1 = problems were found.`

function ask(question) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    let answered = false
    rl.question(question, (answer) => {
      answered = true
      rl.close()
      resolve(answer.trim())
    })
    rl.on('close', () => {
      if (!answered) resolve('')
    })
  })
}

/** Loads the real rules (TypeScript) through Vite, so the doctor and the build can never disagree. */
async function loadRules(root) {
  const { createServer } = await import('vite')
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'silent',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  const plugin = await server.ssrLoadModule('/vite-plugins/store-plugin.ts')
  const rules = await server.ssrLoadModule('/src/lib/content-rules.ts')
  return { rules: { checkStoreFiles: plugin.checkStoreFiles, validateStore: rules.validateStore }, close: () => server.close() }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    console.log(HELP)
    return
  }
  if (args.unknown.length) console.log(`Unknown option(s): ${args.unknown.join(' ')}. See: npm run doctor -- --help\n`)
  const loaded = await loadRules(process.cwd())
  try {
    const { exitCode } = await runDoctor({ args, rules: loaded.rules, prompt: ask })
    process.exitCode = exitCode
  } finally {
    await loaded.close()
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
