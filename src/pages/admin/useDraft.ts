import { useCallback, useEffect, useState } from 'react'

/**
 * A copy of some saved data that the owner edits freely. It starts again from the saved data when
 * that changes (after a save, or when it is first loaded). `dirty` tells if there are unsaved edits.
 */
export function useDraft<T>(source: T | undefined) {
  const [draft, setDraft] = useState<T | undefined>(source === undefined ? undefined : structuredClone(source))
  const [from, setFrom] = useState<string | undefined>(source === undefined ? undefined : JSON.stringify(source))

  useEffect(() => {
    if (source === undefined) return
    const next = JSON.stringify(source)
    if (next !== from) {
      setFrom(next)
      setDraft(structuredClone(source))
    }
  }, [source, from])

  const dirty = draft !== undefined && from !== undefined && JSON.stringify(draft) !== from
  const reset = useCallback(() => {
    if (from !== undefined) setDraft(JSON.parse(from) as T)
  }, [from])

  // Closing the tab with unsaved edits asks first.
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  return { draft, setDraft, dirty, reset }
}
