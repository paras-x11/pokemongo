import { useState } from 'react'
import { Plus, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Card, ErrorState, Skeleton } from '@/components/ui/misc'
import { SwitchField } from '@/components/ui/switch'
import { useAdminLayout, useAllCategories, useInvalidate } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { updateHeader } from '@/lib/api'
import { friendlyError } from '@/lib/errors'
import { defaultMenu } from '@/lib/links'
import { savedToast } from '@/lib/notify'
import type { HeaderConfig, LinkTarget, MenuItem } from '@/lib/types'
import { AdminPageHeader } from './AdminLayout'
import { RowButtons, TargetPicker } from './editors'
import { HelpBox } from './HelpBox'
import { SaveBar } from './SaveBar'
import { useDraft } from './useDraft'

const newItem = (): MenuItem => ({ id: crypto.randomUUID(), label: '', target: { type: 'products' }, new_tab: false })

function moveIn<T>(list: T[], from: number, to: number): T[] {
  const next = [...list]
  const [m] = next.splice(from, 1)
  next.splice(to, 0, m)
  return next
}

function ItemEditor({
  item,
  id,
  name,
  onChange,
}: {
  item: MenuItem
  id: string
  name: string
  onChange: (next: MenuItem) => void
}) {
  return (
    <div className="space-y-3">
      <Field
        label="Name in the menu"
        htmlFor={`${id}-label`}
        hint={item.target.type === 'url' ? 'Required for a web address.' : 'Leave empty to use the natural name (the page title, category name...).'}
      >
        <Input id={`${id}-label`} value={item.label} maxLength={40} aria-label={`Name of ${name}`} onChange={(e) => onChange({ ...item, label: e.target.value })} />
      </Field>
      <TargetPicker id={`${id}-target`} label="Leads to" value={item.target} onChange={(t) => t && onChange({ ...item, target: t as LinkTarget })} />
      {item.target.type === 'url' && (
        <SwitchField id={`${id}-tab`} label="Open in a new tab" checked={item.new_tab} onCheckedChange={(c) => onChange({ ...item, new_tab: c })} />
      )}
    </div>
  )
}

