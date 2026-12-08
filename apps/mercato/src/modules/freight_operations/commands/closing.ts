import { LockMode } from '@mikro-orm/core'
import type { EntityManager } from '@mikro-orm/postgresql'
import { registerCommand, type CommandBus, type CommandHandler, type CommandRuntimeContext } from '@open-mercato/shared/lib/commands'
import { CrudHttpError } from '@open-mercato/shared/lib/crud/errors'
import { resolveTranslations } from '@open-mercato/shared/lib/i18n/server'
import { createLogger } from '@open-mercato/shared/lib/logger'
import { emitCrudSideEffects } from '@open-mercato/shared/lib/commands/helpers'
import type { DataEngine } from '@open-mercato/shared/lib/data/engine'
import type { ModuleConfigService } from '@open-mercato/core/modules/configs/lib/module-config-service'
import {
  FreightCommissionAccrual,
  FreightOrder,
  FreightOrderExpense,
  FreightOrderMovement,
} from '../data/entities'
import { orderActionSchema } from '../data/validators'
import { deterministicInternalNumber, ensureApDraft, type ApDraftLine } from '../lib/apBridge'
import { buildCloseInvoiceDraft, loadClosingContext, type ClosingContext } from '../lib/closing'
import { createCommissionIncentives } from '../lib/payrollBridge'
import { raiseFreightError } from '../lib/errors'
import { readFreightSettings, type FreightScope, type FreightSettings } from '../lib/freightSettings'
import { toAmountNumber } from '../lib/money'
import { createFreightSalesInvoice } from '../lib/salesBridge'
import { emitFreightEvent } from '../events'
import { resolveScope } from './crud'
import {
  FREIGHT_ORDER_ENTITY_ID,
  freightOrderEvents,
  freightOrderIndexer,
} from './entities'

const logger = createLogger('freight_operations')
const ONE_DAY_MS = 24 * 60 * 60 * 1000

type Scope = { tenantId: string; organizationId: string }

type SalesPair = {
  salesOrderId: string
  salesInvoiceId: string
  salesInvoiceNumber: string | null
}

type ApLink = {
  movementId?: string
  expenseId?: string
  invoiceId: string
  status: string
}

type CloseOrderResult = {
  orderId: string
  closeStatus: 'closed'
  salesOrderId: string
  salesInvoiceId: string
  salesInvoiceNumber: string | null
  apInvoiceIds: string[]
  hrIncentiveIds: string[]
  warnings: string[]
}

function entityManager(ctx: CommandRuntimeContext): EntityManager {
  return (ctx.container.resolve('em') as EntityManager).fork()
}

async function loadSettings(ctx: CommandRuntimeContext, scope: FreightScope): Promise<FreightSettings> {
  const configService = ctx.container.resolve('moduleConfigService') as ModuleConfigService
  return readFreightSettings(configService, scope)
}

async function lockOrder(tx: EntityManager, scope: Scope, orderId: string): Promise<FreightOrder> {
  const order = await tx.findOne(
    FreightOrder,
    { id: orderId, tenantId: scope.tenantId, organizationId: scope.organizationId, deletedAt: null },
    { lockMode: LockMode.PESSIMISTIC_WRITE },
  )
  if (!order) return raiseFreightError(404, 'order_not_found', 'Freight order not found.')
  if (order.orderType !== 'port_import') {
    return raiseFreightError(409, 'use_invoice', 'Land orders are invoiced through the legacy order invoice action.')
  }
  return order
}

