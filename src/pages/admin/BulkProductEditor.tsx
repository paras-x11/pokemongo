import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { NativeSelect, Input } from '@/components/ui/input'
import { Card } from '@/components/ui/misc'
import { ConfirmDialog } from '@/components/ui/dialog'
import type { BulkProductChanges } from '@/lib/api'
import type { Category, Product } from '@/lib/types'

const ACTIONS: { label: string; changes: BulkProductChanges }[] = [
  { label: 'Show on site', changes: { is_active: true } },
  { label: 'Hide from site', changes: { is_active: false } },
  { label: 'Mark Featured', changes: { is_featured: true } },
  { label: 'Remove Featured', changes: { is_featured: false } },
  { label: 'Mark New Arrival', changes: { is_new: true } },
  { label: 'Remove New Arrival', changes: { is_new: false } },
  { label: 'Mark Available', changes: { availability: 'available' } },
  { label: 'Mark Reserved', changes: { availability: 'reserved' } },
  { label: 'Mark Unavailable', changes: { availability: 'unavailable' } },
  { label: 'Price on request', changes: { price_type: 'inquiry', price: null } },
]
export function BulkProductEditor({ products, categories, currency, busy, onApply, onClear }: {
  products: Product[]
  categories: Category[]
  currency: string
  busy: boolean
  onApply: (changes: BulkProductChanges) => Promise<boolean>
  onClear: () => void
}) {
  const [action, setAction] = useState('0')
  const [category, setCategory] = useState('')
  const [price, setPrice] = useState('')
  const [confirm, setConfirm] = useState(false)
  const amount = Number(price)
  const validPrice = /^\d{1,8}(\.\d{1,2})?$/.test(price.trim()) && amount > 0
  const preset = ACTIONS[Number(action)]
  const changes: BulkProductChanges | null = action === 'category' ? (category ? { category_id: category } : null)
    : action === 'price' ? (validPrice ? { price_type: 'static', price: amount } : null)
    : preset?.changes ?? null
  const label = action === 'category' ? 'Set primary category to ' + (categories.find((c) => c.id === category)?.name ?? '')
    : action === 'price' ? 'Set fixed price to ' + currency + ' ' + amount : preset?.label
  const reservedRaid = changes?.availability === 'reserved' && products.some((p) => p.raid)
  return <Card className="mb-3 space-y-3 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold">{products.length} selected</h2>
      <Button variant="ghost" size="sm" disabled={busy} onClick={onClear}>Clear selection</Button>
    </div>
    <div className="flex flex-wrap gap-2">
      <NativeSelect aria-label="Bulk action" className="w-auto max-w-full" value={action} disabled={busy} onChange={(e) => setAction(e.target.value)}>
        {ACTIONS.map((item, index) => <option key={item.label} value={index}>{item.label}</option>)}
        <option value="category">Change primary category</option>
        <option value="price">Set fixed price</option>
      </NativeSelect>
      {action === 'category' && <NativeSelect aria-label="Bulk primary category" className="w-auto max-w-full" value={category} disabled={busy} onChange={(e) => setCategory(e.target.value)}>
        <option value="">Choose category</option>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </NativeSelect>}
      {action === 'price' && <Input aria-label="Bulk fixed price" placeholder={currency} inputMode="decimal" className="w-36" value={price} disabled={busy} onChange={(e) => setPrice(e.target.value)} />}
      <Button disabled={busy || !changes || reservedRaid} onClick={() => setConfirm(true)}>Review bulk change</Button>
    </div>
    {reservedRaid && <p className="text-sm text-destructive">Reserved is only available for regular listings. Deselect raid invites first.</p>}
    <ConfirmDialog open={confirm} onOpenChange={(open) => { if (!busy) setConfirm(open) }} title="Apply bulk change?"
      description={label + ' for ' + products.length + ' selected products, including any selected products outside the current filter.'}
      confirmLabel="Apply changes" busy={busy} onConfirm={() => { if (changes) void onApply(changes).then((ok) => { if (ok) setConfirm(false) }) }} />
  </Card>
}
