import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { Home, Menu, MessageCircle, Search, ShoppingBag, Store, X } from 'lucide-react'
import { useContactLinks, useLabels, usePublicLayout, usePublicPages, useResolveLink, useSiteSettings } from '@/hooks/queries'
import { useFavicon } from '@/hooks/useDocumentTitle'
import { PLATFORM_INFO, buildContactUrl, orderContactLinks } from '@/lib/contact'
import { searchUrl } from '@/lib/filter'
import { fillCopyright } from '@/lib/links'
import { displaySiteName } from '@/lib/site'
import type { ContactLink, FooterConfig, HeaderConfig } from '@/lib/types'
import { cn } from '@/lib/utils'
import { PaymentMethods } from '../PaymentMethods'
import { PlatformIcon } from '../PlatformIcon'
import { SearchForm } from '../SearchForm'
import { SmartLink } from '../SmartLink'
import { ThemeToggle } from '../ThemeToggle'
import { Button } from '../ui/button'
import { Skeleton } from '../ui/misc'
import { DesktopMenu, MobileMenu, useMenuEntries } from './MainMenu'

function Brand({ showLogo = true, showName = true }: { showLogo?: boolean; showName?: boolean }) {
  const { data: settings, isLoading } = useSiteSettings()
  const name = displaySiteName(settings)

  // First visit, name not loaded yet: show a placeholder instead of a wrong name.
  if (isLoading) {
    return (
      <Link to="/" className="flex min-w-0 items-center gap-2.5" aria-label="Home">
        <Skeleton className="size-9 rounded-xl" />
        <Skeleton className="h-5 w-28" />
      </Link>
    )
  }

  return (
    <Link to="/" className="flex min-w-0 items-center gap-2.5" aria-label={`${name} home`}>
      {showLogo &&
        (settings?.logo_url ? (
          <img src={settings.logo_url} alt="" className="size-9 rounded-xl object-cover" width={36} height={36} />
        ) : (
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-linear-to-br from-violet-500 to-pink-500 text-white shadow-md shadow-pink-500/20">
            <ShoppingBag className="size-5" />
          </span>
        ))}
      {(showName || !showLogo) && <span className="truncate text-lg font-extrabold tracking-tight">{name}</span>}
    </Link>
  )
}

function Announcement({ header }: { header: HeaderConfig }) {
  const resolve = useResolveLink()
  const a = header.announcement
  if (!a.is_active || !a.text.trim()) return null
  const link = resolve(a.target)
  return (
    <div className="bg-primary px-4 py-2 text-center text-sm font-medium text-primary-foreground" role="region" aria-label="Announcement">
      {link ? (
        <SmartLink link={link} className="underline-offset-2 hover:underline">
          {a.text}
        </SmartLink>
      ) : (
        a.text
      )}
    </div>
  )
}

function Header({ header }: { header: HeaderConfig }) {
  const [open, setOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const entries = useMenuEntries(header.menu)

  // The box shows the word from the address on the results page, so it is right after Back too.
  const urlQ = location.pathname.endsWith('/products') ? (new URLSearchParams(location.search).get('q') ?? '') : ''
  const [q, setQ] = useState(urlQ)
  useEffect(() => setQ(urlQ), [urlQ, location.key])

  // Menus close when the page changes.
  useEffect(() => {
    setOpen(false)
    setSearchOpen(false)
  }, [location.key])

  // The bar at the bottom of a phone can ask the header to open the search box.
  useEffect(() => {
    const onOpen = () => {
      setSearchOpen(true)
      setOpen(false)
    }
    window.addEventListener('open-search', onOpen)
    return () => window.removeEventListener('open-search', onOpen)
  }, [])

  function submitSearch() {
    setOpen(false)
    setSearchOpen(false)
    navigate(searchUrl(q))
  }

  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
        <Brand showLogo={header.show_logo} showName={header.show_name} />
        <DesktopMenu entries={entries} />
        <div className="ml-auto flex items-center gap-1">
          {header.show_search && <SearchForm value={q} onChange={setQ} onSubmit={submitSearch} className="hidden w-72 md:flex" />}
          {header.show_search && (
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label={searchOpen ? 'Close search' : 'Search'}
              aria-expanded={searchOpen}
              onClick={() => {
                setSearchOpen((v) => !v)
                setOpen(false)
              }}
            >
              {searchOpen ? <X /> : <Search />}
            </Button>
          )}
          {header.show_theme_toggle && <ThemeToggle />}
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            onClick={() => {
              setOpen((v) => !v)
              setSearchOpen(false)
            }}
          >
            {open ? <X /> : <Menu />}
          </Button>
        </div>
      </div>

      {searchOpen && (
        <div className="border-t bg-background px-4 py-3 md:hidden animate-fade-in">
          <SearchForm value={q} onChange={setQ} onSubmit={submitSearch} autoFocus />
        </div>
      )}

      {open && (
        <div className="max-h-[75dvh] overflow-y-auto border-t bg-background px-4 pb-4 pt-3 md:hidden animate-fade-in">
          <MobileMenu entries={entries} onNavigate={() => setOpen(false)} />
        </div>
      )}
    </header>
  )
}

