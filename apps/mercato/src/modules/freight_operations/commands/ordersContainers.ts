import { LockMode } from '@mikro-orm/core'
import type { EntityManager } from '@mikro-orm/postgresql'
import { registerCommand, type CommandHandler, type CommandRuntimeContext } from '@open-mercato/shared/lib/commands'
import { emitCrudSideEffects } from '@open-mercato/shared/lib/commands/helpers'
import { enforceCommandOptimisticLockWithGuards } from '@open-mercato/shared/lib/crud/optimistic-lock-command'
import type { DataEngine } from '@open-mercato/shared/lib/data/engine'
import { FreightOrder, FreightOrderContainer } from '../data/entities'
import { setOrderContainersSchema, type SetOrderContainersInput } from '../data/validators'
import { computeBillableWeightKg, computeContainerPayloadKg, sumContainerTareKg } from '../lib/containerWeight'
import { raiseFreightError } from '../lib/errors'
import { emitFreightEvent } from '../events'
import { resolveScope } from './crud'
import { FREIGHT_ORDER_ENTITY_ID, freightOrderEvents, freightOrderIndexer } from './entities'

function entityManager(ctx: CommandRuntimeContext): EntityManager {
  return (ctx.container.resolve('em') as EntityManager).fork()
}

const replaceOrderContainersCommand: CommandHandler<
  SetOrderContainersInput,
  { orderId: string; containerTareTotalKg: string; billableWeightKg: string | null }
> = {
  id: 'freight_operations.orders.containers.replace',
  async execute(rawInput, ctx) {
    const input = setOrderContainersSchema.parse(rawInput)
    const scope = resolveScope(ctx)
    const em = entityManager(ctx)
    const result = await em.transactional(async (tx) => {
      const order = await tx.findOne(
        FreightOrder,
        {
          id: input.id,
          tenantId: scope.tenantId,
          organizationId: scope.organizationId,
          deletedAt: null,
        },
        { lockMode: LockMode.PESSIMISTIC_WRITE },
      )
      if (!order) return raiseFreightError(404, 'order_not_found', 'Freight order not found.')
      if (order.status !== 'draft' && order.status !== 'confirmed') {
        return raiseFreightError(409, 'order_not_editable', 'Only draft or confirmed orders can be edited.')
      }
      if (order.closeStatus !== 'open' && order.closeStatus !== 'failed') {
        return raiseFreightError(409, 'order_closed', 'A closed order cannot be edited.')
      }
      await enforceCommandOptimisticLockWithGuards(ctx.container, {
        resourceKind: FREIGHT_ORDER_ENTITY_ID,
        resourceId: order.id,
        current: order.updatedAt,
        request: ctx.request ?? null,
      })

      const existing = await tx.find(FreightOrderContainer, {
        tenantId: scope.tenantId,
        organizationId: scope.organizationId,
        orderId: order.id,
        deletedAt: null,
      })
      const now = new Date()
      for (const row of existing) {
        row.deletedAt = now
        row.updatedAt = now
      }
      // Flush the soft-deletes before inserting replacements: reusing a
      // container number in the same set would otherwise race the partial
      // unique index on (order_id, container_number) when both writes are
      // batched into one unit of work.
      await tx.flush()

      input.containers.forEach((container, index) => {
        tx.persist(tx.create(FreightOrderContainer, {
          tenantId: scope.tenantId,
          organizationId: scope.organizationId,
          orderId: order.id,
          containerTypeId: container.containerTypeId ?? null,
          containerTypeSnapshot: (container.containerTypeSnapshot as Record<string, unknown> | null | undefined) ?? null,
          containerNumber: container.containerNumber?.trim() || null,
          sealNumber: container.sealNumber?.trim() || null,
          tareWeightKg: container.tareWeightKg ?? null,
          grossWeightKg: container.grossWeightKg ?? null,
          payloadWeightKg: computeContainerPayloadKg({
            tareWeightKg: container.tareWeightKg,
            grossWeightKg: container.grossWeightKg,
            payloadWeightKg: container.payloadWeightKg,
          }),
          source: container.source ?? 'manual',
          position: container.position ?? index,
          notes: container.notes?.trim() || null,
          createdBy: ctx.auth?.sub ?? null,
          createdAt: now,
          updatedAt: now,
        }))
      })

      const containerTareTotalKg = sumContainerTareKg(input.containers)
      order.containerTareTotalKg = containerTareTotalKg
      order.billableWeightKg = computeBillableWeightKg({
        shipmentWeightKg: order.shipmentWeightKg,
        containerTareTotalKg,
        includeContainerTare: order.includeContainerTare,
        overrideKg: order.billableWeightOverrideKg,
      })
      order.updatedAt = now
      await tx.flush()
      return {
        orderId: order.id,
        containerTareTotalKg,
        billableWeightKg: order.billableWeightKg ?? null,
      }
    })

    const order = await em.findOne(FreightOrder, {
      id: result.orderId,
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
      deletedAt: null,
    })
    if (order) {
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
    }
    await emitFreightEvent('freight_operations.order.containers_updated', {
      id: result.orderId,
      orderId: result.orderId,
      containerTareTotalKg: result.containerTareTotalKg,
      billableWeightKg: result.billableWeightKg,
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    })
    return result
  },
  buildLog: ({ input, ctx }) => {
    const scope = resolveScope(ctx)
    return {
      actionLabel: 'Replace order containers',
      resourceKind: FREIGHT_ORDER_ENTITY_ID,
      resourceId: input.id,
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    }
  },
}

registerCommand(replaceOrderContainersCommand)
