// A small in-memory imitation of GitHub (the REST API + a GitHub Pages site), for tests only.
// It behaves like the real Git Data API for everything this project uses: refs, commits, trees,
// blobs and contents, including "not a fast forward" and "cannot delete a file that does not exist".
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export const OWNER = 'owner'
export const REPO = 'my-store'
export const SITE = `https://${OWNER}.github.io/${REPO}/`
export const TOKENS = {
  'fake_owner_full_access_token': { user: 'owner', push: true },
  'fake_owner_read_only_token': { user: 'owner', push: false },
  'fake_friend_collaborator_token': { user: 'friend', push: true },
  'fake_stranger_token': { user: 'stranger', push: false },
}
export const GOOD_TOKEN = 'fake_owner_full_access_token'

const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } })
const text = (status, body, type = 'text/plain') => new Response(body, { status, headers: { 'content-type': type } })

const fakeSha = (n) => n.toString(16).padStart(40, '0')

export function readRealStore() {
  return readFileSync(join(process.cwd(), 'public', 'content', 'store.json'), 'utf8')
}

/**
 * options:
 *   storeText      initial public/content/store.json
 *   files          extra initial files { path: string | Uint8Array }
 *   branch         default branch name (default "main")
 *   interfereOnce  true = someone else commits right before our first branch update (conflict)
 *   interfereAlways true = every branch update conflicts
 *   offline        every request fails like a lost connection
 *   rateLimited    every request answers 403 "rate limit exceeded"
 *   site           { deployed, title, withAdminPath, fallback404, storeJson } for the Pages part
 *   collaborators  usernames listed by GET /collaborators (default [owner])
 */
