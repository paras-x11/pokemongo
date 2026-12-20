import { Link } from 'react-router'
import { ArrowUpRight, CalendarDays, CircleDot, Crown, Image, LayoutGrid, MapPin, Orbit, PartyPopper, Sparkles, Tag, Zap } from 'lucide-react'
import type { Category } from '@/lib/types'
import { Skeleton } from './ui/misc'
import { CatalogueImage } from './CatalogueImage'

const collectionIcons = {
  'shiny-legendaries': Sparkles,
  'shiny-pokemon': Sparkles,
  'legendary-pokemon': Crown,
  'special-background': Image,
  'event-background': CalendarDays,
  'costume-pokemon': PartyPopper,
  'ultra-beasts': Orbit,
  'rare-regional-pokemon': MapPin,
  'regular-pokemon': CircleDot,
  'raid-invites': Zap,
  'special-offers': Tag,
} as const

export function CategoryCard({ category, count }: { category: Category; count?: number }) {
  const Icon = collectionIcons[category.slug as keyof typeof collectionIcons] ?? LayoutGrid
  return (
    <Link
      to={'/c/' + category.slug}
      className="collection-card group flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-lg animate-fade-in"
    >
      <div data-collection={category.slug} className="collection-art relative aspect-[16/9] overflow-hidden">
        {category.image_url ? (
          <CatalogueImage src={category.image_url} alt="" width={800} height={450} loading="lazy" decoding="async"
            className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <div className="absolute inset-0 grid place-items-center">
            <span className="collection-icon grid size-14 place-items-center rounded-2xl sm:size-18">
              <Icon className="size-7 sm:size-9" aria-hidden="true" />
            </span>
          </div>
        )}
      </div>
      <div className="flex flex-1 items-center justify-between gap-2 p-3 sm:p-4">
        <div className="min-w-0">
          <h3 className="text-sm font-bold leading-snug [overflow-wrap:anywhere] sm:text-base">{category.name}</h3>
          {count !== undefined && <p className="mt-1 text-xs text-muted-foreground">{count} {count === 1 ? 'product' : 'products'}</p>}
        </div>
        <ArrowUpRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
      </div>
    </Link>
  )
}

export function CategoryCardSkeleton() {
  return <div className="overflow-hidden rounded-2xl border bg-card"><Skeleton className="aspect-[16/9] rounded-none" /><div className="space-y-2 p-4"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/3" /></div></div>
}
