import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, ImagePlus, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { friendlyError } from '@/lib/errors'
import { ACCEPTED_IMAGE_TYPES, compressImage } from '@/lib/image'
import { moveItem } from '@/lib/list'
import { discardPending, registerPending } from '@/lib/pending-images'
import { beginImageUpload } from '@/lib/image-upload-jobs'
import { cn, formatBytes } from '@/lib/utils'
import { Button } from './ui/button'
import { Spinner } from './ui/misc'

const ACCEPT = ACCEPTED_IMAGE_TYPES.join(',')

/**
 * Shrink one photo and keep it in the browser. It is saved to GitHub together with the rest of
 * the form when you press Save. Returns a temporary address to show it, or null if it failed.
 */
async function processFile(file: File, isCurrent: () => boolean): Promise<string | null> {
  try {
    const compressed = await compressImage(file)
    if (!isCurrent()) return null
    toast.success(`Photo ready: ${file.name}`, {
      description: `${formatBytes(file.size)} → ${formatBytes(compressed.size)} after compression. It is saved when you press Save.`,
    })
    return registerPending(compressed)
  } catch (e) {
    if (isCurrent()) toast.error(`Could not use ${file.name}`, { description: friendlyError(e) })
    return null
  }
}

function useMountedRef() {
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  return mounted
}

/** Single image picker (category image, logo, banner). */
export function ImageUpload({
  value,
  onChange,
  label = 'Choose photo',
  aspect = 'aspect-4/3',
  id,
}: {
  value: string | null
  onChange: (url: string | null) => void
  label?: string
  aspect?: string
  id?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const running = useRef(false)
  const mounted = useMountedRef()
  const latestValue = useRef(value)
  latestValue.current = value
  const latestOnChange = useRef(onChange)
  latestOnChange.current = onChange

  async function onFiles(files: FileList | null) {
    const file = files?.[0]
    if (!file || running.current) return
    running.current = true
    setBusy(true)
    const finish = beginImageUpload()
    try {
      const url = await processFile(file, () => mounted.current)
      if (url && mounted.current) {
        discardPending([latestValue.current])
        latestOnChange.current(url)
      } else if (url) discardPending([url])
    } finally {
      running.current = false
      if (mounted.current) setBusy(false)
      if (input.current) input.current.value = ''
      finish()
    }
  }

  return (
    <div className="space-y-2">
      <div
        className={cn(
          'relative grid w-full max-w-sm place-items-center overflow-hidden rounded-2xl border-2 border-dashed bg-muted/50',
          aspect,
        )}
      >
        {value ? (
          <img src={value} alt="" className="absolute inset-0 size-full object-cover" />
        ) : (
          <ImagePlus className="size-8 text-muted-foreground" />
        )}
        {busy && (
          <div className="absolute inset-0 grid place-items-center bg-background/70 backdrop-blur-sm">
            <Spinner className="text-primary" />
          </div>
        )}
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
          <Upload /> {value ? 'Replace' : label}
        </Button>
        {value && (
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => {
              discardPending([value])
              onChange(null)
            }}
          >
            <Trash2 /> Remove
          </Button>
        )}
      </div>
      <input
        ref={input}
        id={id}
        type="file"
        accept={ACCEPT}
        disabled={busy}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => void onFiles(e.target.files)}
      />
      <p className="text-xs text-muted-foreground">JPG, PNG or WebP up to 15 MB. Shrunk automatically, saved when you press Save.</p>
    </div>
  )
}

/** Several images with reorder and remove (product gallery). The first image is the cover. */
export function MultiImageUpload({
  value,
  onChange,
  max = 10,
  id,
}: {
  value: string[]
  onChange: (urls: string[]) => void
  max?: number
  id?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busyCount, setBusyCount] = useState(0)
  const running = useRef(false)
  const mounted = useMountedRef()
  const latestOnChange = useRef(onChange)
  latestOnChange.current = onChange
  // Keep the latest list for photos that finish one after another.
  const latest = useRef(value)
  latest.current = value

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0 || running.current) return
    const room = max - latest.current.length
    const list = Array.from(files).slice(0, Math.max(0, room))
    if (files.length > room) toast.warning('Only ' + max + ' images are allowed per product.')
    if (!list.length) return
    running.current = true
    setBusyCount(list.length)
    const finish = beginImageUpload()
    try {
      for (const file of list) {
        if (!mounted.current) break
        const url = await processFile(file, () => mounted.current)
        if (mounted.current) {
          if (url) {
            latest.current = [...latest.current, url]
            latestOnChange.current(latest.current)
          }
          setBusyCount((c) => c - 1)
        } else if (url) discardPending([url])
      }
    } finally {
      running.current = false
      if (mounted.current) setBusyCount(0)
      if (input.current) input.current.value = ''
      finish()
    }
  }

  return (
    <div className="space-y-3">
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5" aria-label="Product images">
        {value.map((url, i) => (
          <li key={url} className="group relative aspect-square overflow-hidden rounded-xl border bg-muted">
            <img src={url} alt={`Image ${i + 1}`} className="size-full object-cover" />
            {i === 0 && (
              <span className="absolute left-1.5 top-1.5 rounded-md bg-primary px-1.5 py-0.5 text-[10px] font-bold text-primary-foreground">
                Cover
              </span>
            )}
            <div className="absolute inset-x-0 bottom-0 flex justify-between gap-1 bg-linear-to-t from-black/70 to-transparent p-1.5">
              <div className="flex gap-1">
                <IconBtn label={`Move image ${i + 1} left`} disabled={i === 0} onClick={() => onChange(moveItem(value, i, i - 1))}>
                  <ArrowLeft className="size-3.5" />
                </IconBtn>
                <IconBtn
                  label={`Move image ${i + 1} right`}
                  disabled={i === value.length - 1}
                  onClick={() => onChange(moveItem(value, i, i + 1))}
                >
                  <ArrowRight className="size-3.5" />
                </IconBtn>
              </div>
              <IconBtn
                label={`Remove image ${i + 1}`}
                onClick={() => {
                  discardPending([url])
                  onChange(value.filter((_, j) => j !== i))
                }}
              >
                <Trash2 className="size-3.5" />
              </IconBtn>
            </div>
          </li>
        ))}
        {Array.from({ length: busyCount }, (_, i) => (
          <li key={`busy-${i}`} className="grid aspect-square place-items-center rounded-xl border bg-muted">
            <Spinner className="text-primary" />
          </li>
        ))}
        {value.length + busyCount < max && (
          <li>
            <button
              type="button"
              disabled={busyCount > 0}
              onClick={() => input.current?.click()}
              className="grid aspect-square w-full cursor-pointer place-items-center rounded-xl border-2 border-dashed text-muted-foreground transition-colors hover:border-primary hover:text-primary"
            >
              <span className="flex flex-col items-center gap-1 text-xs font-medium">
                <ImagePlus className="size-6" /> Add photos
              </span>
            </button>
          </li>
        )}
      </ul>
      <input
        ref={input}
        id={id}
        type="file"
        accept={ACCEPT}
        multiple
        disabled={busyCount > 0}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => void onFiles(e.target.files)}
      />
      <p className="text-xs text-muted-foreground">
        Up to {max} photos. The first one is the cover. Photos are resized to 1600 px and converted to WebP, and saved when you press Save.
      </p>
    </div>
  )
}

function IconBtn({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-7 cursor-pointer place-items-center rounded-lg bg-white/90 text-black transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  )
}
