import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { handlePreloadError } from '@/lib/chunk-reload'
import { ErrorBoundary } from './ErrorBoundary'
import { ScrollManager } from './ScrollManager'

function Boom(): never {
  throw new Error('boom')
}

describe('ErrorBoundary', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('shows a Reload message instead of a blank screen', () => {
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong')
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
  })

  it('recovers when the page address changes', () => {
    const { rerender } = render(
      <ErrorBoundary resetKey="a">
        <Boom />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toBeInTheDocument()
    rerender(
      <ErrorBoundary resetKey="b">
        <p>fine now</p>
      </ErrorBoundary>,
    )
    expect(screen.getByText('fine now')).toBeInTheDocument()
  })
})

describe('handlePreloadError', () => {
  beforeEach(() => sessionStorage.clear())

  it('reloads once, then lets the error show', () => {
    const reload = vi.fn()
    Object.defineProperty(window, 'location', { value: { ...window.location, reload }, writable: true })
    const ev = { preventDefault: vi.fn() }
    expect(handlePreloadError(ev, 100_000)).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(handlePreloadError(ev, 103_000)).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(handlePreloadError(ev, 200_000)).toBe(true)
  })
})

describe('ScrollManager', () => {
  function Nav() {
    const navigate = useNavigate()
    return (
      <>
        <button onClick={() => navigate('/b')}>go</button>
        <button onClick={() => navigate(-1)}>back</button>
      </>
    )
  }

  function setup() {
    return render(
      <MemoryRouter initialEntries={['/a']}>
        <ScrollManager />
        <Nav />
        <Routes>
          <Route path="/a" element={<p>page a</p>} />
          <Route path="/b" element={<p>page b</p>} />
        </Routes>
      </MemoryRouter>,
    )
  }

  beforeEach(() => {
    sessionStorage.clear()
    vi.mocked(window.scrollTo).mockClear()
  })

  it('goes to the top on a new page', async () => {
    setup()
    await userEvent.click(screen.getByText('go'))
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0 })
  })

  it('returns to the saved position on Back', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    setup()
    Object.defineProperty(window, 'scrollY', { value: 640, configurable: true })
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
    await userEvent.click(screen.getByText('go'))
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
    await userEvent.click(screen.getByText('back'))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120)
    })
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 640 })
    vi.useRealTimers()
  })
})
