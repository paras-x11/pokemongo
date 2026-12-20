import { useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import { ChevronDown } from 'lucide-react'
import { useLabels, useResolveLink } from '@/hooks/queries'
import type { ResolvedLink } from '@/lib/links'
import type { MenuItem } from '@/lib/types'
import { cn } from '@/lib/utils'

export interface MenuEntry {
  id: string
  label: string
  link: ResolvedLink | null
  newTab: boolean
  children: MenuEntry[]
}

/** The menu with every target looked up. Items that point at something gone or hidden are left out. */
export function useMenuEntries(menu: MenuItem[] | undefined): MenuEntry[] {
  const resolve = useResolveLink()
  const t = useLabels()
  return useMemo(() => {
    const entry = (item: MenuItem): MenuEntry | null => {
      const link = resolve(item.target)
      const natural = item.target.type === 'home' ? t('nav.home') : item.target.type === 'products' ? t('nav.products') : (link?.name ?? '')
      const children = (item.children ?? []).map(entry).filter((c): c is MenuEntry => c !== null)
      if (!link && children.length === 0) return null
      return { id: item.id, label: item.label.trim() || natural, link, newTab: item.new_tab, children }
    }
    return (menu ?? []).map(entry).filter((e): e is MenuEntry => e !== null && e.label !== '')
  }, [menu, resolve, t])
}

const itemClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'rounded-lg px-3 py-2 text-sm font-semibold transition-colors hover:bg-accent hover:text-accent-foreground',
    isActive ? 'text-primary' : 'text-muted-foreground',
  )

function EntryLink({ e, className, onClick }: { e: MenuEntry; className?: string | ((s: { isActive: boolean }) => string); onClick?: () => void }) {
  if (!e.link) return null
  if (e.link.external) {
    return (
      <a href={e.link.href} target={e.newTab || e.link.href.startsWith('https:') ? '_blank' : undefined} rel="noopener noreferrer" className={typeof className === 'function' ? className({ isActive: false }) : className} onClick={onClick}>
        {e.label}
      </a>
    )
  }
  return (
    <NavLink to={e.link.href} end={e.link.href === '/'} className={className} onClick={onClick}>
      {e.label}
    </NavLink>
  )
}

/** A button that opens a small list below it. Closes on a click outside, on Escape and on a page change. */
function Dropdown({ label, entries }: { label: string; entries: MenuEntry[] }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const { key } = useLocation()
  useEffect(() => setOpen(false), [key])
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
      >
        {label}
        <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && (
        <ul className="absolute left-0 top-full z-50 mt-1 max-h-[70vh] min-w-52 overflow-y-auto rounded-xl border bg-popover p-1 shadow-xl animate-fade-in">
          {entries.map((c) => (
            <li key={c.id}>
              <EntryLink e={c} className={(s) => cn(itemClass(s), 'block')} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const INLINE_LIMIT = 6

/** The menu in the header from tablet width up. More than 6 items: the rest go under "More". */
export function DesktopMenu({ entries }: { entries: MenuEntry[] }) {
  const inline = entries.slice(0, INLINE_LIMIT)
  const rest = entries.slice(INLINE_LIMIT)
  // items with sub-items inside "More" are flattened to keep it one level deep
  const more = rest.flatMap((e) => (e.children.length > 0 ? [...(e.link ? [{ ...e, children: [] }] : []), ...e.children] : [e]))
  return (
    <nav className="ml-4 hidden min-w-0 items-center gap-1 whitespace-nowrap xl:flex" aria-label="Main">
      {inline.map((e) =>
        e.children.length > 0 ? (
          <Dropdown key={e.id} label={e.label} entries={[...(e.link ? [{ ...e, children: [] }] : []), ...e.children]} />
        ) : (
          <EntryLink key={e.id} e={e} className={itemClass} />
        ),
      )}
      {more.length > 0 && <Dropdown label="More" entries={more} />}
    </nav>
  )
}

/** The menu in the phone drawer: sub-items open and close like an accordion. */
export function MobileMenu({ entries, onNavigate }: { entries: MenuEntry[]; onNavigate: () => void }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const mobileItem = ({ isActive }: { isActive: boolean }) => cn(itemClass({ isActive }), 'flex min-h-11 items-center')
  return (
    <nav className="flex flex-col gap-1" aria-label="Mobile">
      {entries.map((e) =>
        e.children.length > 0 ? (
          <div key={e.id}>
            <button
              type="button"
              aria-expanded={openId === e.id}
              onClick={() => setOpenId((v) => (v === e.id ? null : e.id))}
              className="flex min-h-11 w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent"
            >
              {e.label}
              <ChevronDown className={cn('size-4 transition-transform', openId === e.id && 'rotate-180')} aria-hidden="true" />
            </button>
            {openId === e.id && (
              <div className="ml-3 flex flex-col border-l pl-2">
                {e.link && <EntryLink e={e} className={mobileItem} onClick={onNavigate} />}
                {e.children.map((c) => (
                  <EntryLink key={c.id} e={c} className={mobileItem} onClick={onNavigate} />
                ))}
              </div>
            )}
          </div>
        ) : (
          <EntryLink key={e.id} e={e} className={mobileItem} onClick={onNavigate} />
        ),
      )}
    </nav>
  )
}
