import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Download, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { AdminPageHeader } from './AdminLayout'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/misc'
import { Input } from '@/components/ui/input'
import { ConfirmDialog } from '@/components/ui/dialog'
import { createStoreBackup, parseStoreBackup, restoreStoreBackup, type StoreBackup } from '@/lib/backup'
import { readStoreAt } from '@/lib/github'
import { friendlyError } from '@/lib/errors'
import { savedToast } from '@/lib/notify'
import type { StoreData } from '@/lib/types'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

function download(backup: StoreBackup) {
  const file = new Blob([JSON.stringify(backup)], { type: 'application/json' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = 'store-backup-' + backup.created_at.slice(0, 10) + '.json'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function BackupPage() {
  useDocumentTitle('Backup and restore')
  const queryClient = useQueryClient()
  const [review, setReview] = useState<{ backup: StoreBackup; current: StoreData } | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')

  async function exportBackup() {
    setBusy(true)
    setError('')
    try { download(await createStoreBackup()); toast.success('Backup downloaded') }
    catch (e) { setError(friendlyError(e)) }
    finally { setBusy(false) }
  }

  async function chooseFile(file: File) {
    setBusy(true)
    setReview(null)
    setError('')
    try {
      const backup = await parseStoreBackup(await file.text())
      const current = await readStoreAt()
      setReview({ backup, current })
    } catch (e) { setError(friendlyError(e)) }
    finally { setBusy(false) }
  }

  async function restore() {
    if (!review) return
    setBusy(true)
    setError('')
    try {
      const changed = await restoreStoreBackup(review.backup, review.current)
      await queryClient.invalidateQueries()
      savedToast('Catalogue restored', changed)
      setConfirm(false)
      setReview(null)
    } catch (e) {
      setConfirm(false)
      setReview(null)
      setError(friendlyError(e))
    } finally { setBusy(false) }
  }

  return <div className="space-y-5">
    <AdminPageHeader title="Backup and restore" description="Download a copy of your saved catalogue and uploaded images." />
    <Card className="space-y-3 p-5">
      <h2 className="font-bold">Download backup</h2>
      <p className="text-sm text-muted-foreground">Includes products, categories, pages, settings, contacts and uploaded photos. External image links are preserved as links.</p>
      <Button disabled={busy} onClick={() => void exportBackup()}><Download /> Download backup</Button>
    </Card>
    <Card className="space-y-3 p-5">
      <h2 className="font-bold">Restore backup</h2>
      <p className="text-sm text-muted-foreground">Choose a backup to validate and review its contents. Download a backup of your current catalogue before replacing it.</p>
      <label htmlFor="backup-file" className="text-sm font-medium">Backup JSON file</label>
      <Input id="backup-file" type="file" accept=".json,application/json" disabled={busy} onChange={(e) => {
        const file = e.target.files?.[0]
        if (file) void chooseFile(file)
        e.target.value = ''
      }} />
      {review && <div className="space-y-3 rounded-xl border p-4">
        <p className="font-semibold">{review.backup.store.settings.site_name} - {new Date(review.backup.created_at).toLocaleString()}</p>
        <dl className="grid grid-cols-3 gap-2 text-sm">
          <dt>Contents</dt><dd>Current</dd><dd>Backup</dd>
          <dt>Products</dt><dd>{review.current.products.length}</dd><dd>{review.backup.store.products.length}</dd>
          <dt>Categories</dt><dd>{review.current.categories.length}</dd><dd>{review.backup.store.categories.length}</dd>
          <dt>Pages</dt><dd>{review.current.pages?.length ?? 0}</dd><dd>{review.backup.store.pages?.length ?? 0}</dd>
          <dt>Contacts</dt><dd>{review.current.contacts.length}</dd><dd>{review.backup.store.contacts.length}</dd>
          <dt>Photos in backup</dt><dd>-</dd><dd>{review.backup.photos.length}</dd>
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy} onClick={() => setReview(null)}>Cancel review</Button>
          <Button variant="destructive" disabled={busy} onClick={() => setConfirm(true)}><Upload /> Restore backup</Button>
        </div>
      </div>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {busy && <p role="status" className="text-sm text-muted-foreground">Working with the catalogue and photos. Please wait.</p>}
    </Card>
    <ConfirmDialog open={confirm} onOpenChange={(open) => { if (!busy) setConfirm(open) }} title="Replace the current catalogue?"
      description="This replaces all saved catalogue data with the selected backup, including products, pages and settings. Images no longer used will be removed. Your local password and GitHub configuration are separate."
      confirmLabel="Replace catalogue" busy={busy} onConfirm={() => void restore()} />
  </div>
}
