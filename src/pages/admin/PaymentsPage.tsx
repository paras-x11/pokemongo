import { useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus, Trash2, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { PaymentIcon } from '@/components/PaymentMethods'
import { Button } from '@/components/ui/button'
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, NativeSelect } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Badge, Card, EmptyState, ErrorState, Skeleton, Spinner } from '@/components/ui/misc'
import { SwitchField } from '@/components/ui/switch'
import { useAllPayments, useInvalidate } from '@/hooks/queries'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { createPaymentMethod, deletePaymentMethod, updatePaymentMethod, updatePaymentMethods } from '@/lib/api'
import { friendlyError } from '@/lib/errors'
import { moveItem } from '@/lib/list'
import { savedToast } from '@/lib/notify'
import { PAYMENT_KIND_INFO } from '@/lib/payments'
import { PAYMENT_KINDS, type PaymentMethod, type PaymentMethodInput } from '@/lib/types'
import { paymentFormSchema, toPaymentInput, type PaymentFormValues } from '@/lib/validation'
import { AdminPageHeader } from './AdminLayout'
import { HelpBox } from './HelpBox'

export function paymentToForm(m?: PaymentMethod | null, nextSort = 1): PaymentFormValues {
  return {
    kind: m?.kind ?? 'paypal',
    label: m?.label ?? PAYMENT_KIND_INFO.paypal.name,
    note: m?.note ?? '',
    url: m?.url ?? '',
    sort_order: String(m?.sort_order ?? nextSort),
    is_active: m?.is_active ?? true,
  }
}

/** New sort_order values after moving one method; only methods whose order changes are returned. */
export function paymentReorderUpdates(list: PaymentMethod[], from: number, to: number): { id: string; sort_order: number }[] {
  return moveItem(list, from, to)
    .map((m, i) => ({ id: m.id, sort_order: i + 1, old: m.sort_order }))
    .filter((x) => x.sort_order !== x.old)
    .map(({ id, sort_order }) => ({ id, sort_order }))
}

