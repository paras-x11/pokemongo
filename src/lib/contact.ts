import { productPriceLabel } from './format.ts'
import { raidQuantityLabel, RAID_TYPE_LABELS } from './raid.ts'
import type { ContactLink, ContactPlatform, Product, SiteSettings } from './types.ts'

export interface PlatformInfo {
  name: string
  /** Hint shown under the value input in the admin form. */
  hint: string
  placeholder: string
  defaultLabel: string
  /** Whether the link can carry the product message automatically. */
  prefillsMessage: boolean
  /** A public profile people visit or follow. */
  profile?: boolean
  /** Tailwind classes for the brand-coloured button. */
  buttonClass: string
}

export const PLATFORM_INFO: Record<ContactPlatform, PlatformInfo> = {
  instagram: {
    name: 'Instagram',
    hint: 'Your Instagram username, without @',
    placeholder: 'your.username',
    defaultLabel: 'Message on Instagram',
    prefillsMessage: false,
    buttonClass:
      'bg-linear-to-r from-[#f58529] via-[#dd2a7b] to-[#8134af] text-white hover:brightness-110',
  },
  whatsapp: {
    name: 'WhatsApp',
    hint: 'Phone number with country code, digits only (e.g. 919876543210)',
    placeholder: '919876543210',
    defaultLabel: 'Chat on WhatsApp',
    prefillsMessage: true,
    buttonClass: 'bg-[#25d366] text-white hover:brightness-105',
  },
  telegram: {
    name: 'Telegram',
    hint: 'Your Telegram username, without @',
    placeholder: 'yourusername',
    defaultLabel: 'Message on Telegram',
    prefillsMessage: false,
    buttonClass: 'bg-[#229ed9] text-white hover:brightness-110',
  },
  x: {
    name: 'X (Twitter)',
    hint: 'Your X username, without @',
    placeholder: 'yourusername',
    defaultLabel: 'Message on X',
    prefillsMessage: false,
    buttonClass: 'bg-black text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200',
  },
  facebook: {
    name: 'Facebook Messenger',
    hint: 'Your Facebook page username (from facebook.com/<username>)',
    placeholder: 'yourusername',
    defaultLabel: 'Message on Messenger',
    prefillsMessage: false,
    buttonClass: 'bg-[#0866ff] text-white hover:brightness-110',
  },
  snapchat: {
    name: 'Snapchat',
    hint: 'Your Snapchat username (the part after snapchat.com/add/)',
    placeholder: 'yourusername',
    defaultLabel: 'Add us on Snapchat',
    profile: true,
    prefillsMessage: false,
    buttonClass: 'bg-[#fffc00] text-black hover:brightness-95',
  },
  tiktok: {
    name: 'TikTok',
    hint: 'Your TikTok username, without @',
    placeholder: 'yourusername',
    defaultLabel: 'Follow on TikTok',
    profile: true,
    prefillsMessage: false,
    buttonClass: 'bg-black text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200',
  },
  threads: {
    name: 'Threads',
    hint: 'Your Threads username, without @ (same as Instagram)',
    placeholder: 'your.username',
    defaultLabel: 'Message on Threads',
    prefillsMessage: false,
    buttonClass: 'bg-black text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200',
  },
  youtube: {
    name: 'YouTube',
    hint: 'Your YouTube handle or full channel link',
    placeholder: 'yourchannel',
    defaultLabel: 'Visit YouTube channel',
    profile: true,
    prefillsMessage: false,
    buttonClass: 'bg-[#ff0000] text-white hover:brightness-110',
  },
  linkedin: {
    name: 'LinkedIn',
    hint: 'The last part of your profile address: linkedin.com/in/<this part>',
    placeholder: 'your-name-123456',
    defaultLabel: 'Connect on LinkedIn',
    profile: true,
    prefillsMessage: false,
    buttonClass: 'bg-[#0a66c2] text-white hover:brightness-110',
  },
  email: {
    name: 'Email',
    hint: 'Email address',
    placeholder: 'hello@example.com',
    defaultLabel: 'Send an email',
    prefillsMessage: true,
    buttonClass: 'bg-slate-700 text-white hover:bg-slate-600',
  },
  phone: {
    name: 'Phone call',
    hint: 'Phone number with country code (e.g. +91 98765 43210)',
    placeholder: '+919876543210',
    defaultLabel: 'Call us',
    prefillsMessage: false,
    buttonClass: 'bg-emerald-700 text-white hover:bg-emerald-600',
  },
  custom: {
    name: 'Custom link',
    hint: 'Full link starting with https://',
    placeholder: 'https://example.com/contact',
    defaultLabel: 'Contact us',
    prefillsMessage: false,
    buttonClass: 'bg-primary text-primary-foreground hover:bg-primary/90',
  },
}

