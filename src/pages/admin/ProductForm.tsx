import { useState, type ChangeEvent } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { MessageCircle, Tag } from 'lucide-react'
import { MultiImageUpload } from '@/components/ImageUpload'
import { imageUploadsBusy, useImageUploadsBusy } from '@/lib/image-upload-jobs'
import { Button } from '@/components/ui/button'
import { Input, NativeSelect, Textarea } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Card, Spinner } from '@/components/ui/misc'
import { SwitchField } from '@/components/ui/switch'
import { slugify } from '@/lib/slug'
import { RAID_TYPE_LABELS, RAID_STATUS_LABELS } from '@/lib/raid'
import { RAID_TYPES, RAID_AVAILABILITY, PRODUCT_AVAILABILITY } from '@/lib/types'
import { PRODUCT_BADGE_PRESETS, CATALOGUE_STATUS_LABELS } from '@/lib/catalogue'
import type { Category, PriceType, Product, ProductInput } from '@/lib/types'
import { cn } from '@/lib/utils'
import { productFormSchema, toProductInput, parseBadges, type ProductFormValues } from '@/lib/validation'
import { ProductPreview } from './ProductPreview'

function defaultRaidForm(): NonNullable<ProductFormValues['raid']> {
  return { boss: '', type: 'any', quantity: '5', availability: 'available', starts_on: '', ends_on: '' }
}

export function productToForm(p?: Product | null, defaultCategoryId = '', newRaid = false): ProductFormValues {
  return {
    category_id: p?.category_id ?? defaultCategoryId,
    raid: p?.raid ? { ...p.raid, quantity: p.raid.quantity === null ? '' : String(p.raid.quantity), starts_on: p.raid.starts_on ?? '', ends_on: p.raid.ends_on ?? '' } : newRaid ? defaultRaidForm() : null,
    additional_category_ids: p?.additional_category_ids ?? [],
    availability: p?.availability ?? 'available',
    badges: p?.badges?.join('\n') ?? '',
    is_new: p?.is_new ?? false,
    inquiry_message: p?.inquiry_message ?? '',
    name: p?.name ?? '',
    slug: p?.slug ?? '',
    description: p?.description ?? '',
    images: p?.images ?? [],
    price_type: p?.price_type ?? (newRaid ? 'inquiry' : 'static'),
    price: p?.price != null ? String(p.price) : '',
    is_active: p?.is_active ?? true,
    is_featured: p?.is_featured ?? false,
    sort_order: String(p?.sort_order ?? 0),
  }
}

const PRICE_TYPES: { value: PriceType; label: string; description: string; icon: typeof Tag }[] = [
  { value: 'static', label: 'Fixed price', description: 'Shows the price and a "Buy now" button', icon: Tag },
  {
    value: 'inquiry',
    label: 'Inquiry',
    description: 'Shows "Price on request" and an "Inquire" button',
    icon: MessageCircle,
  },
]

