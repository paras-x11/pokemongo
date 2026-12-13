import type { ReactNode } from 'react'
import { Link, Navigate, Outlet, useLocation } from 'react-router'
import { LogOut, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/misc'
import { adminPath } from '@/lib/admin-path'
import { useAuth } from './AuthProvider'

function FullScreen({ children }: { children: ReactNode }) {
  return <div className="grid min-h-dvh place-items-center bg-muted/40 p-4">{children}</div>
}

export function AccessDenied({ title, message, showSignOut }: { title: string; message: string; showSignOut?: boolean }) {
  const { signOut, session } = useAuth()
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 rounded-3xl border bg-card p-8 text-center shadow-sm">
      <div className="grid size-14 place-items-center rounded-2xl bg-destructive/10 text-destructive">
        <ShieldAlert className="size-7" />
      </div>
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="text-sm text-muted-foreground">{message}</p>
      {session && <p className="text-xs text-muted-foreground">Signed in as {session.login}</p>}
      <div className="flex gap-2">
        <Button asChild variant="outline">
          <Link to="/">Back to site</Link>
        </Button>
        {showSignOut && (
          <Button onClick={() => signOut()}>
            <LogOut /> Sign out
          </Button>
        )}
      </div>
    </div>
  )
}

/** Only the owner of the repository (signed in with their GitHub token) can see the nested routes. */
export function RequireOwner({ children }: { children?: ReactNode }) {
  const { session, role, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <FullScreen>
        <Spinner className="size-8 text-primary" />
      </FullScreen>
    )
  }
  if (!session) {
    return <Navigate to={adminPath('login')} replace state={{ from: location.pathname }} />
  }
  if (role !== 'owner') {
    return (
      <FullScreen>
        <AccessDenied title="Access denied" message="Only the owner of this site can use the admin panel." showSignOut />
      </FullScreen>
    )
  }
  return children ? <>{children}</> : <Outlet />
}
