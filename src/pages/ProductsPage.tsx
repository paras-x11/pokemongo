import { useMemo, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { PagedProductGrid } from '@/components/ProductCard'
import { SearchForm } from '@/components/SearchForm'
import { EmptyState, ErrorState } from '@/components/ui/misc'
import { useCategories, useLabels, usePublicProducts } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { filterProducts } from '@/lib/filter'
import { cn } from '@/lib/utils'

export function ProductsPage() {
  useDocumentTitle('All products')
  const t = useLabels()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const categorySlug = params.get('category') ?? ''

  const categories = useCategories()
  const products = usePublicProducts()

  const category = categories.data?.find((c) => c.slug === categorySlug)
  const filtered = useMemo(
    () => filterProducts(products.data ?? [], { q, categoryId: category?.id ?? null, categories: categories.data ?? [] }),
    [products.data, q, category?.id, categories.data],
  )

  function update(next: { q?: string; category?: string }) {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) {
      if (v) p.set(k, v)
      else p.delete(k)
    }
    setParams(p, { replace: true })
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6 space-y-1">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
          {category ? category.name : t('list.products_title')}
        </h1>
        <p className="text-muted-foreground">
          {products.isLoading ? 'Loading…' : `${filtered.length} ${filtered.length === 1 ? 'product' : 'products'}`}
        </p>
      </div>

      <div className="sticky top-16 z-30 -mx-4 mb-6 space-y-3 bg-background/85 px-4 py-3 backdrop-blur-lg sm:-mx-6 sm:px-6">
        <SearchForm
          value={q}
          onChange={(v) => update({ q: v })}
          onSubmit={() => undefined}
          placeholder={t('list.search_placeholder')}
          label="Filter products"
        />
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Filter by category">
          <Chip active={!categorySlug} onClick={() => update({ category: '' })}>
            All
          </Chip>
          {categories.data?.map((c) => (
            <Chip key={c.id} active={c.slug === categorySlug} onClick={() => update({ category: c.slug })}>
              {c.name}
            </Chip>
          ))}
        </div>
      </div>

      {products.isError ? (
        <ErrorState onRetry={() => products.refetch()} />
      ) : !products.isLoading && filtered.length === 0 ? (
        <EmptyState
          title={t('list.none_title')}
          description={q ? `Nothing matches "${q}". Try another word or category.` : t('list.none_text')}
        />
      ) : (
        <PagedProductGrid products={filtered} loading={products.isLoading} />
      )}
    </div>
  )
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'shrink-0 cursor-pointer rounded-full border px-4 py-1.5 text-sm font-medium transition-all',
        active
          ? 'border-primary bg-primary text-primary-foreground shadow-md shadow-primary/20'
          : 'bg-card hover:border-primary/50 hover:text-primary',
      )}
    >
      {children}
    </button>
  )
}
