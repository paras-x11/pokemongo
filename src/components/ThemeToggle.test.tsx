import { afterEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeToggle } from './ThemeToggle'
afterEach(() => {
  document.documentElement.classList.remove('dark')
  localStorage.removeItem('theme')
})
describe('theme toggle', () => {
  it('switches from dark to light and saves the explicit choice', async () => {
    document.documentElement.classList.add('dark')
    render(<ThemeToggle />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Switch to light mode' }))
    expect(document.documentElement).not.toHaveClass('dark')
    expect(localStorage.getItem('theme')).toBe('light')
    await user.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
    expect(document.documentElement).toHaveClass('dark')
    expect(localStorage.getItem('theme')).toBe('dark')
  })
})