const USERNAME_RULES: Partial<Record<ContactPlatform, { re: RegExp; message: string }>> = {
  instagram: {
    re: /^[A-Za-z0-9._]{1,30}$/,
    message: 'Instagram usernames use letters, numbers, dots and underscores (max 30).',
  },
  x: {
    re: /^[A-Za-z0-9_]{1,15}$/,
    message: 'X usernames use letters, numbers and underscores (max 15).',
  },
  telegram: {
    re: /^[A-Za-z0-9_]{5,32}$/,
    message: 'Telegram usernames use letters, numbers and underscores (5 to 32).',
  },
  facebook: {
    re: /^[A-Za-z0-9.]{3,50}$/,
    message: 'Facebook usernames use letters, numbers and dots.',
  },
  snapchat: {
    re: /^[A-Za-z][A-Za-z0-9._-]{2,14}$/,
    message: 'Snapchat usernames start with a letter and have 3 to 15 letters, numbers, dots, dashes or underscores.',
  },
  tiktok: {
    re: /^[A-Za-z0-9._]{2,24}$/,
    message: 'TikTok usernames use letters, numbers, dots and underscores (2 to 24).',
  },
  threads: {
    re: /^[A-Za-z0-9._]{1,30}$/,
    message: 'Threads usernames use letters, numbers, dots and underscores (max 30).',
  },
  youtube: {
    re: /^[A-Za-z0-9._-]{3,30}$/,
    message: 'YouTube handles use letters, numbers, dots, dashes and underscores (3 to 30).',
  },
  linkedin: {
    re: /^[A-Za-z0-9%-]{3,100}$/,
    message: 'Use only the last part of your LinkedIn profile address (letters, numbers and dashes).',
  },
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const YOUTUBE_PROFILE = /^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/(@[A-Za-z0-9._-]{3,30}|(?:channel|c|user)\/[A-Za-z0-9._-]{1,100})(?=\/|[?#]|$)/i
const YOUTUBE_CHANNEL = /^https:\/\/www\.youtube\.com\/(?:channel|c|user)\/[A-Za-z0-9._-]{1,100}$/i

/** Clean up what the admin typed: strip "@", spaces, and profile URL prefixes. */
export function normalizeContactValue(platform: ContactPlatform, raw: string): string {
  let v = raw.trim()
  switch (platform) {
    case 'youtube': {
      const profile = YOUTUBE_PROFILE.exec(v)?.[1]
      if (profile && !profile.startsWith('@')) return `https://www.youtube.com/${profile}`
      return (profile ?? v).replace(/^@+/, '')
    }
    case 'instagram':
    case 'x':
    case 'telegram':
    case 'facebook':
    case 'snapchat':
    case 'tiktok':
    case 'threads':
    case 'linkedin': {
      // Accept a pasted profile URL like https://instagram.com/name/
      v = v.replace(
        /^(https?:\/\/)?(www\.|m\.)?(instagram\.com|ig\.me\/m|x\.com|twitter\.com|t\.me|facebook\.com|m\.me|snapchat\.com\/add|tiktok\.com|threads\.(?:net|com)|linkedin\.com\/in)\//i,
        '',
      )
      v = v.replace(/[/?#].*$/, '')
      return v.replace(/^@+/, '')
    }
    case 'whatsapp':
      return v.replace(/[^\d]/g, '')
    case 'phone': {
      const plus = v.startsWith('+') ? '+' : ''
      return plus + v.replace(/[^\d]/g, '')
    }
    case 'email':
      return v.toLowerCase()
    case 'custom':
      return v
  }
}

/** Returns an error message, or null when the (normalized) value is valid. */
export function validateContactValue(platform: ContactPlatform, value: string): string | null {
  if (!value) return 'Enter a value.'
  if (platform === 'youtube' && YOUTUBE_CHANNEL.test(value)) return null
  const rule = USERNAME_RULES[platform]
  if (rule) return rule.re.test(value) ? null : rule.message
  switch (platform) {
    case 'whatsapp':
      return /^\d{8,15}$/.test(value) ? null : 'Enter 8 to 15 digits, including the country code.'
    case 'phone':
      return /^\+?\d{6,15}$/.test(value) ? null : 'Enter a valid phone number with country code.'
    case 'email':
      return EMAIL_RE.test(value) ? null : 'Enter a valid email address.'
    case 'custom':
      return isSafeHttpsUrl(value) ? null : 'Enter a full link starting with https://'
    default:
      return null
  }
}

function isSafeHttpsUrl(value: string): boolean {
  try {
    const u = new URL(value)
    return u.protocol === 'https:'
  } catch {
    return false
  }
}

/**
 * Build the link a visitor opens for a contact option.
 * Returns null when the stored value is unusable (so the button is hidden).
 */
export function buildContactUrl(
  link: Pick<ContactLink, 'platform' | 'value'>,
  message = '',
): string | null {
  const value = normalizeContactValue(link.platform, link.value)
  if (validateContactValue(link.platform, value) !== null) return null
  const enc = encodeURIComponent

  switch (link.platform) {
    case 'instagram':
      return `https://ig.me/m/${enc(value)}`
    case 'whatsapp':
      return message ? `https://wa.me/${value}?text=${enc(message)}` : `https://wa.me/${value}`
    case 'telegram':
      return `https://t.me/${enc(value)}`
    case 'x':
      return `https://x.com/${enc(value)}`
    case 'facebook':
      return `https://m.me/${enc(value)}`
    case 'snapchat':
      return `https://www.snapchat.com/add/${enc(value)}`
    case 'tiktok':
      return `https://www.tiktok.com/@${enc(value)}`
    case 'threads':
      return `https://www.threads.com/@${enc(value)}`
    case 'youtube':
      return YOUTUBE_CHANNEL.test(value) ? value : `https://www.youtube.com/@${enc(value)}`
    case 'linkedin':
      return `https://www.linkedin.com/in/${enc(value)}`
    case 'email': {
      if (!message) return `mailto:${value}`
      const subject = message.split('\n')[0].slice(0, 120)
      return `mailto:${value}?subject=${enc(subject)}&body=${enc(message)}`
    }
    case 'phone':
      return `tel:${value}`
    case 'custom':
      return value
  }
}

/** The text visitors send (or copy and paste) when asking about a product. */
export function buildProductMessage(
  product: Pick<Product, 'name' | 'price_type' | 'price' | 'raid' | 'inquiry_message'>,
  settings: Pick<SiteSettings, 'currency_code'> | null | undefined,
  url: string,
): string {
  const isStatic = product.price_type === 'static' && product.price !== null
  const price = isStatic
    ? productPriceLabel(product, settings?.currency_code ?? 'INR')
    : 'price on request'
  const lines = [`Hi! I'm interested in "${product.name}" (${price}).`]
  if (product.raid) lines.push(raidQuantityLabel(product.raid) + ' - ' + RAID_TYPE_LABELS[product.raid.type] + (product.raid.boss ? ' - ' + product.raid.boss : ''))
  if (product.inquiry_message?.trim()) lines.push(product.inquiry_message.trim())
  if (url) lines.push(url)
  return lines.join('\n')
}

/** Active links, primary first, then by sort order. */
export function orderContactLinks<T extends Pick<ContactLink, 'is_active' | 'is_primary' | 'sort_order'>>(
  links: T[],
): T[] {
  return links
    .filter((l) => l.is_active)
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)
}
