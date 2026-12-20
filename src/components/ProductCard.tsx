import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { ImageOff, MessageCircle, ShoppingBag, Sparkles } from 'lucide-react'
import { useCategories, useLabels, useShopConfig, useSiteSettings } from '@/hooks/queries'
import { formatPrice } from '@/lib/format'
import { raidQuantityLabel } from '@/lib/raid'
import { catalogueStatus, CATALOGUE_STATUS_LABELS, productBadges } from '@/lib/catalogue'
import { useLoadMore } from '@/lib/paging'
import { productCategoryIds } from '@/lib/product-categories'
import type { Product } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useContactDialog } from './ContactDialog'
import { CatalogueImage } from './CatalogueImage'
import { Button } from './ui/button'
import { Badge, Skeleton } from './ui/misc'

/** The price/Inquire button. Both variants open the contact dialog. */
export function ProductActionButton({
  product,
  size = 'sm',
  className,
}: {
  product: Product
  size?: 'sm' | 'lg' | 'default'
  className?: string
}) {
  const { openContact } = useContactDialog()
  const t = useLabels()
  const isStatic = product.price_type === 'static' && product.price !== null
  const status = catalogueStatus(product)
  if (status === 'unavailable' || status === 'reserved') return <Button size={size} className={className} disabled>{CATALOGUE_STATUS_LABELS[status]}</Button>
  if (product.raid) return (
    <Button size={size} className={className} onClick={() => openContact(product)} aria-label={`Inquire about ${product.name}`}>
      <MessageCircle /> {t('product.inquire')}
    </Button>
  )
  return (
    <Button
      size={size}
      className={className}
      onClick={() => openContact(product)}
      aria-label={isStatic ? `Buy ${product.name}` : `Inquire about ${product.name}`}
    >
      {isStatic ? <ShoppingBag /> : <MessageCircle />}
      {isStatic ? t('product.buy') : t('product.inquire')}
    </Button>
  )
}

export function CatalogueBadges({ product }: { product: Pick<Product, 'availability' | 'raid' | 'badges' | 'is_new'> }) {
  const status = catalogueStatus(product)
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Badge variant={status === 'available' ? 'success' : status === 'upcoming' ? 'secondary' : 'warning'}>{CATALOGUE_STATUS_LABELS[status]}</Badge>
      {productBadges(product).map((badge) => (
        <Badge key={badge} className={cn('max-w-full whitespace-normal [overflow-wrap:anywhere]', /shiny|legendary/i.test(badge) && 'shiny-label', /background/i.test(badge) && 'background-label')} variant={badge === 'New Arrival' ? 'solid' : 'secondary'}>{badge}</Badge>
      ))}
    </div>
  )
}

export function ProductCard({
  product,
  className,
  style,
}: {
  product: Product
  className?: string
  style?: CSSProperties
}) {
  const { data: settings } = useSiteSettings()
  const t = useLabels()
  const currency = settings?.currency_code ?? 'INR'
  const isStatic = product.price_type === 'static' && product.price !== null
  const image = product.images[0]
  const { data: categories } = useCategories()
  const shiny = productBadges(product).some((badge) => /\bshiny\b/i.test(badge)) || (categories ?? []).some((c) => productCategoryIds(product).includes(c.id) && /\bshiny\b/i.test(c.name))

  return (
    <article
      style={style}
      data-shiny={shiny}
      className={cn(
        'product-card group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-xl',
        className,
      )}
    >
      <Link to={`/p/${product.slug}`} className="block" aria-label={product.name}>
        <div className="product-media relative aspect-square overflow-hidden border-b bg-muted">
          {image ? (
            <CatalogueImage
              src={image}
              alt={product.name}
              loading="lazy"
              decoding="async"
              width={600}
              height={600}
              className="size-full object-contain transition-transform duration-500 group-hover:scale-[1.025]"
            />
          ) : (
            <div className="grid size-full place-items-center text-muted-foreground">
              <ImageOff className="size-8" />
            </div>
          )}
          {product.is_featured && (
            <Badge variant="solid" className="absolute left-2 top-2 shadow sm:left-3 sm:top-3">
              <Sparkles className="size-3" /> {t('product.featured_badge')}
            </Badge>
          )}
        </div>
      </Link>

      {/* Price and inquiry remain vertically aligned even on narrow cards. */}
      <div className="@container flex flex-1 flex-col gap-3 p-3 sm:p-4">
        <Link to={`/p/${product.slug}`} className="line-clamp-2 min-h-10 font-bold leading-snug hover:text-primary">
          {product.name}
        </Link>
        <CatalogueBadges product={product} />
        {product.raid && <p className="text-xs text-muted-foreground">{raidQuantityLabel(product.raid)}</p>}
        <div className="mt-auto flex flex-col gap-2 border-t pt-3">
          {isStatic ? (
            <span className="text-lg font-extrabold tracking-tight">{formatPrice(product.price, currency)}</span>
          ) : (
            <Badge variant="default" className="w-fit">
              {t('product.price_on_request')}
            </Badge>
          )}
          <ProductActionButton product={product} className="min-h-10 w-full" />
        </div>
      </div>
    </article>
  )
}

export function ProductCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border bg-card">
      <Skeleton className="aspect-square rounded-none" />
      <div className="space-y-3 p-4">
        <Skeleton className="h-4 w-3/4" />
        <div className="flex justify-between">
          <Skeleton className="h-6 w-20" />
          <Skeleton className="h-8 w-20" />
        </div>
      </div>
    </div>
  )
}

/** A product grid that shows a first page and a "Load more" button. */
export function PagedProductGrid({
  products,
  loading,
  pageSize,
  scope,
}: {
  products: Product[]
  loading?: boolean
  pageSize?: number
  scope?: string
}) {
  const shop = useShopConfig()
  const { visible, left, more } = useLoadMore(products.length, pageSize ?? shop.page_size, scope)
  const t = useLabels()
  return (
    <div className="space-y-6">
      <ProductGrid products={products.slice(0, visible)} loading={loading} />
      {!loading && left > 0 && (
        <div className="flex flex-col items-center gap-2">
          <Button variant="outline" size="lg" onClick={more} className="min-w-52">
            {t('list.load_more', { left })}
          </Button>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {t('list.showing', { shown: visible, total: products.length })}
          </p>
        </div>
      )}
    </div>
  )
}

export function ProductGrid({
  products,
  loading,
  skeletonCount = 8,
}: {
  products: Product[] | undefined
  loading?: boolean
  skeletonCount?: number
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
      {loading
        ? Array.from({ length: skeletonCount }, (_, i) => <ProductCardSkeleton key={i} />)
        : products?.map((p, i) => (
            <ProductCard
              key={p.id}
              product={p}
              className="animate-fade-in"
              style={{ animationDelay: `${Math.min(i, 4) * 30}ms` }}
            />
          ))}
    </div>
  )
}
