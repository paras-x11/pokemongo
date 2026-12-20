/**
 * Build-time steps for the store site:
 *   1. Check public/content/store.json against the rules, and that every photo it names exists.
 *      A bad hand-edit makes the build (and so the deploy) fail with a clear message instead of
 *      publishing a broken site.
 *   2. Add the security policy (CSP) to index.html.
 *   3. Put the store name and tagline into index.html for link previews.
 *   4. Copy index.html to 404.html, so links such as /p/some-product work after a page refresh.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Plugin } from 'vite'
import { resolveAdminSegment } from '../src/lib/admin-segment.ts'
import { MEDIA_DIR, STORE_FILE, collectImageRefs, isMediaRef, validateStore } from '../src/lib/content-rules.ts'
import type { StoreData } from '../src/lib/types.ts'
import { injectMeta } from './inject-meta.ts'
import { absoluteImage, buildSitemap, listRoutes } from './routes.ts'

/**
 * What the browser may load. Scripts only from the site itself, and the page may only talk to
 * itself and GitHub's API. This makes it very hard for injected code to steal the admin token.
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' https: data: blob:",
  "connect-src 'self' https://api.github.com",
  // only the YouTube video block loads another site inside the page, and only the privacy-friendly YouTube address
  "frame-src https://www.youtube-nocookie.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ')

export function addCsp(html: string): string {
  const tag = `<meta http-equiv="Content-Security-Policy" content="${CSP}" />`
  if (html.includes('http-equiv="Content-Security-Policy"')) return html
  return html.replace(/<head>/i, `<head>\n    ${tag}`)
}

/** The public address of the site on GitHub Pages, from "owner/repo". Null when unknown. */
export function pagesUrl(repo: string | undefined): string | null {
  const m = /^([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)$/.exec((repo ?? '').trim())
  if (!m) return null
  const [, owner, name] = m
  return name.toLowerCase() === `${owner.toLowerCase()}.github.io` ? `https://${owner}.github.io/` : `https://${owner}.github.io/${name}/`
}

export interface StoreCheck {
  store: StoreData | null
  errors: string[]
}

/** Check the store file and its photos. Used by the build and by `npm run doctor`. */
export function checkStoreFiles(root: string): StoreCheck {
  const file = join(root, STORE_FILE)
  if (!existsSync(file)) return { store: null, errors: [`${STORE_FILE} was not found.`] }
  let data: unknown
  try {
    data = JSON.parse(readFileSync(file, 'utf8'))
  } catch (e) {
    return { store: null, errors: [`${STORE_FILE} is not valid JSON (${(e as Error).message}).`] }
  }
  const errors = validateStore(data)
  if (errors.length > 0) return { store: null, errors }
  const store = data as StoreData
  for (const ref of new Set(collectImageRefs(store))) {
    if (isMediaRef(ref) && !existsSync(join(root, MEDIA_DIR, ref.slice('media/'.length)))) {
      errors.push(`The photo "${ref}" is used in the store but the file ${MEDIA_DIR}/${ref.slice('media/'.length)} does not exist.`)
    }
  }
  return { store: errors.length ? null : store, errors }
}

export function storePlugin(): Plugin {
  let root = process.cwd()
  let outDir = 'dist'
  let store: StoreData | null = null
  let adminPath = 'admin'

  return {
    name: 'store-build-steps',
    apply: 'build',

    configResolved(config) {
      root = config.root
      outDir = resolve(config.root, config.build.outDir)
      adminPath = resolveAdminSegment(config.env.VITE_ADMIN_PATH ?? process.env.VITE_ADMIN_PATH)
    },

    buildStart() {
      const check = checkStoreFiles(root)
      if (check.errors.length > 0) {
        this.error(
          `\n\nThe store data has problems, so the site was NOT built:\n${check.errors.map((e) => `  - ${e}`).join('\n')}\n\nFix ${STORE_FILE} (or restore it from the GitHub history) and build again.\n`,
        )
      }
      store = check.store
      // A page may not take the address of the admin panel.
      const clash = store?.pages?.find((p) => !p.is_home && p.slug === adminPath)
      if (clash) {
        this.error(`\n\nThe page "${clash.title}" uses the address /${clash.slug}, which is the address of the admin panel, so the site was NOT built.\nChange the address of that page in Admin > Pages (or edit ${STORE_FILE}) and build again.\n`)
      }
    },

    transformIndexHtml: {
      order: 'post',
      handler: (html) => addCsp(html),
    },

    closeBundle() {
      const index = join(outDir, 'index.html')
      if (!existsSync(index) || !store) return
      const site = process.env.SITE_URL?.trim() || pagesUrl(process.env.VITE_GITHUB_REPO)
      const template = readFileSync(index, 'utf8')
      const routes = listRoutes(store)

      // The home page (also used as 404.html, so any other address still opens the app).
      const homeRoute = routes[0]
      const homeHtml = injectMeta(template, { name: store.settings.site_name, tagline: homeRoute.description, imageUrl: absoluteImage(homeRoute.image, site) })
      writeFileSync(index, homeHtml)
      copyFileSync(index, join(outDir, '404.html'))

      // One file per address, with its own title and preview photo, so shared links look right
      // and nothing is served with a "404" status.
      for (const r of routes.slice(1)) {
        const dir = join(outDir, ...r.path.split('/'))
        mkdirSync(dir, { recursive: true })
        writeFileSync(join(dir, 'index.html'), injectMeta(template, { name: r.title, tagline: r.description, imageUrl: absoluteImage(r.image, site) }))
      }

      if (site) writeFileSync(join(outDir, 'sitemap.xml'), buildSitemap(routes, site))
    },
  }
}
