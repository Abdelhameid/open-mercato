import { LockMode } from '@mikro-orm/core'
import type { EntityManager } from '@mikro-orm/postgresql'
import { registerCommand, type CommandHandler, type CommandRuntimeContext } from '@open-mercato/shared/lib/commands'
import { emitCrudSideEffects } from '@open-mercato/shared/lib/commands/helpers'
import { enforceCommandOptimisticLockWithGuards } from '@open-mercato/shared/lib/crud/optimistic-lock-command'
import type { DataEngine } from '@open-mercato/shared/lib/data/engine'
import type { ModuleConfigService } from '@open-mercato/core/modules/configs/lib/module-config-service'
import { FreightCarrier, FreightOrder, FreightOrderMovement } from '../data/entities'
import {
  assignMovementSchema,
  createMovementSchema,
  deliverMovementSchema,
  movementActionSchema,
  updateMovementSchema,
  type AssignMovementInput,
  type DeliverMovementInput,
} from '../data/validators'
import { assertFreightAssignmentAvailable } from '../lib/assignment'
import { accrueCommissionForMovement, voidActiveAccrualForMovement } from '../lib/commissionAccrual'
import { raiseFreightError } from '../lib/errors'
import { readFreightSettings, type FreightScope } from '../lib/freightSettings'
import {
  deriveOrderStatusFromMovements,
  isOrderCompletable,
  movementHasPod,
  type DerivedOrderStatus,
} from '../lib/movementState'
import { emitFreightEvent } from '../events'
import { resolveScope } from './crud'
import {
  FREIGHT_ORDER_ENTITY_ID,
  FREIGHT_ORDER_MOVEMENT_ENTITY_ID,
  freightMovementEvents,
  freightMovementIndexer,
  freightOrderEvents,
  freightOrderIndexer,
} from './entities'

const ONE_DAY_MS = 24 * 60 * 60 * 1000

type RollupResult = {
  previousStatus: FreightOrder['status']
  derived: DerivedOrderStatus | null
  orderChanged: boolean
  completedNow: boolean
}

function compact(input: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined))
}

function toDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null
  if (value instanceof Date) return value
  const parsed = new Date(String(value))
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function optionalString(value: unknown): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text.length ? text : null
}

function entityManager(ctx: CommandRuntimeContext): EntityManager {
  return (ctx.container.resolve('em') as EntityManager).fork()
}

async function loadSettings(ctx: CommandRuntimeContext, scope: FreightScope) {
  const configService = ctx.container.resolve('moduleConfigService') as ModuleConfigService
  return readFreightSettings(configService, scope)
}

async function lockOrder(
  tx: EntityManager,
  scope: FreightScope,
  orderId: string,
): Promise<FreightOrder> {
  const order = await tx.findOne(
    FreightOrder,
    { id: orderId, tenantId: scope.tenantId, organizationId: scope.organizationId, deletedAt: null },
    { lockMode: LockMode.PESSIMISTIC_WRITE },
  )
  if (!order) return raiseFreightError(404, 'order_not_found', 'Freight order not found.')
  if (order.orderType !== 'port_import') {
    return raiseFreightError(409, 'not_port_order', 'Movements are only available for port-import orders.')
  }
  if (order.closeStatus !== 'open' && order.closeStatus !== 'failed') {
    return raiseFreightError(409, 'order_closed', 'A closed order cannot be changed.')
  }
  if (order.status === 'cancelled' || order.status === 'invoiced') {
    return raiseFreightError(409, 'order_not_editable', 'A cancelled or invoiced order cannot be changed.')
  }
  return order
}

