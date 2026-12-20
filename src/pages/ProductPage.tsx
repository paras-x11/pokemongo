import { productCategoryIds } from '@/lib/product-categories'
import { raidQuantityLabel, RAID_TYPE_LABELS } from '@/lib/raid'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ChevronLeft, ChevronRight, ImageOff, MessageCircle, Share2 } from 'lucide-react'
import { toast } from 'sonner'
import { PaymentMethods } from '@/components/PaymentMethods'
import { CatalogueImage } from '@/components/CatalogueImage'
import { CatalogueBadges, ProductActionButton, ProductGrid } from '@/components/ProductCard'
import { Badge, ErrorState, Skeleton } from '@/components/ui/misc'
import { useCategories, useLabels, usePublicProducts, useShopConfig, useSiteSettings } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatPrice } from '@/lib/format'
import { cn } from '@/lib/utils'
import { NotFoundContent } from './NotFoundPage'

/**
 * Photos in a row you can swipe on a phone (CSS scroll snapping), with dots, arrows for mouse users
 * and small thumbnails on wider screens.
 */
function Gallery({ images, name }: { images: string[]; name: string }) {
  const [index, setIndex] = useState(0)
  const track = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setIndex(0)
    track.current?.scrollTo?.({ left: 0 })
  }, [images])

  if (images.length === 0) {
    return (
      <div className="grid aspect-square place-items-center rounded-3xl bg-muted text-muted-foreground">
        <ImageOff className="size-12" />
      </div>
    )
  }

  function goTo(i: number) {
    const el = track.current
    if (!el) return
    const next = (i + images.length) % images.length
    el.scrollTo?.({ left: next * el.clientWidth, behavior: 'smooth' })
    setIndex(next)
  }

  function onScroll() {
    const el = track.current
    if (!el || el.clientWidth === 0) return
    setIndex(Math.round(el.scrollLeft / el.clientWidth))
  }

  return (
    <div className="space-y-3">
      <div className="product-media group relative overflow-hidden rounded-3xl border bg-muted shadow-sm">
        <div
          ref={track}
          onScroll={onScroll}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') goTo(index - 1)
            if (e.key === 'ArrowRight') goTo(index + 1)
          }}
          aria-label={`${name} photos`}
          className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {images.map((src, i) => (
            <CatalogueImage
              key={src}
              src={src}
              alt={images.length > 1 ? `${name}, image ${i + 1} of ${images.length}` : name}
              className="aspect-square w-full shrink-0 snap-center object-contain"
              width={1200}
              height={1200}
              loading={i === 0 ? 'eager' : 'lazy'}
              fetchPriority={i === 0 ? 'high' : undefined}
              draggable={false}
            />
          ))}
        </div>
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => goTo(index - 1)}
              aria-label="Previous image"
              className="absolute left-3 top-1/2 hidden size-10 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-background/80 shadow backdrop-blur transition-opacity hover:bg-background md:grid md:opacity-0 md:group-hover:opacity-100"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => goTo(index + 1)}
              aria-label="Next image"
              className="absolute right-3 top-1/2 hidden size-10 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-background/80 shadow backdrop-blur transition-opacity hover:bg-background md:grid md:opacity-0 md:group-hover:opacity-100"
            >
              <ChevronRight className="size-5" />
            </button>
            <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5 md:hidden" aria-hidden="true">
              {images.map((src, i) => (
                <span
                  key={src}
                  className={cn('h-1.5 rounded-full bg-white/80 shadow transition-all', i === index ? 'w-5 bg-white' : 'w-1.5 opacity-70')}
                />
              ))}
            </div>
          </>
        )}
      </div>
      {images.length > 1 && (
        <div className="hidden gap-2 overflow-x-auto pb-1 md:flex" role="group" aria-label="Choose image">
          {images.map((src, i) => (
            <button
              key={src}
              type="button"
              onClick={() => goTo(i)}
              aria-label={`Show image ${i + 1}`}
              aria-current={i === index}
              className={cn(
                'size-20 shrink-0 cursor-pointer overflow-hidden rounded-xl border-2 transition-all',
                i === index ? 'border-primary' : 'border-transparent opacity-70 hover:opacity-100',
              )}
            >
              <CatalogueImage src={src} alt="" loading="lazy" className="size-full object-contain" width={80} height={80} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Share the product link with the phone's share sheet, or copy it where that does not exist. */
function ShareButton({ name }: { name: string }) {
  const t = useLabels()
  async function share() {
    const url = window.location.href
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: name, url })
        return
      }
      await navigator.clipboard.writeText(url)
      toast.success('Link copied')
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return // the person closed the share sheet
      toast.error('Could not share. Copy the address from the browser instead.')
    }
  }
  return (
    <button
      type="button"
      onClick={share}
      aria-label={`Share ${name}`}
      className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border px-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
    >
      <Share2 className="size-4" /> {t('product.share')}
    </button>
  )
}

export function ProductPage() {
  const { slug } = useParams()
  const products = usePublicProducts()
  const categories = useCategories()
  const { data: settings } = useSiteSettings()
  const t = useLabels()
  const shop = useShopConfig()
  const currency = settings?.currency_code ?? 'INR'

  const product = products.data?.find((p) => p.slug === slug)
  const memberships = product ? productCategoryIds(product).flatMap((id) => {
    const category = categories.data?.find((c) => c.id === id)
    return category ? [category] : []
  }) : []
  const category = memberships[0]

  useDocumentTitle(product?.name, product?.description)

  const related = useMemo(
    () =>
      product
        ? (products.data ?? []).filter((p) => p.id !== product.id && productCategoryIds(p).some((id) => productCategoryIds(product).includes(id))).slice(0, 4)
        : [],
    [products.data, product],
  )

  if (products.isError) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <ErrorState onRetry={() => products.refetch()} />
      </div>
    )
  }

  if (products.isLoading) {
    return (
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 md:grid-cols-2">
        <Skeleton className="aspect-square rounded-3xl" />
        <div className="space-y-4">
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-10 w-3/4" />
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    )
  }

  if (!product) {
    return <NotFoundContent title="Product not found" description="This product doesn't exist or is no longer available." />
  }

  const isStatic = product.price_type === 'static' && product.price !== null

  return (
    // The bottom padding keeps the last lines clear of the sticky buy bar on phones.
    <div className={cn('mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 md:pb-8', shop.sticky_bar ? 'pb-28' : 'pb-8')}>
      <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1 text-sm text-muted-foreground sm:mb-6">
        <Link to="/" className="hover:text-foreground">
          Home
        </Link>
        <ChevronRight className="size-4" />
        {category && (
          <>
            <Link to={`/c/${category.slug}`} className="hover:text-foreground">
              {category.name}
            </Link>
            <ChevronRight className="size-4" />
          </>
        )}
        <span className="line-clamp-1 text-foreground">{product.name}</span>
      </nav>

      <div className="grid gap-6 md:grid-cols-2 md:gap-8 lg:gap-14">
        <Gallery images={product.images} name={product.name} />

        <div className="min-w-0 flex flex-col gap-5">
          {shop.show_category && memberships.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {memberships.map((c) => (
                <Link key={c.id} to={`/c/${c.slug}`}><Badge variant="secondary">{c.name}</Badge></Link>
              ))}
            </div>
          )}
          <h1 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl">{product.name}</h1>
          <CatalogueBadges product={product} />

          {isStatic ? (
            <p className="text-3xl font-extrabold text-primary">{formatPrice(product.price, currency)}</p>
          ) : (
            <p className="inline-flex w-fit items-center gap-2 rounded-xl bg-accent px-3 py-1.5 text-sm font-semibold text-accent-foreground">
              <MessageCircle className="size-4" /> {t('product.price_on_request_long')}
            </p>
          )}

          {product.raid && (
            <div className="rounded-2xl border p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-bold">Raid invitation details</h2>
              </div>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-muted-foreground">Invites</dt><dd className="font-semibold">{raidQuantityLabel(product.raid)}</dd></div>
                <div><dt className="text-muted-foreground">Raid type</dt><dd className="font-semibold">{RAID_TYPE_LABELS[product.raid.type]}</dd></div>
                <div><dt className="text-muted-foreground">Boss</dt><dd>{product.raid.boss || 'Any boss'}</dd></div>
                {(product.raid.starts_on || product.raid.ends_on) && (
                  <div><dt className="text-muted-foreground">Event dates (UTC)</dt><dd>{product.raid.starts_on || 'Open'} to {product.raid.ends_on || 'Open'}</dd></div>
                )}
              </dl>
              <p className="text-xs text-muted-foreground">Participation depends on raid availability, pass requirements and in-game limits.</p>
            </div>
          )}
          {/* One button: a bar fixed to the bottom of the phone screen, a normal button from tablet width up. */}
          <div className={shop.sticky_bar ? 'max-md:fixed max-md:inset-x-0 max-md:bottom-(--bottom-bar-h) max-md:z-30 max-md:flex max-md:items-center max-md:gap-3 max-md:border-t max-md:bg-background/95 max-md:px-4 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-md:pt-3 max-md:shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.25)] max-md:backdrop-blur' : undefined}>
            {shop.sticky_bar && isStatic && (
              <span className="shrink-0 text-xl font-extrabold md:hidden" aria-hidden="true">
                {formatPrice(product.price, currency)}
              </span>
            )}
            <ProductActionButton product={product} size="lg" className="w-full md:w-auto md:self-start md:px-10 max-md:flex-1" />
          </div>

          {shop.show_payments && isStatic && <PaymentMethods />}

          {shop.show_share && (
            <div>
              <ShareButton name={product.name} />
            </div>
          )}

          {product.description && (
            <div className="border-t pt-5">
              <h2 className="mb-2 font-bold">{t('product.details')}</h2>
              <p className="whitespace-pre-line leading-relaxed text-muted-foreground">{product.description}</p>
            </div>
          )}
        </div>
      </div>

      {shop.show_related && related.length > 0 && (
        <section className="mt-12 sm:mt-16" aria-label="More from this category">
          <h2 className="mb-5 text-xl font-extrabold tracking-tight sm:text-2xl">{t('product.related')}</h2>
          <ProductGrid products={related} />
        </section>
      )}
    </div>
  )
}
