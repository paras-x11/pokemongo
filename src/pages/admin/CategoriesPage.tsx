import { productCategoryIds } from '@/lib/product-categories'
import { useMemo, useRef, useState } from 'react'
import { Eye, EyeOff, FolderTree, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Badge, Card, EmptyState, ErrorState, Skeleton } from '@/components/ui/misc'
import { useAllCategories, useAllProducts, useInvalidate, useReferenceNote } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { createCategory, deleteCategory, updateCategory } from '@/lib/api'
import { friendlyError } from '@/lib/errors'
import { savedToast } from '@/lib/notify'
import { discardPending } from '@/lib/pending-images'
import type { Category, CategoryInput } from '@/lib/types'
import { AdminPageHeader } from './AdminLayout'
import { CategoryForm } from './CategoryForm'

export function CategoriesPage() {
  useDocumentTitle('Categories')
  const categories = useAllCategories()
  const products = useAllProducts()
  const invalidate = useInvalidate()

  const [editing, setEditing] = useState<Category | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [toDelete, setToDelete] = useState<Category | null>(null)
  const refNote = useReferenceNote('category', toDelete?.id)
  const [deleting, setDeleting] = useState(false)
  // Photos picked while the form is open. They are saved with the form, or thrown away if it is cancelled.
  const uploaded = useRef<string[]>([])

  const counts = useMemo(() => {
    const m = new Map<string, number>()
    products.data?.forEach((p) => productCategoryIds(p).forEach((id) => m.set(id, (m.get(id) ?? 0) + 1)))
    return m
  }, [products.data])

  function openForm(c: Category | null) {
    uploaded.current = []
    setEditing(c)
    setFormOpen(true)
  }

  function closeForm() {
    // Photos that were saved are already in the repo (and no longer tracked). Others are dropped.
    discardPending(uploaded.current)
    uploaded.current = []
    setFormOpen(false)
  }

  async function onSubmit(input: CategoryInput) {
    setSaving(true)
    try {
      if (editing) {
        await updateCategory(editing.id, input)
        savedToast('Category updated')
      } else {
        await createCategory(input)
        savedToast('Category created')
      }
      await invalidate.categories()
      closeForm()
    } catch (e) {
      toast.error('Could not save the category', { description: friendlyError(e) })
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(c: Category) {
    try {
      await updateCategory(c.id, { is_active: !c.is_active })
      await invalidate.categories()
      savedToast(c.is_active ? `${c.name} is now hidden` : `${c.name} is now visible`)
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  async function confirmDelete() {
    if (!toDelete) return
    setDeleting(true)
    try {
      await deleteCategory(toDelete.id)
      await invalidate.categories()
      savedToast('Category deleted')
      setToDelete(null)
    } catch (e) {
      toast.error('Could not delete the category', { description: friendlyError(e) })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div>
      <AdminPageHeader
        title="Categories"
        description="Group your products. Visitors browse by category."
        actions={
          <Button onClick={() => openForm(null)}>
            <Plus /> New category
          </Button>
        }
      />

      {categories.isError ? (
        <ErrorState message={friendlyError(categories.error)} onRetry={() => categories.refetch()} />
      ) : categories.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : categories.data?.length === 0 ? (
        <EmptyState
          icon={<FolderTree className="size-7" />}
          title="No categories yet"
          description="Create your first category, then add products to it."
          action={
            <Button onClick={() => openForm(null)}>
              <Plus /> New category
            </Button>
          }
        />
      ) : (
        <Card className="divide-y overflow-hidden">
          {categories.data?.map((c) => {
            const count = counts.get(c.id) ?? 0
            return (
              <div key={c.id} className="flex items-center gap-4 p-3 sm:p-4">
                <div className="size-14 shrink-0 overflow-hidden rounded-xl bg-muted">
                  {c.image_url && <img src={c.image_url} alt="" className="size-full object-cover" loading="lazy" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-semibold">{c.name}</p>
                    {c.is_active ? <Badge variant="success">Visible</Badge> : <Badge variant="warning">Hidden</Badge>}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    /c/{c.slug} · {count} {count === 1 ? 'product' : 'products'} · order {c.sort_order}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => void toggleActive(c)}
                    aria-label={c.is_active ? `Hide ${c.name}` : `Show ${c.name}`}
                    title={c.is_active ? 'Hide' : 'Show'}
                  >
                    {c.is_active ? <EyeOff /> : <Eye />}
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => openForm(c)} aria-label={`Edit ${c.name}`} title="Edit">
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => setToDelete(c)}
                    aria-label={`Delete ${c.name}`}
                    title="Delete"
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
            )
          })}
        </Card>
      )}

      <Dialog open={formOpen} onOpenChange={(o) => !o && !saving && closeForm()}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit category' : 'New category'}</DialogTitle>
            <DialogDescription>Categories appear on the home page and in the menu.</DialogDescription>
          </DialogHeader>
          {formOpen && (
            <CategoryForm
              key={editing?.id ?? 'new'}
              initial={editing}
              submitting={saving}
              onSubmit={onSubmit}
              onCancel={() => closeForm()}
              onImageChange={(url) => url && uploaded.current.push(url)}
            />
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete "${toDelete?.name}"?`}
        description={
          toDelete && (counts.get(toDelete.id) ?? 0) > 0
            ? 'This category still has products. Move or delete them first, otherwise deleting will fail.'
            : `${refNote ? `This also removes: ${refNote}. ` : ''}You can recover it from a saved catalogue backup.`
        }
        onConfirm={() => void confirmDelete()}
        busy={deleting}
      />
    </div>
  )
}