async function lockMovement(
  ctx: CommandRuntimeContext,
  tx: EntityManager,
  scope: FreightScope,
  movementId: string,
): Promise<{ order: FreightOrder; movement: FreightOrderMovement }> {
  const rows = await tx.getConnection().execute<Array<{ order_id: string }>>(
    `select order_id from freight_order_movements
     where id = ? and tenant_id = ? and organization_id = ? and deleted_at is null
     limit 1`,
    [movementId, scope.tenantId, scope.organizationId],
  )
  const orderId = rows[0]?.order_id
  if (!orderId) return raiseFreightError(404, 'movement_not_found', 'Freight movement not found.')
  const order = await lockOrder(tx, scope, orderId)
  const movement = await tx.findOne(
    FreightOrderMovement,
    { id: movementId, tenantId: scope.tenantId, organizationId: scope.organizationId, deletedAt: null },
    { lockMode: LockMode.PESSIMISTIC_WRITE },
  )
  if (!movement) return raiseFreightError(404, 'movement_not_found', 'Freight movement not found.')
  await enforceCommandOptimisticLockWithGuards(ctx.container, {
    resourceKind: FREIGHT_ORDER_MOVEMENT_ENTITY_ID,
    resourceId: movement.id,
    current: movement.updatedAt,
    request: ctx.request ?? null,
  })
  return { order, movement }
}

async function refreshOrderRollup(
  tx: EntityManager,
  scope: FreightScope,
  order: FreightOrder,
): Promise<RollupResult> {
  const movements = await tx.find(FreightOrderMovement, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    orderId: order.id,
    deletedAt: null,
  })
  const previousStatus = order.status
  const derived = deriveOrderStatusFromMovements(movements)
  const effective: DerivedOrderStatus | null =
    derived ?? (movements.length > 0 ? 'confirmed' : null)
  let orderChanged = false
  if (effective && order.closeStatus === 'open' && order.status !== 'cancelled' && order.status !== 'invoiced') {
    const now = new Date()
    if (order.status !== effective) {
      order.status = effective
      orderChanged = true
    }
    if (effective === 'assigned' && !order.assignedAt) {
      order.assignedAt = now
      orderChanged = true
    }
    if (effective === 'in_transit' && !order.dispatchedAt) {
      order.dispatchedAt = now
      orderChanged = true
    }
    if ((effective === 'delivered' || effective === 'completed') && !order.deliveredAt) {
      order.deliveredAt = now
      orderChanged = true
    }
    if (effective === 'completed' && !order.completedAt) {
      order.completedAt = now
      orderChanged = true
    }
    if (effective !== 'completed' && order.completedAt) {
      order.completedAt = null
      orderChanged = true
    }
    if (orderChanged) {
      order.updatedAt = now
      tx.persist(order)
    }
  }
  return {
    previousStatus,
    derived: effective,
    orderChanged,
    completedNow: effective === 'completed' && previousStatus !== 'completed',
  }
}

async function emitOrderRollup(
  ctx: CommandRuntimeContext,
  order: FreightOrder,
  scope: FreightScope,
  rollup: RollupResult,
): Promise<void> {
  if (!rollup.orderChanged) return
  const dataEngine = ctx.container.resolve('dataEngine') as DataEngine
  await emitCrudSideEffects({
    dataEngine,
    action: 'updated',
    entity: order,
    identifiers: { id: order.id, ...scope },
    actorUserId: ctx.auth?.sub ?? null,
    events: freightOrderEvents,
    indexer: freightOrderIndexer,
  })
  const eventByStatus: Partial<Record<DerivedOrderStatus, Parameters<typeof emitFreightEvent>[0]>> = {
    assigned: 'freight_operations.order.assigned',
    in_transit: 'freight_operations.order.dispatched',
    delivered: 'freight_operations.order.delivered',
    completed: 'freight_operations.order.completed',
  }
  const eventId = rollup.derived ? eventByStatus[rollup.derived] : undefined
  if (eventId && rollup.derived !== rollup.previousStatus) {
    await emitFreightEvent(eventId, {
      id: order.id,
      orderNumber: order.orderNumber,
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
      source: 'movements',
    })
  }
}

async function emitMovementChange(
  ctx: CommandRuntimeContext,
  movement: FreightOrderMovement,
  scope: FreightScope,
  action: 'created' | 'updated' | 'deleted',
): Promise<void> {
  const dataEngine = ctx.container.resolve('dataEngine') as DataEngine
  await emitCrudSideEffects({
    dataEngine,
    action,
    entity: movement,
    identifiers: { id: movement.id, ...scope },
    actorUserId: ctx.auth?.sub ?? null,
    events: freightMovementEvents,
    indexer: freightMovementIndexer,
  })
}

