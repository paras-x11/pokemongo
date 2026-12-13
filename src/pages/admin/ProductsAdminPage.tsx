import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Eye, EyeOff, ImageOff, Package, Pencil, Plus, Search, Sparkles, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Input, NativeSelect } from '@/components/ui/input'
import { Badge, Card, EmptyState, ErrorState, Skeleton } from '@/components/ui/misc'
import { useAllCategories, useAllProducts, useInvalidate, useReferenceNote, useSiteSettings } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { adminPath } from '@/lib/admin-path'
import { deleteProduct, updateProduct } from '@/lib/api'
import { friendlyError } from '@/lib/errors'
import { filterProducts } from '@/lib/filter'
import { formatPrice } from '@/lib/format'
import { savedToast } from '@/lib/notify'
import type { Product } from '@/lib/types'
import { AdminPageHeader } from './AdminLayout'

type StatusFilter = '' | 'visible' | 'hidden' | 'featured'

export function ProductsAdminPage() {
  useDocumentTitle('Products')
  const products = useAllProducts()
  const categories = useAllCategories()
  const { data: settings } = useSiteSettings()
  const invalidate = useInvalidate()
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
    let l = filterProducts(products.data ?? [], { q, categoryId: categoryId || null })
    if (status === 'visible') l = l.filter((p) => p.is_active)
    if (status === 'hidden') l = l.filter((p) => !p.is_active)
    if (status === 'featured') l = l.filter((p) => p.is_featured)
    return l
  }, [products.data, q, categoryId, status])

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
          <Button asChild>
            <Link to={adminPath('products/new')}>
              <Plus /> New product
            </Link>
          </Button>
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
        </NativeSelect>
      </div>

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
            <div key={p.id} className="flex items-center gap-3 p-3 sm:gap-4 sm:p-4">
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
                  <span className="text-muted-foreground">{categoryName.get(p.category_id) ?? '—'}</span>
                  <span className="text-muted-foreground">·</span>
                  {p.price_type === 'static' ? (
                    <span className="font-semibold">{formatPrice(p.price, currency)}</span>
                  ) : (
                    <Badge variant="default">Inquiry</Badge>
                  )}
                  {p.is_active ? <Badge variant="success">Visible</Badge> : <Badge variant="warning">Hidden</Badge>}
                  {p.is_featured && (
                    <Badge variant="solid">
                      <Sparkles className="size-3" /> Featured
                    </Badge>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 gap-0.5">
                <Button
                  variant="ghost"
                  size="icon"
                  className="hidden sm:inline-flex"
                  onClick={() => void toggle(p, 'is_featured')}
                  aria-label={p.is_featured ? `Unfeature ${p.name}` : `Feature ${p.name}`}
                  title={p.is_featured ? 'Remove from featured' : 'Feature on home page'}
                >
                  <Sparkles className={p.is_featured ? 'text-primary' : ''} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => void toggle(p, 'is_active')}
                  aria-label={p.is_active ? `Hide ${p.name}` : `Show ${p.name}`}
                  title={p.is_active ? 'Hide' : 'Show'}
                >
                  {p.is_active ? <EyeOff /> : <Eye />}
                </Button>
                <Button asChild variant="ghost" size="icon" title="Edit">
                  <Link to={adminPath(`products/${p.id}`)} aria-label={`Edit ${p.name}`}>
                    <Pencil />
                  </Link>
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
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
        description={`The product and its uploaded images will be removed.${refNote ? ` This also removes: ${refNote}.` : ''} You can get it back from the commit history on GitHub.`}
        onConfirm={() => void confirmDelete()}
        busy={deleting}
      />
    </div>
  )
}
