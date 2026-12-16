"use client"

import * as React from 'react'
import { AlertTriangle, Coffee, Download, MapPin, Navigation, Play, Square, Truck } from 'lucide-react'
import { Page, PageBody, PageHeader } from '@open-mercato/ui/backend/Page'
import { Badge } from '@open-mercato/ui/primitives/badge'
import { Button } from '@open-mercato/ui/primitives/button'
import { Input } from '@open-mercato/ui/primitives/input'
import { Textarea } from '@open-mercato/ui/primitives/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@open-mercato/ui/primitives/dialog'
import { useDialogKeyHandler } from '@open-mercato/ui/hooks/useDialogKeyHandler'
import { flash } from '@open-mercato/ui/backend/FlashMessages'
import { apiCall, apiCallOrThrow, withScopedApiRequestHeaders } from '@open-mercato/ui/backend/utils/apiCall'
import { buildOptimisticLockHeader } from '@open-mercato/ui/backend/utils/optimisticLock'
import { useGuardedMutation } from '@open-mercato/ui/backend/injection/useGuardedMutation'
import { useLocale, useT } from '@open-mercato/shared/lib/i18n/context'
import { formatFreightDate } from './freightOptions'
import {
  DriverDeliverDialog,
  type DeliverTarget,
  type DriverChecklistWork,
  type DriverDeliverValues,
} from './DriverDeliverDialog'

const ACTIONS_API = '/api/freight_operations/driver/actions'
const WORK_API = '/api/freight_operations/driver/work'
const CONTEXT_ID = 'freight_operations.driver.workspace'

type DriverOrder = {
  id: string
  orderNumber: string
  status: 'assigned' | 'in_transit' | 'delivered'
  cargoDescription: string
  pickupLocation: string
  dropoffLocation: string
  requestedPickupAt?: string | null
  requestedDeliveryAt?: string | null
  podReference?: string | null
  updatedAt?: string | null
}

type DriverTrip = {
  id: string
  tripNumber: string
  executionStatus: 'planned' | 'dispatched' | 'in_transit' | 'delivered'
  origin: string
  destination: string
  executionDate?: string | null
  podReference?: string | null
  updatedAt?: string | null
}

type DriverMovement = {
  id: string
  orderId: string
  orderNumber?: string | null
  sequence: number
  legType: string
  status: 'assigned' | 'in_transit' | 'delivered'
  origin: string
  destination: string
  plannedStartAt?: string | null
  podReference?: string | null
  updatedAt?: string | null
}

type DriverWork = {
  driver: { id: string; fullName: string; phone: string; status: string }
  checklist: DriverChecklistWork | null
  orders: DriverOrder[]
  trips: DriverTrip[]
  movements: DriverMovement[]
  openRestBreak: { id: string; tripId: string | null; startedAt: string } | null
}

function navigationHref(location: string, provider: 'google' | 'waze'): string {
  const destination = encodeURIComponent(location)
  return provider === 'waze'
    ? `https://waze.com/ul?q=${destination}&navigate=yes`
    : `https://www.google.com/maps/dir/?api=1&destination=${destination}`
}

function NavigationLinks({ location, label }: { location: string; label: string }) {
  const t = useT()
  if (!location.trim()) return null
  return (
    <div className="flex flex-wrap gap-2">
      <Button asChild variant="outline" size="sm">
        <a href={navigationHref(location, 'google')} target="_blank" rel="noopener noreferrer">
          <Navigation aria-hidden className="me-2 size-4" />
          {label}
        </a>
      </Button>
      <Button asChild variant="outline" size="sm">
        <a href={navigationHref(location, 'waze')} target="_blank" rel="noopener noreferrer">
          {t('freight_operations.driver.openWaze', 'Waze')}
        </a>
      </Button>
    </div>
  )
}

