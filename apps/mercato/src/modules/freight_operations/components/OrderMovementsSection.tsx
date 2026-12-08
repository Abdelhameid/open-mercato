"use client"

import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@open-mercato/ui/primitives/button'
import { Input } from '@open-mercato/ui/primitives/input'
import { Textarea } from '@open-mercato/ui/primitives/textarea'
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
import {
  ASSIGNMENT_MODE_FALLBACKS,
  ASSIGNMENT_MODE_VALUES,
  MOVEMENT_STATUS_FALLBACKS,
  ORDER_LEG_TYPE_FALLBACKS,
  ORDER_LEG_TYPE_VALUES,
} from '../lib/freightEnums'
import { useCarrierOptions, useTransportReference } from './freightOptions'
import { fromDateTimeLocal, toDateTimeLocal } from './FreightOrderForm'

const ENTITY_ID = 'freight_operations:freight_order_movement'
const CONTEXT_ID = 'freight_operations.orders.movements'
const RESOURCE = '/api/freight_operations/orders/movements'

export type MovementRow = {
  id: string
  orderId: string
  sequence: number
  legType: string
  status: string
  origin: string
  destination: string
  originPortId: string | null
  originSnapshot: Record<string, unknown> | null
  destinationPortId: string | null
  destinationSnapshot: Record<string, unknown> | null
  plannedStartAt: string | null
  plannedEndAt: string | null
  actualStartAt: string | null
  actualEndAt: string | null
  assignmentMode: string
  vehicleId: string | null
  driverId: string | null
  vehicleSnapshot: Record<string, unknown> | null
  driverSnapshot: Record<string, unknown> | null
  transportTripId: string | null
  carrierId: string | null
  carrierSnapshot: Record<string, unknown> | null
  carrierDriverName: string | null
  carrierVehiclePlate: string | null
  distanceKm: string | null
  subcontractCostNet: string | null
  subcontractVatRate: string | null
  carrierInvoiceNumber: string | null
  carrierApInvoiceId: string | null
  freightRevenueNet: string | null
  commissionExcluded: boolean
  podDocumentId: string | null
  podReference: string | null
  podReceivedAt: string | null
  podReceivedByName: string | null
  notes: string | null
  updatedAt: string | null
}

type MovementFormValues = {
  legType: string
  origin: string
  destination: string
  plannedStartAt: string
  plannedEndAt: string
  distanceKm: string
  notes: string
}

function defaults(): MovementFormValues {
  return {
    legType: 'port_to_yard',
    origin: '',
    destination: '',
    plannedStartAt: '',
    plannedEndAt: '',
    distanceKm: '',
    notes: '',
  }
}

function toFormValues(row: MovementRow): MovementFormValues {
  return {
    legType: row.legType || 'other',
    origin: row.origin,
    destination: row.destination,
    plannedStartAt: toDateTimeLocal(row.plannedStartAt),
    plannedEndAt: toDateTimeLocal(row.plannedEndAt),
    distanceKm: row.distanceKm ?? '',
    notes: row.notes ?? '',
  }
}

function optional(value: string): string | null {
  return value.trim().length ? value.trim() : null
}

function statusVariant(status: string): 'default' | 'secondary' | 'outline' {
  if (status === 'completed') return 'default'
  if (status === 'cancelled') return 'secondary'
  if (status === 'planned') return 'outline'
  return 'default'
}

function resourceLabel(row: MovementRow): string {
  if (row.assignmentMode === 'subcontracted') {
    const carrier = row.carrierSnapshot ?? {}
    const name = [carrier.code, carrier.name].filter(Boolean).join(' · ') || row.carrierId || ''
    return [name, row.carrierDriverName, row.carrierVehiclePlate].filter(Boolean).join(' / ')
  }
  const vehicle = row.vehicleSnapshot ?? {}
  const driver = row.driverSnapshot ?? {}
  const plate = [vehicle.plateNumber, vehicle.make, vehicle.model].filter(Boolean).join(' ')
  return [driver.fullName, plate].filter(Boolean).join(' / ')
}

