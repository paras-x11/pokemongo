import { useState, type ChangeEvent } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { MessageCircle, Tag } from 'lucide-react'
import { MultiImageUpload } from '@/components/ImageUpload'
import { Button } from '@/components/ui/button'
import { Input, NativeSelect, Textarea } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Card, Spinner } from '@/components/ui/misc'
import { SwitchField } from '@/components/ui/switch'
import { slugify } from '@/lib/slug'
import type { Category, PriceType, Product, ProductInput } from '@/lib/types'
import { cn } from '@/lib/utils'
import { productFormSchema, toProductInput, type ProductFormValues } from '@/lib/validation'

export function productToForm(p?: Product | null, defaultCategoryId = ''): ProductFormValues {
  return {
    category_id: p?.category_id ?? defaultCategoryId,
    name: p?.name ?? '',
    slug: p?.slug ?? '',
    description: p?.description ?? '',
    images: p?.images ?? [],
    price_type: p?.price_type ?? 'static',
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
  categories,
  currency,
  onSubmit,
  onCancel,
  onImagesChange,
  submitting,
}: {
  initial?: Product | null
  categories: Category[]
  currency: string
  onSubmit: (input: ProductInput) => void | Promise<void>
  onCancel: () => void
  onImagesChange?: (urls: string[]) => void
  submitting?: boolean
}) {
  const [slugTouched, setSlugTouched] = useState(Boolean(initial))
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
    defaultValues: productToForm(initial, categories[0]?.id ?? ''),
  })

  const priceType = watch('price_type')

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
    <form onSubmit={handleSubmit((v) => onSubmit(toProductInput(v)))} className="grid gap-6 lg:grid-cols-3" noValidate>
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
          <Field label="Category" htmlFor="p-category" error={errors.category_id?.message}>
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

        <div className="flex gap-2 lg:sticky lg:top-6">
          <Button variant="outline" className="flex-1" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" className="flex-1" disabled={submitting}>
            {submitting && <Spinner className="size-4" />} Save product
          </Button>
        </div>
      </div>
    </form>
  )
}
