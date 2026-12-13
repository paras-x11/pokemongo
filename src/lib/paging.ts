import { useCallback, useState } from 'react'
import { useLocation } from 'react-router'

/** How many products a list shows at first and adds with each "Load more". */
export const DEFAULT_PAGE_SIZE = 12

const PREFIX = 'load-more-v1:'

function read(key: string): number | null {
  try {
    const n = Number(sessionStorage.getItem(key))
    return Number.isInteger(n) && n > 0 ? n : null
  } catch {
    return null
  }
}

function write(key: string, value: number) {
  try {
    sessionStorage.setItem(key, String(value))
  } catch {
    // storage blocked: the list just starts from the first page next time
  }
}

/**
 * "Load more" paging. The number of items shown is remembered for this history entry, so after
 * opening a product and pressing Back the visitor sees the same long list, not just the first page.
 */
export function useLoadMore(total: number, pageSize = DEFAULT_PAGE_SIZE, scope = 'list') {
  const { key } = useLocation()
  const storageKey = `${PREFIX}${key}:${scope}`
  const [state, setState] = useState(() => ({ storageKey, n: Math.max(read(storageKey) ?? pageSize, pageSize) }))
  // The same component can stay on screen while the history entry changes (for example while typing
  // in a search box). A different entry starts again from its own remembered count.
  const shown = state.storageKey === storageKey ? state.n : Math.max(read(storageKey) ?? pageSize, pageSize)

  const more = useCallback(() => {
    const next = shown + pageSize
    write(storageKey, next)
    setState({ storageKey, n: next })
  }, [pageSize, shown, storageKey])

  const visible = Math.min(shown, total)
  return { visible, left: Math.max(total - visible, 0), more }
}