async function findSalesPair(tx: EntityManager, scope: Scope, order: FreightOrder): Promise<SalesPair | null> {
  if (order.salesInvoiceId) {
    const rows = await tx.getConnection().execute<Array<{ order_id: string; invoice_id: string; invoice_number: string | null }>>(
      `select i.order_id, i.id as invoice_id, i.invoice_number from sales_invoices i
       where i.id = ? and i.tenant_id = ? and i.organization_id = ? and i.deleted_at is null limit 1`,
      [order.salesInvoiceId, scope.tenantId, scope.organizationId],
    )
    const row = rows[0]
    if (row) {
      return {
        salesOrderId: row.order_id,
        salesInvoiceId: row.invoice_id,
        salesInvoiceNumber: row.invoice_number ?? null,
      }
    }
  }
  const rows = await tx.getConnection().execute<Array<{ order_id: string; invoice_id: string; invoice_number: string | null }>>(
    `select o.id as order_id, i.id as invoice_id, i.invoice_number
     from sales_orders o
     join sales_invoices i on i.order_id = o.id
     where o.tenant_id = ? and o.organization_id = ? and o.external_reference = ?
       and i.deleted_at is null
       and (i.status is null or lower(i.status) not in ('void', 'voided', 'cancelled'))
     order by i.created_at desc limit 1`,
    [scope.tenantId, scope.organizationId, order.orderNumber],
  )
  const row = rows[0]
  return row
    ? { salesOrderId: row.order_id, salesInvoiceId: row.invoice_id, salesInvoiceNumber: row.invoice_number ?? null }
    : null
}

async function ensureSalesInvoice(
  tx: EntityManager,
  ctx: CommandRuntimeContext,
  scope: Scope,
  order: FreightOrder,
  settings: FreightSettings,
  context: ClosingContext,
): Promise<SalesPair> {
  const existing = await findSalesPair(tx, scope, order)
  if (existing) return existing
  const { translate } = await resolveTranslations()
  const orderLineName = translate('freight_operations.invoice.line.orderName', 'Freight transport {orderNumber}')
  const draft = buildCloseInvoiceDraft(order, context.expenses, orderLineName)
  if (toAmountNumber(draft.grandTotalGrossAmount) <= 0) {
    return raiseFreightError(409, 'close_zero_amount', 'The close invoice has no amount to bill.')
  }
  const dueAt = new Date(Date.now() + settings.defaultPaymentTermsDays * ONE_DAY_MS)
  const bridge = await createFreightSalesInvoice(ctx, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    customerEntityId: order.customerId,
    currencyCode: order.currencyCode,
    externalReference: order.orderNumber,
    metadata: {
      freight: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        kind: 'port_close',
        closeAttempt: order.closeAttempt,
      },
    },
    dueAt,
    channelId: settings.salesChannelId,
    draft,
  })
  return {
    salesOrderId: bridge.salesOrderId,
    salesInvoiceId: bridge.salesInvoiceId,
    salesInvoiceNumber: bridge.salesInvoiceNumber,
  }
}

async function vendorCode(tx: EntityManager, scope: Scope, vendorId: string): Promise<string | null> {
  const rows = await tx.getConnection().execute<Array<{ code: string | null }>>(
    `select code from ap_vendors
     where id = ? and tenant_id = ? and organization_id = ? and deleted_at is null limit 1`,
    [vendorId, scope.tenantId, scope.organizationId],
  )
  return rows[0]?.code ?? null
}

