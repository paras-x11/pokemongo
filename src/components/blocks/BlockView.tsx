import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowRight, ChevronDown, Quote, Sparkles } from 'lucide-react'
import { CategoryCard, CategoryCardSkeleton } from '@/components/CategoryCard'
import { PaymentMethods } from '@/components/PaymentMethods'
import { PlatformIcon } from '@/components/PlatformIcon'
import { PagedProductGrid, ProductGrid } from '@/components/ProductCard'
import { RichText } from '@/components/RichText'
import { SearchForm } from '@/components/SearchForm'
import { SmartLink } from '@/components/SmartLink'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/misc'
import { useCategories, useContactLinks, useLabels, usePublicProducts, useResolveLink, useSiteSettings } from '@/hooks/queries'
import { BLOCK_DEFS } from '@/lib/blocks'
import { PLATFORM_INFO, buildContactUrl, orderContactLinks } from '@/lib/contact'
import { searchUrl } from '@/lib/filter'
import type { LinkTarget, Block, Page } from '@/lib/types'
import { youtubeEmbedUrl } from '@/lib/youtube'
import { cn } from '@/lib/utils'

// ---- reading settings safely: a block saved by hand with a wrong value must not break the page
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback)
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const bool = (v: unknown, fallback = false): boolean => (typeof v === 'boolean' ? v : fallback)
const target = (v: unknown): LinkTarget | null => (typeof v === 'object' && v !== null ? (v as LinkTarget) : null)
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null) : [])

type Props = Record<string, unknown>

