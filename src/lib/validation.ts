import { z } from 'zod'
import { CONTACT_PLATFORMS, PAYMENT_KINDS, RAID_TYPES, RAID_AVAILABILITY, PRODUCT_AVAILABILITY } from './types'
import { validateRaid } from './raid'
import { validateProductBadges } from './catalogue'
import { SLUG_PATTERN } from './slug'
import { normalizeContactValue, validateContactValue } from './contact'
import { paymentLink } from './payments'

const slugField = z
  .string()
  .trim()
  .min(1, 'Enter a URL slug.')
  .max(80, 'Keep the slug under 80 characters.')
  .regex(SLUG_PATTERN, 'Use lowercase letters, numbers and dashes only.')

const sortOrderField = z
  .string()
  .trim()
  .regex(/^-?\d{1,6}$/, 'Enter a whole number.')

// ---------------------------------------------------------------- category form

export const categoryFormSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(80, 'Keep the name under 80 characters.'),
  slug: slugField,
  description: z.string().trim().max(500, 'Keep the description under 500 characters.'),
  image_url: z.string().nullable(),
  sort_order: sortOrderField,
  is_active: z.boolean(),
})

export type CategoryFormValues = z.infer<typeof categoryFormSchema>

// ---------------------------------------------------------------- product form

const raidFormSchema = z.object({
  boss: z.string().trim().max(120),
  type: z.enum(RAID_TYPES),
  quantity: z.string().trim(),
  availability: z.enum(RAID_AVAILABILITY),
  starts_on: z.string(),
  ends_on: z.string(),
})

function toRaidInput(raid: z.infer<typeof raidFormSchema>) {
  return { ...raid, quantity: raid.quantity ? Number(raid.quantity) : null, starts_on: raid.starts_on || null, ends_on: raid.ends_on || null }
}

export const productFormSchema = z
  .object({
    category_id: z.string().min(1, 'Choose a category.'),
    additional_category_ids: z.array(z.string().min(1)).optional(),
    raid: raidFormSchema.nullable().optional(),
    availability: z.enum(PRODUCT_AVAILABILITY).optional(),
    badges: z.string().optional(),
    is_new: z.boolean().optional(),
    inquiry_message: z.string().trim().max(500).optional(),
    name: z.string().trim().min(1, 'Enter a name.').max(120, 'Keep the name under 120 characters.'),
    slug: slugField,
    description: z.string().trim().max(5000, 'Keep the description under 5000 characters.'),
    images: z.array(z.string()).max(10, 'Up to 10 images per product.'),
    price_type: z.enum(['static', 'inquiry']),
    price: z.string().trim(),
    is_active: z.boolean(),
    is_featured: z.boolean(),
    sort_order: sortOrderField,
  })
  .superRefine((v, ctx) => {
    const badgeProblem = validateProductBadges(parseBadges(v.badges))
    if (badgeProblem) ctx.addIssue({ code: 'custom', path: ['badges'], message: badgeProblem })
    if (v.raid) {
      const problem = validateRaid(toRaidInput(v.raid))
      if (problem) {
        const field = problem.includes('start date') && !problem.startsWith('The end') ? 'starts_on' : problem.includes('end date') ? 'ends_on' : 'quantity'
        ctx.addIssue({ code: 'custom', path: ['raid', field], message: problem })
      }
    }
    if (v.price_type !== 'static') return
    const n = Number(v.price)
    if (v.price === '' || !Number.isFinite(n) || n <= 0) {
      ctx.addIssue({ code: 'custom', path: ['price'], message: 'Enter a price above 0.' })
    } else if (!/^\d{1,8}(\.\d{1,2})?$/.test(v.price)) {
      ctx.addIssue({ code: 'custom', path: ['price'], message: 'Use up to 2 decimal places.' })
    }
  })

export type ProductFormValues = z.infer<typeof productFormSchema>

export function parseBadges(value = ''): string[] {
  return value.split('\n').map((badge) => badge.trim()).filter(Boolean)
}

/** Convert validated form values into the database shape. Inquiry products never store a price. */
export function toProductInput(v: ProductFormValues) {
  return {
    category_id: v.category_id,
    raid: v.raid ? toRaidInput(v.raid) : null,
    availability: v.raid ? 'available' as const : v.availability ?? 'available' as const,
    badges: parseBadges(v.badges),
    is_new: v.is_new ?? false,
    inquiry_message: v.inquiry_message ?? '',
    additional_category_ids: [...new Set(v.additional_category_ids ?? [])].filter((id) => id !== v.category_id),
    name: v.name.trim(),
    slug: v.slug.trim(),
    description: v.description.trim(),
    images: v.images,
    price_type: v.price_type,
    price: v.price_type === 'static' ? Number(v.price) : null,
    is_active: v.is_active,
    is_featured: v.is_featured,
    sort_order: Number(v.sort_order),
  }
}

// ---------------------------------------------------------------- contact link form

export const contactFormSchema = z
  .object({
    platform: z.enum(CONTACT_PLATFORMS),
    label: z.string().trim().min(1, 'Enter a button label.').max(60, 'Keep the label under 60 characters.'),
    value: z.string(),
    sort_order: sortOrderField,
    is_active: z.boolean(),
    is_primary: z.boolean(),
  })
  .superRefine((v, ctx) => {
    const err = validateContactValue(v.platform, normalizeContactValue(v.platform, v.value))
    if (err) ctx.addIssue({ code: 'custom', path: ['value'], message: err })
  })

export type ContactFormValues = z.infer<typeof contactFormSchema>

export function toContactInput(v: ContactFormValues) {
  return {
    platform: v.platform,
    label: v.label.trim(),
    value: normalizeContactValue(v.platform, v.value),
    sort_order: Number(v.sort_order),
    is_active: v.is_active,
    is_primary: v.is_primary,
  }
}

// ---------------------------------------------------------------- settings form

export const settingsFormSchema = z.object({
  site_name: z.string().trim().min(1, 'Enter the site name.').max(80),
  tagline: z.string().trim().max(160, 'Keep the tagline under 160 characters.'),
  logo_url: z.string().nullable(),
  banner_url: z.string().nullable(),
  banner_title: z.string().trim().max(120, 'Keep the title under 120 characters.'),
  banner_subtitle: z.string().trim().max(300, 'Keep the subtitle under 300 characters.'),
  currency_code: z.string().regex(/^[A-Z]{3}$/, 'Choose a currency.'),
  footer_text: z.string().trim().max(300, 'Keep the footer text under 300 characters.'),
})

export type SettingsFormValues = z.infer<typeof settingsFormSchema>

// ---------------------------------------------------------------- payment method form

export const paymentFormSchema = z.object({
  kind: z.enum(PAYMENT_KINDS),
  label: z.string().trim().min(1, 'Enter a name.').max(40, 'Keep the name under 40 characters.'),
  note: z.string().trim().max(120, 'Keep the note under 120 characters.'),
  url: z.string().trim().refine((value) => !value || paymentLink(value) !== null, 'Enter a valid HTTPS link.').optional(),
  sort_order: sortOrderField,
  is_active: z.boolean(),
})

export type PaymentFormValues = z.infer<typeof paymentFormSchema>

export function toPaymentInput(v: PaymentFormValues) {
  return {
    kind: v.kind,
    label: v.label.trim(),
    note: v.note.trim(),
    url: paymentLink(v.url) ?? undefined,
    sort_order: Number(v.sort_order),
    is_active: v.is_active,
  }
}
