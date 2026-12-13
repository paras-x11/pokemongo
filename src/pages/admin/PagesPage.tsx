import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowDown, ArrowUp, ExternalLink, FileText, Home, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Badge, Card, EmptyState, ErrorState, Skeleton, Spinner } from '@/components/ui/misc'
import { useAllPages, useInvalidate } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { ADMIN_SEGMENT, adminPath } from '@/lib/admin-path'
import { createPage, deletePage, fetchAdminStore, reorderPages } from '@/lib/api'
import { friendlyError } from '@/lib/errors'
import { MAX_PAGE_SLUG_LENGTH, pageSlugProblem } from '@/lib/links'
import { moveItem } from '@/lib/list'
import { savedToast } from '@/lib/notify'
import { countReferences, describeReferences } from '@/lib/references'
import { slugify } from '@/lib/slug'
import type { Page } from '@/lib/types'
import { AdminPageHeader } from './AdminLayout'
import { HelpBox } from './HelpBox'

export function PagesPage() {
  useDocumentTitle('Pages')
  const pages = useAllPages()
  const invalidate = useInvalidate()
  const navigate = useNavigate()

  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [creating, setCreating] = useState(false)
  const [toDelete, setToDelete] = useState<{ page: Page; note: string } | null>(null)
  const [deleting, setDeleting] = useState(false)

  const list = pages.data ?? []
  const slugProblem = slug ? pageSlugProblem(slug) : null
  const adminWord = ADMIN_SEGMENT
  const slugTakenByAdmin = slug === adminWord

  function openAdd() {
    setTitle('')
    setSlug('')
    setSlugTouched(false)
    setAdding(true)
  }

  async function create() {
    if (!title.trim() || !slug || slugProblem || slugTakenByAdmin) return
    setCreating(true)
    try {
      const page = await createPage({
        title: title.trim(),
        slug,
        seo_description: '',
        is_home: false,
        is_active: true,
        blocks: [],
      })
      await invalidate.pages()
      savedToast('Page created')
      setAdding(false)
      navigate(adminPath(`pages/${page.id}`))
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setCreating(false)
    }
  }

  async function move(index: number, to: number) {
    try {
      await reorderPages(moveItem(list, index, to).map((p) => p.id))
      await invalidate.pages()
      savedToast('Pages re-ordered')
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  async function askDelete(page: Page) {
    let note = ''
    try {
      note = describeReferences(countReferences(await fetchAdminStore(), 'page', page.id))
    } catch {
      // the warning is a courtesy: deleting still works without it
    }
    setToDelete({ page, note })
  }

  async function confirmDelete() {
    if (!toDelete) return
    setDeleting(true)
    try {
      await deletePage(toDelete.page.id)
      await invalidate.pages()
      savedToast('Page deleted')
      setToDelete(null)
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div>
      <AdminPageHeader
        title="Pages"
        description="The home page and any other pages of your website."
        actions={
          <Button onClick={openAdd}>
            <Plus /> Add page
          </Button>
        }
      />

      <HelpBox title="How pages work">
        <p>
          A page is made of <strong>blocks</strong> placed one under the other: a banner, products, text, photos, questions and answers, a video and more. Open a page
          to add, change, hide and re-order its blocks.
        </p>
        <p>
          The <strong>home page</strong> is the page visitors see first. Other pages (About us, Shipping, Refund policy, FAQ) get their own address, for example
          <code> /refund-policy</code>. Put them in the menu or the footer so visitors can find them (Menu &amp; header, Footer).
        </p>
      </HelpBox>

      {pages.isError ? (
        <ErrorState message={friendlyError(pages.error)} onRetry={() => pages.refetch()} />
      ) : pages.isLoading ? (
        <Skeleton className="h-40" />
      ) : list.length === 0 ? (
        <EmptyState icon={<FileText className="size-7" />} title="No pages yet" description="Add your first page." />
      ) : (
        <Card className="divide-y overflow-hidden">
          {list.map((p, i) => (
            <div key={p.id} className="flex items-center gap-3 p-3 sm:p-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">{p.is_home ? <Home className="size-5" /> : <FileText className="size-5" />}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link to={adminPath(`pages/${p.id}`)} className="truncate font-semibold hover:text-primary">
                    {p.title}
                  </Link>
                  {p.is_home && <Badge variant="solid">Home page</Badge>}
                  {!p.is_active && <Badge variant="warning">Hidden</Badge>}
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {p.is_home ? '/' : `/${p.slug}`} · {p.blocks.length} {p.blocks.length === 1 ? 'block' : 'blocks'}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap justify-end gap-0.5">
                <Button variant="ghost" size="icon" disabled={i === 0} onClick={() => void move(i, i - 1)} aria-label={`Move ${p.title} up`} title="Move up">
                  <ArrowUp />
                </Button>
                <Button variant="ghost" size="icon" disabled={i === list.length - 1} onClick={() => void move(i, i + 1)} aria-label={`Move ${p.title} down`} title="Move down">
                  <ArrowDown />
                </Button>
                {p.is_active && (
                  <Button asChild variant="ghost" size="icon" title="View on the website">
                    <a href={`${import.meta.env.BASE_URL}${p.is_home ? '' : p.slug}`} target="_blank" rel="noopener noreferrer" aria-label={`View ${p.title} on the website`}>
                      <ExternalLink />
                    </a>
                  </Button>
                )}
                <Button asChild variant="ghost" size="icon" title="Edit">
                  <Link to={adminPath(`pages/${p.id}`)} aria-label={`Edit ${p.title}`}>
                    <Pencil />
                  </Link>
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={p.is_home}
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => void askDelete(p)}
                  aria-label={`Delete ${p.title}`}
                  title={p.is_home ? 'The home page cannot be deleted' : 'Delete'}
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          ))}
        </Card>
      )}

      <Dialog open={adding} onOpenChange={(o) => !creating && setAdding(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a page</DialogTitle>
            <DialogDescription>You add the content (blocks) in the next step.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="Page title" htmlFor="pg-title">
              <Input
                id="pg-title"
                value={title}
                maxLength={80}
                placeholder="Refund policy"
                onChange={(e) => {
                  setTitle(e.target.value)
                  if (!slugTouched) setSlug(slugify(e.target.value, MAX_PAGE_SLUG_LENGTH))
                }}
              />
            </Field>
            <Field
              label="Page address"
              htmlFor="pg-slug"
              error={slugProblem ?? (slugTakenByAdmin ? 'This address is reserved. Choose another.' : undefined)}
              hint={slug ? `The page will be at /${slug}` : 'Letters, numbers and dashes.'}
            >
              <Input
                id="pg-slug"
                value={slug}
                maxLength={MAX_PAGE_SLUG_LENGTH}
                autoCapitalize="none"
                onChange={(e) => {
                  setSlugTouched(true)
                  setSlug(e.target.value.toLowerCase())
                }}
              />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAdding(false)} disabled={creating}>
                Cancel
              </Button>
              <Button onClick={() => void create()} disabled={creating || !title.trim() || !slug || !!slugProblem || slugTakenByAdmin}>
                {creating && <Spinner className="size-4" />} Create page
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete "${toDelete?.page.title}"?`}
        description={
          toDelete?.note
            ? `The page and all its blocks are deleted. This also removes: ${toDelete.note}.`
            : 'The page and all its blocks are deleted. You can get it back from the commit history on GitHub.'
        }
        onConfirm={() => void confirmDelete()}
        busy={deleting}
      />
    </div>
  )
}
