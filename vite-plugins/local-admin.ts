/**
 * Dev-server only (`apply: 'serve'`): connects the admin panel to the local files so the owner can
 * sign in with a local password while running `npm run dev`. It is not part of the production build.
 */
import { existsSync, readFileSync } from 'node:fs'
import type { IncomingMessage } from 'node:http'
import { join } from 'node:path'
import { parseEnv } from 'node:util'
import type { Plugin } from 'vite'
import { createLocalAdmin } from './local-admin-core.ts'

const MAX_BODY = 40 * 1024 * 1024

/** Follow Vite's file precedence without expanding the dollar signs in a scrypt hash. */
export function readLocalAdminHash(root: string, mode: string): string | undefined {
  if (process.env.LOCAL_ADMIN_HASH !== undefined) return process.env.LOCAL_ADMIN_HASH
  for (const name of [`.env.${mode}.local`, `.env.${mode}`, '.env.local', '.env']) {
    const path = join(root, name)
    if (!existsSync(path)) continue
    const hash = parseEnv(readFileSync(path, 'utf8')).LOCAL_ADMIN_HASH
    if (hash !== undefined) return hash
  }
}

function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolveBody, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (c: Buffer) => {
      size += c.length
      if (size > MAX_BODY) {
        reject(new Error('too large'))
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on('end', () => {
      if (chunks.length === 0) return resolveBody(undefined)
      try {
        resolveBody(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(new Error('bad json'))
      }
    })
    req.on('error', reject)
  })
}

export function localAdminPlugin(): Plugin {
  return {
    name: 'local-admin',
    apply: 'serve',
    configureServer(server) {
      const { root, envDir, mode } = server.config
      const admin = createLocalAdmin({ root, hash: envDir === false ? process.env.LOCAL_ADMIN_HASH : readLocalAdminHash(envDir, mode) })

      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost')
        const m = /\/__local-admin\/([a-z]+)$/.exec(url.pathname)
        if (!m) return next()

        const send = (status: number, json: unknown) => {
          res.statusCode = status
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.setHeader('Cache-Control', 'no-store')
          res.end(JSON.stringify(json))
        }

        const headers: Record<string, string | undefined> = {}
        for (const [k, v] of Object.entries(req.headers)) headers[k] = Array.isArray(v) ? v[0] : v

        const run = async () => {
          const method = req.method ?? 'GET'
          if (method === 'POST' && !(headers['content-type'] ?? '').startsWith('application/json')) {
            return send(415, { error: 'JSON only.' })
          }
          let body: unknown
          if (method === 'POST') body = await readBody(req)
          const out = admin.handle({ method, action: m[1], headers, remoteAddress: req.socket.remoteAddress, body })
          send(out.status, out.json)
        }
        run().catch(() => send(400, { error: 'Bad request.' }))
      })
    },
  }
}
