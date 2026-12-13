import type { ReactNode } from 'react'
import { Info } from 'lucide-react'

/** A short blue note at the top of an admin page: what this page does and where visitors see it. */
export function HelpBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <aside className="mb-6 flex gap-3 rounded-2xl border border-sky-500/30 bg-sky-500/10 p-4 text-sm" aria-label={title}>
      <Info className="mt-0.5 size-5 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
      <div className="space-y-1">
        <p className="font-semibold">{title}</p>
        <div className="space-y-1 text-muted-foreground">{children}</div>
      </div>
    </aside>
  )
}
