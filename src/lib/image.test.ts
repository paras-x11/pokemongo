import { beforeEach, describe, expect, it, vi } from 'vitest'

const compressMock = vi.hoisted(() => vi.fn())
vi.mock('browser-image-compression', () => ({ default: compressMock }))

import { compressImage, ImageValidationError, MAX_DIMENSION } from './image'

function file(name: string, type: string, size = 1000) {
  const f = new File([new Uint8Array(10)], name, { type })
  Object.defineProperty(f, 'size', { value: size })
  return f
}

describe('compressImage', () => {
  beforeEach(() => {
    compressMock.mockReset()
  })

  it('resizes to at most 1600 px and converts to WebP', async () => {
    compressMock.mockResolvedValue(new Blob(['x'], { type: 'image/webp' }))
    const out = await compressImage(file('photo.JPG', 'image/jpeg', 4_000_000))

    expect(compressMock).toHaveBeenCalledTimes(1)
    const options = compressMock.mock.calls[0][1]
    expect(options.maxWidthOrHeight).toBe(MAX_DIMENSION)
    expect(MAX_DIMENSION).toBe(1600)
    expect(options.fileType).toBe('image/webp')
    expect(options.initialQuality).toBeCloseTo(0.8)
    expect(out.type).toBe('image/webp')
    expect(out.name).toBe('photo.webp')
  })

  it('falls back to JPEG when the browser cannot encode WebP', async () => {
    compressMock
      .mockResolvedValueOnce(new Blob(['x'], { type: 'image/png' }))
      .mockResolvedValueOnce(new Blob(['x'], { type: 'image/jpeg' }))
    const out = await compressImage(file('a.png', 'image/png'))
    expect(compressMock.mock.calls[1][1].fileType).toBe('image/jpeg')
    expect(out.type).toBe('image/jpeg')
    expect(out.name).toBe('a.jpg')
  })

  it('rejects unsupported types and files over 15 MB before compressing', async () => {
    await expect(compressImage(file('a.gif', 'image/gif'))).rejects.toBeInstanceOf(ImageValidationError)
    await expect(compressImage(file('big.jpg', 'image/jpeg', 16 * 1024 * 1024))).rejects.toThrow(/15 MB/)
    expect(compressMock).not.toHaveBeenCalled()
  })
})
