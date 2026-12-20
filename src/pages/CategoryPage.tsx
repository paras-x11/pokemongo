import { productCategoryIds } from '@/lib/product-categories'
import { useMemo } from 'react'
import { Link, useParams } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { PagedProductGrid } from '@/components/ProductCard'
import { CatalogueImage } from '@/components/CatalogueImage'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/misc'
import { useCategories, usePublicProducts } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { NotFoundContent } from './NotFoundPage'

export function CategoryPage() {
  const { slug } = useParams()
  const categories = useCategories()
  const products = usePublicProducts()
  const category = categories.data?.find((c) => c.slug === slug)

  useDocumentTitle(category?.name, category?.description)

  const list = useMemo(
    () => (category ? (products.data ?? []).filter((p) => productCategoryIds(p).includes(category.id)) : []),
    [products.data, category],
  )

  if (categories.isError) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <ErrorState onRetry={() => categories.refetch()} />
      </div>
    )
  }

  if (!categories.isLoading && !category) {
    return <NotFoundContent title="Category not found" description="This category doesn't exist or is hidden." />
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1 text-sm text-muted-foreground">
        <Link to="/" className="hover:text-foreground">
          Home
        </Link>
        <ChevronRight className="size-4" />
        <span className="text-foreground">{category?.name ?? '…'}</span>
      </nav>

      <header className="collection-art relative mb-8 overflow-hidden rounded-3xl border" data-collection={category?.slug}>
        {category?.image_url && (
          <CatalogueImage src={category.image_url} alt="" className="absolute inset-0 size-full object-cover" />
        )}
        <div className="absolute inset-0 bg-linear-to-r from-black/75 to-black/15" />
        <div className="relative px-6 py-12 text-white sm:px-10 sm:py-16">
          {category ? (
            <>
              <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">{category.name}</h1>
              {category.description && <p className="mt-2 max-w-xl text-white/85">{category.description}</p>}
            </>
          ) : (
            <Skeleton className="h-12 w-64 bg-white/20" />
          )}
        </div>
      </header>

      {products.isError ? (
        <ErrorState onRetry={() => products.refetch()} />
      ) : !products.isLoading && !categories.isLoading && list.length === 0 ? (
        <EmptyState title="No products in this category yet" description="Check back soon." />
      ) : (
        <PagedProductGrid products={list} loading={products.isLoading || categories.isLoading} />
      )}
    </div>
  )
}