async function emitMovementLifecycle(
  movement: FreightOrderMovement,
  scope: FreightScope,
  eventId:
    | 'freight_operations.movement.assigned'
    | 'freight_operations.movement.dispatched'
    | 'freight_operations.movement.started'
    | 'freight_operations.movement.delivered'
    | 'freight_operations.movement.completed'
    | 'freight_operations.movement.cancelled'
    | 'freight_operations.movement.reopened',
): Promise<void> {
  await emitFreightEvent(eventId, {
    id: movement.id,
    orderId: movement.orderId,
    sequence: movement.sequence,
    status: movement.status,
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
  })
}

function movementWindow(order: FreightOrder, movement: { plannedStartAt?: Date | null; plannedEndAt?: Date | null }) {
  const start = movement.plannedStartAt ?? order.requestedPickupAt ?? new Date()
  const end = movement.plannedEndAt ?? new Date(start.getTime() + ONE_DAY_MS)
  return { start, end }
}

async function assertNoMovementOverlap(
  tx: EntityManager,
  scope: FreightScope,
  input: { movementId: string; vehicleId: string; driverId: string; start: Date; end: Date },
): Promise<void> {
  const rows = await tx.getConnection().execute<Array<{ id: string }>>(
    `select id from freight_order_movements
     where tenant_id = ? and organization_id = ? and deleted_at is null
       and id <> ? and status not in ('cancelled')
       and (vehicle_id = ? or driver_id = ?)
       and planned_start_at is not null and planned_end_at is not null
       and planned_start_at < ? and planned_end_at > ?
     limit 1`,
    [
      scope.tenantId,
      scope.organizationId,
      input.movementId,
      input.vehicleId,
      input.driverId,
      input.end,
      input.start,
    ],
  )
  if (rows.length > 0) {
    return raiseFreightError(409, 'movement_resource_unavailable', 'The vehicle or driver is already assigned to another movement in this window.')
  }
}

async function requireMovableStatus(movement: FreightOrderMovement): Promise<void> {
  if (movement.status !== 'planned' && movement.status !== 'assigned') {
    await raiseFreightError(409, 'movement_not_editable', 'Only planned or assigned movements can be changed.')
  }
}

const createMovementCommand: CommandHandler<Record<string, unknown>, { movementId: string }> = {
  id: 'freight_operations.movements.create',
  async execute(rawInput, ctx) {
    const input = createMovementSchema.parse(rawInput)
    const scope = resolveScope(ctx)
    const em = entityManager(ctx)
    const result = await em.transactional(async (tx) => {
      const order = await lockOrder(tx, scope, input.orderId)
      const rows = await tx.getConnection().execute<Array<{ next: string | number | null }>>(
        `select coalesce(max(sequence), 0) + 1 as next from freight_order_movements
         where tenant_id = ? and organization_id = ? and order_id = ? and deleted_at is null`,
        [scope.tenantId, scope.organizationId, order.id],
      )
      const created = tx.create(FreightOrderMovement, {
        tenantId: scope.tenantId,
        organizationId: scope.organizationId,
        orderId: order.id,
        sequence: Number(rows[0]?.next ?? 1),
        legType: input.legType ?? 'other',
        status: 'planned',
        origin: input.origin,
        destination: input.destination,
        originPortId: input.originPortId ?? null,
        originSnapshot: (input.originSnapshot as Record<string, unknown> | null | undefined) ?? null,
        destinationPortId: input.destinationPortId ?? null,
        destinationSnapshot: (input.destinationSnapshot as Record<string, unknown> | null | undefined) ?? null,
        plannedStartAt: toDate(input.plannedStartAt),
        plannedEndAt: toDate(input.plannedEndAt),
        distanceKm: optionalString(input.distanceKm),
        subcontractCostNet: optionalString(input.subcontractCostNet),
        subcontractVatRate: input.subcontractVatRate === undefined ? null : optionalString(input.subcontractVatRate),
        carrierInvoiceNumber: optionalString(input.carrierInvoiceNumber),
        freightRevenueNet: optionalString(input.freightRevenueNet),
        commissionExcluded: Boolean(input.commissionExcluded ?? false),
        notes: optionalString(input.notes),
        createdBy: ctx.auth?.sub ?? null,
      })
      tx.persist(created)
      await tx.flush()
      const rollup = await refreshOrderRollup(tx, scope, order)
      await tx.flush()
      return { movement: created, order, rollup }
    })
    await emitMovementChange(ctx, result.movement, scope, 'created')
    await emitOrderRollup(ctx, result.order, scope, result.rollup)
    return { movementId: result.movement.id }
  },
  buildLog: ({ result, ctx }) => {
    const scope = resolveScope(ctx)
    return {
      actionLabel: 'Create freight movement',
      resourceKind: FREIGHT_ORDER_MOVEMENT_ENTITY_ID,
      resourceId: result.movementId,
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    }
  },
}

