import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft, ChevronDown, ChevronUp, Copy, Eye, EyeOff, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { PageBlocks } from '@/components/blocks/BlockView'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Textarea } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Badge, Card, ErrorState, Skeleton } from '@/components/ui/misc'
import { SwitchField } from '@/components/ui/switch'
import { useAllPages, useInvalidate } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { ADMIN_SEGMENT, adminPath } from '@/lib/admin-path'
import { updatePage } from '@/lib/api'
import { BLOCK_DEFS, BLOCK_LIST, mapImages, newBlock } from '@/lib/blocks'
import { friendlyError } from '@/lib/errors'
import { MAX_PAGE_SLUG_LENGTH, pageSlugProblem } from '@/lib/links'
import { savedToast } from '@/lib/notify'
import { getPending, registerPending } from '@/lib/pending-images'
import type { Block, BlockType, Page } from '@/lib/types'
import { cn } from '@/lib/utils'
import { NotFoundContent } from '@/pages/NotFoundPage'
import { AdminPageHeader } from './AdminLayout'
import { FieldEditor, RowButtons } from './editors'
import { HelpBox } from './HelpBox'
import { SaveBar } from './SaveBar'
import { useDraft } from './useDraft'

function BlockCard({
  block,
  index,
  count,
  onChange,
  onMove,
  onDelete,
  onDuplicate,
}: {
  block: Block
  index: number
  count: number
  onChange: (next: Block) => void
  onMove: (to: number) => void
  onDelete: () => void
  onDuplicate: () => void
}) {
  const def = BLOCK_DEFS[block.type]
  const [open, setOpen] = useState(false)
  return (
    <Card className={cn('overflow-hidden', !block.is_active && 'opacity-70')}>
      <div className="flex items-center gap-2 p-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={`${open ? 'Close' : 'Edit'} block ${index + 1}: ${def.name}`}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
        >
          {open ? <ChevronUp className="size-4 shrink-0" /> : <ChevronDown className="size-4 shrink-0" />}
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold">{def.name}</span>
              {!block.is_active && <Badge variant="warning">Hidden</Badge>}
            </span>
            <span className="block truncate text-xs text-muted-foreground">{def.summary}</span>
          </span>
        </button>
        <div className="flex shrink-0 items-center">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onChange({ ...block, is_active: !block.is_active })}
            aria-label={block.is_active ? `Hide block ${index + 1}` : `Show block ${index + 1}`}
            title={block.is_active ? 'Hide' : 'Show'}
          >
            {block.is_active ? <EyeOff /> : <Eye />}
          </Button>
          <Button variant="ghost" size="icon" onClick={onDuplicate} aria-label={`Duplicate block ${index + 1}`} title="Duplicate">
            <Copy />
          </Button>
          <RowButtons name={`block ${index + 1}`} index={index} count={count} onMove={onMove} onDelete={onDelete} />
        </div>
      </div>
      {open && (
        <div className="space-y-4 border-t bg-muted/20 p-4">
          <p className="text-sm text-muted-foreground">{def.help}</p>
          {def.fields.length === 0 ? (
            <p className="text-sm">This block has no settings.</p>
          ) : (
            <FieldEditor
              fields={def.fields}
              values={block.props}
              idBase={`b-${block.id}`}
              onChange={(key, value) => onChange({ ...block, props: { ...block.props, [key]: value } })}
            />
          )}
        </div>
      )}
    </Card>
  )
}

