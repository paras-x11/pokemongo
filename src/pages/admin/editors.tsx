import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { ImageUpload } from '@/components/ImageUpload'
import { Button } from '@/components/ui/button'
import { Input, NativeSelect, Textarea } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { SwitchField } from '@/components/ui/switch'
import { useAllCategories, useAllPages, useAllProducts } from '@/hooks/queries'
import type { FieldDef } from '@/lib/blocks'
import { TARGET_TYPES, TARGET_TYPE_LABELS } from '@/lib/links'
import type { LinkTarget } from '@/lib/types'

type TargetType = (typeof TARGET_TYPES)[number]

/** Choose where a link leads: a page of the store, a category, a product or a web address. */
export function TargetPicker({
  id,
  label,
  value,
  onChange,
  optional = false,
  help,
}: {
  id: string
  label: string
  value: LinkTarget | null | undefined
  onChange: (value: LinkTarget | null) => void
  optional?: boolean
  help?: string
}) {
  const categories = useAllCategories()
  const products = useAllProducts()
  const pages = useAllPages()
  const type = value?.type ?? ''

  function changeType(next: string) {
    if (next === '') return onChange(null)
    const t = next as TargetType
    if (t === 'home' || t === 'products') return onChange({ type: t })
    if (t === 'url') return onChange({ type: 'url', url: 'https://' })
    if (t === 'category') return onChange({ type: 'category', id: categories.data?.[0]?.id ?? '' })
    if (t === 'product') return onChange({ type: 'product', id: products.data?.[0]?.id ?? '' })
    return onChange({ type: 'page', id: pages.data?.find((p) => !p.is_home)?.id ?? pages.data?.[0]?.id ?? '' })
  }

  const sub = (() => {
    if (!value) return null
    if (value.type === 'url') {
      return (
        <Input
          aria-label={`${label}: web address`}
          value={value.url}
          placeholder="https://example.com"
          inputMode="url"
          autoCapitalize="none"
          onChange={(e) => onChange({ type: 'url', url: e.target.value.trim() })}
        />
      )
    }
    if (value.type === 'category' || value.type === 'product' || value.type === 'page') {
      const options =
        value.type === 'category'
          ? (categories.data ?? []).map((c) => ({ id: c.id, name: c.name }))
          : value.type === 'product'
            ? (products.data ?? []).map((p) => ({ id: p.id, name: p.name }))
            : (pages.data ?? []).map((p) => ({ id: p.id, name: p.is_home ? `${p.title} (home)` : p.title }))
      if (options.length === 0) return <p className="text-xs text-muted-foreground">Nothing to choose yet. Create one first.</p>
      return (
        <NativeSelect aria-label={`${label}: which one`} value={value.id} onChange={(e) => onChange({ ...value, id: e.target.value } as LinkTarget)}>
          {!options.some((o) => o.id === value.id) && <option value={value.id}>Choose...</option>}
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </NativeSelect>
      )
    }
    return null
  })()

  return (
    <Field label={label} htmlFor={id} hint={help}>
      <div className="space-y-2">
        <NativeSelect id={id} value={type} onChange={(e) => changeType(e.target.value)}>
          {optional && <option value="">Nothing (no link)</option>}
          {!optional && !value && <option value="">Choose...</option>}
          {TARGET_TYPES.map((t) => (
            <option key={t} value={t}>
              {TARGET_TYPE_LABELS[t]}
            </option>
          ))}
        </NativeSelect>
        {sub}
      </div>
    </Field>
  )
}

/** Small up / down / delete buttons for one row of a list. */
export function RowButtons({
  name,
  index,
  count,
  onMove,
  onDelete,
}: {
  name: string
  index: number
  count: number
  onMove: (to: number) => void
  onDelete: () => void
}) {
  return (
    <div className="flex shrink-0 gap-0.5">
      <Button variant="ghost" size="icon" disabled={index === 0} onClick={() => onMove(index - 1)} aria-label={`Move ${name} up`} title="Move up">
        <ArrowUp />
      </Button>
      <Button variant="ghost" size="icon" disabled={index === count - 1} onClick={() => onMove(index + 1)} aria-label={`Move ${name} down`} title="Move down">
        <ArrowDown />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
        onClick={onDelete}
        aria-label={`Delete ${name}`}
        title="Delete"
      >
        <Trash2 />
      </Button>
    </div>
  )
}

