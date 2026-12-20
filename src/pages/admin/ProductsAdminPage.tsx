import { productCategoryIds } from '@/lib/product-categories'
import { raidQuantityLabel } from '@/lib/raid'
import { catalogueStatus, CATALOGUE_STATUSES, CATALOGUE_STATUS_LABELS, productBadges, type CatalogueStatus } from '@/lib/catalogue'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Copy, Eye, EyeOff, ImageOff, Package, Pencil, Plus, Search, Sparkles, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Input, NativeSelect } from '@/components/ui/input'
import { Badge, Card, EmptyState, ErrorState, Skeleton } from '@/components/ui/misc'
import { useAllCategories, useAllProducts, useInvalidate, useReferenceNote, useSiteSettings } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { adminPath } from '@/lib/admin-path'
import { bulkUpdateProducts, deleteProduct, duplicateProduct, updateProduct, type BulkProductChanges } from '@/lib/api'
import { friendlyError } from '@/lib/errors'
import { filterProducts } from '@/lib/filter'
import { formatPrice } from '@/lib/format'
import { savedToast } from '@/lib/notify'
import type { Product } from '@/lib/types'
import { AdminPageHeader } from './AdminLayout'
import { BulkProductEditor } from './BulkProductEditor'

type StatusFilter = '' | 'visible' | 'hidden' | 'featured' | CatalogueStatus

