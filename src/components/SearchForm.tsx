import { useEffect, useRef, type FormEvent } from 'react'
import { Search, X } from 'lucide-react'
import { useLabels } from '@/hooks/queries'
import { cn } from '@/lib/utils'

interface Props {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  placeholder?: string
  label?: string
  buttonLabel?: string
  autoFocus?: boolean
  className?: string
}

/** One search box used everywhere: a big touch-friendly input with a visible Search button. */
export function SearchForm({
  value,
  onChange,
  onSubmit,
  placeholder,
  label = 'Search products',
  buttonLabel,
  autoFocus,
  className,
}: Props) {
  const t = useLabels()
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (autoFocus) ref.current?.focus()
  }, [autoFocus])

  function submit(e: FormEvent) {
    e.preventDefault()
    ref.current?.blur() // closes the phone keyboard
    onSubmit()
  }

  return (
    <form onSubmit={submit} role="search" className={cn('flex w-full items-center gap-2', className)}>
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          ref={ref}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder ?? t('search.placeholder')}
          aria-label={label}
          className="h-11 w-full rounded-xl border bg-card pl-10 pr-10 text-base outline-none transition-colors focus:border-ring sm:text-sm [&::-webkit-search-cancel-button]:hidden"
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange('')
              ref.current?.focus()
            }}
            className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-accent"
            aria-label="Clear search"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
      <button
        type="submit"
        className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
      >
        <Search className="size-4" />
        <span className="max-sm:sr-only">{buttonLabel ?? t('search.button')}</span>
      </button>
    </form>
  )
}