const updateMovementCommand: CommandHandler<Record<string, unknown>, { movementId: string }> = {
  id: 'freight_operations.movements.update',
  async execute(rawInput, ctx) {
    const input = updateMovementSchema.parse(rawInput)
    const scope = resolveScope(ctx)
    const em = entityManager(ctx)
    const result = await em.transactional(async (tx) => {
      const { order, movement: current } = await lockMovement(ctx, tx, scope, input.id)
      await requireMovableStatus(current)
      const patch = compact({
        legType: input.legType,
        origin: input.origin === undefined ? undefined : String(input.origin),
        destination: input.destination === undefined ? undefined : String(input.destination),
        originPortId: input.originPortId,
        originSnapshot: input.originSnapshot,
        destinationPortId: input.destinationPortId,
        destinationSnapshot: input.destinationSnapshot,
        plannedStartAt: input.plannedStartAt === undefined ? undefined : toDate(input.plannedStartAt),
        plannedEndAt: input.plannedEndAt === undefined ? undefined : toDate(input.plannedEndAt),
        distanceKm: input.distanceKm === undefined ? undefined : optionalString(input.distanceKm),
        subcontractCostNet:
          input.subcontractCostNet === undefined ? undefined : optionalString(input.subcontractCostNet),
        subcontractVatRate:
          input.subcontractVatRate === undefined ? undefined : optionalString(input.subcontractVatRate),
        carrierInvoiceNumber:
          input.carrierInvoiceNumber === undefined ? undefined : optionalString(input.carrierInvoiceNumber),
        freightRevenueNet:
          input.freightRevenueNet === undefined ? undefined : optionalString(input.freightRevenueNet),
        commissionExcluded: input.commissionExcluded,
        notes: input.notes === undefined ? undefined : optionalString(input.notes),
        updatedAt: new Date(),
      })
      Object.assign(current, patch)
      tx.persist(current)
      await tx.flush()
      const rollup = await refreshOrderRollup(tx, scope, order)
      await tx.flush()
      return { movement: current, order, rollup }
    })
    await emitMovementChange(ctx, result.movement, scope, 'updated')
    await emitOrderRollup(ctx, result.order, scope, result.rollup)
    return { movementId: result.movement.id }
  },
  buildLog: ({ input, ctx }) => {
    const scope = resolveScope(ctx)
    return {
      actionLabel: 'Update freight movement',
      resourceKind: FREIGHT_ORDER_MOVEMENT_ENTITY_ID,
      resourceId: String(input.id ?? ''),
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    }
  },
}

const deleteMovementCommand: CommandHandler<Record<string, unknown>, { id: string }> = {
  id: 'freight_operations.movements.delete',
  async execute(rawInput, ctx) {
    const input = movementActionSchema.parse(rawInput)
    const scope = resolveScope(ctx)
    const em = entityManager(ctx)
    const result = await em.transactional(async (tx) => {
      const { order, movement } = await lockMovement(ctx, tx, scope, input.id)
      if (movement.status !== 'planned' && movement.status !== 'cancelled') {
        return raiseFreightError(409, 'movement_not_deletable', 'Only planned or cancelled movements can be deleted.')
      }
      movement.deletedAt = new Date()
      movement.updatedAt = new Date()
      tx.persist(movement)
      await tx.flush()
      const rollup = await refreshOrderRollup(tx, scope, order)
      await tx.flush()
      return { movement, order, rollup }
    })
    await emitMovementChange(ctx, result.movement, scope, 'deleted')
    await emitOrderRollup(ctx, result.order, scope, result.rollup)
    return { id: result.movement.id }
  },
  buildLog: ({ input, ctx }) => {
    const scope = resolveScope(ctx)
    return {
      actionLabel: 'Delete freight movement',
      resourceKind: FREIGHT_ORDER_MOVEMENT_ENTITY_ID,
      resourceId: String(input.id ?? ''),
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    }
  },
}