export function ProductsAdminPage() {
  useDocumentTitle('Products')
  const products = useAllProducts()
  const categories = useAllCategories()
  const { data: settings } = useSiteSettings()
  const invalidate = useInvalidate()
  const navigate = useNavigate()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [bulkBusy, setBulkBusy] = useState(false)
  const [duplicating, setDuplicating] = useState(false)
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const categoryId = params.get('category') ?? ''
  const status = (params.get('status') ?? '') as StatusFilter
  const [toDelete, setToDelete] = useState<Product | null>(null)
  const refNote = useReferenceNote('product', toDelete?.id)
  const [deleting, setDeleting] = useState(false)

  const categoryName = useMemo(
    () => new Map((categories.data ?? []).map((c) => [c.id, c.name])),
    [categories.data],
  )

  const list = useMemo(() => {
    let l = filterProducts(products.data ?? [], { q, categoryId: categoryId || null, categories: categories.data ?? [], availability: CATALOGUE_STATUSES.find((value) => value === status) })
    if (status === 'visible') l = l.filter((p) => p.is_active)
    if (status === 'hidden') l = l.filter((p) => !p.is_active)
    if (status === 'featured') l = l.filter((p) => p.is_featured)
    return l
  }, [products.data, categories.data, q, categoryId, status])

  const selectedProducts = (products.data ?? []).filter((p) => selected.has(p.id))
  const visibleSelected = list.length > 0 && list.every((p) => selected.has(p.id))

  function selectProducts(ids: string[], checked: boolean) {
    setSelected((previous) => {
      const next = new Set(previous)
      ids.forEach((id) => checked ? next.add(id) : next.delete(id))
      return next
    })
  }

  async function applyBulk(changes: BulkProductChanges) {
    setBulkBusy(true)
    try {
      await bulkUpdateProducts(selectedProducts.map((p) => p.id), changes)
      await invalidate.products()
      setSelected(new Set())
      savedToast('Selected products updated')
      return true
    } catch (e) {
      toast.error('Could not update selected products', { description: friendlyError(e) })
      return false
    } finally { setBulkBusy(false) }
  }

  async function duplicate(p: Product) {
    setDuplicating(true)
    try {
      const copy = await duplicateProduct(p.id)
      await invalidate.products()
      savedToast('Hidden product copy created')
      navigate(adminPath('products/' + copy.id))
    } catch (e) {
      toast.error('Could not duplicate product', { description: friendlyError(e) })
    } finally { setDuplicating(false) }
  }

  function setParam(key: string, value: string) {
    const p = new URLSearchParams(params)
    if (value) p.set(key, value)
    else p.delete(key)
    setParams(p, { replace: true })
  }

  async function toggle(p: Product, field: 'is_active' | 'is_featured') {
    try {
      await updateProduct(p.id, { [field]: !p[field] })
      await invalidate.products()
      savedToast(field === 'is_active' ? (p.is_active ? `${p.name} is now hidden` : `${p.name} is now visible`) : p.is_featured ? `${p.name} is no longer featured` : `${p.name} is now featured`)
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  async function confirmDelete() {
    if (!toDelete) return
    setDeleting(true)
    try {
      await deleteProduct(toDelete.id)
      await invalidate.products()
      savedToast('Product deleted')
      setToDelete(null)
    } catch (e) {
      toast.error('Could not delete the product', { description: friendlyError(e) })
    } finally {
      setDeleting(false)
    }
  }

  const currency = settings?.currency_code ?? 'INR'

  return (
    <div>
      <AdminPageHeader
        title="Products"
        description="Add, edit, hide or feature products."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link to={adminPath('products/new') + '?kind=raid'}><Plus /> New raid invite</Link>
            </Button>
            <Button asChild>
              <Link to={adminPath('products/new')}><Plus /> New product</Link>
            </Button>
          </div>
        }
      />

      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={q}
            onChange={(e) => setParam('q', e.target.value)}
            placeholder="Search products"
            aria-label="Search products"
            className="pl-9"
          />
        </div>
        <NativeSelect value={categoryId} onChange={(e) => setParam('category', e.target.value)} aria-label="Filter by category">
          <option value="">All categories</option>
          {categories.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect value={status} onChange={(e) => setParam('status', e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          <option value="visible">Visible</option>
          <option value="hidden">Hidden</option>
          <option value="featured">Featured</option>
          {CATALOGUE_STATUSES.map((value) => <option key={value} value={value}>{CATALOGUE_STATUS_LABELS[value]}</option>)}
        </NativeSelect>
      </div>

      {selectedProducts.length > 0 && <BulkProductEditor products={selectedProducts} categories={categories.data ?? []} currency={settings?.currency_code ?? 'INR'} busy={bulkBusy} onApply={applyBulk} onClear={() => setSelected(new Set())} />}
      {list.length > 0 && <label className="mb-3 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={visibleSelected} onChange={(e) => selectProducts(list.map((p) => p.id), e.target.checked)} disabled={bulkBusy} />
        Select all filtered products
      </label>}

      {products.isError ? (
        <ErrorState message={friendlyError(products.error)} onRetry={() => products.refetch()} />
      ) : products.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          icon={<Package className="size-7" />}
          title={products.data?.length ? 'No products match' : 'No products yet'}
          description={products.data?.length ? 'Try a different search or filter.' : 'Add your first product.'}
          action={
            !products.data?.length && (
              <Button asChild>
                <Link to={adminPath('products/new')}>
                  <Plus /> New product
                </Link>
              </Button>
            )
          }
        />
      ) : (
        <Card className="divide-y overflow-hidden">
          {list.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap sm:gap-4 sm:p-4">
              <input type="checkbox" aria-label={`Select ${p.name}`} checked={selected.has(p.id)} onChange={(e) => selectProducts([p.id], e.target.checked)} disabled={bulkBusy} />
              <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted">
                {p.images[0] ? (
                  <img src={p.images[0]} alt="" className="size-full object-cover" loading="lazy" />
                ) : (
                  <ImageOff className="size-5 text-muted-foreground" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <Link to={adminPath(`products/${p.id}`)} className="block truncate font-semibold hover:text-primary">
                  {p.name}
                </Link>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-muted-foreground">{productCategoryIds(p).map((id) => categoryName.get(id) ?? 'Unknown').join(', ')}</span>
                  <span className="text-muted-foreground">·</span>
                  {p.price_type === 'static' ? (
                    <span className="font-semibold">{formatPrice(p.price, currency)}</span>
                  ) : (
                    <Badge variant="default">Inquiry</Badge>
                  )}
                  {p.raid && <Badge variant="secondary">{raidQuantityLabel(p.raid)}</Badge>}
                  <Badge variant="secondary">{CATALOGUE_STATUS_LABELS[catalogueStatus(p)]}</Badge>
                  {productBadges(p).map((badge) => <Badge key={badge} className="max-w-full whitespace-normal [overflow-wrap:anywhere]" variant="secondary">{badge}</Badge>)}
                  {p.is_active ? <Badge variant="success">Visible</Badge> : <Badge variant="warning">Hidden</Badge>}
                  {p.is_featured && (
                    <Badge variant="solid">
                      <Sparkles className="size-3" /> Featured
                    </Badge>
                  )}
                </div>
              </div>
              <div className="flex w-full shrink-0 justify-end gap-0.5 sm:w-auto">
                <Button
                  variant="ghost"
                  size="icon"
                  className="hidden sm:inline-flex"
                  disabled={bulkBusy || duplicating}
                  onClick={() => void toggle(p, 'is_featured')}
                  aria-label={p.is_featured ? `Unfeature ${p.name}` : `Feature ${p.name}`}
                  title={p.is_featured ? 'Remove from featured' : 'Feature on home page'}
                >
                  <Sparkles className={p.is_featured ? 'text-primary' : ''} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={bulkBusy || duplicating}
                  onClick={() => void toggle(p, 'is_active')}
                  aria-label={p.is_active ? `Hide ${p.name}` : `Show ${p.name}`}
                  title={p.is_active ? 'Hide' : 'Show'}
                >
                  {p.is_active ? <EyeOff /> : <Eye />}
                </Button>
                <Button variant="ghost" size="icon" aria-label={`Duplicate ${p.name}`} title="Duplicate as hidden" disabled={duplicating || bulkBusy} onClick={() => void duplicate(p)}><Copy /></Button>
                <Button asChild variant="ghost" size="icon" title="Edit">
                  <Link to={adminPath(`products/${p.id}`)} aria-label={`Edit ${p.name}`}>
                    <Pencil />
                  </Link>
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  disabled={bulkBusy || duplicating}
                  onClick={() => setToDelete(p)}
                  aria-label={`Delete ${p.name}`}
                  title="Delete"
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          ))}
        </Card>
      )}

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete "${toDelete?.name}"?`}
        description={`The product will be removed. Uploaded images shared with other listings or pages are kept.${refNote ? ` This also removes: ${refNote}.` : ''} You can recover it from a saved catalogue backup.`}
        onConfirm={() => void confirmDelete()}
        busy={deleting}
      />
    </div>
  )
}
