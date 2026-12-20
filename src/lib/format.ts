import type { Product } from './types.ts'

const formatterCache = new Map<string, Intl.NumberFormat>()

function getFormatter(currency: string): Intl.NumberFormat {
  let f = formatterCache.get(currency)
  if (!f) {
    try {
      f = new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency,
        maximumFractionDigits: 2,
        minimumFractionDigits: 0,
      })
    } catch {
      // Unknown currency code: fall back to a plain number with the code.
      const plain = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 })
      f = { format: (n: number) => `${currency} ${plain.format(n)}` } as Intl.NumberFormat
    }
    formatterCache.set(currency, f)
  }
  return f
}

/** Format an amount in the given ISO 4217 currency, e.g. formatPrice(2499, 'INR') -> "₹2,499". */
export function formatPrice(amount: number | string | null | undefined, currency = 'INR'): string {
  if (amount === null || amount === undefined || amount === '') return ''
  const n = typeof amount === 'string' ? Number(amount) : amount
  if (!Number.isFinite(n)) return ''
  return getFormatter(currency.toUpperCase()).format(n)
}

/** Text shown for a product's price: the formatted price, or "Price on request". */
export function productPriceLabel(
  product: Pick<Product, 'price_type' | 'price'>,
  currency: string,
): string {
  if (product.price_type === 'static' && product.price !== null) {
    return formatPrice(product.price, currency)
  }
  return 'Price on request'
}