/** Home, Shop, Search and Contact at the bottom of a phone screen (the owner can turn it on). */
function BottomBar() {
  const t = useLabels()
  const { data: links } = useContactLinks()
  const primary = orderContactLinks(links ?? [])[0]
  const contactUrl = primary ? buildContactUrl(primary) : null
  const item = ({ isActive }: { isActive: boolean }) =>
    cn('flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium', isActive ? 'text-primary' : 'text-muted-foreground')
  return (
    <nav
      aria-label="Quick links"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <NavLink to="/" end className={item}>
        <Home className="size-5" aria-hidden="true" /> {t('nav.home')}
      </NavLink>
      <NavLink to="/products" className={item}>
        <Store className="size-5" aria-hidden="true" /> {t('nav.products')}
      </NavLink>
      <button type="button" className={cn(item({ isActive: false }), 'cursor-pointer')} onClick={() => window.dispatchEvent(new Event('open-search'))}>
        <Search className="size-5" aria-hidden="true" /> {t('search.button')}
      </button>
      {primary && contactUrl && (
        <a href={contactUrl} target="_blank" rel="noopener noreferrer" className={item({ isActive: false })}>
          <MessageCircle className="size-5" aria-hidden="true" /> Contact
        </a>
      )}
    </nav>
  )
}

function Footer({ footer }: { footer: FooterConfig }) {
  const { data: settings, isLoading } = useSiteSettings()
  const { data: links } = useContactLinks()
  const t = useLabels()
  const resolve = useResolveLink()
  // While the name is still loading, leave it out instead of showing a wrong one.
  const name = isLoading ? '' : displaySiteName(settings)
  const footerLinks = orderContactLinks(links ?? [])
    .map((l) => ({ l, url: buildContactUrl(l) }))
    .filter((x): x is { l: ContactLink; url: string } => x.url !== null)
  const contactGroups = [
    { key: 'contact', title: t('footer.contacts'), links: footerLinks.filter(({ l }) => !PLATFORM_INFO[l.platform].profile) },
    { key: 'social', title: t('footer.social'), links: footerLinks.filter(({ l }) => PLATFORM_INFO[l.platform].profile) },
  ]
  const text = footer.text.trim() || settings?.footer_text || settings?.tagline
  const columns = footer.columns
    .map((c) => ({
      ...c,
      links: c.links.map((l) => ({ ...l, link: resolve(l.target) })).filter((l) => l.link !== null),
    }))
    .filter((c) => c.links.length > 0)

  return (
    <footer className="mt-20 border-t bg-muted/30">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-10 sm:px-6 md:flex-row md:items-start md:justify-between">
        <div className="space-y-3">
          <Brand />
          {text && <p className="max-w-md text-sm text-muted-foreground">{text}</p>}
          {footer.show_contacts && contactGroups.filter((group) => group.links.length > 0).map(({ key, title, links }) => (
            <div key={key}>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</p>
              <ul className="flex flex-wrap gap-2" aria-label={title}>
                {links.map(({ l, url }) => (
                  <li key={l.id}>
                    <a
                      href={url}
                      target={l.platform === 'phone' || l.platform === 'email' ? undefined : '_blank'}
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center gap-2 rounded-full border bg-background px-3 text-sm font-medium text-muted-foreground transition-colors hover:border-primary hover:text-primary"
                    >
                      <PlatformIcon platform={l.platform} className="size-4 shrink-0" />
                      <span className="wrap-anywhere">{l.label}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {columns.length > 0 && (
          <div className="grid flex-1 grid-cols-1 gap-2 md:max-w-2xl md:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] md:gap-8">
            {columns.map((c) => (
              <details key={c.id} className="group border-b py-2 md:border-0 md:py-0" open>
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-semibold md:min-h-0 md:cursor-default [&::-webkit-details-marker]:hidden">
                  {c.title}
                </summary>
                <ul className="space-y-1 pb-2 pt-1">
                  {c.links.map((l) => (
                    <li key={l.id}>
                      <SmartLink link={l.link!} newTab={l.new_tab} className="inline-flex min-h-9 items-center text-sm text-muted-foreground hover:text-foreground">
                        {l.label}
                      </SmartLink>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        )}
      </div>
      {footer.show_payments && (
        <div className="mx-auto max-w-7xl px-4 pb-8 sm:px-6">
          <PaymentMethods variant="icons" />
        </div>
      )}
      <div className="border-t py-4 text-center text-xs text-muted-foreground">{fillCopyright(footer.copyright, name)}</div>
    </footer>
  )
}

export function SiteLayout() {
  useFavicon()
  const layout = usePublicLayout()
  usePublicPages() // loads early, so menus and links are ready
  const header = layout.data?.header
  const footer = layout.data?.footer
  const bottomBar = header?.bottom_bar === true

  return (
    <div
      className={cn('flex min-h-dvh flex-col', bottomBar && 'pb-14 md:pb-0')}
      style={{ '--bottom-bar-h': bottomBar ? '3.5rem' : '0px' } as React.CSSProperties}
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-background focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      {header && <Announcement header={header} />}
      {header ? (
        <Header header={header} />
      ) : (
        <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur-lg">
          <div className="mx-auto flex h-16 max-w-7xl items-center px-4 sm:px-6">
            <Brand />
          </div>
        </header>
      )}
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      {footer && <Footer footer={footer} />}
      {bottomBar && <BottomBar />}
    </div>
  )
}
