import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { makeCategory, makeProduct, renderWithProviders } from '@/test/utils'
import { BulkProductEditor } from './BulkProductEditor'

describe('bulk action review', () => {
  it('requires confirmation and applies the chosen update once', async () => {
    const user = userEvent.setup()
    const onApply = vi.fn().mockResolvedValue(true)
    renderWithProviders(<BulkProductEditor products={[makeProduct(), makeProduct({ id: 'p2' })]} categories={[makeCategory()]} currency="INR" busy={false} onApply={onApply} onClear={() => {}} />)
    await user.selectOptions(screen.getByLabelText('Bulk action'), 'price')
    await user.type(screen.getByLabelText('Bulk fixed price'), '499')
    await user.click(screen.getByRole('button', { name: 'Review bulk change' }))
    expect(onApply).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Apply changes' }))
    await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1))
    expect(onApply).toHaveBeenCalledWith({ price_type: 'static', price: 499 })
  })
})
