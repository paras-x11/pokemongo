import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { setGitHubSession, setLocalMode, verifyOwner, type GitHubUser, type RepoRef } from '@/lib/github'
import type { Role } from '@/lib/types'
import { clearToken, readToken, resolveRepoName, saveRepo, saveToken } from './token-store'

export interface SignInOptions {
  /** Keep the token on this device after the browser is closed. */
  remember: boolean
  /** owner/name, when the site cannot work it out by itself. */
  repo?: string
}

export interface AuthContextValue {
  /** The signed-in GitHub account, or null. Only the repository owner can ever be signed in. */
  session: GitHubUser | null
  role: Role | null
  repo: RepoRef | null
  /** True until we know whether a saved token is still good. */
  loading: boolean
  /** "local" = signed in with the local password on `npm run dev` (saves go to files, not GitHub). */
  mode: 'github' | 'local' | null
  signIn: (token: string, options: SignInOptions) => Promise<void>
  /** Local password sign-in. Exists only on the dev server. */
  signInLocal: (password: string) => Promise<void>
  signOut: () => void
}

const LOCAL_USER: GitHubUser = { login: 'local', name: 'Local mode', avatarUrl: '' }

export const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [session, setSession] = useState<GitHubUser | null>(null)
  const [repo, setRepo] = useState<RepoRef | null>(null)
  const [loading, setLoading] = useState(true)
  const [mode, setMode] = useState<'github' | 'local' | null>(null)

  // A token saved earlier (this tab, or this device if "remember" was ticked): check it is still good.
  useEffect(() => {
    let active = true
    const token = readToken()
    const repoName = resolveRepoName()
    if (!token || !repoName) {
      if (import.meta.env.DEV) {
        // a local password session from earlier in this tab
        import('@/lib/local-admin')
          .then((m) => m.localStillSignedIn())
          .then((ok) => {
            if (!active || !ok) return
            setLocalMode(true)
            setSession(LOCAL_USER)
            setMode('local')
          })
          .finally(() => active && setLoading(false))
      } else {
        setLoading(false)
      }
      return () => {
        active = false
      }
    }
    verifyOwner(token, repoName)
      .then(({ user, repo: r }) => {
        if (!active) return
        setGitHubSession({ token, repo: r })
        setSession(user)
        setRepo(r)
        setMode('github')
      })
      .catch(() => {
        if (active) {
          clearToken() // expired, revoked, wrong repository or not the owner
          setGitHubSession(null)
        }
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [])

  const signIn = useCallback(async (token: string, options: SignInOptions) => {
    const repoName = options.repo?.trim() || resolveRepoName()
    if (!repoName) throw new Error('Enter the repository name (owner/name).')
    const { user, repo: r } = await verifyOwner(token.trim(), repoName)
    // Everything above must succeed before the token is stored anywhere.
    saveToken(token.trim(), options.remember)
    saveRepo(`${r.owner}/${r.name}`)
    setGitHubSession({ token: token.trim(), repo: r })
    setLocalMode(false)
    setSession(user)
    setRepo(r)
    setMode('github')
  }, [])

  const signInLocal = useCallback(async (password: string) => {
    if (import.meta.env.DEV) {
      const { localLogin } = await import('@/lib/local-admin')
      await localLogin(password)
    } else {
      throw new Error('Local sign-in is only available on the local dev server.')
    }
    clearToken()
    setGitHubSession(null)
    setLocalMode(true)
    setSession(LOCAL_USER)
    setRepo(null)
    setMode('local')
  }, [])

  const signOut = useCallback(() => {
    if (import.meta.env.DEV) {
      void import('@/lib/local-admin').then((m) => m.localLogout())
      setLocalMode(false)
    }
    clearToken()
    setGitHubSession(null)
    setSession(null)
    setRepo(null)
    setMode(null)
    // Forget everything read with the token.
    qc.removeQueries({ predicate: (q) => q.queryKey.includes('all') || q.queryKey.includes('admin') })
  }, [qc])

  const value = useMemo<AuthContextValue>(
    () => ({ session, role: session ? 'owner' : null, repo, loading, mode, signIn, signInLocal, signOut }),
    [session, repo, loading, mode, signIn, signInLocal, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
