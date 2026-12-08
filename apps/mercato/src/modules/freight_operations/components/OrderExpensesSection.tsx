"use client"

import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@open-mercato/ui/primitives/button'
import { Input } from '@open-mercato/ui/primitives/input'
import { Textarea } from '@open-mercato/ui/primitives/textarea'
import { Checkbox } from '@open-mercato/ui/primitives/checkbox'
import { Badge } from '@open-mercato/ui/primitives/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@open-mercato/ui/primitives/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@open-mercato/ui/primitives/dialog'
import { useDialogKeyHandler } from '@open-mercato/ui/hooks/useDialogKeyHandler'
import { LoadingMessage } from '@open-mercato/ui/backend/detail'
import { flash } from '@open-mercato/ui/backend/FlashMessages'
import { apiCall, apiCallOrThrow, withScopedApiRequestHeaders } from '@open-mercato/ui/backend/utils/apiCall'
import { buildOptimisticLockHeader } from '@open-mercato/ui/backend/utils/optimisticLock'
import { useGuardedMutation } from '@open-mercato/ui/backend/injection/useGuardedMutation'
import { useT } from '@open-mercato/shared/lib/i18n/context'
import { formatFreightAmount, formatFreightDate } from './freightOptions'

const ENTITY_ID = 'freight_operations:freight_order_expense'
const CONTEXT_ID = 'freight_operations.orders.expenses'
const RESOURCE = '/api/freight_operations/orders/expenses'

const EXPENSE_KIND_VALUES = ['carrier_freight', 'appointment_slot', 'parking', 'waiting_area', 'yard_storage', 'handling', 'toll', 'other'] as const

export type ExpenseRow = {
  id: string
  orderId: string
  movementId: string | null
  kind: string
  status: string
  serviceProviderType: string
  carrierId: string | null
  vendorId: string | null
  vendorNameSnapshot: string | null
  reference: string | null
  slotNumber: string | null
  bookingReference: string | null
  reservedFrom: string | null
  reservedTo: string | null
  description: string
  serviceDate: string | null
  quantity: string
  unitAmountNet: string
  netAmount: string
  vatRate: string
  vatAmount: string
  grossAmount: string
  currencyCode: string
  isBillable: boolean
  customerChargeNet: string | null
  invoiceNumber: string | null
  invoiceDate: string | null
  invoiceAttachmentId: string | null
  apVendorInvoiceId: string | null
  position: number
  notes: string | null
  updatedAt: string | null
}

type ExpenseFormValues = {
  kind: string
  description: string
  quantity: string
  unitAmountNet: string
  vatRate: string
  serviceDate: string
  reference: string
  vendorNameSnapshot: string
  invoiceNumber: string
  isBillable: boolean
  customerChargeNet: string
  notes: string
}

function defaults(): ExpenseFormValues {
  return {
    kind: 'appointment_slot',
    description: '',
    quantity: '1',
    unitAmountNet: '',
    vatRate: '15',
    serviceDate: '',
    reference: '',
    vendorNameSnapshot: '',
    invoiceNumber: '',
    isBillable: false,
    customerChargeNet: '',
    notes: '',
  }
}

function toFormValues(row: ExpenseRow): ExpenseFormValues {
  return {
    kind: row.kind,
    description: row.description,
    quantity: row.quantity ?? '1',
    unitAmountNet: row.unitAmountNet ?? '',
    vatRate: row.vatRate ?? '15',
    serviceDate: (row.serviceDate ?? '').slice(0, 10),
    reference: row.reference ?? '',
    vendorNameSnapshot: row.vendorNameSnapshot ?? '',
    invoiceNumber: row.invoiceNumber ?? '',
    isBillable: row.isBillable,
    customerChargeNet: row.customerChargeNet ?? '',
    notes: row.notes ?? '',
  }
}

function optional(value: string): string | null {
  return value.trim().length ? value.trim() : null
}

function kindLabel(kind: string, t: ReturnType<typeof useT>): string {
  return t(`freight_operations.orders.expenses.kind.${kind}`, kind.replaceAll('_', ' '))
}

