import { Link } from 'react-router'
import { EyeOff, FolderTree, Package, Plus, Sparkles, type LucideIcon } from 'lucide-react'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Card, ErrorState, Skeleton } from '@/components/ui/misc'
import { useAllCategories, useAllProducts } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { adminPath } from '@/lib/admin-path'
import { AdminPageHeader } from './AdminLayout'

function StatCard({
  label,
  value,
  icon: Icon,
  to,
  tone,
}: {
  label: string
  value: number | undefined
  icon: LucideIcon
  to: string
  tone: string
}) {
  return (
    <Link to={to} className="block">
      <Card className="flex items-center gap-4 p-5 transition-all hover:-translate-y-0.5 hover:shadow-md">
        <div className={`grid size-12 place-items-center rounded-2xl ${tone}`}>
          <Icon className="size-6" />
        </div>
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          {value === undefined ? (
            <Skeleton className="mt-1 h-7 w-12" />
          ) : (
            <p className="text-2xl font-extrabold">{value}</p>
          )}
        </div>
      </Card>
    </Link>
  )
}

export function DashboardPage() {
  useDocumentTitle('Dashboard')
  const { session } = useAuth()
  const products = useAllProducts()
  const categories = useAllCategories()

  const p = products.data
  const stats = {
    products: p?.length,
    categories: categories.data?.length,
    hidden: p?.filter((x) => !x.is_active).length,
    featured: p?.filter((x) => x.is_featured).length,
  }

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title="Dashboard"
        description={`Welcome back${session ? `, ${session.name ?? session.login}` : ''}.`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link to={adminPath('categories')}>
                <Plus /> Category
              </Link>
            </Button>
            <Button asChild>
              <Link to={adminPath('products/new')}>
                <Plus /> Product
              </Link>
            </Button>
          </>
        }
      />

      {products.isError || categories.isError ? (
        <ErrorState
          onRetry={() => {
            void products.refetch()
            void categories.refetch()
          }}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Products" value={stats.products} icon={Package} to={adminPath('products')} tone="bg-violet-500/15 text-violet-600 dark:text-violet-400" />
          <StatCard label="Categories" value={stats.categories} icon={FolderTree} to={adminPath('categories')} tone="bg-sky-500/15 text-sky-600 dark:text-sky-400" />
          <StatCard label="Hidden products" value={stats.hidden} icon={EyeOff} to={`${adminPath('products')}?status=hidden`} tone="bg-amber-500/15 text-amber-600 dark:text-amber-400" />
          <StatCard label="Featured products" value={stats.featured} icon={Sparkles} to={`${adminPath('products')}?status=featured`} tone="bg-pink-500/15 text-pink-600 dark:text-pink-400" />
        </div>
      )}

      <Card className="p-5">
        <h2 className="font-bold">Quick tips</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Products marked "Hidden" don't appear on the public site.</li>
          <li>Hiding a category also hides all of its products.</li>
          <li>Images are compressed automatically before upload to save storage.</li>
        </ul>
      </Card>
    </div>
  )
}