const assignMovementCommand: CommandHandler<AssignMovementInput, { movementId: string }> = {
  id: 'freight_operations.movements.assign',
  async execute(rawInput, ctx) {
    const input = assignMovementSchema.parse(rawInput)
    const scope = resolveScope(ctx)
    const em = entityManager(ctx)
    const movement = await em.transactional(async (tx) => {
      const { order, movement: current } = await lockMovement(ctx, tx, scope, input.id)
      if (current.status !== 'planned' && current.status !== 'assigned') {
        return raiseFreightError(409, 'movement_not_assignable', 'Only planned or assigned movements can be assigned.')
      }
      const { start, end } = movementWindow(order, current)
      if (input.assignmentMode === 'own_fleet') {
        const vehicleId = input.vehicleId
        const driverId = input.driverId
        if (!vehicleId || !driverId) {
          return raiseFreightError(400, 'movement_assignment_incomplete', 'A vehicle and driver are required.')
        }
        const snapshots = await assertFreightAssignmentAvailable(
          tx,
          {
            orderId: order.id,
            vehicleId,
            driverId,
            start,
            end,
          },
          scope,
        )
        await assertNoMovementOverlap(tx, scope, {
          movementId: current.id,
          vehicleId,
          driverId,
          start,
          end,
        })
        current.assignmentMode = 'own_fleet'
        current.vehicleId = vehicleId
        current.driverId = driverId
        current.vehicleSnapshot = (input.vehicleSnapshot as Record<string, unknown> | null | undefined)
          ?? snapshots.vehicleSnapshot
        current.driverSnapshot = (input.driverSnapshot as Record<string, unknown> | null | undefined)
          ?? snapshots.driverSnapshot
        current.transportTripId = input.transportTripId ?? null
        current.carrierId = null
        current.carrierSnapshot = null
        current.carrierDriverName = null
        current.carrierVehiclePlate = null
      } else {
        const carrier = await tx.findOne(FreightCarrier, {
          id: String(input.carrierId),
          tenantId: scope.tenantId,
          organizationId: scope.organizationId,
          deletedAt: null,
        })
        if (!carrier) return raiseFreightError(404, 'carrier_not_found', 'Carrier not found.')
        if (!carrier.isActive) return raiseFreightError(409, 'carrier_inactive', 'The carrier is inactive.')
        if (!carrier.apVendorId) {
          return raiseFreightError(409, 'carrier_vendor_required', 'Link the carrier to an AP vendor before subcontracting.')
        }
        current.assignmentMode = 'subcontracted'
        current.carrierId = carrier.id
        current.carrierSnapshot = {
          id: carrier.id,
          code: carrier.code,
          name: carrier.name,
          apVendorId: carrier.apVendorId,
          vatNumber: carrier.vatNumber ?? null,
        }
        current.carrierDriverName = optionalString(input.carrierDriverName)
        current.carrierVehiclePlate = optionalString(input.carrierVehiclePlate)
        current.vehicleId = null
        current.driverId = null
        current.vehicleSnapshot = null
        current.driverSnapshot = null
        current.transportTripId = null
        current.commissionExcluded = true
      }
      if (current.status === 'planned') current.status = 'assigned'
      current.updatedAt = new Date()
      tx.persist(current)
      await tx.flush()
      const rollup = await refreshOrderRollup(tx, scope, order)
      await tx.flush()
      return { movement: current, rollup, order }
    })
    await emitMovementChange(ctx, movement.movement, scope, 'updated')
    await emitMovementLifecycle(movement.movement, scope, 'freight_operations.movement.assigned')
    await emitOrderRollup(ctx, movement.order, scope, movement.rollup)
    return { movementId: movement.movement.id }
  },
  buildLog: ({ input, ctx }) => {
    const scope = resolveScope(ctx)
    return {
      actionLabel: 'Assign freight movement',
      resourceKind: FREIGHT_ORDER_MOVEMENT_ENTITY_ID,
      resourceId: input.id,
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    }
  },
}

