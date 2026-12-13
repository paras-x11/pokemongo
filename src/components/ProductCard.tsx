import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { ImageOff, MessageCircle, ShoppingBag, Sparkles } from 'lucide-react'
import { useLabels, useShopConfig, useSiteSettings } from '@/hooks/queries'
import { formatPrice } from '@/lib/format'
import { useLoadMore } from '@/lib/paging'
import type { Product } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useContactDialog } from './ContactDialog'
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

  return (
    <article
      style={style}
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-primary/10',
        className,
      )}
    >
      <Link to={`/p/${product.slug}`} className="block" aria-label={product.name}>
        <div className="relative aspect-square overflow-hidden bg-muted">
          {image ? (
            <img
              src={image}
              alt={product.name}
              loading="lazy"
              decoding="async"
              width={600}
              height={600}
              className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="grid size-full place-items-center text-muted-foreground">
              <ImageOff className="size-8" />
            </div>
          )}
          {product.is_featured && (
            <Badge variant="solid" className="absolute left-3 top-3 shadow">
              <Sparkles className="size-3" /> {t('product.featured_badge')}
            </Badge>
          )}
        </div>
      </Link>

      {/* Container query: narrow cards (2 columns on phones) stack the price above a full-width button. */}
      <div className="@container flex flex-1 flex-col gap-3 p-3 sm:p-4">
        <Link to={`/p/${product.slug}`} className="line-clamp-2 font-semibold leading-snug hover:text-primary">
          {product.name}
        </Link>
        <div className="mt-auto flex flex-col gap-2 @[15rem]:flex-row @[15rem]:items-center @[15rem]:justify-between">
          {isStatic ? (
            <span className="text-lg font-extrabold tracking-tight">{formatPrice(product.price, currency)}</span>
          ) : (
            <Badge variant="default" className="w-fit">
              {t('product.price_on_request')}
            </Badge>
          )}
          <ProductActionButton product={product} className="w-full @[15rem]:w-auto" />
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
