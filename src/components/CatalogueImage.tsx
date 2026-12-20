import { useState, type ComponentProps } from 'react'
import { ImageOff } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Preserve the image's space when a remote photo cannot load. */
export function CatalogueImage({ src, alt, className, onError, ...props }: ComponentProps<'img'>) {
  const [failedSource, setFailedSource] = useState<string | null>(null)
  if (src && failedSource === src) return (
    <div className={cn(className, 'grid place-items-center bg-muted text-muted-foreground')} role={alt ? 'img' : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true}>
      <ImageOff className="size-8" aria-hidden="true" />
    </div>
  )
  return <img {...props} src={src} alt={alt} className={className} onError={(e) => {
    setFailedSource(src ?? '')
    onError?.(e)
  }} />
}