registerCommand(createMovementCommand)
registerCommand(updateMovementCommand)
registerCommand(deleteMovementCommand)
registerCommand(assignMovementCommand)

type TransitionConfig = {
  commandId: string
  eventId:
    | 'freight_operations.movement.dispatched'
    | 'freight_operations.movement.started'
    | 'freight_operations.movement.delivered'
    | 'freight_operations.movement.completed'
    | 'freight_operations.movement.cancelled'
    | 'freight_operations.movement.reopened'
  from: FreightOrderMovement['status'][]
  to: FreightOrderMovement['status']
  label: string
}

function buildTransitionCommand(config: TransitionConfig): CommandHandler<Record<string, unknown>, { movementId: string }> {
  return {
    id: config.commandId,
    async execute(rawInput, ctx) {
      const input = movementActionSchema.parse(rawInput)
      const scope = resolveScope(ctx)
      const settings = await loadSettings(ctx, scope)
      const em = entityManager(ctx)
      const result = await em.transactional(async (tx) => {
        const { order, movement } = await lockMovement(ctx, tx, scope, input.id)
        if (!config.from.includes(movement.status)) {
          return raiseFreightError(409, 'movement_invalid_transition', `Only ${config.from.join('/')} movements can be ${config.label}.`)
        }
        if (config.to === 'completed' && settings.requirePodForBilling && !movementHasPod(movement)) {
          return raiseFreightError(409, 'pod_required', 'A proof of delivery is required before the movement can be completed.')
        }
        const now = new Date()
        movement.status = config.to
        if (config.to === 'in_transit' && !movement.actualStartAt) movement.actualStartAt = now
        if ((config.to === 'delivered' || config.to === 'completed' || config.to === 'cancelled') && !movement.actualEndAt) {
          movement.actualEndAt = now
        }
        movement.updatedAt = now
        tx.persist(movement)
        await tx.flush()
        let accrual: Awaited<ReturnType<typeof accrueCommissionForMovement>> = null
        if (config.to === 'completed') {
          accrual = await accrueCommissionForMovement(tx, ctx, scope, order, movement)
          await tx.flush()
        }
        const rollup = await refreshOrderRollup(tx, scope, order)
        await tx.flush()
        return { movement, rollup, order, accrual }
      })
      await emitMovementChange(ctx, result.movement, scope, 'updated')
      await emitMovementLifecycle(result.movement, scope, config.eventId)
      await emitOrderRollup(ctx, result.order, scope, result.rollup)
      if (result.accrual) {
        await emitFreightEvent('freight_operations.commission.accrued', {
          id: result.accrual.id,
          orderId: result.accrual.orderId,
          movementId: result.accrual.movementId,
          driverId: result.accrual.driverId ?? null,
          amount: result.accrual.computedAmountNet,
          status: result.accrual.status,
          skipReason: result.accrual.skipReason ?? null,
          tenantId: scope.tenantId,
          organizationId: scope.organizationId,
        })
      }
      return { movementId: result.movement.id }
    },
    buildLog: ({ input, ctx }) => {
      const scope = resolveScope(ctx)
      return {
        actionLabel: config.label,
        resourceKind: FREIGHT_ORDER_MOVEMENT_ENTITY_ID,
        resourceId: String(input.id ?? ''),
        tenantId: scope.tenantId,
        organizationId: scope.organizationId,
      }
    },
  }
}

const dispatchMovementCommand = buildTransitionCommand({
  commandId: 'freight_operations.movements.dispatch',
  eventId: 'freight_operations.movement.dispatched',
  from: ['assigned'],
  to: 'in_transit',
  label: 'dispatch the movement',
})

const startMovementCommand = buildTransitionCommand({
  commandId: 'freight_operations.movements.start',
  eventId: 'freight_operations.movement.started',
  from: ['assigned'],
  to: 'in_transit',
  label: 'start the movement',
})

const completeMovementCommand = buildTransitionCommand({
  commandId: 'freight_operations.movements.complete',
  eventId: 'freight_operations.movement.completed',
  from: ['delivered'],
  to: 'completed',
  label: 'complete the movement',
})

const cancelMovementCommand = buildTransitionCommand({
  commandId: 'freight_operations.movements.cancel',
  eventId: 'freight_operations.movement.cancelled',
  from: ['planned', 'assigned'],
  to: 'cancelled',
  label: 'cancel the movement',
})

