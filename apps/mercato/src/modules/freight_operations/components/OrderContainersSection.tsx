"use client"

import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@open-mercato/ui/primitives/button'
import { Input } from '@open-mercato/ui/primitives/input'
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
import { computeBillableWeightKg, computeContainerPayloadKg, sumContainerTareKg } from '../lib/containerWeight'
import { useContainerTypeOptions } from './freightOptions'

const ENTITY_ID = 'freight_operations:freight_order'
const CONTEXT_ID = 'freight_operations.orders.containers'

export type OrderContainerRow = {
  id: string
  containerTypeId: string | null
  containerTypeSnapshot: Record<string, unknown> | null
  containerNumber: string | null
  sealNumber: string | null
  tareWeightKg: string | null
  grossWeightKg: string | null
  payloadWeightKg: string | null
  source: string
  position: number
  notes: string | null
  updatedAt: string | null
}

type ContainersResponse = {
  items: OrderContainerRow[]
  containerTareTotalKg: string
  billableWeightKg: string | null
  shipmentWeightKg: string | null
  includeContainerTare: boolean
  billableWeightOverrideKg: string | null
  updatedAt: string | null
}

type ContainerDraft = {
  id: string
  containerTypeId: string
  containerNumber: string
  sealNumber: string
  tareWeightKg: string
  grossWeightKg: string
}

function buildDraft(): ContainerDraft {
  return {
    id: `container-${Math.random().toString(36).slice(2, 10)}`,
    containerTypeId: '',
    containerNumber: '',
    sealNumber: '',
    tareWeightKg: '',
    grossWeightKg: '',
  }
}

function toDrafts(rows: OrderContainerRow[]): ContainerDraft[] {
  return rows.map((row) => ({
    id: row.id,
    containerTypeId: row.containerTypeId ?? '',
    containerNumber: row.containerNumber ?? '',
    sealNumber: row.sealNumber ?? '',
    tareWeightKg: row.tareWeightKg ?? '',
    grossWeightKg: row.grossWeightKg ?? '',
  }))
}

function weightLabel(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  const parsed = Number(value)
  return Number.isFinite(parsed) ? `${parsed.toLocaleString('en-US', { maximumFractionDigits: 3 })} kg` : value
}

