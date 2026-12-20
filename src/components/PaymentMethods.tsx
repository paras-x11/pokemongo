import { ArrowUpRight, Banknote, Bitcoin, CircleDollarSign, CreditCard, Landmark, Smartphone, Wallet, type LucideIcon } from 'lucide-react'
import { useLabels, usePaymentMethods } from '@/hooks/queries'
import type { PaymentKind } from '@/lib/types'
import { paymentLink } from '@/lib/payments'
import { cn } from '@/lib/utils'

const ICONS: Record<PaymentKind, LucideIcon> = {
  paypal: Wallet,
  upi: Smartphone,
  card: CreditCard,
  bank_transfer: Landmark,
  cash: Banknote,
  venmo: Wallet,
  zelle: Landmark,
  cashapp: CircleDollarSign,
  wise: CircleDollarSign,
  crypto: Bitcoin,
  custom: CircleDollarSign,
}

export function PaymentIcon({ kind, className }: { kind: PaymentKind; className?: string }) {
  const Icon = ICONS[kind]
  return <Icon className={cn('size-4 shrink-0', className)} aria-hidden="true" />
}

/**
 * The ways the shop accepts payment. This only informs visitors: nothing is paid on the website,
 * the payment is arranged in the chat.
 *  - "list": a titled block with the explanation (product page and contact window)
 *  - "icons": a small row of names (footer)
 */
export function PaymentMethods({ variant = 'list', className }: { variant?: 'list' | 'icons'; className?: string }) {
  const { data: methods } = usePaymentMethods()
  const t = useLabels()
  if (!methods || methods.length === 0) return null

  if (variant === 'icons') {
    const badge = 'inline-flex max-w-full items-center gap-1.5 rounded-full border bg-background px-2.5 py-1 text-xs font-medium [overflow-wrap:anywhere]'
    return (
      <div className={className}>
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('payments.title')}</p>
        <ul className="flex flex-wrap gap-1.5" aria-label={t('payments.title')}>
          {methods.map((m) => {
            const href = paymentLink(m.url)
            const content = <><PaymentIcon kind={m.kind} className="size-3.5" />{m.label}</>
            return (
              <li key={m.id} title={m.note || undefined} className="min-w-0 max-w-full">
                {href ? (
                  <a href={href} target="_blank" rel="noopener noreferrer" className={cn(badge, 'text-primary hover:border-primary')}>
                    {content}<ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </a>
                ) : <span className={cn(badge, 'text-muted-foreground')}>{content}</span>}
              </li>
            )
          })}
        </ul>
      </div>
    )
  }

  return (
    <section aria-label={t('payments.title')} className={cn('rounded-2xl border bg-muted/40 p-4', className)}>
      <h2 className="mb-3 text-sm font-bold">{t('payments.title')}</h2>
      <ul className="space-y-2">
        {methods.map((m) => (
          <li key={m.id} className="flex items-start gap-2.5">
            <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-background text-primary shadow-sm">
              <PaymentIcon kind={m.kind} />
            </span>
            <span className="min-w-0 text-sm">
              <span className="font-semibold">{m.label}</span>
              {m.note && <span className="block text-xs text-muted-foreground">{m.note}</span>}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">{t('payments.note')}</p>
    </section>
  )
}
