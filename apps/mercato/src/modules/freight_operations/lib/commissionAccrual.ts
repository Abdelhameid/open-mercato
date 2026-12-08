import type { EntityManager } from '@mikro-orm/postgresql'
import type { CommandRuntimeContext } from '@open-mercato/shared/lib/commands'
import {
  FreightCommissionAccrual,
  FreightCommissionRule,
  FreightOrder,
  FreightOrderExpense,
  FreightOrderMovement,
  type OrderLegType,
} from '../data/entities'
import { computeCommissionAmount, computeCommissionBasisQuantity } from './commissionMath'
import { selectCommissionRule, type CommissionRuleCandidate } from './commissionRules'
import { toAmountNumber } from './money'

type Scope = { tenantId: string; organizationId: string }

export async function resolveDriverEmployeeId(
  tx: EntityManager,
  scope: Scope,
  driverId: string | null | undefined,
): Promise<string | null> {
  if (!driverId) return null
  try {
    const rows = await tx.getConnection().execute<Array<{ employee_id: string }>>(
      `select dp.employee_id from hr_driver_profiles dp
       join hr_employees e on e.id = dp.employee_id and e.deleted_at is null
       where dp.id = ? and dp.tenant_id = ? and dp.organization_id = ? and dp.deleted_at is null
       limit 1`,
      [driverId, scope.tenantId, scope.organizationId],
    )
    return rows[0]?.employee_id ?? null
  } catch {
    // HR is optional; a driver without a resolvable employee is audited as skipped.
    return null
  }
}

function ruleSnapshot(rule: FreightCommissionRule): Record<string, unknown> {
  return {
    id: rule.id,
    code: rule.code,
    name: rule.name,
    priority: rule.priority,
    effectiveFrom: rule.effectiveFrom ?? null,
    effectiveTo: rule.effectiveTo ?? null,
    customerId: rule.customerId ?? null,
    legType: rule.legType ?? null,
    portOfLoadingId: rule.portOfLoadingId ?? null,
    portOfDischargeId: rule.portOfDischargeId ?? null,
    originText: rule.originText ?? null,
    destinationText: rule.destinationText ?? null,
    vehicleTypeId: rule.vehicleTypeId ?? null,
    equipmentType: rule.equipmentType ?? null,
    basis: rule.basis,
    rateAmount: rule.rateAmount,
    minimumAmount: rule.minimumAmount ?? null,
    maximumAmount: rule.maximumAmount ?? null,
    currencyCode: rule.currencyCode,
    includeBillableExpensesInRevenue: rule.includeBillableExpensesInRevenue,
    snapshotAt: new Date().toISOString(),
  }
}

function toCandidate(rule: FreightCommissionRule): CommissionRuleCandidate {
  return {
    id: rule.id,
    code: rule.code,
    name: rule.name,
    isActive: rule.isActive,
    priority: rule.priority,
    effectiveFrom: rule.effectiveFrom ?? null,
    effectiveTo: rule.effectiveTo ?? null,
    customerId: rule.customerId ?? null,
    legType: rule.legType ?? null,
    portOfLoadingId: rule.portOfLoadingId ?? null,
    portOfDischargeId: rule.portOfDischargeId ?? null,
    originText: rule.originText ?? null,
    destinationText: rule.destinationText ?? null,
    vehicleTypeId: rule.vehicleTypeId ?? null,
    equipmentType: rule.equipmentType ?? null,
    basis: rule.basis,
    rateAmount: rule.rateAmount,
    minimumAmount: rule.minimumAmount ?? null,
    maximumAmount: rule.maximumAmount ?? null,
    currencyCode: rule.currencyCode,
    includeBillableExpensesInRevenue: rule.includeBillableExpensesInRevenue,
  }
}

