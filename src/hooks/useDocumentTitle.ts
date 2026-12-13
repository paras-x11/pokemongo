import { useEffect } from 'react'
import { displaySiteName } from '@/lib/site'
import { useSiteSettings } from './queries'

/** Sets the browser tab title ("Page · Site name"), the meta description and the tab icon. */
export function useDocumentTitle(title?: string, description?: string) {
  const { data: settings, isLoading } = useSiteSettings()
  const siteName = displaySiteName(settings)

  useEffect(() => {
    // Leave the title from index.html alone until the real name is known.
    if (isLoading) return
    document.title = title ? `${title} · ${siteName}` : siteName
  }, [title, siteName, isLoading])

  useEffect(() => {
    const text = description || settings?.tagline
    if (!text) return
    let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]')
    if (!meta) {
      meta = document.createElement('meta')
      meta.name = 'description'
      document.head.appendChild(meta)
    }
    meta.content = text.slice(0, 160)
  }, [description, settings?.tagline])
}

/** Asks search engines not to list this page (used on the admin pages). Removed again on leaving. */
export function useNoIndex() {
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex,nofollow'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])
}

/** Uses the uploaded logo as the tab icon (once per app, mounted in the layouts). */
export function useFavicon() {
  const { data: settings } = useSiteSettings()
  const logo = settings?.logo_url ?? null

  useEffect(() => {
    if (!logo) return
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (!link) {
      link = document.createElement('link')
      link.rel = 'icon'
      document.head.appendChild(link)
    }
    link.removeAttribute('type')
    link.href = logo
  }, [logo])
}