function ContainerEditorDialog({
  orderId,
  data,
  open,
  onOpenChange,
  onSaved,
}: {
  orderId: string
  data: ContainersResponse
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const t = useT()
  const { types, byId: typesById, options: typeOptions } = useContainerTypeOptions()
  const [drafts, setDrafts] = React.useState<ContainerDraft[]>([])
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
    setDrafts(data.items.length ? toDrafts(data.items) : [buildDraft()])
    setError(null)
  }, [open, data.items])

  const updateDraft = React.useCallback((id: string, patch: Partial<ContainerDraft>) => {
    setDrafts((prev) => prev.map((draft) => (draft.id === id ? { ...draft, ...patch } : draft)))
  }, [])

  const selectType = React.useCallback((id: string, typeId: string) => {
    const type = typesById.get(typeId)
    setDrafts((prev) => prev.map((draft) => {
      if (draft.id !== id) return draft
      const tare = draft.tareWeightKg.trim().length ? draft.tareWeightKg : (type?.tareWeightKg ?? '')
      return { ...draft, containerTypeId: typeId, tareWeightKg: tare }
    }))
  }, [typesById])

  const containerTareTotalKg = React.useMemo(() => sumContainerTareKg(drafts), [drafts])
  const previewBillableWeightKg = React.useMemo(
    () => computeBillableWeightKg({
      shipmentWeightKg: data.shipmentWeightKg,
      containerTareTotalKg,
      includeContainerTare: data.includeContainerTare,
      overrideKg: data.billableWeightOverrideKg,
    }),
    [containerTareTotalKg, data.billableWeightOverrideKg, data.includeContainerTare, data.shipmentWeightKg],
  )

  const submit = React.useCallback(async () => {
    try {
      await runMutation<Awaited<ReturnType<typeof apiCallOrThrow>>>({
        operation: () => withScopedApiRequestHeaders(
          buildOptimisticLockHeader(data.updatedAt),
          () => apiCallOrThrow('/api/freight_operations/orders/containers', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              id: orderId,
              containers: drafts.map((draft, index) => ({
                containerTypeId: draft.containerTypeId || null,
                containerTypeSnapshot: draft.containerTypeId
                  ? (() => {
                      const type = typesById.get(draft.containerTypeId)
                      return type ? {
                        id: type.id,
                        code: type.code,
                        name: type.name,
                        tareWeightKg: type.tareWeightKg,
                      } : null
                    })()
                  : null,
                containerNumber: draft.containerNumber.trim() || null,
                sealNumber: draft.sealNumber.trim() || null,
                tareWeightKg: draft.tareWeightKg.trim() || null,
                grossWeightKg: draft.grossWeightKg.trim() || null,
                position: index,
              })),
            }),
          }, { errorMessage: t('freight_operations.orders.containers.saveError', 'Unable to save the containers.') }),
        ),
        mutationPayload: { operation: 'orders.containers.replace', id: orderId, updatedAt: data.updatedAt },
        context: { formId: CONTEXT_ID, resourceKind: ENTITY_ID, resourceId: orderId, retryLastMutation },
      })
      flash(t('freight_operations.orders.containers.saved', 'Containers saved.'), 'success')
      onOpenChange(false)
      onSaved()
    } catch (caught) {
      setError(caught instanceof Error && caught.message
        ? caught.message
        : t('freight_operations.orders.containers.saveError', 'Unable to save the containers.'))
    }
  }, [data.updatedAt, drafts, onOpenChange, onSaved, orderId, retryLastMutation, runMutation, t, typesById])

  const handleKeyDown = useDialogKeyHandler({
    onConfirm: () => { void submit() },
    onCancel: () => onOpenChange(false),
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl" onKeyDown={handleKeyDown}>
        <DialogHeader>
          <DialogTitle>{t('freight_operations.orders.containers.dialogTitle', 'Order containers')}</DialogTitle>
          <DialogDescription>
            {t(
              'freight_operations.orders.containers.dialogDescription',
              'Saving replaces the container set. Tare weights recalculate the billable shipment weight.',
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          {drafts.map((draft, index) => {
            const payload = computeContainerPayloadKg({
              tareWeightKg: draft.tareWeightKg,
              grossWeightKg: draft.grossWeightKg,
            })
            return (
              <div key={draft.id} className="grid grid-cols-1 gap-2 rounded-lg border border-border p-3 sm:grid-cols-12 sm:items-center">
                <div className="sm:col-span-3">
                  <Select value={draft.containerTypeId} onValueChange={(value) => selectType(draft.id, value)}>
                    <SelectTrigger aria-label={t('freight_operations.orders.containers.type', 'Container type')}>
                      <SelectValue placeholder={t('freight_operations.orders.containers.type', 'Container type')} />
                    </SelectTrigger>
                    <SelectContent>
                      {typeOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Input
                    value={draft.containerNumber}
                    onChange={(event) => updateDraft(draft.id, { containerNumber: event.target.value.toUpperCase() })}
                    placeholder={t('freight_operations.orders.containers.number', 'Container no.')}
                    aria-label={t('freight_operations.orders.containers.number', 'Container no.')}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    value={draft.sealNumber}
                    onChange={(event) => updateDraft(draft.id, { sealNumber: event.target.value })}
                    placeholder={t('freight_operations.orders.containers.seal', 'Seal')}
                    aria-label={t('freight_operations.orders.containers.seal', 'Seal')}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    type="number"
                    value={draft.tareWeightKg}
                    onChange={(event) => updateDraft(draft.id, { tareWeightKg: event.target.value })}
                    placeholder={t('freight_operations.orders.containers.tare', 'Tare (kg)')}
                    aria-label={t('freight_operations.orders.containers.tare', 'Tare (kg)')}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    type="number"
                    value={draft.grossWeightKg}
                    onChange={(event) => updateDraft(draft.id, { grossWeightKg: event.target.value })}
                    placeholder={t('freight_operations.orders.containers.gross', 'Gross (kg)')}
                    aria-label={t('freight_operations.orders.containers.gross', 'Gross (kg)')}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 sm:col-span-1 sm:justify-end">
                  <span className="text-xs text-muted-foreground">
                    {payload ? `${Number(payload).toLocaleString('en-US')} kg` : ''}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={drafts.length <= 1}
                    onClick={() => setDrafts((prev) => prev.filter((entry) => entry.id !== draft.id))}
                    aria-label={t('freight_operations.orders.containers.remove', 'Remove container')}
                  >
                    ×
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground sm:col-span-12">
                  {t('freight_operations.orders.containers.position', 'Position {position}', { position: index + 1 })}
                </p>
              </div>
            )
          })}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            <Button type="button" variant="outline" size="sm" onClick={() => setDrafts((prev) => [...prev, buildDraft()])}>
              {t('freight_operations.orders.containers.add', 'Add container')}
            </Button>
            <div className="flex flex-col items-end gap-1 text-sm text-muted-foreground">
              <span>{t('freight_operations.orders.containers.tareTotal', 'Container tare total: {weight}', { weight: weightLabel(containerTareTotalKg) })}</span>
              <span>{t('freight_operations.orders.containers.billablePreview', 'Billable weight: {weight}', { weight: weightLabel(previewBillableWeightKg) })}</span>
            </div>
          </div>

          {error ? <p className="text-sm text-status-error-text">{error}</p> : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('freight_operations.orders.containers.cancel', 'Cancel')}
          </Button>
          <Button type="button" onClick={() => { void submit() }}>
            {t('freight_operations.orders.containers.submit', 'Save containers')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function OrderContainersSection({
  orderId,
  canEdit,
  onChanged,
}: {
  orderId: string
  canEdit: boolean
  onChanged?: () => void
}) {
  const t = useT()
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const query = useQuery({
    queryKey: ['freight-order-containers', orderId],
    queryFn: async (): Promise<ContainersResponse | null> => {
      const call = await apiCall<ContainersResponse>(
        `/api/freight_operations/orders/containers?orderId=${encodeURIComponent(orderId)}`,
      )
      return call.result ?? null
    },
  })

  const data = query.data ?? null
  const refetch = React.useCallback(() => {
    void query.refetch()
    onChanged?.()
  }, [onChanged, query])

  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">
          {t('freight_operations.orders.containers.sectionTitle', 'Containers')}
        </h2>
        {canEdit ? (
          <Button type="button" size="sm" variant="outline" onClick={() => setDialogOpen(true)}>
            {t('freight_operations.orders.containers.edit', 'Edit containers')}
          </Button>
        ) : null}
      </div>

      {query.isLoading ? (
        <LoadingMessage label={t('freight_operations.orders.containers.loading', 'Loading containers…')} />
      ) : query.isError || !data ? (
        <p className="text-sm text-destructive">
          {t('freight_operations.orders.containers.loadError', 'Could not load the containers.')}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {data.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t('freight_operations.orders.containers.empty', 'No containers recorded yet.')}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-start text-muted-foreground">
                    <th className="py-2 text-start font-medium">{t('freight_operations.orders.containers.type', 'Type')}</th>
                    <th className="py-2 text-start font-medium">{t('freight_operations.orders.containers.number', 'Container no.')}</th>
                    <th className="py-2 text-start font-medium">{t('freight_operations.orders.containers.seal', 'Seal')}</th>
                    <th className="py-2 text-start font-medium">{t('freight_operations.orders.containers.tare', 'Tare')}</th>
                    <th className="py-2 text-start font-medium">{t('freight_operations.orders.containers.gross', 'Gross')}</th>
                    <th className="py-2 text-start font-medium">{t('freight_operations.orders.containers.payload', 'Payload')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((row) => {
                    const snapshot = row.containerTypeSnapshot ?? {}
                    const typeLabel = [snapshot.code, snapshot.name].filter(Boolean).join(' · ')
                    return (
                      <tr key={row.id} className="border-b border-border/60">
                        <td className="py-2">{typeLabel || '—'}</td>
                        <td className="py-2">{row.containerNumber ?? '—'}</td>
                        <td className="py-2">{row.sealNumber ?? '—'}</td>
                        <td className="py-2">{weightLabel(row.tareWeightKg)}</td>
                        <td className="py-2">{weightLabel(row.grossWeightKg)}</td>
                        <td className="py-2">{weightLabel(row.payloadWeightKg)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap gap-6 border-t border-border pt-3 text-sm text-muted-foreground">
            <span>{t('freight_operations.orders.containers.tareTotal', 'Container tare total: {weight}', { weight: weightLabel(data.containerTareTotalKg) })}</span>
            <span>{t('freight_operations.orders.containers.billableWeight', 'Billable weight: {weight}', { weight: weightLabel(data.billableWeightKg) })}</span>
            <span>{t('freight_operations.orders.containers.shipmentWeight', 'Shipment weight: {weight}', { weight: weightLabel(data.shipmentWeightKg) })}</span>
          </div>
        </div>
      )}

      {data ? (
        <ContainerEditorDialog
          orderId={orderId}
          data={data}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          onSaved={refetch}
        />
      ) : null}
    </section>
  )
}
