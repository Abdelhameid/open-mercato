import type { EntityManager } from '@mikro-orm/postgresql'
import { resolveTranslations } from '@open-mercato/shared/lib/i18n/server'
import { FreightCommissionAccrual, FreightOrder, FreightOrderExpense, FreightOrderMovement, type ExpenseKind } from '../data/entities'
import type { FreightSettings } from './freightSettings'
import { movementHasPod } from './movementState'
import { buildInvoiceDraft, type FreightDraftLineInput, type FreightInvoiceDraft } from './invoiceDraft'
import { toAmountNumber } from './money'

export type ClosingScope = { tenantId: string; organizationId: string }

export type CloseBlocker = { code: string; message: string }

export type ClosingContext = {
  movements: FreightOrderMovement[]
  expenses: FreightOrderExpense[]
  accruals: FreightCommissionAccrual[]
  expenseAccountIds: Partial<Record<ExpenseKind, string>>
  blockers: CloseBlocker[]
  warnings: string[]
}

type AccountRow = { id: string; code: string }

export async function resolveExpenseAccountIds(
  tx: EntityManager,
  scope: ClosingScope,
  settings: FreightSettings,
): Promise<Partial<Record<ExpenseKind, string>>> {
  const codes = Array.from(new Set(Object.values(settings.expenseAccountCodes)))
  if (codes.length === 0) return {}
  const rows = await tx.getConnection().execute<AccountRow[]>(
    `select id, code from gl_accounts
     where code in (${codes.map(() => '?').join(', ')})
       and tenant_id = ? and organization_id = ? and deleted_at is null`,
    [...codes, scope.tenantId, scope.organizationId],
  )
  const idByCode = new Map(rows.map((row) => [row.code, row.id]))
  const resolved: Partial<Record<ExpenseKind, string>> = {}
  for (const [kind, code] of Object.entries(settings.expenseAccountCodes)) {
    const id = idByCode.get(code)
    if (id) resolved[kind as ExpenseKind] = id
  }
  return resolved
}

/**
 * No side effects: everything a close needs is read and checked here so the
 * command can fail with actionable blockers before any document is created.
 */
