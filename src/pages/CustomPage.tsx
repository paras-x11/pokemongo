import { useParams } from 'react-router'
import { PageBlocks, PageSkeleton } from '@/components/blocks/BlockView'
import { ErrorState } from '@/components/ui/misc'
import { usePublicPages } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { NotFoundContent } from './NotFoundPage'

/** A page the owner made in Admin > Pages, at /<its address>. */
export function CustomPage() {
  const { slug } = useParams()
  const pages = usePublicPages()
  const page = pages.data?.find((p) => p.is_active && !p.is_home && p.slug === slug)
  useDocumentTitle(page?.title, page?.seo_description || undefined)

  if (pages.isError) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <ErrorState onRetry={() => pages.refetch()} />
      </div>
    )
  }
  if (pages.isLoading) return <PageSkeleton />
  if (!page) return <NotFoundContent />
  return <PageBlocks page={page} />
}