async function createCarrierApDrafts(
  tx: EntityManager,
  ctx: CommandRuntimeContext,
  scope: Scope,
  order: FreightOrder,
  context: ClosingContext,
  issueDate: string,
): Promise<ApLink[]> {
  const groups = new Map<string, { vendorId: string; code: string; currencyCode: string; lines: ApDraftLine[]; movements: FreightOrderMovement[] }>()
  for (const movement of context.movements) {
    if (movement.status !== 'completed' || movement.assignmentMode !== 'subcontracted') continue
    if (toAmountNumber(movement.subcontractCostNet) <= 0) continue
    const snapshot = (movement.carrierSnapshot ?? {}) as Record<string, unknown>
    const vendorId = typeof snapshot.apVendorId === 'string' ? snapshot.apVendorId : null
    if (!movement.carrierId || !vendorId) continue
    const key = `${vendorId}|${order.currencyCode.toUpperCase()}`
    const group = groups.get(key) ?? {
      vendorId,
      code: typeof snapshot.code === 'string' ? snapshot.code : movement.carrierId.slice(0, 8),
      currencyCode: order.currencyCode,
      lines: [],
      movements: [],
    }
    group.lines.push({
      description: `Movement ${movement.sequence}: ${movement.origin} → ${movement.destination}`,
      expenseAccountId: context.expenseAccountIds.carrier_freight as string,
      netAmount: movement.subcontractCostNet ?? 0,
      vatRate: movement.subcontractVatRate ?? order.vatRate,
    })
    group.movements.push(movement)
    groups.set(key, group)
  }
  const links: ApLink[] = []
  for (const group of groups.values()) {
    const result = await ensureApDraft(ctx, scope, {
      vendorId: group.vendorId,
      internalNumber: deterministicInternalNumber(['FREIGHT', order.orderNumber, 'C', group.code]),
      vendorInvoiceNumber: group.movements.find((movement) => movement.carrierInvoiceNumber)?.carrierInvoiceNumber ?? null,
      issueDate,
      dueDate: new Date(Date.now() + 30 * ONE_DAY_MS).toISOString().slice(0, 10),
      currencyCode: group.currencyCode,
      description: `Carrier costs for freight order ${order.orderNumber}`,
      lines: group.lines,
    })
    if (result.status === 'void' || result.status === 'voided') {
      return raiseFreightError(409, 'ap_bill_void', 'A linked carrier bill was voided; reopen the AP process before closing.')
    }
    for (const movement of group.movements) {
      links.push({ movementId: movement.id, invoiceId: result.invoiceId, status: result.status })
    }
  }
  return links
}

async function createExpenseApDrafts(
  tx: EntityManager,
  ctx: CommandRuntimeContext,
  scope: Scope,
  order: FreightOrder,
  context: ClosingContext,
  issueDate: string,
): Promise<ApLink[]> {
  const groups = new Map<string, { vendorId: string; currencyCode: string; lines: ApDraftLine[]; expenses: FreightOrderExpense[] }>()
  for (const expense of context.expenses) {
    if (expense.status !== 'received' || !expense.vendorId) continue
    const accountId = context.expenseAccountIds[expense.kind] ?? context.expenseAccountIds.other
    if (!accountId) continue
    const key = `${expense.vendorId}|${expense.currencyCode.toUpperCase()}`
    const group = groups.get(key) ?? {
      vendorId: expense.vendorId,
      currencyCode: expense.currencyCode,
      lines: [],
      expenses: [],
    }
    group.lines.push({
      description: `${expense.kind}: ${expense.description}`,
      expenseAccountId: accountId,
      netAmount: expense.netAmount,
      vatRate: expense.vatRate,
    })
    group.expenses.push(expense)
    groups.set(key, group)
  }
  const links: ApLink[] = []
  for (const group of groups.values()) {
    const code = await vendorCode(tx, scope, group.vendorId) ?? group.vendorId.slice(0, 8)
    const result = await ensureApDraft(ctx, scope, {
      vendorId: group.vendorId,
      internalNumber: deterministicInternalNumber(['FREIGHT', order.orderNumber, 'E', code]),
      issueDate,
      dueDate: new Date(Date.now() + 30 * ONE_DAY_MS).toISOString().slice(0, 10),
      currencyCode: group.currencyCode,
      description: `Vendor costs for freight order ${order.orderNumber}`,
      lines: group.lines,
    })
    if (result.status === 'void' || result.status === 'voided') {
      return raiseFreightError(409, 'ap_bill_void', 'A linked vendor bill was voided; reopen the AP process before closing.')
    }
    for (const expense of group.expenses) {
      links.push({ expenseId: expense.id, invoiceId: result.invoiceId, status: result.status })
    }
  }
  return links
}

