import { useMemo, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { PagedProductGrid } from '@/components/ProductCard'
import { SearchForm } from '@/components/SearchForm'
import { EmptyState, ErrorState } from '@/components/ui/misc'
import { NativeSelect } from '@/components/ui/input'
import { CATALOGUE_STATUSES, CATALOGUE_STATUS_LABELS, productBadges } from '@/lib/catalogue'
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
  const availability = params.get('availability') ?? ''
  const status = CATALOGUE_STATUSES.find((value) => value === availability) ?? ''
  const badge = params.get('badge') ?? ''

  const categories = useCategories()
  const products = usePublicProducts()

  const category = categories.data?.find((c) => c.slug === categorySlug)
  const badgeOptions = useMemo(() => [...new Map((products.data ?? []).flatMap(productBadges).map((value) => [value.toLowerCase(), value])).values()].sort((a, b) => a.localeCompare(b)), [products.data])
  const filtered = filterProducts(products.data ?? [], { q, categoryId: category?.id, categories: categories.data ?? [], availability: status, badge })

  function update(next: { q?: string; category?: string; availability?: string; badge?: string }) {
    const p = new URLSearchParams(params)
    if (categorySlug) p.set('category', categorySlug)
    else p.delete('category')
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
        <div className="flex flex-wrap items-center gap-2">
          <NativeSelect aria-label="Filter by availability" value={status} onChange={(e) => update({ availability: e.target.value })} className="w-auto max-w-full">
            <option value="">All availability</option>
            {CATALOGUE_STATUSES.map((value) => <option key={value} value={value}>{CATALOGUE_STATUS_LABELS[value]}</option>)}
          </NativeSelect>
          {(badgeOptions.length > 0 || badge) && <NativeSelect aria-label="Filter by badge" value={badge} onChange={(e) => update({ badge: e.target.value })} className="w-auto max-w-full">
            <option value="">All badges</option>
            {badge && !badgeOptions.includes(badge) && <option value={badge}>{badge}</option>}
            {badgeOptions.map((value) => <option key={value} value={value}>{value}</option>)}
          </NativeSelect>}
          {(categorySlug || q || status || badge) && (
            <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => setParams({}, { replace: true })}>Clear filters</button>
          )}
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
