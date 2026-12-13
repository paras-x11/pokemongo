import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { ExternalLink, KeyRound, ShieldCheck } from 'lucide-react'
import { resolveRepoName } from '@/auth/token-store'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Spinner } from '@/components/ui/misc'
import { useSiteSettings } from '@/hooks/queries'
import { useDocumentTitle, useFavicon, useNoIndex } from '@/hooks/useDocumentTitle'
import { adminPath } from '@/lib/admin-path'
import { GitHubError, NotOwnerError, parseRepoName, tokenCreationUrl } from '@/lib/github'
import { displaySiteName } from '@/lib/site'

/** Plain-language reason a sign-in failed. */
export function loginErrorMessage(error: unknown, repoName: string): string {
  if (error instanceof NotOwnerError) return error.message
  if (error instanceof GitHubError) {
    switch (error.code) {
      case 'bad-token':
        return 'GitHub does not accept this token. It may be mistyped, expired or deleted. Create a new one with the link above.'
      case 'not-found':
        return `GitHub cannot find ${repoName}, or the token does not include this repository. Check the name, and when creating the token choose "Only select repositories" and pick this site's repository.`
      case 'forbidden':
        return 'This token can only read the repository. Create a new one with "Contents: Read and write".'
      case 'rate-limit':
        return 'GitHub is limiting requests right now. Wait a few minutes and try again.'
      case 'network':
        return error.message
      default:
        return error.message || 'GitHub reported an error. Try again.'
    }
  }
  return error instanceof Error && error.message ? error.message : 'Something went wrong. Try again.'
}

export function LoginPage() {
  useDocumentTitle('Admin sign in')
  const { session, role, loading, signIn, signInLocal } = useAuth()
  const { data: settings } = useSiteSettings()
  const siteName = displaySiteName(settings)
  useFavicon()
  useNoIndex()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? adminPath()

  const knownRepo = resolveRepoName()
  const [repoInput, setRepoInput] = useState('')
  const [token, setToken] = useState('')
  const [remember, setRemember] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [useGitHubToken, setUseGitHubToken] = useState(false)
  const local = import.meta.env.DEV && !useGitHubToken

  if (!loading && session && role) return <Navigate to={from} replace />

  const repoName = knownRepo ?? repoInput.trim()
  const owner = parseRepoName(repoName)?.owner

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (import.meta.env.DEV && local) {
      if (!token) {
        setError('Enter your local password.')
        return
      }
      setBusy(true)
      try {
        await signInLocal(token)
        setToken('')
        navigate(from, { replace: true })
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Sign in failed.')
      } finally {
        setBusy(false)
      }
      return
    }
    if (!knownRepo && !parseRepoName(repoInput)) {
      setError('Enter the repository as owner/name, for example myname/my-store.')
      return
    }
    if (token.trim().length < 20) {
      setError('Paste the whole token. It is a long text that starts with github_pat_.')
      return
    }
    setBusy(true)
    try {
      await signIn(token, { remember, repo: knownRepo ? undefined : repoInput })
      setToken('')
      navigate(from, { replace: true })
    } catch (err) {
      setError(loginErrorMessage(err, repoName))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-muted/40 p-4">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 -top-24 size-96 rounded-full bg-violet-500/20 blur-3xl" />
        <div className="absolute -bottom-24 -right-24 size-96 rounded-full bg-pink-500/20 blur-3xl" />
      </div>

      <div className="relative w-full max-w-md space-y-6 rounded-3xl border bg-card p-7 shadow-xl animate-fade-in">
        <div className="space-y-2 text-center">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-linear-to-br from-violet-500 to-pink-500 text-white shadow-lg shadow-pink-500/20">
            <ShieldCheck className="size-7" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{siteName}</p>
          <h1 className="text-2xl font-extrabold tracking-tight">Admin sign in</h1>
          <p className="text-sm text-muted-foreground">
            {local ? 'Sign in to manage the catalogue on this computer.' : 'Only the owner of this site can sign in, with their GitHub token.'}
          </p>
        </div>

        {!local && <ol className="space-y-2 rounded-2xl bg-muted/60 p-4 text-sm">
          <li>
            <strong>1.</strong>{' '}
            <a
              href={tokenCreationUrl(owner)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-primary underline-offset-2 hover:underline"
            >
              Open GitHub's token page <ExternalLink className="size-3.5" />
            </a>{' '}
            (already filled in).
          </li>
          <li>
            <strong>2.</strong> Under <em>Repository access</em> choose <em>Only select repositories</em> and pick this site's repository. Click{' '}
            <em>Generate token</em>.
          </li>
          <li>
            <strong>3.</strong> Copy the token and paste it below.
          </li>
        </ol>}

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {!local && !knownRepo && (
            <Field label="Repository" htmlFor="repo" hint="Your GitHub username and the repository name, like myname/my-store.">
              <Input
                id="repo"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="myname/my-store"
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
              />
            </Field>
          )}
          <Field
            label={local ? 'Local password' : 'GitHub token'}
            htmlFor="token"
            error={error ?? undefined}
            hint={local ? 'Set or reset the password with npm run local-password.' : undefined}
          >
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="token"
                type="password"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                placeholder={local ? undefined : 'github_pat_...'}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                aria-invalid={!!error}
                aria-describedby={error ? 'token-error' : undefined}
                className="pl-9"
              />
            </div>
          </Field>
          {!local && <label className="flex cursor-pointer items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="mt-0.5 size-4 accent-[var(--primary)]"
            />
            <span>
              Remember me on this device
              <span className="block text-xs text-muted-foreground">Only on your own device. Otherwise you are signed out when you close the browser.</span>
            </span>
          </label>}
          <Button type="submit" className="w-full" size="lg" disabled={busy}>
            {busy ? <Spinner className="size-4" /> : null} Sign in
          </Button>
        </form>

        {import.meta.env.DEV && (
          <Button
            type="button"
            variant="ghost"
            className="w-full"
            disabled={busy}
            onClick={() => {
              setToken('')
              setError(null)
              setUseGitHubToken(local)
            }}
          >
            {local ? 'Use GitHub token' : 'Use local password'}
          </Button>
        )}

        <p className="text-center text-xs text-muted-foreground">
          <Link to="/" className="hover:text-foreground">
            ← Back to the store
          </Link>
        </p>
      </div>
    </div>
  )
}