export async function loadClosingContext(
  tx: EntityManager,
  scope: ClosingScope,
  order: FreightOrder,
  settings: FreightSettings,
): Promise<ClosingContext> {
  const movements = await tx.find(FreightOrderMovement, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    orderId: order.id,
    deletedAt: null,
  }, { orderBy: { sequence: 'asc' } })
  const expenses = await tx.find(FreightOrderExpense, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    orderId: order.id,
    deletedAt: null,
  }, { orderBy: { position: 'asc' } })
  const accruals = await tx.find(FreightCommissionAccrual, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    orderId: order.id,
    deletedAt: null,
    voidedAt: null,
  })
  const expenseAccountIds = await resolveExpenseAccountIds(tx, scope, settings)
  const { translate } = await resolveTranslations()
  const blockers: CloseBlocker[] = []
  const warnings: string[] = []

  if (order.closeStatus !== 'open' && order.closeStatus !== 'failed') {
    blockers.push({ code: 'close_state', message: translate('freight_operations.close.blockers.close_state', 'The order is already closed or closing.') })
  }
  const closeReadyStatus = order.status === 'completed'
    || (order.status === 'invoiced' && Boolean(order.salesInvoiceId))
  if (!closeReadyStatus) {
    blockers.push({ code: 'order_not_completed', message: translate('freight_operations.close.blockers.order_not_completed', 'Only completed orders can be closed.') })
  }
  const activeMovements = movements.filter((movement) => movement.status !== 'cancelled')
  if (activeMovements.length === 0) {
    blockers.push({ code: 'no_movements', message: translate('freight_operations.close.blockers.no_movements', 'The order has no movements to close.') })
  }
  const incomplete = activeMovements.filter((movement) => movement.status !== 'completed')
  if (incomplete.length > 0) {
    blockers.push({
      code: 'movements_incomplete',
      message: translate('freight_operations.close.blockers.movements_incomplete', '{count} movement(s) are not completed yet.', { count: incomplete.length }),
    })
  }
  if (settings.requirePodForClose) {
    const missingPod = activeMovements.filter((movement) => movement.status === 'completed' && !movementHasPod(movement))
    if (missingPod.length > 0) {
      blockers.push({
        code: 'movement_pod_missing',
        message: translate('freight_operations.close.blockers.pod_missing', '{count} completed movement(s) have no proof of delivery.', { count: missingPod.length }),
      })
    }
  }
  if (!order.blNumber || order.blNumber.trim().length === 0) {
    blockers.push({ code: 'bl_missing', message: translate('freight_operations.close.blockers.bl_missing', 'The bill-of-lading number is required before closing.') })
  }
  const plannedExpenses = expenses.filter((expense) => expense.status === 'planned')
  if (plannedExpenses.length > 0) {
    blockers.push({
      code: 'expenses_planned',
      message: translate('freight_operations.close.blockers.expenses_planned', '{count} expense(s) are still planned; receive or void them first.', { count: plannedExpenses.length }),
    })
  }
  for (const movement of activeMovements) {
    if (movement.assignmentMode !== 'subcontracted') continue
    if (toAmountNumber(movement.subcontractCostNet) <= 0) continue
    if (!movement.carrierId || !movement.carrierSnapshot || typeof movement.carrierSnapshot.apVendorId !== 'string') {
      blockers.push({
        code: 'carrier_vendor_missing',
        message: translate('freight_operations.close.blockers.carrier_vendor_missing', 'Movement {sequence} has no carrier AP vendor.', { sequence: movement.sequence }),
      })
    }
    if (!expenseAccountIds.carrier_freight) {
      blockers.push({
        code: 'expense_account_missing',
        message: translate('freight_operations.close.blockers.expense_account_missing', 'The expense account {code} is not configured.', { code: settings.expenseAccountCodes.carrier_freight }),
      })
    }
  }
  const vendorExpenses = expenses.filter((expense) => expense.status === 'received' && expense.vendorId)
  for (const expense of vendorExpenses) {
    if (!expenseAccountIds[expense.kind]) {
      blockers.push({
        code: 'expense_account_missing',
        message: translate('freight_operations.close.blockers.expense_account_missing_kind', 'The expense account for {kind} ({code}) is not configured.', { kind: expense.kind, code: settings.expenseAccountCodes[expense.kind] ?? 'unset' }),
      })
    }
  }
  const billableExpenses = expenses.filter((expense) => expense.isBillable && expense.status !== 'void')
  if (billableExpenses.length > 0 && !expenseAccountIds.other && !expenseAccountIds.handling) {
    warnings.push(translate('freight_operations.close.warnings.no_general_account', 'No general expense account is configured; billable expenses are invoiced without AP lines.'))
  }
  const currencyMismatch = expenses.filter((expense) => expense.currencyCode.toUpperCase() !== order.currencyCode.toUpperCase())
  if (currencyMismatch.length > 0) {
    blockers.push({
      code: 'currency_mismatch',
      message: translate('freight_operations.close.blockers.currency_mismatch', 'Every expense must use the order currency before closing.'),
    })
  }
  return { movements, expenses, accruals, expenseAccountIds, blockers, warnings }
}

export function billableExpenseCharge(expense: FreightOrderExpense): number {
  return toAmountNumber(expense.customerChargeNet ?? expense.netAmount)
}

export function buildCloseInvoiceDraft(
  order: FreightOrder,
  expenses: FreightOrderExpense[],
  orderLineName: string,
): FreightInvoiceDraft {
  const billable = expenses.filter((expense) => expense.isBillable && expense.status !== 'void')
  const billedExpenseNet = billable.reduce((sum, expense) => sum + billableExpenseCharge(expense), 0)
  const baseNet = toAmountNumber(order.agreedAmountNet) + toAmountNumber(order.adjustmentAmountNet)
  const freightNet = Math.max(0, baseNet - billedExpenseNet)
  const lines: FreightDraftLineInput[] = [{
    name: orderLineName.replaceAll('{orderNumber}', order.orderNumber),
    description: `${order.cargoDescription}\n${order.pickupLocation} → ${order.dropoffLocation}`,
    productId: order.catalogProductId ?? null,
    netAmount: freightNet,
    taxRatePercent: order.vatRate,
    metadata: { freight: { kind: 'freight', orderId: order.id } },
  }]
  for (const expense of billable) {
    lines.push({
      name: expense.description,
      description: expense.reference ? `${expense.kind} — ${expense.reference}` : expense.kind,
      productId: null,
      netAmount: billableExpenseCharge(expense),
      taxRatePercent: expense.vatRate || order.vatRate,
      metadata: { freight: { kind: 'billable_expense', expenseId: expense.id, expenseKind: expense.kind } },
    })
  }
  return buildInvoiceDraft(lines, order.vatRate)
}