function MovementFormDialog({
  orderId,
  movement,
  open,
  onOpenChange,
  onSaved,
}: {
  orderId: string
  movement: MovementRow | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const t = useT()
  const [values, setValues] = React.useState<MovementFormValues>(defaults())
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
    setValues(movement ? toFormValues(movement) : defaults())
    setError(null)
  }, [movement, open])

  const set = (patch: Partial<MovementFormValues>) => setValues((prev) => ({ ...prev, ...patch }))

  const submit = React.useCallback(async () => {
    const payload = {
      ...(movement ? { id: movement.id } : { orderId }),
      legType: values.legType,
      origin: values.origin.trim(),
      destination: values.destination.trim(),
      ...(values.plannedStartAt ? { plannedStartAt: fromDateTimeLocal(values.plannedStartAt) } : { plannedStartAt: null }),
      ...(values.plannedEndAt ? { plannedEndAt: fromDateTimeLocal(values.plannedEndAt) } : { plannedEndAt: null }),
      distanceKm: optional(values.distanceKm),
      notes: optional(values.notes),
    }
    try {
      await runMutation<Awaited<ReturnType<typeof apiCallOrThrow>>>({
        operation: () => withScopedApiRequestHeaders(
          movement ? buildOptimisticLockHeader(movement.updatedAt) : {},
          () => apiCallOrThrow(RESOURCE, {
            method: movement ? 'PUT' : 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(payload),
          }, { errorMessage: t('freight_operations.orders.movements.saveError', 'Unable to save the movement.') }),
        ),
        mutationPayload: { operation: movement ? 'movements.update' : 'movements.create', id: movement?.id ?? orderId },
        context: {
          formId: CONTEXT_ID,
          resourceKind: movement ? ENTITY_ID : 'freight_operations:freight_order',
          resourceId: movement?.id ?? orderId,
          retryLastMutation,
        },
      })
      flash(t('freight_operations.orders.movements.saved', 'Movement saved.'), 'success')
      onOpenChange(false)
      onSaved()
    } catch (caught) {
      setError(caught instanceof Error && caught.message
        ? caught.message
        : t('freight_operations.orders.movements.saveError', 'Unable to save the movement.'))
    }
  }, [movement, onOpenChange, onSaved, orderId, retryLastMutation, runMutation, t, values])

  const handleKeyDown = useDialogKeyHandler({
    onConfirm: () => { void submit() },
    onCancel: () => onOpenChange(false),
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl" onKeyDown={handleKeyDown}>
        <DialogHeader>
          <DialogTitle>
            {movement
              ? t('freight_operations.orders.movements.form.editTitle', 'Edit movement')
              : t('freight_operations.orders.movements.form.createTitle', 'New movement')}
          </DialogTitle>
          <DialogDescription>
            {t('freight_operations.orders.movements.form.description', 'A movement is one leg with one assigned resource.')}
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select value={values.legType} onValueChange={(value) => set({ legType: value })}>
            <SelectTrigger aria-label={t('freight_operations.orders.movements.fields.legType', 'Leg type')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ORDER_LEG_TYPE_VALUES.map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`freight_operations.orders.movements.leg_type.${value}`, ORDER_LEG_TYPE_FALLBACKS[value] ?? value)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            value={values.distanceKm}
            type="number"
            onChange={(event) => set({ distanceKm: event.target.value })}
            placeholder={t('freight_operations.orders.movements.fields.distance', 'Distance (km)')}
            aria-label={t('freight_operations.orders.movements.fields.distance', 'Distance (km)')}
          />
          <Input
            value={values.origin}
            onChange={(event) => set({ origin: event.target.value })}
            placeholder={t('freight_operations.orders.movements.fields.origin', 'Origin')}
            aria-label={t('freight_operations.orders.movements.fields.origin', 'Origin')}
          />
          <Input
            value={values.destination}
            onChange={(event) => set({ destination: event.target.value })}
            placeholder={t('freight_operations.orders.movements.fields.destination', 'Destination')}
            aria-label={t('freight_operations.orders.movements.fields.destination', 'Destination')}
          />
          <Input
            value={values.plannedStartAt}
            type="datetime-local"
            onChange={(event) => set({ plannedStartAt: event.target.value })}
            aria-label={t('freight_operations.orders.movements.fields.plannedStart', 'Planned start')}
          />
          <Input
            value={values.plannedEndAt}
            type="datetime-local"
            onChange={(event) => set({ plannedEndAt: event.target.value })}
            aria-label={t('freight_operations.orders.movements.fields.plannedEnd', 'Planned end')}
          />
          <div className="sm:col-span-2">
            <Textarea
              value={values.notes}
              rows={2}
              onChange={(event) => set({ notes: event.target.value })}
              placeholder={t('freight_operations.orders.movements.fields.notes', 'Notes')}
              aria-label={t('freight_operations.orders.movements.fields.notes', 'Notes')}
            />
          </div>
          {error ? <p className="text-sm text-status-error-text sm:col-span-2">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('freight_operations.orders.movements.cancel', 'Cancel')}
          </Button>
          <Button type="button" onClick={() => { void submit() }}>
            {t('freight_operations.orders.movements.form.submit', 'Save movement')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function AssignMovementDialog({
  movement,
  open,
  onOpenChange,
  onSaved,
}: {
  movement: MovementRow | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const t = useT()
  const { vehicleOptions, driverOptions } = useTransportReference()
  const { options: carrierOptions } = useCarrierOptions()
  const [mode, setMode] = React.useState('own_fleet')
  const [vehicleId, setVehicleId] = React.useState('')
  const [driverId, setDriverId] = React.useState('')
  const [carrierId, setCarrierId] = React.useState('')
  const [carrierDriverName, setCarrierDriverName] = React.useState('')
  const [carrierVehiclePlate, setCarrierVehiclePlate] = React.useState('')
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
    if (!open || !movement) return
    setMode(movement.assignmentMode || 'own_fleet')
    setVehicleId(movement.vehicleId ?? '')
    setDriverId(movement.driverId ?? '')
    setCarrierId(movement.carrierId ?? '')
    setCarrierDriverName(movement.carrierDriverName ?? '')
    setCarrierVehiclePlate(movement.carrierVehiclePlate ?? '')
    setError(null)
  }, [movement, open])

  const submit = React.useCallback(async () => {
    if (!movement) return
    try {
      await runMutation<Awaited<ReturnType<typeof apiCallOrThrow>>>({
        operation: () => withScopedApiRequestHeaders(
          buildOptimisticLockHeader(movement.updatedAt),
          () => apiCallOrThrow(`${RESOURCE}/assign`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              id: movement.id,
              assignmentMode: mode,
              ...(mode === 'own_fleet'
                ? { vehicleId, driverId }
                : { carrierId, carrierDriverName: optional(carrierDriverName), carrierVehiclePlate: optional(carrierVehiclePlate) }),
            }),
          }, { errorMessage: t('freight_operations.orders.movements.assignError', 'Unable to assign the movement.') }),
        ),
        mutationPayload: { operation: 'movements.assign', id: movement.id, updatedAt: movement.updatedAt },
        context: { formId: CONTEXT_ID, resourceKind: ENTITY_ID, resourceId: movement.id, retryLastMutation },
      })
      flash(t('freight_operations.orders.movements.assigned', 'Movement assigned.'), 'success')
      onOpenChange(false)
      onSaved()
    } catch (caught) {
      setError(caught instanceof Error && caught.message
        ? caught.message
        : t('freight_operations.orders.movements.assignError', 'Unable to assign the movement.'))
    }
  }, [carrierDriverName, carrierId, carrierVehiclePlate, driverId, mode, movement, onOpenChange, onSaved, retryLastMutation, runMutation, t, vehicleId])

  const handleKeyDown = useDialogKeyHandler({
    onConfirm: () => { void submit() },
    onCancel: () => onOpenChange(false),
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl" onKeyDown={handleKeyDown}>
        <DialogHeader>
          <DialogTitle>{t('freight_operations.orders.movements.assignTitle', 'Assign movement')}</DialogTitle>
          <DialogDescription>
            {t('freight_operations.orders.movements.assignDescription', 'Use an own-fleet vehicle and driver, or subcontract the leg to a carrier.')}
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select value={mode} onValueChange={setMode}>
            <SelectTrigger aria-label={t('freight_operations.orders.movements.fields.mode', 'Assignment mode')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ASSIGNMENT_MODE_VALUES.map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`freight_operations.orders.movements.mode.${value}`, ASSIGNMENT_MODE_FALLBACKS[value] ?? value)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {mode === 'own_fleet' ? (
            <>
              <Select value={vehicleId} onValueChange={setVehicleId}>
                <SelectTrigger aria-label={t('freight_operations.orders.movements.fields.vehicle', 'Vehicle')}>
                  <SelectValue placeholder={t('freight_operations.orders.movements.fields.vehicle', 'Vehicle')} />
                </SelectTrigger>
                <SelectContent>
                  {vehicleOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={driverId} onValueChange={setDriverId}>
                <SelectTrigger aria-label={t('freight_operations.orders.movements.fields.driver', 'Driver')}>
                  <SelectValue placeholder={t('freight_operations.orders.movements.fields.driver', 'Driver')} />
                </SelectTrigger>
                <SelectContent>
                  {driverOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </>
          ) : (
            <>
              <Select value={carrierId} onValueChange={setCarrierId}>
                <SelectTrigger aria-label={t('freight_operations.orders.movements.fields.carrier', 'Carrier')}>
                  <SelectValue placeholder={t('freight_operations.orders.movements.fields.carrier', 'Carrier')} />
                </SelectTrigger>
                <SelectContent>
                  {carrierOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                value={carrierDriverName}
                onChange={(event) => setCarrierDriverName(event.target.value)}
                placeholder={t('freight_operations.orders.movements.fields.carrierDriver', 'Carrier driver')}
                aria-label={t('freight_operations.orders.movements.fields.carrierDriver', 'Carrier driver')}
              />
              <Input
                value={carrierVehiclePlate}
                onChange={(event) => setCarrierVehiclePlate(event.target.value.toUpperCase())}
                placeholder={t('freight_operations.orders.movements.fields.carrierPlate', 'Carrier vehicle plate')}
                aria-label={t('freight_operations.orders.movements.fields.carrierPlate', 'Carrier vehicle plate')}
              />
            </>
          )}
          {error ? <p className="text-sm text-status-error-text sm:col-span-2">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('freight_operations.orders.movements.cancel', 'Cancel')}
          </Button>
          <Button
            type="button"
            disabled={mode === 'own_fleet' ? (!vehicleId || !driverId) : !carrierId}
            onClick={() => { void submit() }}
          >
            {t('freight_operations.orders.movements.assignSubmit', 'Assign')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DeliverMovementDialog({
  movement,
  open,
  onOpenChange,
  onDeliver,
}: {
  movement: MovementRow | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onDeliver: (podReference: string) => Promise<boolean>
}) {
  const t = useT()
  const [podReference, setPodReference] = React.useState('')
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    setPodReference(movement?.podReference ?? '')
  }, [movement, open])

  const submit = React.useCallback(async () => {
    setBusy(true)
    try {
      const ok = await onDeliver(podReference)
      if (ok) onOpenChange(false)
    } finally {
      setBusy(false)
    }
  }, [onDeliver, onOpenChange, podReference])

  const handleKeyDown = useDialogKeyHandler({
    onConfirm: () => { void submit() },
    onCancel: () => onOpenChange(false),
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" onKeyDown={handleKeyDown}>
        <DialogHeader>
          <DialogTitle>{t('freight_operations.orders.movements.deliverTitle', 'Record movement delivery')}</DialogTitle>
          <DialogDescription>
            {t('freight_operations.orders.movements.deliverDescription', 'Record a POD reference or document reference for this leg.')}
          </DialogDescription>
        </DialogHeader>
        <Input
          value={podReference}
          onChange={(event) => setPodReference(event.target.value)}
          placeholder={t('freight_operations.orders.movements.fields.podReference', 'POD reference')}
          aria-label={t('freight_operations.orders.movements.fields.podReference', 'POD reference')}
        />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('freight_operations.orders.movements.cancel', 'Cancel')}
          </Button>
          <Button type="button" disabled={busy} onClick={() => { void submit() }}>
            {t('freight_operations.orders.movements.actions.deliver', 'Deliver')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function OrderMovementsSection({
  orderId,
  canEdit,
  onChanged,
}: {
  orderId: string
  canEdit: boolean
  onChanged?: () => void
}) {
  const t = useT()
  const [formOpen, setFormOpen] = React.useState(false)
  const [assignOpen, setAssignOpen] = React.useState(false)
  const [deliverOpen, setDeliverOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<MovementRow | null>(null)
  const [assigning, setAssigning] = React.useState<MovementRow | null>(null)
  const [delivering, setDelivering] = React.useState<MovementRow | null>(null)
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
    queryKey: ['freight-order-movements', orderId],
    queryFn: async (): Promise<MovementRow[]> => {
      const call = await apiCall<{ items?: MovementRow[] }>(`${RESOURCE}?orderId=${encodeURIComponent(orderId)}`)
      return call.result?.items ?? []
    },
  })

  const refetch = React.useCallback(() => {
    void query.refetch()
    onChanged?.()
  }, [onChanged, query])

  const runAction = React.useCallback(async (
    movement: MovementRow,
    action: string,
    payload: Record<string, unknown> = {},
  ): Promise<boolean> => {
    try {
      await runMutation<Awaited<ReturnType<typeof apiCallOrThrow>>>({
        operation: () => withScopedApiRequestHeaders(
          buildOptimisticLockHeader(movement.updatedAt),
          () => apiCallOrThrow(`${RESOURCE}/${action}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ id: movement.id, ...payload }),
          }, { errorMessage: t('freight_operations.orders.movements.actionError', 'Unable to update the movement.') }),
        ),
        mutationPayload: { operation: `movements.${action}`, id: movement.id, updatedAt: movement.updatedAt },
        context: { formId: CONTEXT_ID, resourceKind: ENTITY_ID, resourceId: movement.id, retryLastMutation },
      })
      flash(t('freight_operations.orders.movements.actionSaved', 'Movement updated.'), 'success')
      refetch()
      return true
    } catch (caught) {
      flash(caught instanceof Error && caught.message
        ? caught.message
        : t('freight_operations.orders.movements.actionError', 'Unable to update the movement.'), 'error')
      return false
    }
  }, [refetch, retryLastMutation, runMutation, t])

  const removeMovement = React.useCallback(async (movement: MovementRow) => {
    try {
      await runMutation<Awaited<ReturnType<typeof apiCallOrThrow>>>({
        operation: () => withScopedApiRequestHeaders(
          buildOptimisticLockHeader(movement.updatedAt),
          () => apiCallOrThrow(RESOURCE, {
            method: 'DELETE',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ id: movement.id }),
          }, { errorMessage: t('freight_operations.orders.movements.deleteError', 'Unable to delete the movement.') }),
        ),
        mutationPayload: { operation: 'movements.delete', id: movement.id, updatedAt: movement.updatedAt },
        context: { formId: CONTEXT_ID, resourceKind: ENTITY_ID, resourceId: movement.id, retryLastMutation },
      })
      flash(t('freight_operations.orders.movements.deleted', 'Movement deleted.'), 'success')
      refetch()
    } catch (caught) {
      flash(caught instanceof Error && caught.message
        ? caught.message
        : t('freight_operations.orders.movements.deleteError', 'Unable to delete the movement.'), 'error')
    }
  }, [refetch, retryLastMutation, runMutation, t])

  const rows = query.data ?? []

  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">
          {t('freight_operations.orders.movements.sectionTitle', 'Movements')}
        </h2>
        {canEdit ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => { setEditing(null); setFormOpen(true) }}
          >
            {t('freight_operations.orders.movements.add', 'Add movement')}
          </Button>
        ) : null}
      </div>

      {query.isLoading ? (
        <LoadingMessage label={t('freight_operations.orders.movements.loading', 'Loading movements…')} />
      ) : query.isError ? (
        <p className="text-sm text-destructive">
          {t('freight_operations.orders.movements.loadError', 'Could not load the movements.')}
        </p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t('freight_operations.orders.movements.empty', 'No movements planned yet.')}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-start text-muted-foreground">
                <th className="py-2 text-start font-medium">#</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.movements.columns.leg', 'Leg')}</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.movements.columns.route', 'Route')}</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.movements.columns.resource', 'Resource')}</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.movements.columns.status', 'Status')}</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.movements.columns.actions', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-border/60 align-top">
                  <td className="py-2">{row.sequence}</td>
                  <td className="py-2">
                    {t(`freight_operations.orders.movements.leg_type.${row.legType}`, ORDER_LEG_TYPE_FALLBACKS[row.legType] ?? row.legType)}
                  </td>
                  <td className="py-2">{row.origin} → {row.destination}</td>
                  <td className="py-2">{resourceLabel(row) || '—'}</td>
                  <td className="py-2">
                    <Badge variant={statusVariant(row.status)}>
                      {t(`freight_operations.orders.movements.status.${row.status}`, MOVEMENT_STATUS_FALLBACKS[row.status] ?? row.status)}
                    </Badge>
                  </td>
                  <td className="py-2">
                    <div className="flex flex-wrap gap-1">
                      {(row.status === 'planned' || row.status === 'assigned') && canEdit ? (
                        <>
                          <Button size="sm" variant="outline" onClick={() => { setAssigning(row); setAssignOpen(true) }}>
                            {t('freight_operations.orders.movements.actions.assign', 'Assign')}
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => { setEditing(row); setFormOpen(true) }}>
                            {t('freight_operations.orders.movements.actions.edit', 'Edit')}
                          </Button>
                        </>
                      ) : null}
                      {row.status === 'assigned' && canEdit ? (
                        <Button size="sm" onClick={() => { void runAction(row, 'dispatch') }}>
                          {t('freight_operations.orders.movements.actions.dispatch', 'Dispatch')}
                        </Button>
                      ) : null}
                      {row.status === 'in_transit' && canEdit ? (
                        <Button
                          size="sm"
                          onClick={() => { setDelivering(row); setDeliverOpen(true) }}
                        >
                          {t('freight_operations.orders.movements.actions.deliver', 'Deliver')}
                        </Button>
                      ) : null}
                      {row.status === 'delivered' && canEdit ? (
                        <Button size="sm" onClick={() => { void runAction(row, 'complete') }}>
                          {t('freight_operations.orders.movements.actions.complete', 'Complete')}
                        </Button>
                      ) : null}
                      {row.status === 'completed' && canEdit ? (
                        <Button size="sm" variant="outline" onClick={() => { void runAction(row, 'reopen') }}>
                          {t('freight_operations.orders.movements.actions.reopen', 'Reopen')}
                        </Button>
                      ) : null}
                      {(row.status === 'planned' || row.status === 'assigned') && canEdit ? (
                        <>
                          <Button size="sm" variant="outline" onClick={() => { void runAction(row, 'cancel') }}>
                            {t('freight_operations.orders.movements.actions.cancel', 'Cancel')}
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => { void removeMovement(row) }}>
                            {t('freight_operations.orders.movements.actions.delete', 'Delete')}
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <MovementFormDialog
        orderId={orderId}
        movement={editing}
        open={formOpen}
        onOpenChange={setFormOpen}
        onSaved={refetch}
      />
      <AssignMovementDialog
        movement={assigning}
        open={assignOpen}
        onOpenChange={setAssignOpen}
        onSaved={refetch}
      />
      <DeliverMovementDialog
        movement={delivering}
        open={deliverOpen}
        onOpenChange={setDeliverOpen}
        onDeliver={async (podReference) => {
          if (!delivering) return false
          return runAction(delivering, 'deliver', { podReference: optional(podReference) })
        }}
      />
    </section>
  )
}
