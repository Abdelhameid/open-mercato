import { LockMode } from '@mikro-orm/core'
import type { EntityManager } from '@mikro-orm/postgresql'
import { registerCommand, type CommandHandler, type CommandRuntimeContext } from '@open-mercato/shared/lib/commands'
import { enforceCommandOptimisticLockWithGuards } from '@open-mercato/shared/lib/crud/optimistic-lock-command'
import { FreightCommissionAccrual, FreightOrder } from '../data/entities'
import {
  commissionRecomputeSchema,
  commissionSyncPayrollSchema,
  commissionVoidSchema,
} from '../data/validators'
import { raiseFreightError } from '../lib/errors'
import { recomputeOrderAccruals } from '../lib/commissionAccrual'
import { emitFreightEvent } from '../events'
import { resolveScope } from './crud'

type Scope = { tenantId: string; organizationId: string }

function entityManager(ctx: CommandRuntimeContext): EntityManager {
  return (ctx.container.resolve('em') as EntityManager).fork()
}

async function lockPortOrder(tx: EntityManager, scope: Scope, orderId: string): Promise<FreightOrder> {
  const order = await tx.findOne(
    FreightOrder,
    { id: orderId, tenantId: scope.tenantId, organizationId: scope.organizationId, deletedAt: null },
    { lockMode: LockMode.PESSIMISTIC_WRITE },
  )
  if (!order) return raiseFreightError(404, 'order_not_found', 'Freight order not found.')
  if (order.orderType !== 'port_import') {
    return raiseFreightError(409, 'not_port_order', 'Commissions are only available for port-import orders.')
  }
  if (order.closeStatus !== 'open' && order.closeStatus !== 'failed') {
    return raiseFreightError(409, 'order_closed', 'A closed order cannot be recomputed.')
  }
  return order
}

const recomputeCommissionsCommand: CommandHandler<{ orderId: string }, { voided: number; accrued: number }> = {
  id: 'freight_operations.commissions.recompute_order',
  async execute(rawInput, ctx) {
    const input = commissionRecomputeSchema.parse(rawInput)
    const scope = resolveScope(ctx)
    const em = entityManager(ctx)
    const result = await em.transactional(async (tx) => {
      const order = await lockPortOrder(tx, scope, input.orderId)
      const counts = await recomputeOrderAccruals(tx, ctx, scope, order)
      await tx.flush()
      return counts
    })
    await emitFreightEvent('freight_operations.commission.recomputed', {
      orderId: input.orderId,
      voided: result.voided,
      accrued: result.accrued,
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    })
    return result
  },
  buildLog: ({ input, ctx }) => {
    const scope = resolveScope(ctx)
    return {
      actionLabel: 'Recompute driver commissions',
      resourceKind: 'freight_operations:freight_commission_accrual',
      resourceId: input.orderId,
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    }
  },
}

const voidCommissionCommand: CommandHandler<{ id: string; reason?: string | null }, { accrualId: string }> = {
  id: 'freight_operations.commissions.void',
  async execute(rawInput, ctx) {
    const input = commissionVoidSchema.parse(rawInput)
    const scope = resolveScope(ctx)
    const em = entityManager(ctx)
    const accrual = await em.transactional(async (tx) => {
      const current = await tx.findOne(
        FreightCommissionAccrual,
        {
          id: input.id,
          tenantId: scope.tenantId,
          organizationId: scope.organizationId,
          deletedAt: null,
        },
        { lockMode: LockMode.PESSIMISTIC_WRITE },
      )
      if (!current) return raiseFreightError(404, 'commission_not_found', 'Commission accrual not found.')
      await enforceCommandOptimisticLockWithGuards(ctx.container, {
        resourceKind: 'freight_operations:freight_commission_accrual',
        resourceId: current.id,
        current: current.updatedAt,
        request: ctx.request ?? null,
      })
      if (current.voidedAt) return raiseFreightError(409, 'commission_already_void', 'The commission is already void.')
      if (current.status === 'paid') {
        return raiseFreightError(409, 'commission_already_paid', 'A paid commission cannot be voided.')
      }
      if (current.hrIncentiveId) {
        return raiseFreightError(
          409,
          'commission_has_hr_incentive',
          'Void the HR incentive before voiding a commission that was sent to payroll.',
        )
      }
      current.status = 'voided'
      current.voidedAt = new Date()
      current.voidedBy = ctx.auth?.sub ?? null
      current.voidReason = input.reason ?? null
      current.updatedAt = new Date()
      tx.persist(current)
      await tx.flush()
      return current
    })
    await emitFreightEvent('freight_operations.commission.voided', {
      id: accrual.id,
      orderId: accrual.orderId,
      movementId: accrual.movementId,
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    })
    return { accrualId: accrual.id }
  },
  buildLog: ({ input, ctx }) => {
    const scope = resolveScope(ctx)
    return {
      actionLabel: 'Void driver commission',
      resourceKind: 'freight_operations:freight_commission_accrual',
      resourceId: input.id,
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    }
  },
}

