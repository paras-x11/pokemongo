// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { isFramed } from './frame-guard'
import { discardPending, forgetPending, getPending, isPending, pendingCount, registerPending } from './pending-images'

describe('photos waiting to be saved', () => {
  const file = () => new File([new Uint8Array([1, 2, 3])], 'a.webp', { type: 'image/webp' })

  it('are tracked until saved or thrown away', () => {
    const before = pendingCount()
    const url = registerPending(file())
    expect(url.startsWith('blob:')).toBe(true)
    expect(isPending(url)).toBe(true)
    expect(getPending(url)?.size).toBe(3)
    expect(pendingCount()).toBe(before + 1)
    discardPending([url])
    expect(isPending(url)).toBe(false)
    expect(pendingCount()).toBe(before)
  })

  it('stop being tracked after a save, without being thrown away twice', () => {
    const url = registerPending(file())
    forgetPending([url])
    expect(isPending(url)).toBe(false)
    expect(() => discardPending([url, null, undefined, 'https://example.com/x.webp'])).not.toThrow()
  })

  it('only counts addresses it created itself', () => {
    expect(isPending('blob:https://evil.example/123')).toBe(false)
    expect(isPending(null)).toBe(false)
  })
})

describe('frame guard', () => {
  it('detects a page shown inside another page', () => {
    const top = {}
    expect(isFramed({ self: top, top } as never)).toBe(false)
    expect(isFramed({ self: {}, top: {} } as never)).toBe(true)
  })

  it('treats a blocked check as framed', () => {
    const win = {
      self: {},
      get top() {
        throw new Error('SecurityError')
      },
    }
    expect(isFramed(win as never)).toBe(true)
  })
})
