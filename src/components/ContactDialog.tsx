import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { Check, Copy, ImageOff, MessageSquareText } from 'lucide-react'
import { toast } from 'sonner'
import { useContactLinks, useLabels, useShopConfig, useSiteSettings } from '@/hooks/queries'
import {
  PLATFORM_INFO,
  buildContactUrl,
  buildProductMessage,
  orderContactLinks,
} from '@/lib/contact'
import { productPriceLabel } from '@/lib/format'
import type { ContactLink, Product } from '@/lib/types'
import { cn, siteUrl } from '@/lib/utils'
import { PaymentMethods } from './PaymentMethods'
import { PlatformIcon } from './PlatformIcon'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'
import { Skeleton } from './ui/misc'

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Fallback for older browsers / non-secure contexts.
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.setAttribute('readonly', '')
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      ta.remove()
      return ok
    } catch {
      return false
    }
  }
}

/** The list of contact buttons plus the "Copy message" box. Used by the dialog and the admin preview. */
export function ContactOptions({
  links,
  message,
  loading,
}: {
  links: ContactLink[]
  message: string
  loading?: boolean
}) {
  const [copied, setCopied] = useState(false)
  const t = useLabels()
  const ordered = useMemo(
    () =>
      orderContactLinks(links)
        .map((link) => ({ link, url: buildContactUrl(link, message) }))
        .filter((x): x is { link: ContactLink; url: string } => x.url !== null),
    [links, message],
  )
  const [primary, ...others] = ordered

  async function handleCopy(silent = false) {
    const ok = await copyText(message)
    if (ok) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
      toast.success(silent ? 'Message copied. Paste it in the chat.' : 'Message copied')
    } else if (!silent) {
      toast.error('Could not copy. Select the text and copy it manually.')
    }
  }

  function onLinkClick(link: ContactLink) {
    // Instagram, X, Telegram and Messenger can't prefill text, so copy it for the visitor.
    const platform = PLATFORM_INFO[link.platform]
    if (!platform.prefillsMessage && !platform.profile) void handleCopy(true)
  }

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {ordered.length === 0 ? (
        <p className="rounded-xl bg-muted p-4 text-center text-sm text-muted-foreground">
          Contact options are coming soon.
        </p>
      ) : (
        <>
          <a
            href={primary.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onLinkClick(primary.link)}
            className={cn(
              'flex h-14 w-full items-center justify-center gap-3 rounded-2xl text-base font-bold shadow-lg transition-all hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0',
              PLATFORM_INFO[primary.link.platform].buttonClass,
            )}
          >
            <PlatformIcon platform={primary.link.platform} className="size-6" />
            {primary.link.label}
          </a>

          {others.length > 0 && (
            <div>
              <p className="mb-2 text-center text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('contact.others')}
              </p>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Other contact options">
                {others.map(({ link, url }) => (
                  <li key={link.id}>
                    <a
                      href={url}
                      target={link.platform === 'phone' || link.platform === 'email' ? undefined : '_blank'}
                      rel="noopener noreferrer"
                      onClick={() => onLinkClick(link)}
                      title={link.label}
                      className={cn(
                        'flex h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold transition-all hover:-translate-y-0.5',
                        PLATFORM_INFO[link.platform].buttonClass,
                      )}
                    >
                      <PlatformIcon platform={link.platform} className="size-4" />
                      <span className="truncate">{link.label}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      <div className="rounded-2xl border bg-muted/50 p-3">
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-muted-foreground">
          <MessageSquareText className="size-4" /> {t('contact.message_title')}
        </div>
        <p className="whitespace-pre-wrap wrap-break-word text-sm" data-testid="contact-message">
          {message}
        </p>
        <Button variant="secondary" size="sm" className="mt-3 w-full" onClick={() => handleCopy()}>
          {copied ? <Check /> : <Copy />}
          {copied ? 'Copied' : t('contact.copy')}
        </Button>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          {t('contact.copy_hint')}
        </p>
      </div>
    </div>
  )
}

export function ContactDialog({
  product,
  open,
  onOpenChange,
}: {
  product: Product | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { data: links, isLoading } = useContactLinks()
  const { data: settings } = useSiteSettings()
  const t = useLabels()
  const shop = useShopConfig()
  const currency = settings?.currency_code ?? 'INR'

  const message = product ? buildProductMessage(product, settings, siteUrl(`/p/${product.slug}`)) : ''

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {product?.price_type === 'static' && !product.raid ? t('contact.title_buy') : t('contact.title_inquire')}
          </DialogTitle>
          <DialogDescription>{t('contact.subtitle')}</DialogDescription>
        </DialogHeader>

        {product && (
          <div className="flex items-center gap-3 rounded-2xl border p-2.5">
            {product.images[0] ? (
              <img
                src={product.images[0]}
                alt=""
                className="size-14 rounded-xl object-cover"
                width={56}
                height={56}
              />
            ) : (
              <div className="grid size-14 place-items-center rounded-xl bg-muted">
                <ImageOff className="size-5 text-muted-foreground" />
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate font-semibold">{product.name}</p>
              <p className="text-sm font-bold text-primary">{productPriceLabel(product, currency)}</p>
            </div>
          </div>
        )}

        {product?.price_type === 'static' && shop.show_payments && <PaymentMethods />}

        <ContactOptions links={links ?? []} message={message} loading={isLoading} />
      </DialogContent>
    </Dialog>
  )
}

interface ContactDialogContextValue {
  openContact: (product: Product) => void
}

const ContactDialogContext = createContext<ContactDialogContextValue | null>(null)

export function ContactDialogProvider({ children }: { children: ReactNode }) {
  const [product, setProduct] = useState<Product | null>(null)
  const [open, setOpen] = useState(false)

  // Close the dialog whenever the page changes (for example with the browser Back button),
  // so its dimmed overlay can never stay on top of a different page.
  const { key: locationKey } = useLocation()
  useEffect(() => setOpen(false), [locationKey])

  const openContact = useCallback((p: Product) => {
    setProduct(p)
    setOpen(true)
  }, [])

  const value = useMemo(() => ({ openContact }), [openContact])

  return (
    <ContactDialogContext.Provider value={value}>
      {children}
      <ContactDialog product={product} open={open} onOpenChange={setOpen} />
    </ContactDialogContext.Provider>
  )
}

export function useContactDialog(): ContactDialogContextValue {
  const ctx = useContext(ContactDialogContext)
  if (!ctx) throw new Error('useContactDialog must be used inside ContactDialogProvider')
  return ctx
}
