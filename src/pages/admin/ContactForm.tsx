import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@/components/ui/button'
import { Input, NativeSelect } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Spinner } from '@/components/ui/misc'
import { SwitchField } from '@/components/ui/switch'
import { PLATFORM_INFO, buildContactUrl, normalizeContactValue } from '@/lib/contact'
import { CONTACT_PLATFORMS, type ContactLink, type ContactLinkInput, type ContactPlatform } from '@/lib/types'
import { contactFormSchema, toContactInput, type ContactFormValues } from '@/lib/validation'

export function contactToForm(l?: ContactLink | null, nextSort = 1): ContactFormValues {
  return {
    platform: l?.platform ?? 'instagram',
    label: l?.label ?? PLATFORM_INFO.instagram.defaultLabel,
    value: l?.value ?? '',
    sort_order: String(l?.sort_order ?? nextSort),
    is_active: l?.is_active ?? true,
    is_primary: l?.is_primary ?? false,
  }
}

export function ContactForm({
  initial,
  nextSort,
  onSubmit,
  onCancel,
  submitting,
}: {
  initial?: ContactLink | null
  nextSort?: number
  onSubmit: (input: ContactLinkInput) => void | Promise<void>
  onCancel: () => void
  submitting?: boolean
}) {
  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    watch,
    formState: { errors },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactFormSchema),
    defaultValues: contactToForm(initial, nextSort),
  })

  const platform = watch('platform')
  const value = watch('value')
  const info = PLATFORM_INFO[platform]
  const previewUrl = value ? buildContactUrl({ platform, value }) : null

  const platformField = register('platform', {
    onChange: (e) => {
      const next = e.target.value as ContactPlatform
      const currentLabel = getValues('label')
      // Update the label if it's still a default one.
      const isDefault = Object.values(PLATFORM_INFO).some((p) => p.defaultLabel === currentLabel)
      if (!currentLabel || isDefault) setValue('label', PLATFORM_INFO[next].defaultLabel)
    },
  })

  return (
    <form onSubmit={handleSubmit((v) => onSubmit(toContactInput(v)))} className="space-y-4" noValidate>
      <Field label="Platform" htmlFor="c-platform">
        <NativeSelect id="c-platform" {...platformField}>
          {CONTACT_PLATFORMS.map((p) => (
            <option key={p} value={p}>
              {PLATFORM_INFO[p].name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field
        label={info.name === 'Custom link' ? 'Link' : 'Username / number'}
        htmlFor="c-value"
        error={errors.value?.message}
        hint={
          <>
            {info.hint}
            {previewUrl && (
              <>
                <br />
                Opens: <span className="break-all font-mono">{previewUrl}</span>{' '}
                <a href={previewUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline-offset-2 hover:underline">
                  Test the link
                </a>
              </>
            )}
          </>
        }
      >
        <Input
          id="c-value"
          placeholder={info.placeholder}
          {...register('value', {
            onBlur: (e) => setValue('value', normalizeContactValue(platform, e.target.value)),
          })}
          aria-invalid={!!errors.value}
        />
      </Field>
      <Field label="Button label" htmlFor="c-label" error={errors.label?.message}>
        <Input id="c-label" {...register('label')} aria-invalid={!!errors.label} />
      </Field>
      <Field label="Sort order" htmlFor="c-sort" error={errors.sort_order?.message} hint="Lower numbers appear first.">
        <Input id="c-sort" inputMode="numeric" className="max-w-32" {...register('sort_order')} />
      </Field>
      <Controller
        control={control}
        name="is_primary"
        render={({ field }) => (
          <SwitchField
            id="c-primary"
            label="Primary (big button)"
            description="Only one link can be primary. Turning this on replaces the current one."
            checked={field.value}
            onCheckedChange={field.onChange}
          />
        )}
      />
      <Controller
        control={control}
        name="is_active"
        render={({ field }) => (
          <SwitchField id="c-active" label="Show to visitors" checked={field.value} onCheckedChange={field.onChange} />
        )}
      />
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting && <Spinner className="size-4" />} Save link
        </Button>
      </div>
    </form>
  )
}
