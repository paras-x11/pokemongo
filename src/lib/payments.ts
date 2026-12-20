import { PAYMENT_KINDS, type PaymentKind, type PaymentMethod } from './types.ts'

/**
 * Payment methods are for showing only. Visitors never pay on the website: they chat with the
 * owner, who arranges the payment there.
 */
export interface PaymentKindInfo {
  name: string
  /** Short help in the admin form. */
  hint: string
  /** Example for the note line. */
  noteExample: string
}

export const PAYMENT_KIND_INFO: Record<PaymentKind, PaymentKindInfo> = {
  paypal: { name: 'PayPal', hint: 'Pay in dollars with a PayPal account or a card.', noteExample: 'Send as "Goods and services"' },
  upi: { name: 'UPI', hint: 'Instant bank payment used in India (Google Pay, PhonePe, Paytm).', noteExample: 'India customers only' },
  card: { name: 'Credit / debit card', hint: 'Visa, Mastercard and others.', noteExample: 'Through a payment link we send you' },
  bank_transfer: { name: 'Bank transfer', hint: 'Money sent straight to your bank account.', noteExample: 'Details are shared in the chat' },
  cash: { name: 'Cash', hint: 'Cash on delivery or at pickup.', noteExample: 'On delivery' },
  venmo: { name: 'Venmo', hint: 'Used in the United States.', noteExample: 'US customers only' },
  zelle: { name: 'Zelle', hint: 'Bank to bank payment in the United States.', noteExample: 'US customers only' },
  cashapp: { name: 'Cash App', hint: 'Used in the United States and the UK.', noteExample: '' },
  wise: { name: 'Wise', hint: 'International money transfer.', noteExample: 'Low fees for foreign payments' },
  crypto: { name: 'Crypto', hint: 'Bitcoin, USDT and others.', noteExample: 'Ask us for the wallet address' },
  custom: { name: 'Other', hint: 'Any other way you accept money. Write its name in the Name box.', noteExample: '' },
}

export const PAYMENT_KIND_LIST = PAYMENT_KINDS

export function paymentLink(value: string | undefined): string | null {
  const link = value?.trim()
  if (!link || link.length > 2048 || !/^https:\/\//i.test(link) || /\s/.test(link)) return null
  try {
    const url = new URL(link)
    return url.username || url.password ? null : url.href
  } catch {
    return null
  }
}

/** Used when a store file has no "payments" yet. */
export const DEFAULT_PAYMENTS: PaymentMethod[] = [
  { id: 'default-paypal', kind: 'paypal', label: 'PayPal', note: '', sort_order: 1, is_active: true },
]

export function activePayments(list: PaymentMethod[] | undefined): PaymentMethod[] {
  return (list ?? DEFAULT_PAYMENTS).filter((p) => p.is_active).sort((a, b) => a.sort_order - b.sort_order)
}