function ExpenseDialog({
  orderId,
  expense,
  open,
  onOpenChange,
  onSaved,
}: {
  orderId: string
  expense: ExpenseRow | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const t = useT()
  const [values, setValues] = React.useState<ExpenseFormValues>(defaults())
  const [error, setError] = React.useState<string | null>(null)
  const { runMutation, retryLastMutation } = useGuardedMutation<{
    formId: string
    resourceKind: string
    resourceId?: string
    retryLastMutation: () => Promise<boolean>
  }>({
    contextId: CONTEXT_ID,
    blockedMessage: t('ui.forms.flash.saveBlocked', 'Save blocked by validation'),
  })

  React.useEffect(() => {
    if (!open) return
    setValues(expense ? toFormValues(expense) : defaults())
    setError(null)
  }, [expense, open])

  const set = (patch: Partial<ExpenseFormValues>) => setValues((prev) => ({ ...prev, ...patch }))

  const submit = React.useCallback(async () => {
    const payload = {
      ...(expense ? { id: expense.id } : { orderId }),
      kind: values.kind,
      description: values.description.trim(),
      quantity: optional(values.quantity) ?? '1',
      unitAmountNet: optional(values.unitAmountNet) ?? '0',
      vatRate: optional(values.vatRate),
      serviceDate: optional(values.serviceDate),
      reference: optional(values.reference),
      vendorNameSnapshot: optional(values.vendorNameSnapshot),
      invoiceNumber: optional(values.invoiceNumber),
      isBillable: values.isBillable,
      customerChargeNet: optional(values.customerChargeNet),
      notes: optional(values.notes),
    }
    try {
      await runMutation<Awaited<ReturnType<typeof apiCallOrThrow>>>({
        operation: () => withScopedApiRequestHeaders(
          expense ? buildOptimisticLockHeader(expense.updatedAt) : {},
          () => apiCallOrThrow(RESOURCE, {
            method: expense ? 'PUT' : 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(payload),
          }, { errorMessage: t('freight_operations.orders.expenses.saveError', 'Unable to save the expense.') }),
        ),
        mutationPayload: { operation: expense ? 'expenses.update' : 'expenses.create', id: expense?.id ?? orderId },
        context: {
          formId: CONTEXT_ID,
          resourceKind: expense ? ENTITY_ID : 'freight_operations:freight_order',
          resourceId: expense?.id ?? orderId,
          retryLastMutation,
        },
      })
      flash(t('freight_operations.orders.expenses.saved', 'Expense saved.'), 'success')
      onOpenChange(false)
      onSaved()
    } catch (caught) {
      setError(caught instanceof Error && caught.message
        ? caught.message
        : t('freight_operations.orders.expenses.saveError', 'Unable to save the expense.'))
    }
  }, [expense, onOpenChange, onSaved, orderId, retryLastMutation, runMutation, t, values])

  const handleKeyDown = useDialogKeyHandler({
    onConfirm: () => { void submit() },
    onCancel: () => onOpenChange(false),
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl" onKeyDown={handleKeyDown}>
        <DialogHeader>
          <DialogTitle>
            {expense
              ? t('freight_operations.orders.expenses.form.editTitle', 'Edit expense')
              : t('freight_operations.orders.expenses.form.createTitle', 'New expense')}
          </DialogTitle>
          <DialogDescription>
            {t('freight_operations.orders.expenses.form.description', 'Appointments, parking, yard, carrier and other costs. Billable lines become customer invoice lines at close.')}
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select value={values.kind} onValueChange={(value) => set({ kind: value })}>
            <SelectTrigger aria-label={t('freight_operations.orders.expenses.fields.kind', 'Expense kind')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EXPENSE_KIND_VALUES.map((value) => (
                <SelectItem key={value} value={value}>{kindLabel(value, t)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            value={values.serviceDate}
            type="date"
            onChange={(event) => set({ serviceDate: event.target.value })}
            aria-label={t('freight_operations.orders.expenses.fields.serviceDate', 'Service date')}
          />
          <div className="sm:col-span-2">
            <Input
              value={values.description}
              onChange={(event) => set({ description: event.target.value })}
              placeholder={t('freight_operations.orders.expenses.fields.description', 'Description')}
              aria-label={t('freight_operations.orders.expenses.fields.description', 'Description')}
            />
          </div>
          <Input
            value={values.quantity}
            type="number"
            onChange={(event) => set({ quantity: event.target.value })}
            placeholder={t('freight_operations.orders.expenses.fields.quantity', 'Quantity')}
            aria-label={t('freight_operations.orders.expenses.fields.quantity', 'Quantity')}
          />
          <Input
            value={values.unitAmountNet}
            type="number"
            onChange={(event) => set({ unitAmountNet: event.target.value })}
            placeholder={t('freight_operations.orders.expenses.fields.unitAmount', 'Unit amount (net)')}
            aria-label={t('freight_operations.orders.expenses.fields.unitAmount', 'Unit amount (net)')}
          />
          <Input
            value={values.vatRate}
            type="number"
            onChange={(event) => set({ vatRate: event.target.value })}
            placeholder={t('freight_operations.orders.expenses.fields.vatRate', 'VAT rate (%)')}
            aria-label={t('freight_operations.orders.expenses.fields.vatRate', 'VAT rate (%)')}
          />
          <Input
            value={values.vendorNameSnapshot}
            onChange={(event) => set({ vendorNameSnapshot: event.target.value })}
            placeholder={t('freight_operations.orders.expenses.fields.vendor', 'Vendor')}
            aria-label={t('freight_operations.orders.expenses.fields.vendor', 'Vendor')}
          />
          <Input
            value={values.reference}
            onChange={(event) => set({ reference: event.target.value })}
            placeholder={t('freight_operations.orders.expenses.fields.reference', 'Appointment / booking reference')}
            aria-label={t('freight_operations.orders.expenses.fields.reference', 'Appointment / booking reference')}
          />
          <Input
            value={values.invoiceNumber}
            onChange={(event) => set({ invoiceNumber: event.target.value })}
            placeholder={t('freight_operations.orders.expenses.fields.invoiceNumber', 'Vendor invoice number')}
            aria-label={t('freight_operations.orders.expenses.fields.invoiceNumber', 'Vendor invoice number')}
          />
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <Checkbox
              checked={values.isBillable}
              onCheckedChange={(checked) => set({ isBillable: checked === true })}
            />
            <span>{t('freight_operations.orders.expenses.fields.billable', 'Bill this cost to the customer')}</span>
          </label>
          {values.isBillable ? (
            <Input
              value={values.customerChargeNet}
              type="number"
              onChange={(event) => set({ customerChargeNet: event.target.value })}
              placeholder={t('freight_operations.orders.expenses.fields.customerCharge', 'Customer charge (net)')}
              aria-label={t('freight_operations.orders.expenses.fields.customerCharge', 'Customer charge (net)')}
            />
          ) : null}
          <div className="sm:col-span-2">
            <Textarea
              value={values.notes}
              rows={2}
              onChange={(event) => set({ notes: event.target.value })}
              placeholder={t('freight_operations.orders.expenses.fields.notes', 'Notes')}
              aria-label={t('freight_operations.orders.expenses.fields.notes', 'Notes')}
            />
          </div>
          {error ? <p className="text-sm text-status-error-text sm:col-span-2">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('freight_operations.orders.expenses.cancel', 'Cancel')}
          </Button>
          <Button type="button" onClick={() => { void submit() }}>
            {t('freight_operations.orders.expenses.form.submit', 'Save expense')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function OrderExpensesSection({
  orderId,
  currencyCode,
  canEdit,
  onChanged,
}: {
  orderId: string
  currencyCode: string
  canEdit: boolean
  onChanged?: () => void
}) {
  const t = useT()
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<ExpenseRow | null>(null)
  const { runMutation, retryLastMutation } = useGuardedMutation<{
    formId: string
    resourceKind: string
    resourceId?: string
    retryLastMutation: () => Promise<boolean>
  }>({
    contextId: CONTEXT_ID,
    blockedMessage: t('ui.forms.flash.saveBlocked', 'Save blocked by validation'),
  })

  const query = useQuery({
    queryKey: ['freight-order-expenses', orderId],
    queryFn: async (): Promise<ExpenseRow[]> => {
      const call = await apiCall<{ items?: ExpenseRow[] }>(`${RESOURCE}?orderId=${encodeURIComponent(orderId)}`)
      return call.result?.items ?? []
    },
  })

  const refetch = React.useCallback(() => {
    void query.refetch()
    onChanged?.()
  }, [onChanged, query])

  const runAction = React.useCallback(async (expense: ExpenseRow, action: 'receive' | 'void' | 'delete') => {
    try {
      await runMutation<Awaited<ReturnType<typeof apiCallOrThrow>>>({
        operation: () => withScopedApiRequestHeaders(
          buildOptimisticLockHeader(expense.updatedAt),
          () => action === 'delete'
            ? apiCallOrThrow(RESOURCE, {
                method: 'DELETE',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ id: expense.id }),
              }, { errorMessage: t('freight_operations.orders.expenses.actionError', 'Unable to update the expense.') })
            : apiCallOrThrow(`${RESOURCE}/${action}`, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ id: expense.id }),
              }, { errorMessage: t('freight_operations.orders.expenses.actionError', 'Unable to update the expense.') }),
        ),
        mutationPayload: { operation: `expenses.${action}`, id: expense.id, updatedAt: expense.updatedAt },
        context: { formId: CONTEXT_ID, resourceKind: ENTITY_ID, resourceId: expense.id, retryLastMutation },
      })
      flash(t('freight_operations.orders.expenses.actionSaved', 'Expense updated.'), 'success')
      refetch()
    } catch (caught) {
      flash(caught instanceof Error && caught.message
        ? caught.message
        : t('freight_operations.orders.expenses.actionError', 'Unable to update the expense.'), 'error')
    }
  }, [refetch, retryLastMutation, runMutation, t])

  const rows = query.data ?? []

  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">
          {t('freight_operations.orders.expenses.sectionTitle', 'Expenses, appointments and reservations')}
        </h2>
        {canEdit ? (
          <Button type="button" size="sm" variant="outline" onClick={() => { setEditing(null); setDialogOpen(true) }}>
            {t('freight_operations.orders.expenses.add', 'Add expense')}
          </Button>
        ) : null}
      </div>

      {query.isLoading ? (
        <LoadingMessage label={t('freight_operations.orders.expenses.loading', 'Loading expenses…')} />
      ) : query.isError ? (
        <p className="text-sm text-destructive">
          {t('freight_operations.orders.expenses.loadError', 'Could not load the expenses.')}
        </p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t('freight_operations.orders.expenses.empty', 'No expenses recorded yet.')}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-start text-muted-foreground">
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.expenses.columns.kind', 'Kind')}</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.expenses.columns.description', 'Description')}</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.expenses.columns.vendor', 'Vendor')}</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.expenses.columns.date', 'Date')}</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.expenses.columns.gross', 'Gross')}</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.expenses.columns.status', 'Status')}</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.expenses.columns.actions', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-border/60 align-top">
                  <td className="py-2">{kindLabel(row.kind, t)}</td>
                  <td className="py-2">
                    {row.description}
                    {row.isBillable ? (
                      <>
                        <Badge variant="secondary" className="ms-2">
                          {t('freight_operations.orders.expenses.billable', 'Billable')}
                        </Badge>
                      </>
                    ) : null}
                  </td>
                  <td className="py-2">{row.vendorNameSnapshot ?? '—'}</td>
                  <td className="py-2">{formatFreightDate(row.serviceDate)}</td>
                  <td className="py-2">{formatFreightAmount(row.grossAmount, row.currencyCode || currencyCode)}</td>
                  <td className="py-2">
                    <Badge variant={row.status === 'void' ? 'secondary' : row.status === 'received' ? 'default' : 'outline'}>
                      {t(`freight_operations.orders.expenses.status.${row.status}`, row.status)}
                    </Badge>
                  </td>
                  <td className="py-2">
                    <div className="flex flex-wrap gap-1">
                      {(row.status === 'planned' || row.status === 'received') && canEdit ? (
                        <Button size="sm" variant="outline" onClick={() => { setEditing(row); setDialogOpen(true) }}>
                          {t('freight_operations.orders.expenses.actions.edit', 'Edit')}
                        </Button>
                      ) : null}
                      {row.status === 'planned' && canEdit ? (
                        <Button size="sm" onClick={() => { void runAction(row, 'receive') }}>
                          {t('freight_operations.orders.expenses.actions.receive', 'Receive')}
                        </Button>
                      ) : null}
                      {(row.status === 'planned' || row.status === 'received') && canEdit ? (
                        <Button size="sm" variant="outline" onClick={() => { void runAction(row, 'void') }}>
                          {t('freight_operations.orders.expenses.actions.void', 'Void')}
                        </Button>
                      ) : null}
                      {row.status === 'planned' && canEdit ? (
                        <Button size="sm" variant="outline" onClick={() => { void runAction(row, 'delete') }}>
                          {t('freight_operations.orders.expenses.actions.delete', 'Delete')}
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ExpenseDialog
        orderId={orderId}
        expense={editing}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onSaved={refetch}
      />
    </section>
  )
}
