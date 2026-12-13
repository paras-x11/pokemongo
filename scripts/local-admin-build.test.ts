import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? files(p) : [p]
  })
}

describe('the published site', () => {
  const out = mkdtempSync(join(tmpdir(), 'site-build-'))
  afterAll(() => rmSync(out, { recursive: true, force: true }))

  it('contains nothing of the local-only password login', () => {
    // A real production build in its own process (the test runner itself runs in "test" mode).
    const env = { ...process.env, NODE_ENV: 'production' }
    delete env.VITEST
    delete env.VITE_GITHUB_REPO
    delete env.BASE_PATH
    execFileSync(process.execPath, [join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--outDir', out, '--emptyOutDir'], {
      env,
      stdio: 'pipe',
    })
    const text = files(out)
      .filter((f) => /\.(js|html|css|json|txt)$/.test(f))
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n')
    expect(text.length).toBeGreaterThan(1000)
    for (const secret of ['__local-admin', 'X-Local-Admin', 'X-Local-Session', 'LOCAL_ADMIN_HASH', 'scrypt$', 'localLogin', 'local-password']) {
      expect(text, secret).not.toContain(secret)
    }
  }, 120_000)
})
