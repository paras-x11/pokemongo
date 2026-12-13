import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { Route, Routes } from 'react-router'
import { renderWithProviders, settingsFixture } from '@/test/utils'

const api = vi.hoisted(() => ({ fetchSiteSettings: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<object>()), ...api }))

import { saveCachedSettings } from '@/lib/site'
import { SiteLayout } from './SiteLayout'

function App() {
  return (
    <Routes>
      <Route element={<SiteLayout />}>
        <Route index element={<p>page</p>} />
      </Route>
    </Routes>
  )
}

describe('store name while loading', () => {
  beforeEach(() => {
    localStorage.clear()
    api.fetchSiteSettings.mockReset()
  })

  it('first visit: shows a placeholder, never a wrong name, then the real name', async () => {
    let resolve!: (v: unknown) => void
    api.fetchSiteSettings.mockReturnValue(new Promise((r) => (resolve = r)))
    renderWithProviders(<App />, { data: { settings: 'pending' } })

    expect(screen.queryByText(/store/i)).not.toBeInTheDocument()
    expect(screen.queryByText('My Store')).not.toBeInTheDocument()

    resolve({ ...settingsFixture, site_name: 'Sunny Shop' })
    expect(await screen.findAllByText('Sunny Shop')).not.toHaveLength(0)
    // And it is remembered for the next visit.
    await waitFor(() => expect(localStorage.getItem('site-settings-cache-v1')).toContain('Sunny Shop'))
  })

  it('return visit: the remembered name shows immediately, before the network answers', () => {
    saveCachedSettings({ ...settingsFixture, site_name: 'Remembered Shop' })
    api.fetchSiteSettings.mockReturnValue(new Promise(() => {}))
    renderWithProviders(<App />, { data: { settings: 'pending' } })
    expect(screen.getAllByText('Remembered Shop').length).toBeGreaterThan(0)
  })
})
