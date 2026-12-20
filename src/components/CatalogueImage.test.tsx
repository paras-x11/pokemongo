import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { CatalogueImage } from './CatalogueImage'

describe('catalogue images', () => {
  it('keeps an accessible fallback when a source fails and retries changed sources', () => {
    const { rerender } = render(<CatalogueImage src="https://example.test/photo.webp" alt="Listing photo" className="aspect-square" />)
    fireEvent.error(screen.getByRole('img', { name: 'Listing photo' }))
    expect(screen.getByRole('img', { name: 'Listing photo' })).toHaveClass('aspect-square')
    expect(screen.getByRole('img', { name: 'Listing photo' }).tagName).toBe('DIV')
    rerender(<CatalogueImage src="https://example.test/next.webp" alt="Listing photo" />)
    expect(screen.getByRole('img', { name: 'Listing photo' })).toHaveAttribute('src', 'https://example.test/next.webp')
  })
})