function SectionHeader({ title, to, linkLabel }: { title: string; to?: string; linkLabel?: string }) {
  const t = useLabels()
  if (!title && !to) return null
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <h2 className="text-xl font-extrabold tracking-tight sm:text-3xl">{title}</h2>
      {to && (
        <Link to={to} className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary hover:underline">
          {linkLabel ?? t('home.view_all')} <ArrowRight className="size-4" />
        </Link>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- banner

function HeroBlock({ props }: { props: Props }) {
  const t = useLabels()
  const { data: settings } = useSiteSettings()
  const { data: links } = useContactLinks()
  const resolve = useResolveLink()
  const primary = orderContactLinks(links ?? [])[0]
  const primaryUrl = primary ? buildContactUrl(primary) : null
  const image = typeof props.image === 'string' && props.image ? props.image : null
  const button = resolve(target(props.button_target))
  const title = str(props.title) || settings?.site_name || 'Welcome'
  const subtitle = str(props.subtitle)

  return (
    <section className="relative isolate overflow-hidden rounded-3xl bg-linear-to-br from-violet-600 via-fuchsia-600 to-pink-500 text-white shadow-2xl shadow-fuchsia-500/20">
      {image ? (
        <>
          <img src={image} alt="" className="absolute inset-0 -z-10 size-full object-cover" fetchPriority="high" />
          <div className="absolute inset-0 -z-10 bg-linear-to-r from-black/75 via-black/45 to-black/10" />
        </>
      ) : (
        <div aria-hidden="true" className="absolute inset-0 -z-10 opacity-40">
          <div className="absolute -right-20 -top-20 size-80 rounded-full bg-white/30 blur-3xl" />
          <div className="absolute -bottom-24 left-10 size-72 rounded-full bg-amber-300/40 blur-3xl" />
        </div>
      )}
      <div className="flex min-h-95 flex-col justify-center gap-5 px-6 py-14 sm:min-h-110 sm:px-12 lg:max-w-3xl animate-fade-in">
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur">
          <Sparkles className="size-3.5" /> {settings?.site_name || 'New collection'}
        </span>
        <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">{title}</h1>
        {subtitle && <p className="max-w-xl text-base text-white/85 sm:text-lg">{subtitle}</p>}
        <div className="flex flex-wrap gap-3 pt-2">
          {button && (
            <Button asChild size="lg" className="bg-white text-black shadow-lg hover:bg-white/90">
              <SmartLink link={button}>
                {str(props.button_label) || t('home.browse')} <ArrowRight />
              </SmartLink>
            </Button>
          )}
          {bool(props.show_contact_button, true) && primary && primaryUrl && (
            <Button asChild size="lg" variant="outline" className="border-white/40 bg-white/10 text-white backdrop-blur hover:bg-white/20 hover:text-white">
              <a href={primaryUrl} target="_blank" rel="noopener noreferrer">
                <PlatformIcon platform={primary.platform} /> {primary.label}
              </a>
            </Button>
          )}
        </div>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- slider

function SliderBlock({ props }: { props: Props }) {
  const slides = list(props.slides).filter((s) => typeof s.image === 'string' && s.image)
  const resolve = useResolveLink()
  const track = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const autoplay = bool(props.autoplay)

  useEffect(() => {
    if (!autoplay || slides.length < 2) return
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = window.setInterval(() => {
      const el = track.current
      if (!el || el.clientWidth === 0) return
      const next = (Math.round(el.scrollLeft / el.clientWidth) + 1) % slides.length
      el.scrollTo?.({ left: next * el.clientWidth, behavior: 'smooth' })
    }, 5000)
    return () => window.clearInterval(id)
  }, [autoplay, slides.length])

  if (slides.length === 0) return null
  return (
    <section aria-roledescription="carousel" aria-label="Photo slider" className="relative overflow-hidden rounded-3xl bg-muted">
      <div
        ref={track}
        onScroll={() => {
          const el = track.current
          if (el && el.clientWidth) setIndex(Math.round(el.scrollLeft / el.clientWidth))
        }}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {slides.map((s, i) => {
          const link = resolve(target(s.link))
          return (
            <div key={str(s.id, String(i))} className="relative aspect-4/3 w-full shrink-0 snap-center sm:aspect-21/9" aria-roledescription="slide" aria-label={`${i + 1} of ${slides.length}`}>
              <img src={str(s.image)} alt={str(s.title)} className="absolute inset-0 size-full object-cover" loading={i === 0 ? 'eager' : 'lazy'} draggable={false} />
              {(str(s.title) || str(s.subtitle) || link) && (
                <div className="absolute inset-0 flex flex-col justify-end gap-2 bg-linear-to-t from-black/70 via-black/10 to-transparent p-5 text-white sm:p-10">
                  {str(s.title) && <p className="text-2xl font-extrabold sm:text-4xl">{str(s.title)}</p>}
                  {str(s.subtitle) && <p className="max-w-xl text-sm text-white/90 sm:text-base">{str(s.subtitle)}</p>}
                  {link && (
                    <Button asChild size="sm" className="mt-1 w-fit bg-white text-black hover:bg-white/90">
                      <SmartLink link={link}>
                        {str(s.link_label) || 'Learn more'} <ArrowRight />
                      </SmartLink>
                    </Button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
      {slides.length > 1 && (
        <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1.5" role="group" aria-label="Choose slide">
          {slides.map((s, i) => (
            <button
              key={str(s.id, String(i))}
              type="button"
              aria-label={`Show slide ${i + 1}`}
              aria-current={i === index}
              onClick={() => track.current?.scrollTo?.({ left: i * (track.current?.clientWidth ?? 0), behavior: 'smooth' })}
              className="grid size-6 cursor-pointer place-items-center"
            >
              <span className={cn('h-1.5 rounded-full bg-white shadow transition-all', i === index ? 'w-5' : 'w-1.5 opacity-70')} />
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

// ---------------------------------------------------------------- search, products, categories

function SearchBlock({ props }: { props: Props }) {
  const [q, setQ] = useState('')
  const navigate = useNavigate()
  const t = useLabels()
  return (
    <section aria-label="Search" className="mx-auto w-full max-w-2xl space-y-3">
      {str(props.title) && <h2 className="text-center text-xl font-extrabold tracking-tight">{str(props.title)}</h2>}
      <SearchForm
        value={q}
        onChange={setQ}
        onSubmit={() => navigate(searchUrl(q))}
        label="Search the store"
        placeholder={t('search.placeholder')}
        className="rounded-2xl bg-background p-2 shadow-xl ring-1 ring-border"
      />
    </section>
  )
}

function FeaturedBlock({ props }: { props: Props }) {
  const t = useLabels()
  const products = usePublicProducts()
  const count = num(props.count, 8)
  const featured = useMemo(() => {
    const all = products.data ?? []
    const f = all.filter((p) => p.is_featured)
    return (f.length > 0 ? f : all).slice(0, count)
  }, [products.data, count])
  return (
    <section aria-label="Featured products">
      <SectionHeader title={str(props.title) || t('home.featured')} to={bool(props.show_view_all, true) ? '/products' : undefined} />
      {products.isError ? (
        <ErrorState onRetry={() => products.refetch()} />
      ) : !products.isLoading && featured.length === 0 ? (
        <EmptyState title={t('home.no_products_title')} description={t('home.no_products_text')} />
      ) : (
        <ProductGrid products={featured} loading={products.isLoading} skeletonCount={4} />
      )}
    </section>
  )
}

function ProductGridBlock({ props, id }: { props: Props; id: string }) {
  const t = useLabels()
  const products = usePublicProducts()
  const categories = useCategories()
  const categoryId = str(props.category_id)
  const category = categories.data?.find((c) => c.id === categoryId)
  const items = useMemo(() => (products.data ?? []).filter((p) => !categoryId || p.category_id === categoryId), [products.data, categoryId])
  const to = bool(props.show_view_all, true) ? (category ? `/c/${category.slug}` : '/products') : undefined
  return (
    <section aria-label={str(props.title) || 'Products'}>
      <SectionHeader title={str(props.title)} to={to} />
      {products.isError ? (
        <ErrorState onRetry={() => products.refetch()} />
      ) : !products.isLoading && items.length === 0 ? (
        <EmptyState title={t('list.none_title')} description={t('list.none_text')} />
      ) : (
        <PagedProductGrid products={items} loading={products.isLoading} pageSize={num(props.count, 12)} scope={id} />
      )}
    </section>
  )
}

function CategoriesBlock({ props }: { props: Props }) {
  const t = useLabels()
  const categories = useCategories()
  const products = usePublicProducts()
  const counts = useMemo(() => {
    const m = new Map<string, number>()
    products.data?.forEach((p) => m.set(p.category_id, (m.get(p.category_id) ?? 0) + 1))
    return m
  }, [products.data])
  const scroll = str(props.layout, 'grid') === 'scroll'
  const wrap = scroll
    ? 'flex snap-x gap-3 overflow-x-auto pb-2 [&>*]:w-44 [&>*]:shrink-0 [&>*]:snap-start sm:[&>*]:w-56'
    : 'grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3'
  return (
    <section aria-label="Categories">
      <SectionHeader title={str(props.title) || t('home.categories')} />
      {categories.isError ? (
        <ErrorState onRetry={() => categories.refetch()} />
      ) : categories.isLoading ? (
        <div className={wrap}>
          {Array.from({ length: 3 }, (_, i) => (
            <CategoryCardSkeleton key={i} />
          ))}
        </div>
      ) : categories.data && categories.data.length > 0 ? (
        <div className={wrap}>
          {categories.data.map((c) => (
            <CategoryCard key={c.id} category={c} count={products.data ? (counts.get(c.id) ?? 0) : undefined} />
          ))}
        </div>
      ) : (
        <EmptyState title="No categories yet" />
      )}
    </section>
  )
}

// ---------------------------------------------------------------- content blocks

function TextBlock({ props }: { props: Props }) {
  return (
    <section className={cn('mx-auto w-full max-w-3xl space-y-3', str(props.align) === 'center' && 'text-center')}>
      {str(props.title) && <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{str(props.title)}</h2>}
      <RichText text={str(props.body)} />
    </section>
  )
}

function ImageBlock({ props }: { props: Props }) {
  const resolve = useResolveLink()
  const image = str(props.image)
  const link = resolve(target(props.link))
  if (!image) return null
  const img = <img src={image} alt={str(props.alt)} loading="lazy" className="w-full rounded-3xl object-cover" />
  return (
    <figure className="mx-auto w-full max-w-4xl space-y-2">
      {link ? <SmartLink link={link}>{img}</SmartLink> : img}
      {str(props.caption) && <figcaption className="text-center text-sm text-muted-foreground">{str(props.caption)}</figcaption>}
    </figure>
  )
}

function ImageTextBlock({ props }: { props: Props }) {
  const resolve = useResolveLink()
  const image = str(props.image)
  const button = resolve(target(props.button_target))
  const right = str(props.image_side) === 'right'
  return (
    <section className="grid items-center gap-6 md:grid-cols-2 md:gap-12">
      {image && (
        <img src={image} alt="" loading="lazy" className={cn('aspect-4/3 w-full rounded-3xl object-cover', right && 'md:order-2')} />
      )}
      <div className="space-y-3">
        {str(props.title) && <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{str(props.title)}</h2>}
        <RichText text={str(props.body)} />
        {button && (
          <Button asChild className="mt-2">
            <SmartLink link={button}>
              {str(props.button_label) || 'Learn more'} <ArrowRight />
            </SmartLink>
          </Button>
        )}
      </div>
    </section>
  )
}

function FaqBlock({ props }: { props: Props }) {
  const items = list(props.items).filter((i) => str(i.q))
  if (items.length === 0) return null
  return (
    <section className="mx-auto w-full max-w-3xl">
      {str(props.title) && <h2 className="mb-4 text-2xl font-extrabold tracking-tight sm:text-3xl">{str(props.title)}</h2>}
      <div className="divide-y rounded-2xl border bg-card">
        {items.map((item, i) => (
          <details key={str(item.id, String(i))} className="group p-4">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
              {str(item.q)}
              <ChevronDown className="size-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="pt-2">
              <RichText text={str(item.a)} />
            </div>
          </details>
        ))}
      </div>
    </section>
  )
}

function TestimonialsBlock({ props }: { props: Props }) {
  const items = list(props.items).filter((i) => str(i.name))
  if (items.length === 0) return null
  return (
    <section>
      {str(props.title) && <h2 className="mb-5 text-xl font-extrabold tracking-tight sm:text-3xl">{str(props.title)}</h2>}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item, i) => (
          <li key={str(item.id, String(i))} className="flex flex-col gap-3 rounded-2xl border bg-card p-5 shadow-sm">
            <Quote className="size-5 text-primary" aria-hidden="true" />
            <p className="flex-1 text-sm leading-relaxed">{str(item.text)}</p>
            <div className="flex items-center gap-3">
              {str(item.image) ? (
                <img src={str(item.image)} alt="" loading="lazy" className="size-10 rounded-full object-cover" />
              ) : (
                <span className="grid size-10 place-items-center rounded-full bg-primary/10 font-bold text-primary" aria-hidden="true">
                  {str(item.name).charAt(0).toUpperCase()}
                </span>
              )}
              <p className="text-sm font-semibold">{str(item.name)}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function VideoBlock({ props }: { props: Props }) {
  const src = youtubeEmbedUrl(str(props.url))
  if (!src) return null
  return (
    <section className="mx-auto w-full max-w-4xl space-y-3">
      {str(props.title) && <h2 className="text-2xl font-extrabold tracking-tight">{str(props.title)}</h2>}
      <div className="aspect-video overflow-hidden rounded-3xl bg-black shadow-lg">
        <iframe
          src={src}
          title={str(props.title) || 'Video'}
          loading="lazy"
          className="size-full"
          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    </section>
  )
}

function ContactCtaBlock({ props }: { props: Props }) {
  const { data: links } = useContactLinks()
  const buttons = orderContactLinks(links ?? [])
    .map((link) => ({ link, url: buildContactUrl(link) }))
    .filter((x): x is { link: (typeof x)['link']; url: string } => x.url !== null)
  if (buttons.length === 0) return null
  return (
    <section className="mx-auto w-full max-w-3xl space-y-4 rounded-3xl border bg-card p-6 text-center shadow-sm">
      {str(props.title) && <h2 className="text-2xl font-extrabold tracking-tight">{str(props.title)}</h2>}
      {str(props.text) && <p className="text-muted-foreground">{str(props.text)}</p>}
      <ul className="flex flex-wrap justify-center gap-2">
        {buttons.map(({ link, url }) => (
          <li key={link.id}>
            <a
              href={url}
              target={link.platform === 'phone' || link.platform === 'email' ? undefined : '_blank'}
              rel="noopener noreferrer"
              className={cn('inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-transform hover:-translate-y-0.5', PLATFORM_INFO[link.platform].buttonClass)}
            >
              <PlatformIcon platform={link.platform} className="size-4" /> {link.label}
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

function SpacerBlock({ props }: { props: Props }) {
  const size = { small: 'h-2', medium: 'h-8', large: 'h-20' }[str(props.size, 'medium')] ?? 'h-8'
  return bool(props.divider) ? <hr className="my-2 border-border" /> : <div aria-hidden="true" className={size} />
}

// ---------------------------------------------------------------- the switch

export function BlockView({ block }: { block: Block }): ReactNode {
  const p = block.props
  switch (block.type) {
    case 'hero':
      return <HeroBlock props={p} />
    case 'slider':
      return <SliderBlock props={p} />
    case 'search':
      return <SearchBlock props={p} />
    case 'featured_products':
      return <FeaturedBlock props={p} />
    case 'product_grid':
      return <ProductGridBlock props={p} id={block.id} />
    case 'categories':
      return <CategoriesBlock props={p} />
    case 'text':
      return <TextBlock props={p} />
    case 'image':
      return <ImageBlock props={p} />
    case 'image_text':
      return <ImageTextBlock props={p} />
    case 'faq':
      return <FaqBlock props={p} />
    case 'testimonials':
      return <TestimonialsBlock props={p} />
    case 'video':
      return <VideoBlock props={p} />
    case 'payment_methods':
      return <PaymentMethods />
    case 'contact_cta':
      return <ContactCtaBlock props={p} />
    case 'spacer':
      return <SpacerBlock props={p} />
    default:
      return null
  }
}

/** All the visible blocks of a page, with a page title where the first block is not a banner. */
export function PageBlocks({ page }: { page: Page }) {
  const blocks = page.blocks.filter((b) => b.is_active && b.type in BLOCK_DEFS)
  const firstIsBanner = blocks[0]?.type === 'hero'
  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-6 sm:space-y-14 sm:px-6 sm:py-8">
      {!firstIsBanner && (
        <h1 className={cn('text-3xl font-extrabold tracking-tight sm:text-5xl', page.is_home && 'sr-only')}>{page.title}</h1>
      )}
      {blocks.map((b) => (
        <BlockView key={b.id} block={b} />
      ))}
    </div>
  )
}

export function PageSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      <Skeleton className="h-72 w-full rounded-3xl" />
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-40 w-full" />
    </div>
  )
}