export function MenuPage() {
  useDocumentTitle('Menu and header')
  const layout = useAdminLayout()
  const categories = useAllCategories()
  const invalidate = useInvalidate()
  const { draft, setDraft, dirty, reset } = useDraft<HeaderConfig>(layout.data?.header)
  const [saving, setSaving] = useState(false)

  if (layout.isError) return <ErrorState message={friendlyError(layout.error)} onRetry={() => layout.refetch()} />
  if (layout.isLoading || !draft) return <Skeleton className="h-64" />

  const set = (patch: Partial<HeaderConfig>) => setDraft({ ...draft, ...patch })
  const setMenu = (menu: MenuItem[]) => set({ menu })

  async function save() {
    if (!draft) return
    const urlWithoutName = [...draft.menu, ...draft.menu.flatMap((m) => m.children ?? [])].find((m) => m.target.type === 'url' && !m.label.trim())
    if (urlWithoutName) return toast.error('A menu item that leads to a web address needs a name.')
    if (draft.announcement.is_active && !draft.announcement.text.trim()) return toast.error('The announcement is on but has no text.')
    setSaving(true)
    try {
      await updateHeader(draft)
      await invalidate.layout()
      savedToast('Menu and header saved')
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="pb-24">
      <AdminPageHeader title="Menu and header" description="The top of every page: logo, menu, search and the announcement bar." />

      <HelpBox title="How this works">
        <p>
          The menu is the row of links in the header (on a phone it opens with the menu button). Each item can lead to the home page, all products, a category, a
          product, one of your pages or a web address.
        </p>
        <p>
          An item can have <strong>sub-items</strong>. On a computer they open as a list under the item. On a phone they open and close like an accordion. With more than 6 menu items
          on a computer, the rest go under "More".
        </p>
        <p>If you delete a category, product or page, the menu items that lead to it are removed automatically.</p>
      </HelpBox>

      <div className="space-y-6">
        <Card className="space-y-4 p-4 sm:p-5">
          <h2 className="text-lg font-bold">What the header shows</h2>
          <SwitchField id="h-logo" label="Show the logo" description="The logo from Site settings, or the default compass icon." checked={draft.show_logo} onCheckedChange={(c) => set({ show_logo: c })} />
          <SwitchField id="h-name" label="Show the store name" description="The name from Site settings." checked={draft.show_name} onCheckedChange={(c) => set({ show_name: c })} />
          <SwitchField id="h-search" label="Show the search box" checked={draft.show_search} onCheckedChange={(c) => set({ show_search: c })} />
          <SwitchField id="h-theme" label="Show the light / dark switch" checked={draft.show_theme_toggle} onCheckedChange={(c) => set({ show_theme_toggle: c })} />
          <SwitchField
            id="h-bottom"
            label="Show a bar at the bottom of phone screens"
            description="Home, Shop, Search and Contact, always within reach of the thumb. Only on phones."
            checked={draft.bottom_bar}
            onCheckedChange={(c) => set({ bottom_bar: c })}
          />
        </Card>

        <Card className="space-y-4 p-4 sm:p-5">
          <h2 className="text-lg font-bold">Announcement bar</h2>
          <p className="text-sm text-muted-foreground">A coloured line above the header, for example "Free delivery this week". Turn it off when you do not need it.</p>
          <SwitchField
            id="a-on"
            label="Show the announcement"
            checked={draft.announcement.is_active}
            onCheckedChange={(c) => set({ announcement: { ...draft.announcement, is_active: c } })}
          />
          <Field label="Announcement text" htmlFor="a-text">
            <Textarea id="a-text" value={draft.announcement.text} maxLength={200} onChange={(e) => set({ announcement: { ...draft.announcement, text: e.target.value } })} />
          </Field>
          <TargetPicker
            id="a-target"
            label="The announcement leads to (optional)"
            optional
            value={draft.announcement.target}
            onChange={(t) => set({ announcement: { ...draft.announcement, target: t } })}
          />
        </Card>

        <Card className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Menu</h2>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (window.confirm('Replace the menu with the standard one (Home, All products and your categories)?')) setMenu(defaultMenu(categories.data ?? []))
              }}
            >
              <RotateCcw /> Standard menu
            </Button>
          </div>
          {draft.menu.length === 0 && <p className="text-sm text-muted-foreground">The menu is empty. Visitors can still use the search box.</p>}
          {draft.menu.map((item, i) => (
            <div key={item.id} className="space-y-3 rounded-2xl border p-3 sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">Menu item {i + 1}</p>
                <RowButtons name={`menu item ${i + 1}`} index={i} count={draft.menu.length} onMove={(to) => setMenu(moveIn(draft.menu, i, to))} onDelete={() => setMenu(draft.menu.filter((m) => m.id !== item.id))} />
              </div>
              <ItemEditor item={item} id={`m-${item.id}`} name={`menu item ${i + 1}`} onChange={(next) => setMenu(draft.menu.map((m) => (m.id === item.id ? { ...next, children: m.children } : m)))} />

              {(item.children ?? []).length > 0 && (
                <div className="ml-2 space-y-3 border-l-2 pl-3 sm:ml-4 sm:pl-4">
                  {(item.children ?? []).map((child, j, arr) => (
                    <div key={child.id} className="space-y-3 rounded-xl bg-muted/40 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold">Sub-item {j + 1}</p>
                        <RowButtons
                          name={`sub-item ${j + 1} of menu item ${i + 1}`}
                          index={j}
                          count={arr.length}
                          onMove={(to) => setMenu(draft.menu.map((m) => (m.id === item.id ? { ...m, children: moveIn(arr, j, to) } : m)))}
                          onDelete={() => setMenu(draft.menu.map((m) => (m.id === item.id ? { ...m, children: arr.filter((c) => c.id !== child.id) } : m)))}
                        />
                      </div>
                      <ItemEditor
                        item={child}
                        id={`m-${child.id}`}
                        name={`sub-item ${j + 1} of menu item ${i + 1}`}
                        onChange={(next) => setMenu(draft.menu.map((m) => (m.id === item.id ? { ...m, children: arr.map((c) => (c.id === child.id ? next : c)) } : m)))}
                      />
                    </div>
                  ))}
                </div>
              )}
              <Button
                variant="ghost"
                size="sm"
                disabled={(item.children ?? []).length >= 20}
                onClick={() => setMenu(draft.menu.map((m) => (m.id === item.id ? { ...m, children: [...(m.children ?? []), newItem()] } : m)))}
              >
                <Plus /> Add a sub-item to menu item {i + 1}
              </Button>
            </div>
          ))}
          <Button variant="outline" disabled={draft.menu.length >= 30} onClick={() => setMenu([...draft.menu, newItem()])}>
            <Plus /> Add a menu item
          </Button>
        </Card>
      </div>

      <SaveBar dirty={dirty} saving={saving} onSave={() => void save()} onUndo={reset} saveLabel="Save menu and header" />
    </div>
  )
}
