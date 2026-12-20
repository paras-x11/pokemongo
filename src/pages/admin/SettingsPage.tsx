import { useEffect, useMemo, useRef, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { ImageUpload } from '@/components/ImageUpload'
import { imageUploadsBusy, useImageUploadsBusy } from '@/lib/image-upload-jobs'
import { Button } from '@/components/ui/button'
import { Input, NativeSelect, Textarea } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Card, ErrorState, Skeleton, Spinner } from '@/components/ui/misc'
import { useAdminSettings, useInvalidate } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { updateSiteSettings } from '@/lib/api'
import { friendlyError } from '@/lib/errors'
import { formatPrice } from '@/lib/format'
import { savedToast } from '@/lib/notify'
import { discardPending } from '@/lib/pending-images'
import type { SiteSettings, SiteSettingsInput } from '@/lib/types'
import { settingsFormSchema, type SettingsFormValues } from '@/lib/validation'
import { AdminPageHeader } from './AdminLayout'

const COMMON_CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'AUD', 'CAD', 'SGD', 'BDT', 'NPR', 'LKR', 'PKR']

export function currencyOptions(): { code: string; label: string }[] {
  let all: string[] = []
  try {
    all = Intl.supportedValuesOf('currency')
  } catch {
    all = []
  }
  let names: Intl.DisplayNames | null = null
  try {
    names = new Intl.DisplayNames(undefined, { type: 'currency' })
  } catch {
    names = null
  }
  const codes = [...COMMON_CURRENCIES, ...all.filter((c) => !COMMON_CURRENCIES.includes(c))]
  return codes.map((code) => ({ code, label: `${code} · ${names?.of(code) ?? code}` }))
}

export function settingsToForm(s: SiteSettings): SettingsFormValues {
  return {
    site_name: s.site_name,
    tagline: s.tagline,
    logo_url: s.logo_url,
    banner_url: s.banner_url,
    banner_title: s.banner_title,
    banner_subtitle: s.banner_subtitle,
    currency_code: s.currency_code,
    footer_text: s.footer_text,
  }
}

export function SettingsForm({
  initial,
  onSubmit,
  submitting,
  onImageUploaded,
}: {
  initial: SiteSettings
  onSubmit: (input: SiteSettingsInput) => void | Promise<void>
  submitting?: boolean
  onImageUploaded?: (url: string) => void
}) {
  const currencies = useMemo(currencyOptions, [])
  const preparingPhotos = useImageUploadsBusy()
  const {
    register,
    handleSubmit,
    control,
    reset,
    watch,
    formState: { errors, isDirty },
  } = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsFormSchema),
    defaultValues: settingsToForm(initial),
  })

  useEffect(() => reset(settingsToForm(initial)), [initial, reset])
  const currency = watch('currency_code')

  return (
    <form
      onSubmit={handleSubmit((v) =>
        imageUploadsBusy() ? undefined : onSubmit({
          ...v,
          site_name: v.site_name.trim(),
          tagline: v.tagline.trim(),
          banner_title: v.banner_title.trim(),
          banner_subtitle: v.banner_subtitle.trim(),
          footer_text: v.footer_text.trim(),
        }),
      )}
      className="space-y-6"
      noValidate
    >
      <Card className="space-y-4 p-5">
        <h2 className="font-bold">Brand</h2>
        <Field
          label="Site name"
          htmlFor="s-name"
          error={errors.site_name?.message}
          hint="Shown in the header, footer, browser tab and admin panel. Share-link previews update on the next deploy."
        >
          <Input id="s-name" {...register('site_name')} aria-invalid={!!errors.site_name} />
        </Field>
        <Field label="Tagline" htmlFor="s-tagline" error={errors.tagline?.message} hint="Used for search engines and the footer.">
          <Input id="s-tagline" {...register('tagline')} />
        </Field>
        <Field label="Logo" htmlFor="s-logo" hint="Square image works best.">
          <Controller
            control={control}
            name="logo_url"
            render={({ field }) => (
              <ImageUpload
                id="s-logo"
                aspect="aspect-square max-w-32"
                value={field.value}
                onChange={(url) => {
                  field.onChange(url)
                  if (url) onImageUploaded?.(url)
                }}
                label="Choose logo"
              />
            )}
          />
        </Field>
      </Card>

      <Card className="space-y-4 p-5">
        <h2 className="font-bold">Banner fallback and link previews</h2>
        <Field label="Banner image" htmlFor="s-banner" hint="Wide image, e.g. 1600 x 900. Edit the current homepage banner in Pages > Home.">
          <Controller
            control={control}
            name="banner_url"
            render={({ field }) => (
              <ImageUpload
                id="s-banner"
                aspect="aspect-16/7"
                value={field.value}
                onChange={(url) => {
                  field.onChange(url)
                  if (url) onImageUploaded?.(url)
                }}
                label="Choose banner"
              />
            )}
          />
        </Field>
        <Field label="Banner title" htmlFor="s-btitle" hint="Fallback for a catalogue without a configured home page." error={errors.banner_title?.message}>
          <Input id="s-btitle" {...register('banner_title')} />
        </Field>
        <Field label="Banner subtitle" htmlFor="s-bsub" error={errors.banner_subtitle?.message}>
          <Textarea id="s-bsub" rows={2} {...register('banner_subtitle')} />
        </Field>
      </Card>

      <Card className="space-y-4 p-5">
        <h2 className="font-bold">Store</h2>
        <Field
          label="Currency"
          htmlFor="s-currency"
          error={errors.currency_code?.message}
          hint={`Example: ${formatPrice(1499, currency || 'INR')}`}
        >
          <NativeSelect id="s-currency" className="max-w-sm" {...register('currency_code')}>
            {currencies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Footer text" htmlFor="s-footer" error={errors.footer_text?.message}>
          <Textarea id="s-footer" rows={2} {...register('footer_text')} />
        </Field>
      </Card>

      <div className="sticky bottom-4 flex justify-end">
        <Button type="submit" size="lg" disabled={submitting || preparingPhotos || !isDirty} className="shadow-xl">
          {(submitting || preparingPhotos) && <Spinner className="size-4" />} {preparingPhotos ? 'Preparing photos...' : 'Save settings'}
        </Button>
      </div>
    </form>
  )
}

export function SettingsPage() {
  useDocumentTitle('Site settings')
  // The owner edits what is in the GitHub repository right now, not the (possibly older) deployed copy.
  const settings = useAdminSettings()
  const invalidate = useInvalidate()
  const [saving, setSaving] = useState(false)
  const uploaded = useRef<string[]>([])

  // Photos that were picked but not saved are thrown away when leaving the page.
  useEffect(() => () => discardPending(uploaded.current), [])

  async function onSubmit(input: SiteSettingsInput) {
    setSaving(true)
    try {
      await updateSiteSettings(input)
      uploaded.current = []
      await invalidate.settings()
      savedToast('Settings saved')
    } catch (e) {
      toast.error('Could not save settings', { description: friendlyError(e) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-3xl">
      <AdminPageHeader title="Site settings" description="Name, logo, banner and currency shown across the site." />
      {settings.isError ? (
        <ErrorState message={friendlyError(settings.error)} onRetry={() => settings.refetch()} />
      ) : settings.isLoading ? (
        <Skeleton className="h-96" />
      ) : !settings.data ? (
        <ErrorState message="The settings are missing from public/content/store.json." />
      ) : (
        <SettingsForm
          initial={settings.data}
          submitting={saving}
          onSubmit={onSubmit}
          onImageUploaded={(url) => uploaded.current.push(url)}
        />
      )}
    </div>
  )
}
