import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Eye, EyeOff, MessageCircle, Pencil, Plus, Star, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { ContactOptions } from '@/components/ContactDialog'
import { moveItem } from '@/lib/list'
import { PlatformIcon } from '@/components/PlatformIcon'
import { Button } from '@/components/ui/button'
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Badge, Card, EmptyState, ErrorState, Skeleton } from '@/components/ui/misc'
import { useAllContactLinks, useInvalidate, useSiteSettings } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { createContactLink, deleteContactLink, updateContactLink, updateContactLinks } from '@/lib/api'
import { PLATFORM_INFO, buildProductMessage } from '@/lib/contact'
import { friendlyError } from '@/lib/errors'
import { savedToast } from '@/lib/notify'
import type { ContactLink, ContactLinkInput } from '@/lib/types'
import { siteUrl } from '@/lib/utils'
import { AdminPageHeader } from './AdminLayout'
import { ContactForm } from './ContactForm'
import { HelpBox } from './HelpBox'

/** New sort_order values after moving one link; only links whose order changes are returned. */
export function reorderUpdates(links: ContactLink[], from: number, to: number): { id: string; sort_order: number }[] {
  const moved = moveItem(links, from, to)
  return moved
    .map((l, i) => ({ id: l.id, sort_order: i + 1, old: l.sort_order }))
    .filter((x) => x.sort_order !== x.old)
    .map(({ id, sort_order }) => ({ id, sort_order }))
}

export function ContactsPage() {
  useDocumentTitle('Contact links')
  const links = useAllContactLinks()
  const { data: settings } = useSiteSettings()
  const invalidate = useInvalidate()

  const [editing, setEditing] = useState<ContactLink | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [toDelete, setToDelete] = useState<ContactLink | null>(null)
  const [deleting, setDeleting] = useState(false)

  const list = useMemo(
    () => [...(links.data ?? [])].sort((a, b) => a.sort_order - b.sort_order),
    [links.data],
  )

  const sampleMessage = buildProductMessage(
    { name: 'Sample product', price_type: 'inquiry', price: null },
    settings,
    siteUrl('/p/sample-product'),
  )

  async function run(action: () => Promise<unknown>, success?: string) {
    try {
      await action()
      await invalidate.contacts()
      if (success) savedToast(success)
      return true
    } catch (e) {
      toast.error(friendlyError(e))
      return false
    }
  }

  async function onSubmit(input: ContactLinkInput) {
    setSaving(true)
    const ok = await run(
      () => (editing ? updateContactLink(editing.id, input) : createContactLink(input)),
      editing ? 'Contact link updated' : 'Contact link added',
    )
    setSaving(false)
    if (ok) setFormOpen(false)
  }

  async function move(index: number, to: number) {
    const updates = reorderUpdates(list, index, to)
    // One commit for the whole re-order (several commits at the same moment would collide).
    await run(() => updateContactLinks(updates.map((u) => ({ id: u.id, input: { sort_order: u.sort_order } }))))
  }

  async function confirmDelete() {
    if (!toDelete) return
    setDeleting(true)
    const ok = await run(() => deleteContactLink(toDelete.id), 'Contact link deleted')
    setDeleting(false)
    if (ok) setToDelete(null)
  }

  return (
    <div>
      <AdminPageHeader
        title="Contact links"
        description="Visible links appear in product inquiries and in the footer when footer links are enabled. Add YouTube here to show a channel link under Social media."
        actions={
          <Button
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            <Plus /> Add link
          </Button>
        }
      />

      <HelpBox title="How this works">
        <p>
          Every link here becomes a button in the window that opens when a visitor taps <strong>Buy now</strong> or <strong>Inquire</strong>. You can add as many
          platforms as you like (Instagram, WhatsApp, Telegram, TikTok, Snapchat, YouTube, email, phone and more), change them, hide them or delete them.
        </p>
        <p>
          The <strong>primary</strong> link (star) is the big button on top and also the button on the home banner. Use the arrows to change the order of the others.
        </p>
        <p>Type only the username or number. The site builds the real link for you, and the form shows the link it will open.</p>
      </HelpBox>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div>
          {links.isError ? (
            <ErrorState message={friendlyError(links.error)} onRetry={() => links.refetch()} />
          ) : links.isLoading ? (
            <Skeleton className="h-40" />
          ) : list.length === 0 ? (
            <EmptyState
              icon={<MessageCircle className="size-7" />}
              title="No contact links yet"
              description="Add your Instagram username so visitors can message you."
            />
          ) : (
            <Card className="divide-y overflow-hidden">
              {list.map((l, i) => (
                <div key={l.id} className="flex items-center gap-3 p-3 sm:p-4">
                  <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${PLATFORM_INFO[l.platform].buttonClass}`}>
                    <PlatformIcon platform={l.platform} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate font-semibold">{l.label}</p>
                      {l.is_primary && <Badge variant="solid">Primary</Badge>}
                      {!l.is_active && <Badge variant="warning">Hidden</Badge>}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {PLATFORM_INFO[l.platform].name} · {l.value}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap justify-end gap-0.5">
                    <Button variant="ghost" size="icon" disabled={i === 0} onClick={() => void move(i, i - 1)} aria-label={`Move ${l.label} up`} title="Move up">
                      <ArrowUp />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={i === list.length - 1}
                      onClick={() => void move(i, i + 1)}
                      aria-label={`Move ${l.label} down`}
                      title="Move down"
                    >
                      <ArrowDown />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={l.is_primary}
                      onClick={() => void run(() => updateContactLink(l.id, { is_primary: true }), `${l.label} is now the primary button`)}
                      aria-label={`Make ${l.label} primary`}
                      title="Make primary"
                    >
                      <Star className={l.is_primary ? 'fill-current text-amber-500' : ''} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => void run(() => updateContactLink(l.id, { is_active: !l.is_active }))}
                      aria-label={l.is_active ? `Hide ${l.label}` : `Show ${l.label}`}
                      title={l.is_active ? 'Hide' : 'Show'}
                    >
                      {l.is_active ? <EyeOff /> : <Eye />}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        setEditing(l)
                        setFormOpen(true)
                      }}
                      aria-label={`Edit ${l.label}`}
                      title="Edit"
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => setToDelete(l)}
                      aria-label={`Delete ${l.label}`}
                      title="Delete"
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
              ))}
            </Card>
          )}
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">Live preview</h2>
          <Card className="p-5">
            <p className="mb-3 font-bold">Ask about this product</p>
            <ContactOptions links={list} message={sampleMessage} loading={links.isLoading} />
          </Card>
        </div>
      </div>

      <Dialog open={formOpen} onOpenChange={(o) => !saving && setFormOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit contact link' : 'Add contact link'}</DialogTitle>
            <DialogDescription>Visitors see this as a button in the contact dialog.</DialogDescription>
          </DialogHeader>
          {formOpen && (
            <ContactForm
              key={editing?.id ?? 'new'}
              initial={editing}
              nextSort={list.length + 1}
              submitting={saving}
              onSubmit={onSubmit}
              onCancel={() => setFormOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete "${toDelete?.label}"?`}
        description="Visitors will no longer see this contact option."
        onConfirm={() => void confirmDelete()}
        busy={deleting}
      />
    </div>
  )
}
