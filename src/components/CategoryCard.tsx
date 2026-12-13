import { Link } from 'react-router'
import { ArrowRight, LayoutGrid } from 'lucide-react'
import type { Category } from '@/lib/types'
import { Skeleton } from './ui/misc'

export function CategoryCard({ category, count }: { category: Category; count?: number }) {
  return (
    <Link
      to={`/c/${category.slug}`}
      className="group relative block aspect-4/3 overflow-hidden rounded-2xl bg-muted shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl animate-fade-in"
    >
      {category.image_url ? (
        <img
          src={category.image_url}
          alt=""
          loading="lazy"
          decoding="async"
          width={800}
          height={600}
          className="absolute inset-0 size-full object-cover transition-transform duration-700 group-hover:scale-110"
        />
      ) : (
        <div className="absolute inset-0 grid place-items-center bg-linear-to-br from-violet-500/30 to-pink-500/30">
          <LayoutGrid className="size-10 text-white/80" />
        </div>
      )}
      <div className="absolute inset-0 bg-linear-to-t from-black/75 via-black/20 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3 text-white sm:p-4">
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-base font-bold leading-tight sm:text-lg">{category.name}</h3>
          {count !== undefined && (
            <p className="text-xs text-white/80">
              {count} {count === 1 ? 'product' : 'products'}
            </p>
          )}
        </div>
        <span className="hidden size-9 shrink-0 place-items-center rounded-full bg-white/20 backdrop-blur transition-colors group-hover:bg-white group-hover:text-black sm:grid">
          <ArrowRight className="size-4" />
        </span>
      </div>
    </Link>
  )
}

export function CategoryCardSkeleton() {
  return <Skeleton className="aspect-4/3 rounded-2xl" />
}
