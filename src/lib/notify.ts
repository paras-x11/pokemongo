import { toast } from 'sonner'
import { actionsUrl, isLocalMode } from './github'

/** Toast shown after a save: the change is in GitHub now, and the site updates when it rebuilds. */
export function savedToast(title: string, changed = true): void {
  if (!changed) {
    toast.info('Nothing changed')
    return
  }
  if (isLocalMode()) {
    toast.success(title, { description: 'Saved to the files on this computer. Push with git to publish it.' })
    return
  }
  const url = actionsUrl()
  toast.success(title, {
    description: 'Saved to GitHub. The public site updates when deployment finishes.',
    action: url ? { label: 'Watch progress', onClick: () => window.open(url, '_blank', 'noopener,noreferrer') } : undefined,
  })
}
