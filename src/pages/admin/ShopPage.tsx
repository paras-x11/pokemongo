import { useState } from 'react'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Card, ErrorState, Skeleton } from '@/components/ui/misc'
import { SwitchField } from '@/components/ui/switch'
import { useAdminLayout, useInvalidate } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { updateShop } from '@/lib/api'
import { friendlyError } from '@/lib/errors'
import { savedToast } from '@/lib/notify'
import type { ShopConfig } from '@/lib/types'
import { AdminPageHeader } from './AdminLayout'
import { HelpBox } from './HelpBox'
import { SaveBar } from './SaveBar'
import { useDraft } from './useDraft'

export function ShopPage() {
  useDocumentTitle('Product page')
  const layout = useAdminLayout()
  const invalidate = useInvalidate()
  const { draft, setDraft, dirty, reset } = useDraft<ShopConfig>(layout.data?.shop)
  const [saving, setSaving] = useState(false)

  if (layout.isError) return <ErrorState message={friendlyError(layout.error)} onRetry={() => layout.refetch()} />
  if (layout.isLoading || !draft) return <Skeleton className="h-64" />

  const set = (patch: Partial<ShopConfig>) => setDraft({ ...draft, ...patch })

  async function save() {
    if (!draft) return
    if (!Number.isInteger(draft.page_size) || draft.page_size < 6 || draft.page_size > 48) return toast.error('Choose a number from 6 to 48.')
    setSaving(true)
    try {
      await updateShop(draft)
      await invalidate.layout()
      savedToast('Product page settings saved')
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="pb-24">
      <AdminPageHeader title="Product page" description="What a product page shows, and how long product lists are." />

      <HelpBox title="How this works">
        <p>These settings apply to every product. The words on the page ("Details", "You may also like", "Buy now"...) are changed in Texts.</p>
      </HelpBox>

      <div className="space-y-6">
        <Card className="space-y-4 p-4 sm:p-5">
          <h2 className="text-lg font-bold">On a product page</h2>
          <SwitchField id="s-cat" label="Show the category name" description="A small tag above the product name that leads to the category." checked={draft.show_category} onCheckedChange={(c) => set({ show_category: c })} />
          <SwitchField id="s-related" label='Show "You may also like"' description="Up to 4 other products from the same category." checked={draft.show_related} onCheckedChange={(c) => set({ show_related: c })} />
          <SwitchField id="s-share" label="Show the Share button" description="On a phone it opens the share sheet. Otherwise it copies the link." checked={draft.show_share} onCheckedChange={(c) => set({ show_share: c })} />
          <SwitchField id="s-pay" label='Show "We accept" payment methods' description="Only for products with a price. The list is in Payment methods." checked={draft.show_payments} onCheckedChange={(c) => set({ show_payments: c })} />
          <SwitchField
            id="s-sticky"
            label="Keep the Buy / Inquire button at the bottom of a phone screen"
            description="It stays in view while the visitor scrolls. Only on phones."
            checked={draft.sticky_bar}
            onCheckedChange={(c) => set({ sticky_bar: c })}
          />
        </Card>

        <Card className="space-y-4 p-4 sm:p-5">
          <h2 className="text-lg font-bold">Product lists</h2>
          <Field
            label="Products shown first"
            htmlFor="s-size"
            hint="In All products, in a category and in product lists on pages. The visitor presses Load more for the next ones. 6 to 48."
          >
            <Input
              id="s-size"
              type="number"
              inputMode="numeric"
              min={6}
              max={48}
              className="max-w-32"
              value={draft.page_size}
              onChange={(e) => set({ page_size: Math.round(Number(e.target.value)) })}
            />
          </Field>
        </Card>
      </div>

      <SaveBar dirty={dirty} saving={saving} onSave={() => void save()} onUndo={reset} saveLabel="Save product page settings" />
    </div>
  )
}