export function createFakeGitHub(options = {}) {
  const o = {
    storeText: readRealStore(),
    files: {},
    branch: 'main',
    interfereOnce: false,
    interfereAlways: false,
    offline: false,
    rateLimited: false,
    collaborators: [OWNER],
    repoPrivate: false,
    pagesEnabled: true,
    tokenExpires: '2099-01-01 00:00:00 UTC',
    extraRepos: [],
    ...options,
  }
  o.site = { deployed: true, title: 'My Store', adminPath: 'prs-test-9', fallback404: true, csp: true, withRepoVar: true, inlineScript: false, ...(options.site ?? {}) }
  let counter = 1
  const blobs = new Map() // sha -> Uint8Array
  const trees = new Map() // sha -> Map(path -> blob sha)
  const commits = new Map() // sha -> { tree, parents, message }
  const refs = new Map()
  const calls = []

  const enc = new TextEncoder()
  const dec = new TextDecoder()
  const newBlob = (bytes) => {
    const sha = fakeSha(counter++)
    blobs.set(sha, bytes)
    return sha
  }

  const initial = new Map()
  initial.set('public/content/store.json', newBlob(enc.encode(o.storeText)))
  initial.set('README.md', newBlob(enc.encode('# my store')))
  for (const [path, content] of Object.entries(o.files)) {
    initial.set(path, newBlob(typeof content === 'string' ? enc.encode(content) : content))
  }
  const rootTree = fakeSha(counter++)
  trees.set(rootTree, initial)
  const first = fakeSha(counter++)
  commits.set(first, { tree: rootTree, parents: [], message: 'Initial commit' })
  refs.set(o.branch, first)

  const history = [first]
  const headSha = () => refs.get(o.branch)
  const filesAt = (commitSha) => trees.get(commits.get(commitSha).tree)
  const readFile = (path, commitSha = headSha()) => {
    const sha = filesAt(commitSha).get(path)
    return sha ? blobs.get(sha) : undefined
  }

  function makeCommit(files, message, parent) {
    const tree = fakeSha(counter++)
    trees.set(tree, files)
    const sha = fakeSha(counter++)
    commits.set(sha, { tree, parents: parent ? [parent] : [], message })
    return sha
  }

  /** Another person commits to the branch (used to simulate a conflict). */
  function externalCommit(message = 'Edit made on github.com') {
    const files = new Map(filesAt(headSha()))
    files.set('NOTES.md', newBlob(enc.encode(`${message} ${counter}`)))
    const sha = makeCommit(files, message, headSha())
    refs.set(o.branch, sha)
    history.push(sha)
    return sha
  }

  const who = (headers) => {
    const auth = headers.Authorization ?? headers.authorization ?? ''
    const m = /^Bearer (.+)$/.exec(auth)
    return m ? (TOKENS[m[1]] ?? null) : null
  }

  let interfered = false

  function handleApi(url, method, headers, bodyText) {
    const path = url.pathname
    const body = bodyText ? JSON.parse(bodyText) : undefined
    const token = who(headers)
    const hasAuth = Boolean(headers.Authorization ?? headers.authorization)
    const base = `/repos/${OWNER}/${REPO}`

    if (o.rateLimited) {
      return json(403, { message: 'API rate limit exceeded' }, { 'x-ratelimit-remaining': '0' })
    }
    if (hasAuth && !token) return json(401, { message: 'Bad credentials' })

    if (path === '/user') {
      if (!token) return json(401, { message: 'Requires authentication' })
      return json(200, { login: token.user, name: `${token.user} name`, avatar_url: `https://avatars.example/${token.user}.png` })
    }

    if (path === '/user/repos') {
      if (!token) return json(401, { message: 'Requires authentication' })
      const list = [{ full_name: `${OWNER}/${REPO}`, permissions: { push: token.push } }]
      for (const full_name of o.extraRepos) list.push({ full_name, permissions: { push: true } })
      return json(200, list)
    }

    if (path === base && method === 'GET') {
      if (o.repoPrivate && !token) return json(404, { message: 'Not Found' })
      const body = {
        full_name: `${OWNER}/${REPO}`,
        name: REPO,
        default_branch: o.branch,
        private: o.repoPrivate,
        has_pages: o.pagesEnabled,
        owner: { login: OWNER, type: 'User' },
      }
      if (token) body.permissions = { admin: token.user === OWNER, push: token.user === OWNER || token.push, pull: true }
      return json(200, body, token && o.tokenExpires ? { 'github-authentication-token-expiration': o.tokenExpires } : {})
    }
    if (!path.startsWith(`${base}/`)) return json(404, { message: 'Not Found' })

    const rest = path.slice(base.length)
    const writeAllowed = token && token.push && token.user === OWNER

    if (rest === '/collaborators' && method === 'GET') {
      if (!writeAllowed) return json(403, { message: 'Must have push access to view repository collaborators.' })
      return json(200, o.collaborators.map((login) => ({ login })))
    }

    if (rest === `/git/ref/heads/${o.branch}` && method === 'GET') {
      if (!token) return json(401, { message: 'Requires authentication' })
      return json(200, { ref: `refs/heads/${o.branch}`, object: { sha: headSha(), type: 'commit' } })
    }
    let m = /^\/git\/commits\/([0-9a-f]+)$/.exec(rest)
    if (m && method === 'GET') {
      const c = commits.get(m[1])
      return c ? json(200, { sha: m[1], tree: { sha: c.tree }, parents: c.parents.map((sha) => ({ sha })) }) : json(404, { message: 'Not Found' })
    }

    m = /^\/contents\/(.+)$/.exec(rest)
    if (m && method === 'GET') {
      const filePath = decodeURIComponent(m[1])
      const ref = url.searchParams.get('ref') ?? o.branch
      const sha = commits.has(ref) ? ref : refs.get(ref)
      if (!sha) return json(404, { message: 'No commit found for the ref' })
      const files = filesAt(sha)
      const exact = files.get(filePath)
      if (exact) {
        const bytes = blobs.get(exact)
        if ((headers.Accept ?? headers.accept ?? '').includes('raw')) return text(200, dec.decode(bytes), 'application/vnd.github.raw; charset=utf-8')
        return json(200, { name: filePath.split('/').pop(), path: filePath, type: 'file', encoding: 'base64', content: Buffer.from(bytes).toString('base64') })
      }
      const prefix = `${filePath}/`
      const names = [...files.keys()].filter((p) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/')).map((p) => p.slice(prefix.length))
      if (names.length > 0) return json(200, names.map((name) => ({ name, path: prefix + name, type: 'file' })))
      return json(404, { message: 'Not Found' })
    }

    // ---------- writes: owner (push access) only
    if (method !== 'GET' && !writeAllowed) {
      return json(token ? 403 : 401, { message: token ? 'Resource not accessible by personal access token' : 'Requires authentication' })
    }

    if (rest === '/git/blobs' && method === 'POST') {
      const bytes = body.encoding === 'base64' ? Uint8Array.from(Buffer.from(body.content, 'base64')) : enc.encode(body.content)
      for (const [sha, existing] of blobs) {
        if (Buffer.from(existing).equals(Buffer.from(bytes))) return json(201, { sha })
      }
      return json(201, { sha: newBlob(bytes) })
    }
    if (rest === '/git/trees' && method === 'POST') {
      const baseTree = trees.get(body.base_tree)
      if (!baseTree) return json(422, { message: 'The tree base_tree does not exist' })
      const next = new Map(baseTree)
      for (const e of body.tree) {
        if (e.sha === null) {
          if (!next.has(e.path)) return json(422, { message: `GitRPC::BadObjectState: tree entry ${e.path} does not exist` })
          next.delete(e.path)
        } else if (typeof e.content === 'string') {
          next.set(e.path, newBlob(enc.encode(e.content)))
        } else if (e.sha) {
          if (!blobs.has(e.sha)) return json(422, { message: `tree.sha ${e.sha} does not exist` })
          next.set(e.path, e.sha)
        }
      }
      const sha = fakeSha(counter++)
      trees.set(sha, next)
      return json(201, { sha })
    }
    if (rest === '/git/commits' && method === 'POST') {
      if (!trees.has(body.tree)) return json(422, { message: 'Tree does not exist' })
      const sha = fakeSha(counter++)
      commits.set(sha, { tree: body.tree, parents: body.parents, message: body.message })
      return json(201, { sha, html_url: `https://github.com/${OWNER}/${REPO}/commit/${sha}` })
    }
    if (rest === `/git/refs/heads/${o.branch}` && method === 'PATCH') {
      if ((o.interfereOnce && !interfered) || o.interfereAlways) {
        interfered = true
        externalCommit()
      }
      const c = commits.get(body.sha)
      if (!c) return json(422, { message: 'Object does not exist' })
      if (c.parents[0] !== headSha()) return json(422, { message: 'Update is not a fast forward' })
      refs.set(o.branch, body.sha)
      history.push(body.sha)
      return json(200, { ref: `refs/heads/${o.branch}`, object: { sha: body.sha } })
    }
    return json(404, { message: 'Not Found' })
  }

  // ------------------------------------------------------------ the GitHub Pages site
  function handleSite(url) {
    const s = o.site
    if (!s.deployed) return text(404, "<h1>404</h1><p>There isn't a GitHub Pages site here.</p>", 'text/html')
    const csp = s.csp
      ? `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; connect-src 'self' https://api.github.com" />`
      : ''
    const inline = s.inlineScript ? '<script>var t = 1</script>' : ''
    const page = `<!doctype html><html><head>${csp}${inline}<title>${s.title}</title>
<script type="module" crossorigin src="/${REPO}/assets/index-abc123.js"></script></head>
<body><div id="root"></div></body></html>`
    const base = `/${REPO}/`
    if (url.pathname === base || url.pathname === `${base}index.html`) return text(200, page, 'text/html')
    if (url.pathname === `${base}assets/index-abc123.js`) {
      const seg = s.adminPath ? `resolveAdminSegment("${s.adminPath}")` : 'resolveAdminSegment(void 0)'
      const repo = s.withRepoVar ? `const r="${OWNER}/${REPO}";` : ''
      return text(200, `${repo}const a=${seg};const api="https://api.github.com";`, 'text/javascript')
    }
    if (url.pathname === `${base}content/store.json`) return text(200, s.storeJson ?? o.storeText, 'application/json')
    if (url.pathname.startsWith(base)) return s.fallback404 ? text(404, page, 'text/html') : text(404, '<h1>404</h1><p>File not found</p>', 'text/html')
    return text(404, '<h1>404</h1>', 'text/html')
  }

  async function fetch(input, init = {}) {
    const url = new URL(typeof input === 'string' ? input : input.url, `https://${OWNER}.github.io`)
    const method = init.method ?? 'GET'
    const headers = init.headers ?? {}
    const bodyText = typeof init.body === 'string' ? init.body : ''
    calls.push({ method, url: url.href, headers: { ...headers }, body: bodyText })
    if (o.offline) throw new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND') })

    if (url.hostname === 'api.github.com') return handleApi(url, method, headers, bodyText)
    if (url.hostname === `${OWNER}.github.io`) {
      // Relative addresses ("/content/store.json", used when the site runs at the root in tests)
      if (typeof input === 'string' && input.startsWith('/') && !input.startsWith(`/${REPO}/`)) {
        return text(200, o.site.storeJson ?? o.storeText, 'application/json')
      }
      return handleSite(url)
    }
    if (url.hostname === 'raw.githubusercontent.com') return text(200, 'image-bytes', 'image/webp')
    throw new TypeError('fetch failed', { cause: new Error(`getaddrinfo ENOTFOUND ${url.hostname}`) })
  }

  return {
    fetch,
    calls,
    options: o,
    /** Full history of the branch, oldest first (commit shas). */
    history,
    headSha,
    commitMessage: (sha) => commits.get(sha)?.message,
    commitParents: (sha) => commits.get(sha)?.parents,
    /** Paths in the repository at a commit (default: the branch head). */
    paths: (sha = headSha()) => [...filesAt(sha).keys()].sort(),
    readText: (path, sha) => {
      const bytes = readFile(path, sha)
      return bytes === undefined ? undefined : dec.decode(bytes)
    },
    readBytes: (path, sha) => readFile(path, sha),
    readStore: (sha) => JSON.parse(dec.decode(readFile('public/content/store.json', sha))),
    /** What changed in a commit compared with its parent: { added, changed, removed } (paths). */
    diff(sha) {
      const parent = commits.get(sha).parents[0]
      const before = parent ? filesAt(parent) : new Map()
      const after = filesAt(sha)
      const added = [], changed = [], removed = []
      for (const [p, s] of after) {
        if (!before.has(p)) added.push(p)
        else if (before.get(p) !== s) changed.push(p)
      }
      for (const p of before.keys()) if (!after.has(p)) removed.push(p)
      return { added: added.sort(), changed: changed.sort(), removed: removed.sort() }
    },
    externalCommit,
  }
}
