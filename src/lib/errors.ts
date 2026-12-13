import { ContentError } from './content-rules'
import { GitHubError, NotOwnerError } from './github'

/** Turn any error from saving or loading into a short message the owner can act on. */
export function friendlyError(error: unknown): string {
  if (!error) return 'Something went wrong.'

  if (error instanceof ContentError) return error.message
  if (error instanceof NotOwnerError) return error.message

  if (error instanceof GitHubError) {
    switch (error.code) {
      case 'bad-token':
        return 'Your GitHub token is not valid or has expired. Sign out and sign in with a new token.'
      case 'forbidden':
        return 'GitHub refused this change. The token needs "Contents: Read and write" on this repository.'
      case 'rate-limit':
        return 'GitHub is limiting requests right now. Wait a few minutes and try again.'
      case 'not-found':
        return /store\.json/.test(error.message)
          ? error.message
          : 'GitHub could not find this repository, or your token does not include it. Check the repository name and the token.'
      case 'conflict':
        return 'The site was changed while you were saving. Reload the page and try again.'
      case 'invalid':
        return `GitHub did not accept the change: ${error.message}`
      case 'network':
        return error.message
      default:
        return error.message || 'GitHub reported an error. Try again.'
    }
  }

  const e = (typeof error === 'object' ? error : { message: String(error) }) as { message?: string }
  const msg = e.message ?? ''
  if (/failed to fetch|networkerror|load failed/i.test(msg)) return 'Network error. Check your connection and try again.'
  return msg || 'Something went wrong.'
}
