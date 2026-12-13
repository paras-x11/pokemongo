import { Link } from 'react-router'
import { Compass } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useLabels } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

export function NotFoundContent({ title, description }: { title?: string; description?: string }) {
  const t = useLabels()
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-24 text-center animate-fade-in">
      <div className="grid size-20 place-items-center rounded-3xl bg-linear-to-br from-violet-500 to-pink-500 text-white shadow-xl shadow-pink-500/20">
        <Compass className="size-10" />
      </div>
      <h1 className="text-3xl font-extrabold tracking-tight">{title ?? t('notfound.title')}</h1>
      <p className="text-muted-foreground">{description ?? t('notfound.text')}</p>
      <div className="flex gap-2">
        <Button asChild>
          <Link to="/products">{t('home.browse')}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/">{t('notfound.go_home')}</Link>
        </Button>
      </div>
    </div>
  )
}

export function NotFoundPage() {
  useDocumentTitle('Page not found')
  return <NotFoundContent />
}
