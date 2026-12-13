import { PageBlocks, PageSkeleton } from '@/components/blocks/BlockView'
import { ErrorState } from '@/components/ui/misc'
import { usePublicPages } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

/** The home page is the page marked "home" in Admin > Pages. */
export function HomePage() {
  const pages = usePublicPages()
  const home = pages.data?.find((p) => p.is_home)
  useDocumentTitle(undefined, home?.seo_description || undefined)

  if (pages.isError) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <ErrorState onRetry={() => pages.refetch()} />
      </div>
    )
  }
  if (pages.isLoading || !home) return <PageSkeleton />
  return <PageBlocks page={home} />
}