async function postApDrafts(
  ctx: CommandRuntimeContext,
  links: ApLink[],
  enabled: boolean,
): Promise<string[]> {
  if (!enabled) return []
  const commandBus = ctx.container.resolve('commandBus') as CommandBus
  const warnings: string[] = []
  const attempted = new Set<string>()
  for (const link of links) {
    if (attempted.has(link.invoiceId)) continue
    attempted.add(link.invoiceId)
    if (link.status !== 'draft') continue
    try {
      await commandBus.execute('financial.ap_vendor_invoices.post', {
        input: { id: link.invoiceId },
        ctx,
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'unknown error'
      warnings.push(`AP bill ${link.invoiceId} stays draft: ${message}`)
    }
  }
  return warnings
}

async function markCloseFailed(
  em: EntityManager,
  scope: Scope,
  orderId: string,
  message: string,
  warnings: string[],
): Promise<void> {
  try {
    await em.transactional(async (tx) => {
      const order = await tx.findOne(
        FreightOrder,
        { id: orderId, tenantId: scope.tenantId, organizationId: scope.organizationId, deletedAt: null },
        { lockMode: LockMode.PESSIMISTIC_WRITE },
      )
      if (!order || order.closeStatus === 'closed') return
      order.closeStatus = 'failed'
      order.closeError = message.slice(0, 2000)
      order.closeWarnings = warnings
      order.updatedAt = new Date()
      tx.persist(order)
      await tx.flush()
    })
  } catch (err) {
    logger.error('freight_operations.close.mark_failed_failed', { err, orderId })
  }
}

const closeOrderCommand: CommandHandler<{ id: string }, CloseOrderResult> = {
  id: 'freight_operations.orders.close',
  async execute(rawInput, ctx) {
    const input = orderActionSchema.parse(rawInput)
    const scope = resolveScope(ctx)
    const settings = await loadSettings(ctx, scope)
    const em = entityManager(ctx)
    const { translate } = await resolveTranslations()

    const claim = await em.transactional(async (tx) => {
      const order = await lockOrder(tx, scope, input.id)
      if (order.closeStatus !== 'open' && order.closeStatus !== 'failed') {
        return raiseFreightError(409, 'close_state', 'The order is already closing or closed.')
      }
      const context = await loadClosingContext(tx, scope, order, settings)
      if (context.blockers.length > 0) {
        order.closeStatus = 'failed'
        order.closeError = context.blockers.map((blocker) => blocker.message).join(' ')
        order.closeWarnings = context.warnings
        order.closeAttempt += 1
        order.closeAttemptedAt = new Date()
        order.updatedAt = new Date()
        tx.persist(order)
        await tx.flush()
        return { ok: false as const, blockers: context.blockers }
      }
      order.closeStatus = 'in_progress'
      order.closeAttempt += 1
      order.closeAttemptedAt = new Date()
      order.closeKey = crypto.randomUUID()
      order.closeError = null
      order.closeWarnings = context.warnings
      order.updatedAt = new Date()
      tx.persist(order)
      await tx.flush()
      return { ok: true as const, order, context }
    })
    if (!claim.ok) {
      throw new CrudHttpError(409, {
        error: translate('freight_operations.errors.close_preflight_failed', 'The order is not ready to close.'),
        blockers: claim.blockers,
      })
    }

    const warnings = [...claim.context.warnings]
    try {
      const sales = await ensureSalesInvoice(em.fork(), ctx, scope, claim.order, settings, claim.context)
      await em.transactional(async (tx) => {
        const order = await lockOrder(tx, scope, claim.order.id)
        order.salesOrderId = sales.salesOrderId
        order.salesInvoiceId = sales.salesInvoiceId
        order.invoicedAt = order.invoicedAt ?? new Date()
        order.status = 'invoiced'
        order.updatedAt = new Date()
        tx.persist(order)
        await tx.flush()
      })
      const issueDate = new Date().toISOString().slice(0, 10)
      const apLinks = [
        ...await createCarrierApDrafts(em.fork(), ctx, scope, claim.order, claim.context, issueDate),
        ...await createExpenseApDrafts(em.fork(), ctx, scope, claim.order, claim.context, issueDate),
      ]
      const commission = await createCommissionIncentives(
        ctx,
        scope,
        claim.order,
        claim.context.accruals,
        { enabled: settings.commissionHrSyncEnabled },
      )
      warnings.push(...commission.warnings)
      warnings.push(...await postApDrafts(ctx, apLinks, settings.closeAutoPostGl))

      const closed = await em.transactional(async (tx) => {
        const order = await lockOrder(tx, scope, claim.order.id)
        if (order.closeStatus !== 'in_progress') {
          return raiseFreightError(409, 'close_state', 'The order is not in the closing state.')
        }
        const now = new Date()
        for (const link of apLinks) {
          if (link.movementId) {
            const movement = await tx.findOne(FreightOrderMovement, {
              id: link.movementId,
              tenantId: scope.tenantId,
              organizationId: scope.organizationId,
              deletedAt: null,
            })
            if (movement) {
              movement.carrierApInvoiceId = link.invoiceId
              movement.updatedAt = now
              tx.persist(movement)
            }
          }
          if (link.expenseId) {
            const expense = await tx.findOne(FreightOrderExpense, {
              id: link.expenseId,
              tenantId: scope.tenantId,
              organizationId: scope.organizationId,
              deletedAt: null,
            })
            if (expense) {
              expense.apVendorInvoiceId = link.invoiceId
              expense.status = 'billed'
              expense.updatedAt = now
              tx.persist(expense)
            }
          }
        }
        for (const update of commission.updates) {
          const accrual = await tx.findOne(FreightCommissionAccrual, {
            id: update.accrualId,
            tenantId: scope.tenantId,
            organizationId: scope.organizationId,
            deletedAt: null,
          })
          if (!accrual) continue
          accrual.hrIncentiveId = update.incentiveId
          accrual.hrSyncStatus = 'created'
          accrual.hrSyncedAt = now
          accrual.status = 'included'
          accrual.updatedAt = now
          tx.persist(accrual)
        }
        order.closeStatus = 'closed'
        order.closeError = null
        order.closeWarnings = warnings
        order.closedAt = now
        order.invoicedAt = order.invoicedAt ?? now
        order.status = 'invoiced'
        order.updatedAt = now
        tx.persist(order)
        await tx.flush()
        return order
      })
      const dataEngine = ctx.container.resolve('dataEngine') as DataEngine
      await emitCrudSideEffects({
        dataEngine,
        action: 'updated',
        entity: closed,
        identifiers: { id: closed.id, tenantId: scope.tenantId, organizationId: scope.organizationId },
        actorUserId: ctx.auth?.sub ?? null,
        events: freightOrderEvents,
        indexer: freightOrderIndexer,
      })
      await emitFreightEvent('freight_operations.order.closed', {
        id: closed.id,
        orderNumber: closed.orderNumber,
        salesInvoiceId: sales.salesInvoiceId,
        salesInvoiceNumber: sales.salesInvoiceNumber,
        apInvoiceIds: Array.from(new Set(apLinks.map((link) => link.invoiceId))),
        hrIncentiveIds: commission.incentiveIds,
        warnings,
        tenantId: scope.tenantId,
        organizationId: scope.organizationId,
      })
      return {
        orderId: closed.id,
        closeStatus: 'closed',
        salesOrderId: sales.salesOrderId,
        salesInvoiceId: sales.salesInvoiceId,
        salesInvoiceNumber: sales.salesInvoiceNumber,
        apInvoiceIds: Array.from(new Set(apLinks.map((link) => link.invoiceId))),
        hrIncentiveIds: commission.incentiveIds,
        warnings,
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Close failed'
      logger.error('freight_operations.close.failed', { err, orderId: claim.order.id })
      await markCloseFailed(em, scope, claim.order.id, message, warnings)
      throw err
    }
  },
  buildLog: ({ input, ctx }) => {
    const scope = resolveScope(ctx)
    return {
      actionLabel: 'Close port freight order',
      resourceKind: FREIGHT_ORDER_ENTITY_ID,
      resourceId: String(input.id),
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    }
  },
}

registerCommand(closeOrderCommand)

export const CLOSE_ORDER_COMMAND_ID = 'freight_operations.orders.close'
export type { CloseOrderResult }