async function createSkippedAccrual(
  tx: EntityManager,
  scope: Scope,
  order: FreightOrder,
  movement: FreightOrderMovement,
  reason: string,
): Promise<FreightCommissionAccrual> {
  const accrual = tx.create(FreightCommissionAccrual, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    orderId: order.id,
    movementId: movement.id,
    driverId: movement.driverId ?? null,
    employeeId: null,
    driverSnapshot: (movement.driverSnapshot as Record<string, unknown> | null | undefined) ?? null,
    basis: 'per_movement',
    basisQuantity: '1.0000',
    rateAmount: '0',
    computedAmountNet: '0',
    currencyCode: order.currencyCode,
    status: 'skipped',
    skipReason: reason,
    hrSyncStatus: 'skipped',
  })
  tx.persist(accrual)
  return accrual
}

async function orderRevenueShare(
  tx: EntityManager,
  scope: Scope,
  order: FreightOrder,
  movement: FreightOrderMovement,
  includeBillableExpenses: boolean,
): Promise<number> {
  const explicit = toAmountNumber(movement.freightRevenueNet)
  let revenue = explicit
  if (explicit <= 0) {
    const activeCount = await tx.count(FreightOrderMovement, {
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
      orderId: order.id,
      deletedAt: null,
      status: { $ne: 'cancelled' },
    })
    const orderNet = toAmountNumber(order.agreedAmountNet) + toAmountNumber(order.adjustmentAmountNet)
    revenue = activeCount > 0 ? orderNet / activeCount : orderNet
  }
  if (includeBillableExpenses) {
    const expenses = await tx.find(FreightOrderExpense, {
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
      orderId: order.id,
      isBillable: true,
      deletedAt: null,
      status: { $ne: 'void' },
    })
    revenue += expenses.reduce(
      (sum, expense) => sum + toAmountNumber(expense.customerChargeNet ?? expense.netAmount),
      0,
    )
  }
  return revenue
}

export async function accrueCommissionForMovement(
  tx: EntityManager,
  _ctx: CommandRuntimeContext,
  scope: Scope,
  order: FreightOrder,
  movement: FreightOrderMovement,
): Promise<FreightCommissionAccrual | null> {
  if (order.orderType !== 'port_import') return null
  const existing = await tx.findOne(FreightCommissionAccrual, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    movementId: movement.id,
    voidedAt: null,
    deletedAt: null,
  })
  if (existing) return existing
  if (movement.assignmentMode !== 'own_fleet') {
    return createSkippedAccrual(tx, scope, order, movement, 'subcontracted')
  }
  if (movement.commissionExcluded) return createSkippedAccrual(tx, scope, order, movement, 'excluded')
  if (!movement.driverId) return createSkippedAccrual(tx, scope, order, movement, 'no_driver')

  const employeeId = await resolveDriverEmployeeId(tx, scope, movement.driverId)
  if (!employeeId) return createSkippedAccrual(tx, scope, order, movement, 'no_hr_employee')

  const rules = await tx.find(FreightCommissionRule, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    isActive: true,
    deletedAt: null,
  })
  const ruleById = new Map(rules.map((rule) => [rule.id, rule]))
  const movementDate = movement.actualEndAt ?? movement.actualStartAt ?? movement.plannedStartAt ?? new Date()
  const vehicleSnapshot = movement.vehicleSnapshot ?? {}
  const vehicleTypeId = typeof vehicleSnapshot.vehicleType === 'string' ? vehicleSnapshot.vehicleType : null
  const equipmentType = typeof vehicleSnapshot.equipmentType === 'string' ? vehicleSnapshot.equipmentType : null
  const matched = selectCommissionRule(rules.map(toCandidate), {
    customerId: order.customerId,
    legType: movement.legType as OrderLegType,
    portOfLoadingId: order.portOfLoadingId ?? null,
    portOfDischargeId: order.portOfDischargeId ?? null,
    origin: movement.origin,
    destination: movement.destination,
    vehicleTypeId,
    equipmentType,
    movementDate,
    currencyCode: order.currencyCode,
  })
  if (!matched) return createSkippedAccrual(tx, scope, order, movement, 'no_rule')
  const rule = ruleById.get(matched.id)
  if (!rule) return createSkippedAccrual(tx, scope, order, movement, 'no_rule')

  const revenueNet = await orderRevenueShare(tx, scope, order, movement, rule.includeBillableExpensesInRevenue)
  const facts = {
    basis: rule.basis,
    rateAmount: rule.rateAmount,
    minimumAmount: rule.minimumAmount,
    maximumAmount: rule.maximumAmount,
    distanceKm: movement.distanceKm,
    billableWeightKg: order.billableWeightKg,
    revenueNet,
  }
  const accrual = tx.create(FreightCommissionAccrual, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    orderId: order.id,
    movementId: movement.id,
    ruleId: rule.id,
    ruleSnapshot: ruleSnapshot(rule),
    driverId: movement.driverId,
    employeeId,
    driverSnapshot: (movement.driverSnapshot as Record<string, unknown> | null | undefined) ?? null,
    basis: rule.basis,
    basisQuantity: computeCommissionBasisQuantity(facts),
    rateAmount: rule.rateAmount,
    computedAmountNet: computeCommissionAmount(facts),
    currencyCode: order.currencyCode,
    status: 'accrued',
    hrSyncStatus: 'pending',
  })
  tx.persist(accrual)
  return accrual
}

