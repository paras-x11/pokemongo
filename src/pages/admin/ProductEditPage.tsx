import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, FolderTree } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/misc'
import { useAllCategories, useAllProducts, useInvalidate, useSiteSettings } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { adminPath } from '@/lib/admin-path'
import { createProduct, updateProduct } from '@/lib/api'
import { friendlyError } from '@/lib/errors'
import { savedToast } from '@/lib/notify'
import { discardPending } from '@/lib/pending-images'
import type { ProductInput } from '@/lib/types'
import { AdminPageHeader } from './AdminLayout'
import { ProductForm } from './ProductForm'

export function ProductEditPage() {
  const { id } = useParams()
  const isNew = !id
  const [params] = useSearchParams()
  const newRaid = isNew && params.get('kind') === 'raid'
  const navigate = useNavigate()
  const products = useAllProducts()
  const categories = useAllCategories()
  const { data: settings } = useSiteSettings()
  const invalidate = useInvalidate()
  const [saving, setSaving] = useState(false)
  // Photos picked in this form. They are saved with the product, or thrown away if it is cancelled.
  const uploaded = useRef(new Set<string>())
  useEffect(() => () => discardPending([...uploaded.current]), [])

  const product = isNew ? null : products.data?.find((p) => p.id === id)
  useDocumentTitle(isNew ? 'New product' : product ? `Edit ${product.name}` : 'Edit product')

  const original = product?.images ?? []

  function trackImages(urls: string[]) {
    const known = new Set(original)
    urls.forEach((u) => !known.has(u) && uploaded.current.add(u))
  }

  function cancel() {
    discardPending([...uploaded.current])
    navigate(adminPath('products'))
  }

  async function onSubmit(input: ProductInput) {
    setSaving(true)
    try {
      if (product) {
        await updateProduct(product.id, input)
        savedToast('Product updated')
      } else {
        await createProduct(input)
        savedToast('Product created')
      }
      await invalidate.products()
      navigate(adminPath('products'))
    } catch (e) {
      toast.error('Could not save the product', { description: friendlyError(e) })
    } finally {
      setSaving(false)
    }
  }

  const header = (
    <AdminPageHeader
      title={newRaid ? 'New raid invite' : isNew ? 'New product' : 'Edit product'}
      actions={
        <Button asChild variant="ghost">
          <Link to={adminPath('products')}>
            <ArrowLeft /> All products
          </Link>
        </Button>
      }
    />
  )

  if (products.isError || categories.isError) {
    return (
      <div>
        {header}
        <ErrorState
          message={friendlyError(products.error ?? categories.error)}
          onRetry={() => {
            void products.refetch()
            void categories.refetch()
          }}
        />
      </div>
    )
  }

  if (products.isLoading || categories.isLoading) {
    return (
      <div>
        {header}
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-96 lg:col-span-2" />
          <Skeleton className="h-64" />
        </div>
      </div>
    )
  }

  if (!isNew && !product) {
    return (
      <div>
        {header}
        <EmptyState title="Product not found" description="It may have been deleted." />
      </div>
    )
  }

  if ((categories.data ?? []).length === 0) {
    return (
      <div>
        {header}
        <EmptyState
          icon={<FolderTree className="size-7" />}
          title="Create a category first"
          description="Every product belongs to a category."
          action={
            <Button asChild>
              <Link to={adminPath('categories')}>Go to categories</Link>
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div>
      {header}
      <ProductForm
        key={product?.id ?? 'new'}
        initial={product}
        newRaid={newRaid}
        categories={categories.data ?? []}
        currency={settings?.currency_code ?? 'INR'}
        submitting={saving}
        onSubmit={onSubmit}
        onCancel={cancel}
        onImagesChange={trackImages}
      />
    </div>
  )
}