function DriverPwaBootstrap() {
  React.useEffect(() => {
    const link = document.createElement('link')
    link.rel = 'manifest'
    link.href = '/api/freight_operations/driver/manifest'
    document.head.appendChild(link)
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/driver-sw.js').catch(() => undefined)
    }
    return () => { link.remove() }
  }, [])
  return null
}

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function MovementDeliverDialog({
  movement,
  onOpenChange,
  onDeliver,
}: {
  movement: DriverMovement | null
  onOpenChange: (open: boolean) => void
  onDeliver: (podReference: string) => Promise<void>
}) {
  const t = useT()
  const [podReference, setPodReference] = React.useState('')
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    if (!movement) return
    setPodReference(movement.podReference ?? '')
  }, [movement])

  const submit = React.useCallback(async () => {
    setBusy(true)
    try {
      await onDeliver(podReference)
    } finally {
      setBusy(false)
    }
  }, [onDeliver, podReference])

  const handleKeyDown = useDialogKeyHandler({
    onConfirm: () => { void submit() },
    onCancel: () => onOpenChange(false),
  })

  return (
    <Dialog open={movement !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" onKeyDown={handleKeyDown}>
        <DialogHeader>
          <DialogTitle>{t('freight_operations.driver.movementPodTitle', 'Record movement delivery')}</DialogTitle>
          <DialogDescription>
            {movement ? `${movement.orderNumber ?? ''} · ${movement.origin} → ${movement.destination}` : ''}
          </DialogDescription>
        </DialogHeader>
        <Input
          value={podReference}
          onChange={(event) => setPodReference(event.target.value)}
          placeholder={t('freight_operations.driver.movementPodReference', 'POD reference')}
          aria-label={t('freight_operations.driver.movementPodReference', 'POD reference')}
        />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel', 'Cancel')}
          </Button>
          <Button type="button" disabled={busy || !podReference.trim()} onClick={() => { void submit() }}>
            {t('freight_operations.driver.deliver', 'Deliver')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function DriverWorkspace() {
  const t = useT()
  const locale = useLocale()
  const [work, setWork] = React.useState<DriverWork | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [deliverTarget, setDeliverTarget] = React.useState<DeliverTarget | null>(null)
  const [movementDeliverTarget, setMovementDeliverTarget] = React.useState<DriverMovement | null>(null)
  const [sosOpen, setSosOpen] = React.useState(false)
  const [installPrompt, setInstallPrompt] = React.useState<BeforeInstallPromptEvent | null>(null)

  React.useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as BeforeInstallPromptEvent)
    }
    const handleInstalled = () => setInstallPrompt(null)
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleInstalled)
    }
  }, [])

  const installApp = React.useCallback(async () => {
    if (!installPrompt) return
    await installPrompt.prompt()
    await installPrompt.userChoice.catch(() => null)
    setInstallPrompt(null)
  }, [installPrompt])

  const { runMutation, retryLastMutation } = useGuardedMutation<{
    formId: string
    resourceKind: string
    resourceId?: string
    retryLastMutation: () => Promise<boolean>
  }>({
    contextId: CONTEXT_ID,
    blockedMessage: t('ui.forms.flash.saveBlocked', 'Save blocked by validation'),
  })

  const load = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    const call = await apiCall<DriverWork>(WORK_API)
    if (call.ok && call.result) {
      setWork(call.result)
    } else if (call.response.status === 403) {
      setError(t('freight_operations.driver.notLinked', 'Your user is not linked to a driver record yet.'))
    } else {
      setError(t('freight_operations.driver.loadError', 'Unable to load your work.'))
    }
    setLoading(false)
  }, [t])

  React.useEffect(() => {
    void load()
  }, [load])

  const runAction = React.useCallback(async (
    payload: Record<string, unknown>,
    context: { resourceKind: string; resourceId: string; updatedAt?: string | null },
  ) => {
    try {
      await runMutation<Awaited<ReturnType<typeof apiCallOrThrow>>>({
        operation: () => withScopedApiRequestHeaders(
          buildOptimisticLockHeader(context.updatedAt ?? null),
          () => apiCallOrThrow(ACTIONS_API, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(payload),
          }, {
            errorMessage: t('freight_operations.driver.actionError', 'Unable to update the workflow.'),
          }),
        ),
        mutationPayload: { operation: 'driver.action', ...payload },
        context: {
          formId: CONTEXT_ID,
          resourceKind: context.resourceKind,
          resourceId: context.resourceId,
          retryLastMutation,
        },
      })
      flash(t('freight_operations.driver.actionSuccess', 'Updated.'), 'success')
      await load()
      return true
    } catch (caught) {
      flash(
        caught instanceof Error && caught.message
          ? caught.message
          : t('freight_operations.driver.actionError', 'Unable to update the workflow.'),
        'error',
      )
      return false
    }
  }, [load, retryLastMutation, runMutation, t])

  const startBreak = React.useCallback(() => {
    const activeTrip = work?.trips.find((trip) => trip.executionStatus === 'in_transit') ?? work?.trips[0] ?? null
    void runAction(
      { type: 'rest_start', tripId: activeTrip?.id ?? null },
      { resourceKind: 'freight_operations:freight_driver_rest_break', resourceId: work?.driver.id ?? '' },
    )
  }, [runAction, work])

  const endBreak = React.useCallback(() => {
    if (!work?.openRestBreak) return
    void runAction(
      { type: 'rest_end', breakId: work.openRestBreak.id },
      { resourceKind: 'freight_operations:freight_driver_rest_break', resourceId: work.openRestBreak.id },
    )
  }, [runAction, work])

  return (
    <Page className="mx-auto w-full max-w-lg">
      <DriverPwaBootstrap />
      <PageBody>
        <PageHeader
          title={t('freight_operations.driver.title', 'Driver workspace')}
          description={work ? t('freight_operations.driver.greeting', 'Welcome, {name}', { name: work.driver.fullName }) : undefined}
          actions={installPrompt || work ? (
            <div className="flex items-center gap-2">
              {installPrompt ? (
                <Button type="button" onClick={() => { void installApp() }}>
                  <Download aria-hidden className="me-2 size-4" />
                  {t('freight_operations.driver.installApp', 'Install driver app')}
                </Button>
              ) : null}
              {work ? (
                <Button type="button" variant="outline" onClick={() => { void load() }}>
                  {t('common.refresh', 'Refresh')}
                </Button>
              ) : null}
            </div>
          ) : null}
        />

        {loading ? (
          <p className="text-sm text-muted-foreground">{t('common.loading', 'Loading…')}</p>
        ) : error ? (
          <div className="rounded-lg border border-border bg-card p-4 text-sm text-status-error-text">{error}</div>
        ) : work ? (
          <div className="flex flex-col gap-4 pb-28">
            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-foreground">{t('freight_operations.driver.orders', 'Assigned orders')}</h2>
              {work.orders.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('freight_operations.driver.noOrders', 'No assigned orders.')}</p>
              ) : work.orders.map((order) => (
                <article key={order.id} className="rounded-lg border border-border bg-card p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Truck aria-hidden className="size-4 text-muted-foreground" />
                      <span className="text-sm font-semibold text-foreground">{order.orderNumber}</span>
                    </div>
                    <Badge variant="secondary">{order.status.replaceAll('_', ' ')}</Badge>
                  </div>
                  <p className="mt-2 text-sm text-foreground">{order.cargoDescription}</p>
                  <p className="text-xs text-muted-foreground">
                    {order.pickupLocation} → {order.dropoffLocation}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t('freight_operations.driver.pickup', 'Pickup')}: {formatFreightDate(order.requestedPickupAt, locale)}
                  </p>
                  <div className="mt-2 flex flex-col gap-2">
                    <NavigationLinks location={order.pickupLocation} label={t('freight_operations.driver.routeToPickup', 'Route to pickup')} />
                    <NavigationLinks location={order.dropoffLocation} label={t('freight_operations.driver.routeToDropoff', 'Route to drop-off')} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {order.status === 'assigned' ? (
                      <Button
                        type="button"
                        onClick={() => { void runAction(
                          { type: 'order_dispatch', orderId: order.id },
                          { resourceKind: 'freight_operations:freight_order', resourceId: order.id, updatedAt: order.updatedAt },
                        ) }}
                      >
                        <Play aria-hidden className="me-2 size-4" />
                        {t('freight_operations.driver.start', 'Start')}
                      </Button>
                    ) : null}
                    {order.status === 'in_transit' ? (
                      <Button
                        type="button"
                        onClick={() => setDeliverTarget({
                          kind: 'order',
                          id: order.id,
                          label: order.orderNumber,
                          updatedAt: order.updatedAt,
                        })}
                      >
                        {t('freight_operations.driver.deliver', 'Deliver')}
                      </Button>
                    ) : null}
                  </div>
                </article>
              ))}
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-foreground">{t('freight_operations.driver.movements', 'Port movements')}</h2>
              {work.movements.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('freight_operations.driver.noMovements', 'No assigned movements.')}</p>
              ) : work.movements.map((movement) => (
                <article key={movement.id} className="rounded-lg border border-border bg-card p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MapPin aria-hidden className="size-4 text-muted-foreground" />
                      <span className="text-sm font-semibold text-foreground">
                        {movement.orderNumber ?? movement.orderId} · {t('freight_operations.driver.movementLeg', 'Leg {sequence}', { sequence: movement.sequence })}
                      </span>
                    </div>
                    <Badge variant="secondary">{movement.status.replaceAll('_', ' ')}</Badge>
                  </div>
                  <p className="mt-2 text-sm text-foreground">{movement.origin} → {movement.destination}</p>
                  <p className="text-xs text-muted-foreground">
                    {t('freight_operations.driver.movementPlanned', 'Planned')}: {formatFreightDate(movement.plannedStartAt, locale)}
                  </p>
                  <div className="mt-2 flex flex-col gap-2">
                    <NavigationLinks location={movement.origin} label={t('freight_operations.driver.routeToOrigin', 'Route to origin')} />
                    <NavigationLinks location={movement.destination} label={t('freight_operations.driver.routeToDestination', 'Route to destination')} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {movement.status === 'assigned' ? (
                      <Button
                        type="button"
                        onClick={() => { void runAction(
                          { type: 'movement_dispatch', movementId: movement.id },
                          {
                            resourceKind: 'freight_operations:freight_order_movement',
                            resourceId: movement.id,
                            updatedAt: movement.updatedAt,
                          },
                        ) }}
                      >
                        <Play aria-hidden className="me-2 size-4" />
                        {t('freight_operations.driver.start', 'Start')}
                      </Button>
                    ) : null}
                    {movement.status === 'in_transit' ? (
                      <Button type="button" onClick={() => setMovementDeliverTarget(movement)}>
                        {t('freight_operations.driver.deliver', 'Deliver')}
                      </Button>
                    ) : null}
                  </div>
                </article>
              ))}
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-foreground">{t('freight_operations.driver.trips', 'Assigned trips')}</h2>
              {work.trips.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('freight_operations.driver.noTrips', 'No assigned trips.')}</p>
              ) : work.trips.map((trip) => (
                <article key={trip.id} className="rounded-lg border border-border bg-card p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MapPin aria-hidden className="size-4 text-muted-foreground" />
                      <span className="text-sm font-semibold text-foreground">{trip.tripNumber}</span>
                    </div>
                    <Badge variant="secondary">{trip.executionStatus.replaceAll('_', ' ')}</Badge>
                  </div>
                  <p className="mt-2 text-sm text-foreground">{trip.origin} → {trip.destination}</p>
                  <p className="text-xs text-muted-foreground">
                    {t('freight_operations.driver.executionDate', 'Execution date')}: {formatFreightDate(trip.executionDate, locale)}
                  </p>
                  <div className="mt-2 flex flex-col gap-2">
                    <NavigationLinks location={trip.origin} label={t('freight_operations.driver.routeToOrigin', 'Route to origin')} />
                    <NavigationLinks location={trip.destination} label={t('freight_operations.driver.routeToDestination', 'Route to destination')} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {trip.executionStatus === 'planned' || trip.executionStatus === 'dispatched' ? (
                      <Button
                        type="button"
                        onClick={() => { void runAction(
                          { type: 'trip_start', tripId: trip.id },
                          { resourceKind: 'freight_operations:freight_trip', resourceId: trip.id, updatedAt: trip.updatedAt },
                        ) }}
                      >
                        <Play aria-hidden className="me-2 size-4" />
                        {t('freight_operations.driver.start', 'Start')}
                      </Button>
                    ) : null}
                    {trip.executionStatus === 'in_transit' ? (
                      <Button
                        type="button"
                        onClick={() => setDeliverTarget({
                          kind: 'trip',
                          id: trip.id,
                          label: trip.tripNumber,
                          updatedAt: trip.updatedAt,
                        })}
                      >
                        {t('freight_operations.driver.deliver', 'Deliver')}
                      </Button>
                    ) : null}
                  </div>
                </article>
              ))}
            </section>

            <section className="rounded-lg border border-border bg-card p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Coffee aria-hidden className="size-4 text-muted-foreground" />
                {t('freight_operations.driver.rest', 'Rest break')}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {work.openRestBreak
                  ? t('freight_operations.driver.restOpen', 'Break started at {time}.', {
                      time: formatFreightDate(work.openRestBreak.startedAt, locale),
                    })
                  : t('freight_operations.driver.restClosed', 'No break is open.')}
              </p>
              <Button
                type="button"
                variant={work.openRestBreak ? 'default' : 'outline'}
                className="mt-3"
                onClick={() => (work.openRestBreak ? endBreak() : startBreak())}
              >
                {work.openRestBreak
                  ? t('freight_operations.driver.endRest', 'End break')
                  : t('freight_operations.driver.startRest', 'Start break')}
              </Button>
            </section>
          </div>
        ) : null}
      </PageBody>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 p-3 backdrop-blur">
        <Button
          type="button"
          variant="outline"
          className="w-full border-status-error-border text-status-error-text"
          onClick={() => setSosOpen(true)}
        >
          <AlertTriangle aria-hidden className="me-2 size-4" />
          {t('freight_operations.driver.sos', 'SOS')}
        </Button>
      </div>

      <DriverDeliverDialog
        target={deliverTarget}
        checklist={work?.checklist ?? null}
        onOpenChange={(open) => { if (!open) setDeliverTarget(null) }}
        onSubmit={(target, values: DriverDeliverValues) => {
          setDeliverTarget(null)
          void runAction(
            target.kind === 'order'
              ? { type: 'order_deliver', orderId: target.id, ...values }
              : { type: 'trip_deliver', tripId: target.id, ...values },
            {
              resourceKind: target.kind === 'order' ? 'freight_operations:freight_order' : 'freight_operations:freight_trip',
              resourceId: target.id,
              updatedAt: target.updatedAt,
            },
          )
        }}
      />

      <MovementDeliverDialog
        movement={movementDeliverTarget}
        onOpenChange={(open) => { if (!open) setMovementDeliverTarget(null) }}
        onDeliver={async (podReference) => {
          const target = movementDeliverTarget
          if (!target) return
          const ok = await runAction(
            { type: 'movement_deliver', movementId: target.id, podReference },
            {
              resourceKind: 'freight_operations:freight_order_movement',
              resourceId: target.id,
              updatedAt: target.updatedAt,
            },
          )
          if (ok) setMovementDeliverTarget(null)
        }}
      />

      <DriverSosDialog
        open={sosOpen}
        onOpenChange={setSosOpen}
        onSubmit={(values) => {
          setSosOpen(false)
          void runAction(
            { type: 'sos', ...values },
            { resourceKind: 'freight_operations:freight_driver_alert', resourceId: work?.driver.id ?? '' },
          )
        }}
      />
    </Page>
  )
}

