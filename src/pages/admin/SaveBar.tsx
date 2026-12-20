import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/misc'
import { imageUploadsBusy, useImageUploadsBusy } from '@/lib/image-upload-jobs'

/** The bar fixed to the bottom of an editing page: shows if there are unsaved changes, and Save / Undo. */
export function SaveBar({
  dirty,
  saving,
  onSave,
  onUndo,
  saveLabel = 'Save',
}: {
  dirty: boolean
  saving: boolean
  onSave: () => void
  onUndo: () => void
  saveLabel?: string
}) {
  const preparingPhotos = useImageUploadsBusy()
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-card/95 p-3 backdrop-blur lg:left-64">
      <div className="mx-auto flex max-w-6xl items-center justify-end gap-3 px-1 sm:px-6">
        <p className="mr-auto text-sm text-muted-foreground">{preparingPhotos ? 'Preparing photos...' : dirty ? 'You have unsaved changes.' : 'All changes are saved.'}</p>
        <Button variant="outline" disabled={!dirty || saving || preparingPhotos} onClick={onUndo}>
          Undo changes
        </Button>
        <Button disabled={!dirty || saving || preparingPhotos} onClick={() => { if (!imageUploadsBusy()) onSave() }}>
          {saving && <Spinner className="size-4" />} {saveLabel}
        </Button>
      </div>
    </div>
  )
}
