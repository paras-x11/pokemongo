import { useEffect, useLayoutEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router'

const KEY = 'scroll-positions-v1'

function readAll(): Record<string, number> {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as Record<string, number>
  } catch {
    return {}
  }
}

function save(locationKey: string, y: number) {
  try {
    const all = readAll()
    all[locationKey] = Math.round(y)
    // keep it small
    const keys = Object.keys(all)
    if (keys.length > 60) delete all[keys[0]]
    sessionStorage.setItem(KEY, JSON.stringify(all))
  } catch {
    // storage blocked: scroll position is simply not remembered
  }
}

/**
 * New page (link click): start at the top.
 * Back / Forward: return to where the visitor was, once the page has content.
 */
export function ScrollManager() {
  const location = useLocation()
  const type = useNavigationType()

  useEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
  }, [])

  // remember the position of the page the visitor is on
  useEffect(() => {
    const key = location.key
    const onScroll = () => save(key, window.scrollY)
    window.addEventListener('scroll', onScroll, { passive: true })
    // no save here: by the time this cleanup runs the new page may already be scrolled to the top
    return () => window.removeEventListener('scroll', onScroll)
  }, [location.key])

  useLayoutEffect(() => {
    if (location.hash) return // let the browser handle #anchors
    if (type !== 'POP') {
      window.scrollTo({ top: 0 })
      return
    }
    const target = readAll()[location.key] ?? 0
    if (target === 0) {
      window.scrollTo({ top: 0 })
      return
    }
    // the page may still be loading: try for about a second until it is tall enough
    let tries = 0
    const id = window.setInterval(() => {
      window.scrollTo({ top: target })
      tries++
      if (Math.abs(window.scrollY - target) < 4 || tries > 20) window.clearInterval(id)
    }, 50)
    return () => window.clearInterval(id)
  }, [location.key, location.hash, type])

  return null
}