function DriverSosDialog({
  open,
  onOpenChange,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (values: { note?: string; latitude?: number; longitude?: number }) => void
}) {
  const t = useT()
  const [note, setNote] = React.useState('')
  const [coords, setCoords] = React.useState<{ latitude: number; longitude: number } | null>(null)
  const [locating, setLocating] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    setNote('')
    setCoords(null)
    setLocating(false)
    if (!('geolocation' in navigator)) return
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoords({ latitude: position.coords.latitude, longitude: position.coords.longitude })
        setLocating(false)
      },
      () => setLocating(false),
      { timeout: 5000 },
    )
  }, [open])

  const submit = React.useCallback(() => {
    onSubmit({
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(coords ?? {}),
    })
  }, [coords, note, onSubmit])

  const handleKeyDown = useDialogKeyHandler({
    onConfirm: submit,
    onCancel: () => onOpenChange(false),
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onKeyDown={handleKeyDown}>
        <DialogHeader>
          <DialogTitle>{t('freight_operations.driver.sosTitle', 'Send SOS')}</DialogTitle>
          <DialogDescription>
            {t('freight_operations.driver.sosDescription', 'Your dispatcher will receive an emergency alert with your location when available.')}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-foreground">{t('freight_operations.driver.sosNote', 'What is happening?')}</span>
            <Textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} />
          </label>
          <p className="text-xs text-muted-foreground">
            {locating
              ? t('freight_operations.driver.locating', 'Getting your location…')
              : coords
                ? t('freight_operations.driver.locationReady', 'Location will be included.')
                : t('freight_operations.driver.locationUnavailable', 'Location is unavailable; the alert will still be sent.')}
          </p>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel', 'Cancel')}
          </Button>
          <Button type="button" onClick={submit}>
            {t('freight_operations.driver.sosSend', 'Send SOS')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