const syncPayrollCommand: CommandHandler<{ orderId: string }, { updated: number }> = {
  id: 'freight_operations.commissions.sync_payroll',
  async execute(rawInput, ctx) {
    const input = commissionSyncPayrollSchema.parse(rawInput)
    const scope = resolveScope(ctx)
    const em = entityManager(ctx)
    const result = await em.transactional(async (tx) => {
      const order = await tx.findOne(FreightOrder, {
        id: input.orderId,
        tenantId: scope.tenantId,
        organizationId: scope.organizationId,
        deletedAt: null,
      })
      if (!order) return raiseFreightError(404, 'order_not_found', 'Freight order not found.')
      const accruals = await tx.find(FreightCommissionAccrual, {
        tenantId: scope.tenantId,
        organizationId: scope.organizationId,
        orderId: order.id,
        hrIncentiveId: { $ne: null },
        voidedAt: null,
        deletedAt: null,
      })
      if (accruals.length === 0) return { updated: 0 }
      const incentiveIds = accruals
        .map((accrual) => accrual.hrIncentiveId)
        .filter((id): id is string => typeof id === 'string' && id.length > 0)
      if (incentiveIds.length === 0) return { updated: 0 }
      let rows: Array<{ id: string; status: string; payroll_run_id: string | null }> = []
      try {
        const placeholders = incentiveIds.map(() => '?').join(', ')
        rows = await tx.getConnection().execute<Array<{ id: string; status: string; payroll_run_id: string | null }>>(
          `select id, status, payroll_run_id from hr_employee_incentives
           where id in (${placeholders}) and tenant_id = ? and organization_id = ? and deleted_at is null`,
          [...incentiveIds, scope.tenantId, scope.organizationId],
        )
      } catch {
        return { updated: 0 }
      }
      const byId = new Map(rows.map((row) => [row.id, row]))
      let updated = 0
      for (const accrual of accruals) {
        const incentive = accrual.hrIncentiveId ? byId.get(accrual.hrIncentiveId) : null
        if (!incentive) continue
        const now = new Date()
        if (incentive.payroll_run_id) {
          accrual.status = 'paid'
          accrual.payrollRunId = incentive.payroll_run_id
          accrual.hrSyncStatus = 'created'
          accrual.hrSyncedAt = accrual.hrSyncedAt ?? now
          updated += 1
        } else if (incentive.status === 'approved' && accrual.status === 'accrued') {
          accrual.status = 'included'
          accrual.hrSyncStatus = 'created'
          accrual.hrSyncedAt = accrual.hrSyncedAt ?? now
          updated += 1
        }
        accrual.updatedAt = now
        tx.persist(accrual)
      }
      await tx.flush()
      return { updated }
    })
    await emitFreightEvent('freight_operations.commission.included_in_payroll', {
      orderId: input.orderId,
      updated: result.updated,
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    })
    return result
  },
  buildLog: ({ input, ctx }) => {
    const scope = resolveScope(ctx)
    return {
      actionLabel: 'Sync freight commissions with payroll',
      resourceKind: 'freight_operations:freight_commission_accrual',
      resourceId: input.orderId,
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    }
  },
}

registerCommand(recomputeCommissionsCommand)
registerCommand(voidCommissionCommand)
registerCommand(syncPayrollCommand)