export function PageEditPage() {
  const { id } = useParams()
  const pages = useAllPages()
  const invalidate = useInvalidate()
  const source = pages.data?.find((p) => p.id === id)
  const { draft, setDraft, dirty, reset } = useDraft<Page>(source)
  const [saving, setSaving] = useState(false)
  const [picker, setPicker] = useState(false)
  const [preview, setPreview] = useState<'off' | 'phone' | 'wide'>('off')
  useDocumentTitle(source ? `Edit ${source.title}` : 'Edit page')

  if (pages.isError) return <ErrorState message={friendlyError(pages.error)} onRetry={() => pages.refetch()} />
  if (pages.isLoading || (source && !draft)) return <Skeleton className="h-64" />
  if (!source || !draft) return <NotFoundContent title="Page not found" description="This page no longer exists." />

  const slugProblem = draft.is_home ? null : pageSlugProblem(draft.slug) ?? (draft.slug === ADMIN_SEGMENT ? 'This address is reserved. Choose another.' : null)
  const titleProblem = draft.title.trim() ? null : 'Enter a title.'
  const canSave = !slugProblem && !titleProblem

  function setBlocks(blocks: Block[]) {
    setDraft((d) => (d ? { ...d, blocks } : d))
  }

  function addBlock(type: BlockType) {
    setBlocks([...draft!.blocks, newBlock(type)])
    setPicker(false)
  }

  async function save() {
    if (!draft || !canSave) {
      toast.error(slugProblem ?? titleProblem ?? 'Fix the problems first.')
      return
    }
    setSaving(true)
    try {
      await updatePage(draft.id, {
        title: draft.title.trim(),
        slug: draft.is_home ? '' : draft.slug,
        seo_description: draft.seo_description.trim(),
        is_home: draft.is_home,
        is_active: draft.is_home ? true : draft.is_active,
        blocks: draft.blocks,
      })
      await invalidate.pages()
      savedToast('Page saved')
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="pb-24">
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link to={adminPath('pages')}>
          <ArrowLeft /> All pages
        </Link>
      </Button>
      <AdminPageHeader
        title={draft.title || 'Page'}
        description={draft.is_home ? 'This is the home page.' : `Address: /${draft.slug}`}
        actions={
          <div className="flex gap-2" role="group" aria-label="Preview">
            <Button variant={preview === 'off' ? 'default' : 'outline'} size="sm" onClick={() => setPreview('off')}>
              Edit
            </Button>
            <Button variant={preview === 'phone' ? 'default' : 'outline'} size="sm" onClick={() => setPreview('phone')}>
              Preview on phone
            </Button>
            <Button variant={preview === 'wide' ? 'default' : 'outline'} size="sm" onClick={() => setPreview('wide')}>
              Preview on computer
            </Button>
          </div>
        }
      />

      {preview !== 'off' ? (
        <div>
          <p className="mb-3 text-sm text-muted-foreground">
            This is how the page will look with your changes. Products, categories and contact links shown here are the ones on the live site. Nothing is saved until you press Save.
          </p>
          <div className={cn('mx-auto overflow-hidden rounded-3xl border bg-background shadow-lg', preview === 'phone' ? 'max-w-sm' : 'max-w-6xl')}>
            <PageBlocks page={draft} />
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <Card className="space-y-4 p-4 sm:p-5">
            <Field label="Page title" htmlFor="pe-title" error={titleProblem ?? undefined}>
              <Input id="pe-title" value={draft.title} maxLength={80} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </Field>
            {!draft.is_home && (
              <Field label="Page address" htmlFor="pe-slug" error={slugProblem ?? undefined} hint={`The page is at /${draft.slug}. Changing it breaks links you shared before.`}>
                <Input id="pe-slug" value={draft.slug} maxLength={MAX_PAGE_SLUG_LENGTH} autoCapitalize="none" onChange={(e) => setDraft({ ...draft, slug: e.target.value.toLowerCase() })} />
              </Field>
            )}
            <Field label="Short description for search engines (optional)" htmlFor="pe-seo" hint="Shown in Google and when the link is shared. Up to 300 characters.">
              <Textarea id="pe-seo" value={draft.seo_description} maxLength={300} onChange={(e) => setDraft({ ...draft, seo_description: e.target.value })} />
            </Field>
            {!draft.is_home && (
              <>
                <SwitchField id="pe-active" label="Show this page on the website" description="A hidden page gives 'Page not found' to visitors." checked={draft.is_active} onCheckedChange={(c) => setDraft({ ...draft, is_active: c })} />
                <SwitchField
                  id="pe-home"
                  label="Make this the home page"
                  description="Visitors see this page first. The page that was home becomes a normal page at its own address."
                  checked={false}
                  onCheckedChange={(c) => c && setDraft({ ...draft, is_home: true, is_active: true })}
                />
              </>
            )}
          </Card>

          <HelpBox title="Blocks">
            <p>Blocks are shown top to bottom. Open a block to change it. Use the arrows to move it, the eye to hide it without deleting, and the bin to delete it.</p>
          </HelpBox>

          <div className="space-y-3">
            {draft.blocks.length === 0 && <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">This page has no blocks yet. Add the first one.</p>}
            {draft.blocks.map((b, i) => (
              <BlockCard
                key={b.id}
                block={b}
                index={i}
                count={draft.blocks.length}
                onChange={(next) => setBlocks(draft.blocks.map((x) => (x.id === b.id ? next : x)))}
                onMove={(to) => {
                  const next = [...draft.blocks]
                  const [moved] = next.splice(i, 1)
                  next.splice(to, 0, moved)
                  setBlocks(next)
                }}
                onDelete={() => setBlocks(draft.blocks.filter((x) => x.id !== b.id))}
                onDuplicate={() => {
                  const props = mapImages(b.props, (image) => {
                    const pending = getPending(image)
                    return pending ? registerPending(pending) : image
                  })
                  const copy: Block = { ...b, props, id: crypto.randomUUID() }
                  const next = [...draft.blocks]
                  next.splice(i + 1, 0, copy)
                  setBlocks(next)
                }}
              />
            ))}
            <Button variant="outline" size="lg" className="w-full" disabled={draft.blocks.length >= 60} onClick={() => setPicker(true)}>
              <Plus /> Add a block
            </Button>
          </div>
        </div>
      )}

      <Dialog open={picker} onOpenChange={setPicker}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add a block</DialogTitle>
            <DialogDescription>Choose what you want to add. You set it up after adding.</DialogDescription>
          </DialogHeader>
          <ul className="space-y-2">
            {BLOCK_LIST.map((d) => (
              <li key={d.type}>
                <button
                  type="button"
                  onClick={() => addBlock(d.type)}
                  className="w-full cursor-pointer rounded-xl border p-3 text-left transition-colors hover:border-primary hover:bg-accent"
                >
                  <span className="block font-semibold">{d.name}</span>
                  <span className="block text-sm text-muted-foreground">{d.summary}</span>
                </button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>

      <SaveBar dirty={dirty} saving={saving} onSave={() => void save()} onUndo={reset} saveLabel="Save page" />
    </div>
  )
}
