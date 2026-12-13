import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

// The admin address is configurable (VITE_ADMIN_PATH). App code must build links with
// adminPath() from src/lib/admin-path.ts, never with a typed-out "/admin..." string.

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) return sourceFiles(full)
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : []
  })
}

describe('no hardcoded admin address', () => {
  it('app code never types "/admin" outside src/lib/admin-path.ts', () => {
    const offenders = sourceFiles('src')
      .filter((f) => !f.replaceAll('\\', '/').endsWith('src/lib/admin-path.ts'))
      .flatMap((f) =>
        readFileSync(f, 'utf8')
          .split('\n')
          .map((line, i) => ({ f: f.replaceAll('\\', '/'), n: i + 1, line }))
          .filter(({ line }) => /['"`]\/admin|path="admin"/.test(line)),
      )
      .map(({ f, n, line }) => `${f}:${n} ${line.trim()}`)
    expect(offenders).toEqual([])
  })

  it('no committed file contains the owner private admin address', () => {
    // The real value lives only in docs/ (not committed) and the owner's own .env.
    // It is assembled from pieces here so this test file does not contain it either.
    const privateValue = ['prs', '1102'].join('-')
    const committed = ['README.md', '.env.example', '.github/workflows/deploy.yml', 'public/content/store.json']
    for (const f of committed) {
      expect(readFileSync(f, 'utf8'), f).not.toContain(privateValue)
    }
    const everything = [...sourceFiles('src'), ...sourceFiles('scripts'), 'vite.config.ts', 'index.html']
    const offenders = everything.filter((f) => readFileSync(f, 'utf8').includes(privateValue))
    expect(offenders).toEqual([])
  })
})