export function ProductForm({
  initial,
  newRaid = false,
  categories,
  currency,
  onSubmit,
  onCancel,
  onImagesChange,
  submitting,
}: {
  initial?: Product | null
  newRaid?: boolean
  categories: Category[]
  currency: string
  onSubmit: (input: ProductInput) => void | Promise<void>
  onCancel: () => void
  onImagesChange?: (urls: string[]) => void
  submitting?: boolean
}) {
  const [slugTouched, setSlugTouched] = useState(Boolean(initial))
  const preparingPhotos = useImageUploadsBusy()
  const [preview, setPreview] = useState<ProductInput | null>(null)
  const {
    register,
    handleSubmit,
    control,
    setValue,
    watch,
    clearErrors,
    formState: { errors },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: productToForm(initial, (newRaid ? categories.find((c) => c.slug === 'raid-invites')?.id : undefined) ?? categories[0]?.id ?? '', newRaid),
  })

  const priceType = watch('price_type')
  const primaryCategory = watch('category_id')
  const raid = watch('raid')
  const badges = watch('badges') ?? ''

  const nameField = register('name', {
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      if (!slugTouched) setValue('slug', slugify(e.target.value))
    },
  })

  function choosePriceType(t: PriceType) {
    setValue('price_type', t)
    if (t === 'inquiry') {
      setValue('price', '')
      clearErrors('price')
    }
  }

  return (
    <form onSubmit={handleSubmit((v) => { if (!imageUploadsBusy()) return onSubmit(toProductInput(v)) })} className="grid gap-6 lg:grid-cols-3" noValidate>
      <div className="space-y-6 lg:col-span-2">
        <Card className="space-y-4 p-5">
          <Field label="Name" htmlFor="p-name" error={errors.name?.message}>
            <Input id="p-name" {...nameField} aria-invalid={!!errors.name} />
          </Field>
          <Field label="URL slug" htmlFor="p-slug" error={errors.slug?.message} hint="Used in the link, e.g. /p/classic-watch.">
            <Input id="p-slug" {...register('slug', { onChange: () => setSlugTouched(true) })} aria-invalid={!!errors.slug} />
          </Field>
          <Field label="Description" htmlFor="p-desc" error={errors.description?.message}>
            <Textarea id="p-desc" rows={6} {...register('description')} />
          </Field>
        </Card>

        <Card className="space-y-4 p-5">
          <h2 className="font-bold">Catalogue details</h2>
          {!raid && <Field label="Availability" htmlFor="p-availability">
            <NativeSelect id="p-availability" {...register('availability')}>
              {PRODUCT_AVAILABILITY.map((status) => <option key={status} value={status}>{CATALOGUE_STATUS_LABELS[status]}</option>)}
            </NativeSelect>
          </Field>}
          <Controller control={control} name="is_new" render={({ field }) => (
            <SwitchField id="p-new" label="New Arrival" checked={field.value ?? false} onCheckedChange={field.onChange} />
          )} />
          <Field label="Product badges" htmlFor="p-badges" hint="One badge per line, up to 8." error={errors.badges?.message}>
            <Textarea id="p-badges" rows={3} {...register('badges')} />
            <div className="flex flex-wrap gap-2">
              {PRODUCT_BADGE_PRESETS.map((badge) => {
                const selected = parseBadges(badges).some((b) => b.toLowerCase() === badge.toLowerCase())
                return <Button key={badge} type="button" variant={selected ? 'default' : 'outline'} size="sm" aria-pressed={selected} onClick={() => {
                  const current = parseBadges(badges)
                  setValue('badges', (selected ? current.filter((b) => b.toLowerCase() !== badge.toLowerCase()) : [...current, badge]).join('\n'), { shouldValidate: true })
                }}>{badge}</Button>
              })}
            </div>
          </Field>
          <Field label="Custom inquiry message" htmlFor="p-inquiry" hint="Optional text added to the ready-made product inquiry." error={errors.inquiry_message?.message}>
            <Textarea id="p-inquiry" rows={3} {...register('inquiry_message')} />
          </Field>
        </Card>
        <Card className="space-y-4 p-5">
          <SwitchField id="p-raid" label="Raid invite listing" checked={Boolean(raid)} onCheckedChange={(enabled) => {
            setValue('raid', enabled ? defaultRaidForm() : null)
            if (enabled) {
              const category = categories.find((c) => c.slug === 'raid-invites')
              if (category) setValue('category_id', category.id)
              if (!initial && !watch('price')) choosePriceType('inquiry')
            }
            clearErrors('raid')
          }} />
          {raid && (
            <>
              <Field label="Raid boss" htmlFor="raid-boss" hint="Leave blank for any boss." error={errors.raid?.boss?.message}>
                <Input id="raid-boss" {...register('raid.boss')} />
              </Field>
              <Field label="Raid type" htmlFor="raid-type">
                <NativeSelect id="raid-type" {...register('raid.type')}>
                  {RAID_TYPES.map((type) => <option key={type} value={type}>{RAID_TYPE_LABELS[type]}</option>)}
                </NativeSelect>
              </Field>
              <Field label="Invite quantity" htmlFor="raid-quantity" hint="Leave blank for a custom bundle." error={errors.raid?.quantity?.message}>
                <Input id="raid-quantity" type="number" min="1" max="999" step="1" {...register('raid.quantity')} />
                <div className="mt-2 flex flex-wrap gap-2">
                  {['1', '5', '10', ''].map((quantity) => (
                    <Button key={quantity} type="button" size="sm" variant="outline" onClick={() => setValue('raid.quantity', quantity, { shouldValidate: true })}>
                      {quantity || 'Custom'}
                    </Button>
                  ))}
                </div>
              </Field>
              <Field label="Raid availability" htmlFor="raid-availability">
                <NativeSelect id="raid-availability" {...register('raid.availability')}>
                  {RAID_AVAILABILITY.map((status) => <option key={status} value={status}>{RAID_STATUS_LABELS[status]}</option>)}
                </NativeSelect>
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Event start date (UTC)" htmlFor="raid-start" error={errors.raid?.starts_on?.message}>
                  <Input id="raid-start" type="date" {...register('raid.starts_on')} />
                </Field>
                <Field label="Event end date (UTC)" htmlFor="raid-end" error={errors.raid?.ends_on?.message}>
                  <Input id="raid-end" type="date" {...register('raid.ends_on')} />
                </Field>
              </div>
            </>
          )}
        </Card>
        <Card className="space-y-3 p-5">
          <h2 className="font-bold">Images</h2>
          <Controller
            control={control}
            name="images"
            render={({ field }) => (
              <MultiImageUpload
                id="p-images"
                value={field.value}
                onChange={(urls) => {
                  field.onChange(urls)
                  onImagesChange?.(urls)
                }}
              />
            )}
          />
          {errors.images?.message && <p className="text-xs font-medium text-destructive">{errors.images.message}</p>}
        </Card>

        <Card className="space-y-4 p-5">
          <h2 className="font-bold">Price</h2>
          <div role="radiogroup" aria-label="Price type" className="grid gap-3 sm:grid-cols-2">
            {PRICE_TYPES.map(({ value, label, description, icon: Icon }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={priceType === value}
                onClick={() => choosePriceType(value)}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 text-left transition-all',
                  priceType === value ? 'border-primary bg-primary/5' : 'hover:border-primary/40',
                )}
              >
                <Icon className={cn('mt-0.5 size-5', priceType === value ? 'text-primary' : 'text-muted-foreground')} />
                <span>
                  <span className="block font-semibold">{label}</span>
                  <span className="block text-xs text-muted-foreground">{description}</span>
                </span>
              </button>
            ))}
          </div>
          {priceType === 'static' && (
            <Field label={`Price (${currency})`} htmlFor="p-price" error={errors.price?.message}>
              <Input
                id="p-price"
                inputMode="decimal"
                placeholder="0.00"
                className="max-w-48"
                {...register('price')}
                aria-invalid={!!errors.price}
              />
            </Field>
          )}
        </Card>
      </div>

      <div className="space-y-6">
        <Card className="space-y-4 p-5">
          <Field label="Primary category" htmlFor="p-category" error={errors.category_id?.message}>
            <NativeSelect id="p-category" {...register('category_id')} aria-invalid={!!errors.category_id}>
              <option value="" disabled>
                Choose a category
              </option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.is_active ? '' : ' (hidden)'}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Controller
            control={control}
            name="additional_category_ids"
            render={({ field }) => (
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Additional categories</legend>
                <p className="text-xs text-muted-foreground">Show the same Pokemon in more collections.</p>
                <div className="max-h-60 space-y-2 overflow-y-auto">
                  {categories.filter((c) => c.id !== primaryCategory).map((c) => (
                    <label key={c.id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={field.value?.includes(c.id) ?? false}
                        onChange={(e) => field.onChange(e.target.checked
                          ? [...(field.value ?? []), c.id]
                          : (field.value ?? []).filter((id) => id !== c.id))}
                      />
                      {c.name}{c.is_active ? '' : ' (hidden)'}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          />
          <Controller
            control={control}
            name="is_active"
            render={({ field }) => (
              <SwitchField
                id="p-active"
                label="Visible on the site"
                checked={field.value}
                onCheckedChange={field.onChange}
              />
            )}
          />
          <Controller
            control={control}
            name="is_featured"
            render={({ field }) => (
              <SwitchField
                id="p-featured"
                label="Featured"
                description="Shown on the home page"
                checked={field.value}
                onCheckedChange={field.onChange}
              />
            )}
          />
          <Field label="Sort order" htmlFor="p-sort" error={errors.sort_order?.message} hint="Lower numbers appear first.">
            <Input id="p-sort" inputMode="numeric" className="max-w-32" {...register('sort_order')} />
          </Field>
        </Card>

        <div className="flex flex-wrap gap-2 lg:sticky lg:top-6">
          <Button type="button" variant="outline" className="w-full" disabled={submitting || preparingPhotos} onClick={handleSubmit((values) => setPreview(toProductInput(values)))}>Preview product</Button>
          <Button variant="outline" className="flex-1" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" className="flex-1" disabled={submitting || preparingPhotos}>
            {(submitting || preparingPhotos) && <Spinner className="size-4" />} {preparingPhotos ? 'Preparing photos...' : 'Save product'}
          </Button>
        </div>
      </div>
      <ProductPreview product={preview} categories={categories} currency={currency} onClose={() => setPreview(null)} />
    </form>
  )
}