export async function voidActiveAccrualsForOrder(
  tx: EntityManager,
  scope: Scope,
  orderId: string,
  reason: string,
  actorUserId: string | null,
): Promise<number> {
  const accruals = await tx.find(FreightCommissionAccrual, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    orderId,
    voidedAt: null,
    deletedAt: null,
  })
  const now = new Date()
  for (const accrual of accruals) {
    accrual.status = 'voided'
    accrual.voidedAt = now
    accrual.voidedBy = actorUserId
    accrual.voidReason = reason
    accrual.updatedAt = now
    tx.persist(accrual)
  }
  return accruals.length
}

export async function voidActiveAccrualForMovement(
  tx: EntityManager,
  scope: Scope,
  movementId: string,
  reason: string,
  actorUserId: string | null,
): Promise<number> {
  const accrual = await tx.findOne(FreightCommissionAccrual, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    movementId,
    voidedAt: null,
    deletedAt: null,
  })
  if (!accrual) return 0
  const now = new Date()
  accrual.status = 'voided'
  accrual.voidedAt = now
  accrual.voidedBy = actorUserId
  accrual.voidReason = reason
  accrual.updatedAt = now
  tx.persist(accrual)
  return 1
}

export async function previewCommission(
  tx: EntityManager,
  scope: Scope,
  rule: FreightCommissionRule,
  order: FreightOrder,
  movement: FreightOrderMovement,
): Promise<{
  basisQuantity: string
  amount: string
  revenueNet: number
  currencyCode: string
}> {
  const revenueNet = await orderRevenueShare(tx, scope, order, movement, rule.includeBillableExpensesInRevenue)
  const facts = {
    basis: rule.basis,
    rateAmount: rule.rateAmount,
    minimumAmount: rule.minimumAmount,
    maximumAmount: rule.maximumAmount,
    distanceKm: movement.distanceKm,
    billableWeightKg: order.billableWeightKg,
    revenueNet,
  }
  return {
    basisQuantity: computeCommissionBasisQuantity(facts),
    amount: computeCommissionAmount(facts),
    revenueNet,
    currencyCode: order.currencyCode,
  }
}

export async function recomputeOrderAccruals(
  tx: EntityManager,
  ctx: CommandRuntimeContext,
  scope: Scope,
  order: FreightOrder,
): Promise<{ voided: number; accrued: number }> {
  const voided = await voidActiveAccrualsForOrder(tx, scope, order.id, 'recomputed', ctx.auth?.sub ?? null)
  await tx.flush()
  const movements = await tx.find(FreightOrderMovement, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    orderId: order.id,
    status: 'completed',
    deletedAt: null,
  })
  let accrued = 0
  for (const movement of movements) {
    const existing = await tx.findOne(FreightCommissionAccrual, {
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
      movementId: movement.id,
      voidedAt: null,
      deletedAt: null,
    })
    if (existing) continue
    const accrual = await accrueCommissionForMovement(tx, ctx, scope, order, movement)
    if (accrual) accrued += 1
  }
  return { voided, accrued }
}
