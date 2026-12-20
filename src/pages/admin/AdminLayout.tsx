import { useState, type ReactNode } from 'react'
import { NavLink, Outlet } from 'react-router'
import {
  ExternalLink,
  FileText,
  FolderTree,
  GitBranch,
  HardDrive,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Package,
  PanelBottom,
  PanelTop,
  ShoppingCart,
  Settings,
  Compass,
  Type,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useAuth } from '@/auth/AuthProvider'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/misc'
import { useSiteSettings } from '@/hooks/queries'
import { useFavicon, useNoIndex } from '@/hooks/useDocumentTitle'
import { adminPath } from '@/lib/admin-path'
import { displaySiteName } from '@/lib/site'
import { cn } from '@/lib/utils'

export interface AdminNavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

/** Only the owner can open the admin panel, so every page is shown. */
export const ADMIN_NAV: AdminNavItem[] = [
  { to: adminPath(), label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: adminPath('products'), label: 'Products', icon: Package },
  { to: adminPath('categories'), label: 'Categories', icon: FolderTree },
  { to: adminPath('pages'), label: 'Pages', icon: FileText },
  { to: adminPath('menu'), label: 'Menu and header', icon: PanelTop },
  { to: adminPath('footer'), label: 'Footer', icon: PanelBottom },
  { to: adminPath('shop'), label: 'Product page', icon: ShoppingCart },
  { to: adminPath('contacts'), label: 'Contact links', icon: MessageCircle },
  { to: adminPath('payments'), label: 'Payment methods', icon: Wallet },
  { to: adminPath('texts'), label: 'Texts', icon: Type },
  { to: adminPath('settings'), label: 'Site settings', icon: Settings },
  { to: adminPath('backup'), label: 'Backup and restore', icon: HardDrive },
]

export function AdminSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { session, repo, signOut } = useAuth()
  const { data: settings } = useSiteSettings()
  const siteName = displaySiteName(settings)
  const items = ADMIN_NAV

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4">
      <div className="flex items-center gap-2.5 px-2 pt-1">
        <span className="grid size-9 place-items-center rounded-xl border border-primary/25 bg-primary/15 text-primary">
          <Compass className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate font-extrabold leading-tight">{siteName}</p>
          <p className="text-xs text-muted-foreground">Admin panel</p>
          <Badge variant="solid" className="mt-0.5">
            Owner
          </Badge>
        </div>
      </div>

      <nav className="flex flex-1 flex-col gap-1" aria-label="Admin">
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
                  : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
              )
            }
          >
            <Icon className="size-4.5" />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="space-y-2 border-t pt-4">
        <a
          href={import.meta.env.BASE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground"
        >
          <ExternalLink className="size-4.5" /> View site
        </a>
        {repo && (
          <a
            href={`https://github.com/${repo.owner}/${repo.name}/actions`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          >
            <GitBranch className="size-4.5" /> Deploys (GitHub)
          </a>
        )}
        <p className="truncate px-3 text-xs text-muted-foreground" title={session?.login ?? ''}>
          Signed in as {session?.login}
        </p>
        <div className="flex items-center gap-2">
          <Button variant="outline" className="flex-1" onClick={() => signOut()}>
            <LogOut /> Sign out
          </Button>
          <ThemeToggle />
        </div>
      </div>
    </div>
  )
}

export function AdminLayout() {
  const [open, setOpen] = useState(false)
  const { data: settings } = useSiteSettings()
  const { mode } = useAuth()
  useFavicon()
  useNoIndex()

  return (
    <div className="min-h-dvh bg-muted/30">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r bg-card lg:block">
        <AdminSidebar />
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-card/90 px-4 backdrop-blur lg:hidden">
        <Button variant="ghost" size="icon" aria-label="Open menu" onClick={() => setOpen(true)}>
          <Menu />
        </Button>
        <span className="truncate font-bold">{displaySiteName(settings)} · Admin</span>
      </header>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
          <button
            type="button"
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-72 bg-card shadow-2xl animate-fade-in">
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-2 top-2"
              aria-label="Close menu"
              onClick={() => setOpen(false)}
            >
              <X />
            </Button>
            <AdminSidebar onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}

      <main className="lg:pl-64">
        <div className="mx-auto max-w-6xl p-4 sm:p-6 lg:p-8">
          {mode === 'local' && (
            <p role="status" className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
              <strong>Local mode.</strong> Saves go to the files on this computer, not to GitHub. To publish, push the changes with git.
            </p>
          )}
          <Outlet />
        </div>
      </main>
    </div>
  )
}

export function AdminPageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}
