import { useState, type ChangeEvent } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ImageUpload } from '@/components/ImageUpload'
import { imageUploadsBusy, useImageUploadsBusy } from '@/lib/image-upload-jobs'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Spinner } from '@/components/ui/misc'
import { SwitchField } from '@/components/ui/switch'
import { slugify } from '@/lib/slug'
import type { Category, CategoryInput } from '@/lib/types'
import { categoryFormSchema, type CategoryFormValues } from '@/lib/validation'

export function categoryToForm(c?: Category | null): CategoryFormValues {
  return {
    name: c?.name ?? '',
    slug: c?.slug ?? '',
    description: c?.description ?? '',
    image_url: c?.image_url ?? null,
    sort_order: String(c?.sort_order ?? 0),
    is_active: c?.is_active ?? true,
  }
}

export function formToCategoryInput(v: CategoryFormValues): CategoryInput {
  return {
    name: v.name.trim(),
    slug: v.slug.trim(),
    description: v.description.trim(),
    image_url: v.image_url,
    sort_order: Number(v.sort_order),
    is_active: v.is_active,
  }
}

export function CategoryForm({
  initial,
  onSubmit,
  onCancel,
  onImageChange,
  submitting,
}: {
  initial?: Category | null
  onSubmit: (input: CategoryInput) => void | Promise<void>
  onCancel: () => void
  /** Lets the parent track uploaded images (to clean up on cancel). */
  onImageChange?: (url: string | null) => void
  submitting?: boolean
}) {
  const [slugTouched, setSlugTouched] = useState(Boolean(initial))
  const preparingPhotos = useImageUploadsBusy()
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: categoryToForm(initial),
  })

  const nameField = register('name', {
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      if (!slugTouched) setValue('slug', slugify(e.target.value), { shouldValidate: false })
    },
  })

  return (
    <form onSubmit={handleSubmit((v) => { if (!imageUploadsBusy()) return onSubmit(formToCategoryInput(v)) })} className="space-y-4" noValidate>
      <Field label="Name" htmlFor="cat-name" error={errors.name?.message}>
        <Input id="cat-name" {...nameField} aria-invalid={!!errors.name} autoFocus />
      </Field>
      <Field
        label="URL slug"
        htmlFor="cat-slug"
        error={errors.slug?.message}
        hint="Used in the link, e.g. /c/home-decor. Filled in from the name."
      >
        <Input
          id="cat-slug"
          {...register('slug', { onChange: () => setSlugTouched(true) })}
          aria-invalid={!!errors.slug}
        />
      </Field>
      <Field label="Description" htmlFor="cat-desc" error={errors.description?.message}>
        <Textarea id="cat-desc" rows={3} {...register('description')} />
      </Field>
      <Field label="Image" htmlFor="cat-image">
        <Controller
          control={control}
          name="image_url"
          render={({ field }) => (
            <ImageUpload
              id="cat-image"
              value={field.value}
              onChange={(url) => {
                field.onChange(url)
                onImageChange?.(url)
              }}
            />
          )}
        />
      </Field>
      <Field
        label="Sort order"
        htmlFor="cat-sort"
        error={errors.sort_order?.message}
        hint="Lower numbers appear first."
      >
        <Input id="cat-sort" inputMode="numeric" className="max-w-32" {...register('sort_order')} />
      </Field>
      <Controller
        control={control}
        name="is_active"
        render={({ field }) => (
          <SwitchField
            id="cat-active"
            label="Visible on the site"
            description="Hidden categories (and their products) are not shown to visitors."
            checked={field.value}
            onCheckedChange={field.onChange}
          />
        )}
      />
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting || preparingPhotos}>
          {(submitting || preparingPhotos) && <Spinner className="size-4" />} {preparingPhotos ? 'Preparing photo...' : 'Save category'}
        </Button>
      </div>
    </form>
  )
}
