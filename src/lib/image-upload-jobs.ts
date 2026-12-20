import { useSyncExternalStore } from 'react'

let active = 0
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())

export function imageUploadsBusy(): boolean {
  return active > 0
}

export function beginImageUpload(): () => void {
  active++
  notify()
  let finished = false
  return () => {
    if (finished) return
    finished = true
    active--
    notify()
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function useImageUploadsBusy(): boolean {
  return useSyncExternalStore(subscribe, imageUploadsBusy, () => false)
}
