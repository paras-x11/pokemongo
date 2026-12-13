import { useState } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Card, ErrorState, Skeleton } from '@/components/ui/misc'
import { SwitchField } from '@/components/ui/switch'
import { useAdminLayout, useInvalidate } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { updateFooter } from '@/lib/api'
import { friendlyError } from '@/lib/errors'
import { fillCopyright } from '@/lib/links'
import { savedToast } from '@/lib/notify'
import type { FooterColumn, FooterConfig } from '@/lib/types'
import { AdminPageHeader } from './AdminLayout'
import { RowButtons, TargetPicker } from './editors'
import { HelpBox } from './HelpBox'
import { SaveBar } from './SaveBar'
import { useDraft } from './useDraft'

function moveIn<T>(list: T[], from: number, to: number): T[] {
  const next = [...list]
  const [m] = next.splice(from, 1)
  next.splice(to, 0, m)
  return next
}

export function FooterPage() {
  useDocumentTitle('Footer')
  const layout = useAdminLayout()
  const invalidate = useInvalidate()
  const { draft, setDraft, dirty, reset } = useDraft<FooterConfig>(layout.data?.footer)
  const [saving, setSaving] = useState(false)

  if (layout.isError) return <ErrorState message={friendlyError(layout.error)} onRetry={() => layout.refetch()} />
  if (layout.isLoading || !draft) return <Skeleton className="h-64" />

  const set = (patch: Partial<FooterConfig>) => setDraft({ ...draft, ...patch })
  const setColumns = (columns: FooterColumn[]) => set({ columns })
  const setColumn = (id: string, patch: Partial<FooterColumn>) => setColumns(draft.columns.map((c) => (c.id === id ? { ...c, ...patch } : c)))

  async function save() {
    if (!draft) return
    if (draft.columns.some((c) => !c.title.trim())) return toast.error('Every footer column needs a title.')
    if (draft.columns.some((c) => c.links.some((l) => !l.label.trim()))) return toast.error('Every footer link needs a name.')
    setSaving(true)
    try {
      await updateFooter(draft)
      await invalidate.layout()
      savedToast('Footer saved')
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="pb-24">
      <AdminPageHeader title="Footer" description="The bottom of every page." />

      <HelpBox title="How this works">
        <p>
          The footer shows the store name, a short text, contact and social links, payment methods and the copyright line. You can add columns of links, for example an
          "Information" column with About us, Shipping and Refund policy.
        </p>
        <p>On a phone the columns are shown one under the other. If you delete a page that a footer link leads to, the link is removed automatically.</p>
      </HelpBox>

      <div className="space-y-6">
        <Card className="space-y-4 p-4 sm:p-5">
          <Field label="Text under the store name" htmlFor="f-text" hint="Leave empty to use the footer text from Site settings.">
            <Textarea id="f-text" value={draft.text} maxLength={300} onChange={(e) => set({ text: e.target.value })} />
          </Field>
          <Field
            label="Bottom line"
            htmlFor="f-copy"
            hint={`{year} becomes the year and {site} the store name. Now it reads: ${fillCopyright(draft.copyright, 'My Store')}`}
          >
            <Input id="f-copy" value={draft.copyright} maxLength={120} onChange={(e) => set({ copyright: e.target.value })} />
          </Field>
          <SwitchField id="f-contacts" label="Show contact and social links" description="From Contact links." checked={draft.show_contacts} onCheckedChange={(c) => set({ show_contacts: c })} />
          <SwitchField id="f-pay" label='Show "We accept" payment methods' description="From Payment methods." checked={draft.show_payments} onCheckedChange={(c) => set({ show_payments: c })} />
        </Card>

        <div className="space-y-4">
          <h2 className="text-lg font-bold">Columns of links</h2>
          {draft.columns.length === 0 && <p className="text-sm text-muted-foreground">No columns yet.</p>}
          {draft.columns.map((col, i) => (
            <Card key={col.id} className="space-y-4 p-4 sm:p-5">
              <div className="flex items-end gap-2">
                <Field label={`Column ${i + 1} title`} htmlFor={`fc-${col.id}`} className="flex-1">
                  <Input id={`fc-${col.id}`} value={col.title} maxLength={40} onChange={(e) => setColumn(col.id, { title: e.target.value })} />
                </Field>
                <RowButtons name={`column ${i + 1}`} index={i} count={draft.columns.length} onMove={(to) => setColumns(moveIn(draft.columns, i, to))} onDelete={() => setColumns(draft.columns.filter((c) => c.id !== col.id))} />
              </div>
              {col.links.map((link, j) => (
                <div key={link.id} className="space-y-3 rounded-xl bg-muted/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold">Link {j + 1}</p>
                    <RowButtons
                      name={`link ${j + 1} of column ${i + 1}`}
                      index={j}
                      count={col.links.length}
                      onMove={(to) => setColumn(col.id, { links: moveIn(col.links, j, to) })}
                      onDelete={() => setColumn(col.id, { links: col.links.filter((l) => l.id !== link.id) })}
                    />
                  </div>
                  <Field label="Name" htmlFor={`fl-${link.id}`}>
                    <Input
                      id={`fl-${link.id}`}
                      value={link.label}
                      maxLength={40}
                      aria-label={`Name of link ${j + 1} of column ${i + 1}`}
                      onChange={(e) => setColumn(col.id, { links: col.links.map((l) => (l.id === link.id ? { ...l, label: e.target.value } : l)) })}
                    />
                  </Field>
                  <TargetPicker
                    id={`ft-${link.id}`}
                    label="Leads to"
                    value={link.target}
                    onChange={(t) => t && setColumn(col.id, { links: col.links.map((l) => (l.id === link.id ? { ...l, target: t } : l)) })}
                  />
                </div>
              ))}
              <Button
                variant="outline"
                disabled={col.links.length >= 15}
                onClick={() => setColumn(col.id, { links: [...col.links, { id: crypto.randomUUID(), label: '', target: { type: 'home' }, new_tab: false }] })}
              >
                <Plus /> Add a link to column {i + 1}
              </Button>
            </Card>
          ))}
          <Button variant="outline" disabled={draft.columns.length >= 6} onClick={() => setColumns([...draft.columns, { id: crypto.randomUUID(), title: '', links: [] }])}>
            <Plus /> Add a column
          </Button>
        </div>
      </div>

      <SaveBar dirty={dirty} saving={saving} onSave={() => void save()} onUndo={reset} saveLabel="Save footer" />
    </div>
  )
}
