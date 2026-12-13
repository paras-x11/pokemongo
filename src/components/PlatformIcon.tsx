import type { SVGProps } from 'react'
import { Link2, Mail, Phone, Send } from 'lucide-react'
import type { ContactPlatform } from '@/lib/types'
import { cn } from '@/lib/utils'

type IconProps = SVGProps<SVGSVGElement>

const base = {
  xmlns: 'http://www.w3.org/2000/svg',
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

function InstagramIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
    </svg>
  )
}

function WhatsAppIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3.5 20.5l1.3-4.2A8.5 8.5 0 1 1 8 19.4z" />
      <path d="M9 8.8c0 3.3 2.9 6.2 6.2 6.2l1.1-1.6-2-1-1 .8a4.6 4.6 0 0 1-2.5-2.5l.8-1-1-2z" />
    </svg>
  )
}

function XIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M4 4h4.5L20 20h-4.5z" strokeWidth={1.6} />
      <path d="M20 4l-6.6 7.2M10.6 12.8L4 20" strokeWidth={1.6} />
    </svg>
  )
}

function MessengerIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M12 3C7 3 3 6.7 3 11.4c0 2.6 1.2 4.9 3.2 6.4V21l3-1.7c.9.3 1.8.4 2.8.4 5 0 9-3.7 9-8.3S17 3 12 3z" />
      <path d="M7.5 13.5l3-3.2 2.2 2 3.8-2.6-3 3.3-2.2-2z" />
    </svg>
  )
}

function SnapchatIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M12 3c3 0 5 2.2 5 5v2.2c.4.9 1.6 1.2 2.5 1.4-.3 1-1.3 1.3-2 1.5.5 1.4 1.600 2.100 2.500 2.500-1.400.9-2.700 1-3.700 1.100-.5.700-1.500 1.300-2.800 1.300h-3c-1.300 0-2.300-.6-2.800-1.300-1-.1-2.300-.2-3.700-1.100.9-.4 2-1.100 2.500-2.500-.7-.2-1.700-.5-2-1.500.9-.2 2.100-.5 2.500-1.400V8c0-2.800 2-5 5-5z" />
    </svg>
  )
}

function TikTokIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M14 3v11.500a3.500 3.500 0 1 1-3.500-3.500" />
      <path d="M14 3c.4 2.600 2 4.200 5 4.500" />
    </svg>
  )
}

function ThreadsIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M17.500 9.500C17 6.300 14.800 4.500 12 4.500 8.600 4.500 6.500 7.200 6.500 12s2.100 7.500 5.500 7.500c2.900 0 4.800-1.600 4.800-3.700 0-2.200-1.900-3.300-4.300-3.300-1.500 0-2.700.7-2.700 1.900 0 1 .9 1.800 2.200 1.800 1.900 0 3.100-1.400 3.100-4.300" />
    </svg>
  )
}

function YouTubeIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="2.500" y="5.500" width="19" height="13" rx="4" />
      <path d="M10 9.500v5l4.500-2.500z" fill="currentColor" />
    </svg>
  )
}

function LinkedInIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M8 10.500V16M8 7.600v.1M12 16v-5.500M12 13c0-1.500.9-2.500 2.200-2.500S16 11.500 16 13v3" />
    </svg>
  )
}

export function PlatformIcon({
  platform,
  className,
}: {
  platform: ContactPlatform
  className?: string
}) {
  const cls = cn('size-5 shrink-0', className)
  switch (platform) {
    case 'instagram':
      return <InstagramIcon className={cls} />
    case 'whatsapp':
      return <WhatsAppIcon className={cls} />
    case 'telegram':
      return <Send className={cls} aria-hidden="true" />
    case 'x':
      return <XIcon className={cls} />
    case 'facebook':
      return <MessengerIcon className={cls} />
    case 'snapchat':
      return <SnapchatIcon className={cls} />
    case 'tiktok':
      return <TikTokIcon className={cls} />
    case 'threads':
      return <ThreadsIcon className={cls} />
    case 'youtube':
      return <YouTubeIcon className={cls} />
    case 'linkedin':
      return <LinkedInIcon className={cls} />
    case 'email':
      return <Mail className={cls} aria-hidden="true" />
    case 'phone':
      return <Phone className={cls} aria-hidden="true" />
    case 'custom':
      return <Link2 className={cls} aria-hidden="true" />
  }
}