export function PaymentForm({
  initial,
  nextSort,
  onSubmit,
  onCancel,
  submitting,
}: {
  initial?: PaymentMethod | null
  nextSort?: number
  onSubmit: (input: PaymentMethodInput) => void | Promise<void>
  onCancel: () => void
  submitting?: boolean
}) {
  const {
    register,
    handleSubmit,
    control,
    getValues,
    setValue,
    watch,
    formState: { errors },
  } = useForm<PaymentFormValues>({ resolver: zodResolver(paymentFormSchema), defaultValues: paymentToForm(initial, nextSort) })

  const kind = watch('kind')
  const info = PAYMENT_KIND_INFO[kind]
  const kindField = register('kind', {
    onChange: (e) => {
      const next = e.target.value as keyof typeof PAYMENT_KIND_INFO
      const current = getValues('label')
      // Replace the name only while it is still one of the standard names.
      const isStandard = Object.values(PAYMENT_KIND_INFO).some((k) => k.name === current)
      if (!current || isStandard) setValue('label', PAYMENT_KIND_INFO[next].name)
    },
  })

  return (
    <form onSubmit={handleSubmit((v) => onSubmit(toPaymentInput(v)))} className="space-y-4" noValidate>
      <Field label="Type" htmlFor="pm-kind" hint={info.hint}>
        <NativeSelect id="pm-kind" {...kindField}>
          {PAYMENT_KINDS.map((k) => (
            <option key={k} value={k}>
              {PAYMENT_KIND_INFO[k].name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Name shown to visitors" htmlFor="pm-label" error={errors.label?.message}>
        <Input id="pm-label" {...register('label')} aria-invalid={!!errors.label} />
      </Field>
      <Field
        label="Note (optional)"
        htmlFor="pm-note"
        error={errors.note?.message}
        hint={info.noteExample ? `A short line under the name. Example: ${info.noteExample}` : 'A short line under the name.'}
      >
        <Input id="pm-note" placeholder={info.noteExample} {...register('note')} aria-invalid={!!errors.note} />
      </Field>
      <Field label="Footer link (optional)" htmlFor="pm-url" error={errors.url?.message} hint="Opens from the footer payment badge when you enter an HTTPS address.">
        <Input id="pm-url" type="url" placeholder="https://example.com/..." {...register('url')} aria-invalid={!!errors.url} />
      </Field>
      <Field label="Sort order" htmlFor="pm-sort" error={errors.sort_order?.message} hint="Lower numbers appear first.">
        <Input id="pm-sort" inputMode="numeric" className="max-w-32" {...register('sort_order')} />
      </Field>
      <Controller
        control={control}
        name="is_active"
        render={({ field }) => (
          <SwitchField id="pm-active" label="Show to visitors" checked={field.value} onCheckedChange={field.onChange} />
        )}
      />
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting && <Spinner className="size-4" />} Save payment method
        </Button>
      </div>
    </form>
  )
}

export function PaymentsPage() {
  useDocumentTitle('Payment methods')
  const methods = useAllPayments()
  const invalidate = useInvalidate()

  const [editing, setEditing] = useState<PaymentMethod | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [toDelete, setToDelete] = useState<PaymentMethod | null>(null)
  const [deleting, setDeleting] = useState(false)

  const list = useMemo(() => [...(methods.data ?? [])].sort((a, b) => a.sort_order - b.sort_order), [methods.data])

  async function run(action: () => Promise<unknown>, success?: string) {
    try {
      await action()
      await invalidate.payments()
      if (success) savedToast(success)
      return true
    } catch (e) {
      toast.error(friendlyError(e))
      return false
    }
  }

  async function onSubmit(input: PaymentMethodInput) {
    setSaving(true)
    const ok = await run(
      () => (editing ? updatePaymentMethod(editing.id, input) : createPaymentMethod(input)),
      editing ? 'Payment method updated' : 'Payment method added',
    )
    setSaving(false)
    if (ok) setFormOpen(false)
  }

  async function move(index: number, to: number) {
    const updates = paymentReorderUpdates(list, index, to)
    await run(() => updatePaymentMethods(updates.map((u) => ({ id: u.id, input: { sort_order: u.sort_order } }))))
  }

  async function confirmDelete() {
    if (!toDelete) return
    setDeleting(true)
    const ok = await run(() => deletePaymentMethod(toDelete.id), 'Payment method deleted')
    setDeleting(false)
    if (ok) setToDelete(null)
  }

  return (
    <div>
      <AdminPageHeader
        title="Payment methods"
        description="The ways you accept payment, shown to visitors."
        actions={
          <Button
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            <Plus /> Add payment method
          </Button>
        }
      />

      <HelpBox title="How this works">
        <p>
          Visitors <strong>do not pay on the website</strong>. This list only tells them how you accept money (for example PayPal, or UPI for customers in India). The
          payment itself is arranged with you in the chat.
        </p>
        <p>
          Where it shows: on the product page and in the Buy window of products that have a fixed price, and as small names in the footer. Products without a price
          do not show it on the product page. Add a footer link to make the payment name clickable there.
        </p>
        <p>
          The sentence under the list ("You do not pay on this website...") and the title "We accept" can be changed in <strong>Texts</strong>.
        </p>
      </HelpBox>

      {methods.isError ? (
        <ErrorState message={friendlyError(methods.error)} onRetry={() => methods.refetch()} />
      ) : methods.isLoading ? (
        <Skeleton className="h-40" />
      ) : list.length === 0 ? (
        <EmptyState icon={<Wallet className="size-7" />} title="No payment methods" description="Add one so visitors know how they can pay." />
      ) : (
        <Card className="divide-y overflow-hidden">
          {list.map((m, i) => (
            <div key={m.id} className="flex items-center gap-3 p-3 sm:p-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                <PaymentIcon kind={m.kind} className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="truncate font-semibold">{m.label}</p>
                  {!m.is_active && <Badge variant="warning">Hidden</Badge>}
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {PAYMENT_KIND_INFO[m.kind].name}
                  {m.note ? ` · ${m.note}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap justify-end gap-0.5">
                <Button variant="ghost" size="icon" disabled={i === 0} onClick={() => void move(i, i - 1)} aria-label={`Move ${m.label} up`} title="Move up">
                  <ArrowUp />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={i === list.length - 1}
                  onClick={() => void move(i, i + 1)}
                  aria-label={`Move ${m.label} down`}
                  title="Move down"
                >
                  <ArrowDown />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => void run(() => updatePaymentMethod(m.id, { is_active: !m.is_active }))}
                  aria-label={m.is_active ? `Hide ${m.label}` : `Show ${m.label}`}
                  title={m.is_active ? 'Hide' : 'Show'}
                >
                  {m.is_active ? <EyeOff /> : <Eye />}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setEditing(m)
                    setFormOpen(true)
                  }}
                  aria-label={`Edit ${m.label}`}
                  title="Edit"
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => setToDelete(m)}
                  aria-label={`Delete ${m.label}`}
                  title="Delete"
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          ))}
        </Card>
      )}

      <Dialog open={formOpen} onOpenChange={(o) => !saving && setFormOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit payment method' : 'Add payment method'}</DialogTitle>
            <DialogDescription>Visitors see this in the "We accept" list.</DialogDescription>
          </DialogHeader>
          {formOpen && (
            <PaymentForm
              key={editing?.id ?? 'new'}
              initial={editing}
              nextSort={list.length + 1}
              submitting={saving}
              onSubmit={onSubmit}
              onCancel={() => setFormOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete "${toDelete?.label}"?`}
        description="Visitors will no longer see this payment method."
        onConfirm={() => void confirmDelete()}
        busy={deleting}
      />
    </div>
  )
}
