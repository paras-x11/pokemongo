import { useEffect, useMemo, useState } from 'react'
import { RotateCcw, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, ErrorState, Skeleton, Spinner } from '@/components/ui/misc'
import { useAdminLabels, useInvalidate } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { updateLabels } from '@/lib/api'
import { friendlyError } from '@/lib/errors'
import { LABEL_DEFS, MAX_LABEL_LENGTH, compactLabels, defaultLabel, type LabelDef } from '@/lib/labels'
import { savedToast } from '@/lib/notify'
import { AdminPageHeader } from './AdminLayout'
import { HelpBox } from './HelpBox'

/** The texts grouped for display, keeping the order of LABEL_DEFS. Filtered by a search word. */
export function groupLabels(defs: readonly LabelDef[], filter: string): [string, LabelDef[]][] {
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean)
  const groups = new Map<string, LabelDef[]>()
  for (const d of defs) {
    const hay = `${d.key} ${d.text} ${d.group} ${d.where}`.toLowerCase()
    if (!words.every((w) => hay.includes(w))) continue
    groups.set(d.group, [...(groups.get(d.group) ?? []), d])
  }
  return [...groups.entries()]
}

export function TextsPage() {
  useDocumentTitle('Texts')
  const labels = useAdminLabels()
  const invalidate = useInvalidate()

  // What the owner has typed. A text is only different from the default when it has a value.
  const [values, setValues] = useState<Record<string, string>>({})
  const [loadedFrom, setLoadedFrom] = useState<Record<string, string> | null>(null)
  const [filter, setFilter] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (labels.data && labels.data !== loadedFrom) {
      setLoadedFrom(labels.data)
      setValues({ ...labels.data })
    }
  }, [labels.data, loadedFrom])

  const saved = useMemo(() => JSON.stringify(compactLabels(labels.data ?? {})), [labels.data])
  const current = useMemo(() => JSON.stringify(compactLabels(values)), [values])
  const dirty = saved !== current
  const groups = useMemo(() => groupLabels(LABEL_DEFS, filter), [filter])

  async function save() {
    setSaving(true)
    try {
      await updateLabels(values)
      await invalidate.labels()
      savedToast('Texts saved')
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="pb-24">
      <AdminPageHeader title="Texts" description="Change the words visitors read on the website." />

      <HelpBox title="How this works">
        <p>
          Every box shows a text of the website. The grey text inside an empty box is the standard text. Type your own words to replace it, or press the arrow button
          to go back to the standard one.
        </p>
        <p>To rename Featured or Shop by category, use the Home page group. If that section has its own Title in the page editor, change it there.</p>
        <p>
          Words in curly braces, like <code>{'{left}'}</code>, are filled in by the website (for example the number of products left). Keep them in your text if you
          want the number to show.
        </p>
        <p>Press Save to apply the edits. Live changes appear when deployment finishes.</p>
      </HelpBox>

      <div className="relative mb-6 max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Find a text (for example: button, menu, contact)"
          aria-label="Find a text"
          className="pl-10"
        />
      </div>

      {labels.isError ? (
        <ErrorState message={friendlyError(labels.error)} onRetry={() => labels.refetch()} />
      ) : labels.isLoading ? (
        <Skeleton className="h-64" />
      ) : groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">No text matches "{filter}".</p>
      ) : (
        <div className="space-y-8">
          {groups.map(([group, defs]) => (
            <section key={group} aria-label={group}>
              <h2 className="mb-3 text-lg font-bold">{group}</h2>
              <Card className="divide-y">
                {defs.map((d) => {
                  const value = values[d.key] ?? ''
                  const changed = value.trim() !== '' && value !== d.text
                  return (
                    <div key={d.key} className="grid gap-2 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] sm:items-start sm:gap-4">
                      <div>
                        <label htmlFor={`t-${d.key}`} className="text-sm font-semibold">
                          {d.where}
                        </label>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Standard: {d.text}
                          {'vars' in d && d.vars && <span> · can use {d.vars.map((v) => `{${v}}`).join(' ')}</span>}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Input
                          id={`t-${d.key}`}
                          value={value}
                          maxLength={MAX_LABEL_LENGTH}
                          placeholder={defaultLabel(d.key as never)}
                          onChange={(e) => setValues((v) => ({ ...v, [d.key]: e.target.value }))}
                          className={changed ? 'border-primary' : undefined}
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={!value}
                          onClick={() => setValues((v) => ({ ...v, [d.key]: '' }))}
                          aria-label={`Use the standard text for: ${d.where}`}
                          title="Use the standard text"
                        >
                          <RotateCcw />
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </Card>
            </section>
          ))}
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-card/95 p-3 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-6xl items-center justify-end gap-3 px-1 sm:px-6">
          <p className="mr-auto text-sm text-muted-foreground">{dirty ? 'You have unsaved changes.' : 'All changes are saved.'}</p>
          <Button variant="outline" disabled={!dirty || saving} onClick={() => setValues({ ...(labels.data ?? {}) })}>
            Undo changes
          </Button>
          <Button disabled={!dirty || saving} onClick={() => void save()}>
            {saving && <Spinner className="size-4" />} Save texts
          </Button>
        </div>
      </div>
    </div>
  )
}
