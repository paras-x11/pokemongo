import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

describe('no hardcoded store name', () => {
  function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const full = join(dir, name)
      if (statSync(full).isDirectory()) return sourceFiles(full)
      return /\.(ts|tsx|css)$/.test(name) && !/\.test\.tsx?$/.test(name) && !full.includes(join('src', 'test'))
        ? [full]
        : []
    })
  }

  it('app code never contains a fixed store name, so the super admin controls it', () => {
    const offenders = sourceFiles('src').filter((f) => /pogo/i.test(readFileSync(f, 'utf8')))
    expect(offenders).toEqual([])
  })

  it('index.html has only neutral text', () => {
    expect(readFileSync('index.html', 'utf8')).not.toMatch(/pogo/i)
  })
})