const reopenMovementCommand: CommandHandler<Record<string, unknown>, { movementId: string }> = {
  id: 'freight_operations.movements.reopen',
  async execute(rawInput, ctx) {
    const input = movementActionSchema.parse(rawInput)
    const scope = resolveScope(ctx)
    const em = entityManager(ctx)
    const result = await em.transactional(async (tx) => {
      const { order, movement } = await lockMovement(ctx, tx, scope, input.id)
      if (movement.status !== 'completed') {
        return raiseFreightError(409, 'movement_not_reopenable', 'Only completed movements can be reopened.')
      }
      await voidActiveAccrualForMovement(tx, scope, movement.id, 'reopened', ctx.auth?.sub ?? null)
      movement.status = 'delivered'
      movement.actualEndAt = null
      movement.updatedAt = new Date()
      tx.persist(movement)
      await tx.flush()
      const rollup = await refreshOrderRollup(tx, scope, order)
      await tx.flush()
      return { movement, rollup, order }
    })
    await emitMovementChange(ctx, result.movement, scope, 'updated')
    await emitMovementLifecycle(result.movement, scope, 'freight_operations.movement.reopened')
    await emitOrderRollup(ctx, result.order, scope, result.rollup)
    return { movementId: result.movement.id }
  },
  buildLog: ({ input, ctx }) => {
    const scope = resolveScope(ctx)
    return {
      actionLabel: 'Reopen freight movement',
      resourceKind: FREIGHT_ORDER_MOVEMENT_ENTITY_ID,
      resourceId: String(input.id ?? ''),
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    }
  },
}

const deliverMovementCommand: CommandHandler<DeliverMovementInput, { movementId: string }> = {
  id: 'freight_operations.movements.deliver',
  async execute(rawInput, ctx) {
    const input = deliverMovementSchema.parse(rawInput)
    const scope = resolveScope(ctx)
    const settings = await loadSettings(ctx, scope)
    const em = entityManager(ctx)
    const result = await em.transactional(async (tx) => {
      const { order, movement } = await lockMovement(ctx, tx, scope, input.id)
      if (movement.status !== 'in_transit' && movement.status !== 'delivered') {
        return raiseFreightError(409, 'movement_not_in_transit', 'Only in-transit movements can be delivered.')
      }
      const podDocumentId = input.podDocumentId ?? movement.podDocumentId ?? null
      const podReference = input.podReference ?? movement.podReference ?? null
      if (settings.requirePodForBilling && !podDocumentId && !podReference) {
        return raiseFreightError(409, 'pod_required', 'A proof of delivery is required before delivery can be recorded.')
      }
      const now = new Date()
      if (movement.status === 'in_transit') movement.status = 'delivered'
      movement.actualEndAt = movement.actualEndAt ?? now
      movement.podDocumentId = podDocumentId
      movement.podReference = podReference
      movement.podReceivedAt = toDate(input.podReceivedAt) ?? movement.podReceivedAt ?? now
      movement.podReceivedByName = optionalString(input.podReceivedByName) ?? movement.podReceivedByName ?? null
      movement.updatedAt = now
      tx.persist(movement)
      await tx.flush()
      const rollup = await refreshOrderRollup(tx, scope, order)
      await tx.flush()
      return { movement, rollup, order }
    })
    await emitMovementChange(ctx, result.movement, scope, 'updated')
    await emitMovementLifecycle(result.movement, scope, 'freight_operations.movement.delivered')
    await emitOrderRollup(ctx, result.order, scope, result.rollup)
    return { movementId: result.movement.id }
  },
  buildLog: ({ input, ctx }) => {
    const scope = resolveScope(ctx)
    return {
      actionLabel: 'Deliver freight movement',
      resourceKind: FREIGHT_ORDER_MOVEMENT_ENTITY_ID,
      resourceId: input.id,
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    }
  },
}

registerCommand(dispatchMovementCommand)
registerCommand(startMovementCommand)
registerCommand(deliverMovementCommand)
registerCommand(completeMovementCommand)
registerCommand(cancelMovementCommand)
registerCommand(reopenMovementCommand)

export { isOrderCompletable }