/** Shows an editor for every field of a block (or of an item in a block's list). */
export function FieldEditor({
  fields,
  values,
  onChange,
  idBase,
}: {
  fields: FieldDef[]
  values: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
  idBase: string
}) {
  const categories = useAllCategories()

  return (
    <div className="space-y-4">
      {fields.map((f) => {
        const id = `${idBase}-${f.key}`
        const v = values[f.key]
        switch (f.kind) {
          case 'text':
            return (
              <Field key={f.key} label={f.label} htmlFor={id} hint={f.help}>
                <Input id={id} value={typeof v === 'string' ? v : ''} maxLength={f.max} placeholder={f.placeholder} onChange={(e) => onChange(f.key, e.target.value)} />
              </Field>
            )
          case 'textarea':
            return (
              <Field key={f.key} label={f.label} htmlFor={id} hint={f.help}>
                <Textarea id={id} value={typeof v === 'string' ? v : ''} maxLength={f.max} placeholder={f.placeholder} onChange={(e) => onChange(f.key, e.target.value)} />
              </Field>
            )
          case 'number':
            return (
              <Field key={f.key} label={f.label} htmlFor={id} hint={f.help ?? `A whole number from ${f.min} to ${f.max}.`}>
                <Input
                  id={id}
                  type="number"
                  inputMode="numeric"
                  min={f.min}
                  max={f.max}
                  className="max-w-32"
                  value={typeof v === 'number' ? v : ''}
                  onChange={(e) => onChange(f.key, e.target.value === '' ? f.min : Math.max(f.min, Math.min(f.max, Math.round(Number(e.target.value)))))}
                />
              </Field>
            )
          case 'select':
            return (
              <Field key={f.key} label={f.label} htmlFor={id} hint={f.help}>
                <NativeSelect id={id} value={typeof v === 'string' ? v : ''} onChange={(e) => onChange(f.key, e.target.value)}>
                  {f.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            )
          case 'bool':
            return <SwitchField key={f.key} id={id} label={f.label} description={f.help} checked={v === true} onCheckedChange={(c) => onChange(f.key, c)} />
          case 'image':
            return (
              <Field key={f.key} label={f.label} htmlFor={id} hint={f.help}>
                <ImageUpload value={typeof v === 'string' && v ? v : null} onChange={(url) => onChange(f.key, url)} />
              </Field>
            )
          case 'target':
            return (
              <TargetPicker
                key={f.key}
                id={id}
                label={f.label}
                help={f.help}
                optional={f.optional}
                value={(v ?? null) as LinkTarget | null}
                onChange={(t) => onChange(f.key, t)}
              />
            )
          case 'category':
            return (
              <Field key={f.key} label={f.label} htmlFor={id} hint={f.help}>
                <NativeSelect id={id} value={typeof v === 'string' ? v : ''} onChange={(e) => onChange(f.key, e.target.value)}>
                  <option value="">All products</option>
                  {(categories.data ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            )
          case 'youtube':
            return (
              <Field key={f.key} label={f.label} htmlFor={id} hint={f.help ?? 'For example https://www.youtube.com/watch?v=abc123'}>
                <Input id={id} value={typeof v === 'string' ? v : ''} inputMode="url" autoCapitalize="none" placeholder="https://www.youtube.com/watch?v=..." onChange={(e) => onChange(f.key, e.target.value.trim())} />
              </Field>
            )
          case 'list': {
            const items = Array.isArray(v) ? (v as Record<string, unknown>[]) : []
            const setItems = (next: Record<string, unknown>[]) => onChange(f.key, next)
            return (
              <fieldset key={f.key} className="space-y-3 rounded-2xl border p-3">
                <legend className="px-1 text-sm font-semibold">{f.label}</legend>
                {items.length === 0 && <p className="text-sm text-muted-foreground">No {f.itemName}s yet.</p>}
                {items.map((item, i) => (
                  <div key={String(item.id ?? i)} className="space-y-3 rounded-xl bg-muted/40 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold">
                        {f.itemName[0].toUpperCase() + f.itemName.slice(1)} {i + 1}
                      </p>
                      <RowButtons
                        name={`${f.itemName} ${i + 1}`}
                        index={i}
                        count={items.length}
                        onMove={(to) => {
                          const next = [...items]
                          const [moved] = next.splice(i, 1)
                          next.splice(to, 0, moved)
                          setItems(next)
                        }}
                        onDelete={() => setItems(items.filter((_, j) => j !== i))}
                      />
                    </div>
                    <FieldEditor
                      fields={f.fields}
                      values={item}
                      idBase={`${id}-${i}`}
                      onChange={(k, val) => setItems(items.map((it, j) => (j === i ? { ...it, [k]: val } : it)))}
                    />
                  </div>
                ))}
                <Button variant="outline" disabled={items.length >= f.max} onClick={() => setItems([...items, { id: crypto.randomUUID(), ...f.blank() }])}>
                  <Plus /> Add {f.itemName}
                </Button>
              </fieldset>
            )
          }
        }
      })}
    </div>
  )
}
