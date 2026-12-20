import { Badge } from '@/components/ui/misc'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CatalogueBadges } from '@/components/ProductCard'
import { productCategoryIds } from '@/lib/product-categories'
import { productPriceLabel } from '@/lib/format'
import { raidQuantityLabel, RAID_TYPE_LABELS } from '@/lib/raid'
import type { Category, ProductInput } from '@/lib/types'

export function ProductPreview({ product, categories, currency, onClose }: {
  product: ProductInput | null
  categories: Category[]
  currency: string
  onClose: () => void
}) {
  return <Dialog open={Boolean(product)} onOpenChange={(open) => { if (!open) onClose() }}>
    <DialogContent className="max-w-3xl">
      <DialogHeader>
        <DialogTitle>Unsaved product preview</DialogTitle>
        <DialogDescription>Review this listing before saving it.</DialogDescription>
      </DialogHeader>
      {product && <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <div className="aspect-square overflow-hidden rounded-2xl bg-muted">
            {product.images[0] ? <img className="size-full object-contain" src={product.images[0]} alt={product.name} /> : <div className="grid size-full place-items-center text-sm text-muted-foreground">No image</div>}
          </div>
          {product.images.length > 1 && <div className="grid grid-cols-4 gap-2">{product.images.slice(1).map((image, index) => <img key={index} className="aspect-square rounded-lg object-cover" src={image} alt={product.name + ' photo ' + (index + 2)} />)}</div>}
        </div>
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            <Badge variant={product.is_active ? 'success' : 'warning'}>{product.is_active ? 'Visible' : 'Hidden'}</Badge>
            {product.is_featured && <Badge variant="solid">Featured</Badge>}
          </div>
          <div className="flex flex-wrap gap-1.5">{productCategoryIds(product).map((id) => <Badge key={id} className="max-w-full whitespace-normal">{categories.find((c) => c.id === id)?.name ?? id}</Badge>)}</div>
          <h2 className="text-2xl font-bold break-words">{product.name}</h2>
          <CatalogueBadges product={product} />
          <p className="text-xl font-bold text-primary">{productPriceLabel(product, currency)}</p>
          {product.raid && <div className="rounded-xl border p-3 text-sm">
            <p>{raidQuantityLabel(product.raid)} - {RAID_TYPE_LABELS[product.raid.type]}</p>
            <p>{product.raid.boss || 'Any boss'}</p>
            {(product.raid.starts_on || product.raid.ends_on) && <p>{product.raid.starts_on || 'Open'} to {product.raid.ends_on || 'Open'} (UTC)</p>}
          </div>}
          {product.description && <p className="whitespace-pre-line break-words text-sm text-muted-foreground">{product.description}</p>}
          {product.inquiry_message && <div className="rounded-xl border p-3 text-sm"><p className="font-semibold">Inquiry message</p><p className="whitespace-pre-line break-words">{product.inquiry_message}</p></div>}
        </div>
      </div>}
    </DialogContent>
  </Dialog>
}
