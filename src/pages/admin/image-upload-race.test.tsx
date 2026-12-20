import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeCategory, makeProduct, renderWithProviders } from '@/test/utils'
import { discardPending, pendingCount } from '@/lib/pending-images'
import { imageUploadsBusy } from '@/lib/image-upload-jobs'
import { ProductForm } from './ProductForm'

const compression = vi.hoisted(() => vi.fn())
vi.mock('@/lib/image', async (original) => ({ ...(await original<object>()), compressImage: compression }))

afterEach(() => {
  discardPending(['blob:audit-photo'])
  vi.unstubAllGlobals()
  compression.mockReset()
})

describe('save while preparing photos', () => {
  it('requires compression to finish before saving and includes the finished photo', async () => {
    const user = userEvent.setup()
    const file = new File(['test'], 'photo.webp', { type: 'image/webp' })
    let resolve!: (file: File) => void
    compression.mockReturnValueOnce(new Promise<File>((done) => { resolve = done }))
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL() { return 'blob:audit-photo' }
      static revokeObjectURL() {}
    })
    const onSubmit = vi.fn()
    const { container } = renderWithProviders(<ProductForm initial={makeProduct({ images: [] })} categories={[makeCategory()]} currency="USD" onSubmit={onSubmit} onCancel={() => {}} />)
    await user.upload(container.querySelector<HTMLInputElement>('#p-images')!, file)
    expect(imageUploadsBusy()).toBe(true)
    await waitFor(() => expect(screen.getByRole('button', { name: /Preparing photos/ })).toBeDisabled())
    expect(screen.getByRole('button', { name: 'Preview product' })).toBeDisabled()
    expect(onSubmit).not.toHaveBeenCalled()
    await act(async () => { resolve(file) })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save product' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Save product' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ images: ['blob:audit-photo'] })))
    expect(imageUploadsBusy()).toBe(false)
  })

  it('discards a pending upload when the editor has been closed', async () => {
    const user = userEvent.setup()
    const file = new File(['test'], 'photo.webp', { type: 'image/webp' })
    const baseline = pendingCount()
    let resolve!: (file: File) => void
    compression.mockReturnValueOnce(new Promise<File>((done) => { resolve = done }))
    const view = renderWithProviders(<ProductForm initial={makeProduct({ images: [] })} categories={[makeCategory()]} currency="USD" onSubmit={() => {}} onCancel={() => {}} />)
    await user.upload(view.container.querySelector<HTMLInputElement>('#p-images')!, file)
    view.unmount()
    await act(async () => { resolve(file) })
    expect(imageUploadsBusy()).toBe(false)
    expect(pendingCount()).toBe(baseline)
  })
})
