import { LockMode } from '@mikro-orm/core'
import type { EntityManager } from '@mikro-orm/postgresql'
import { registerCommand, type CommandHandler, type CommandRuntimeContext } from '@open-mercato/shared/lib/commands'
import { emitCrudSideEffects } from '@open-mercato/shared/lib/commands/helpers'
import { enforceCommandOptimisticLockWithGuards } from '@open-mercato/shared/lib/crud/optimistic-lock-command'
import type { DataEngine } from '@open-mercato/shared/lib/data/engine'
import { FreightCarrier, FreightOrder, FreightOrderExpense, FreightOrderMovement } from '../data/entities'
import {
  createExpenseSchema,
  updateExpenseSchema,
  expenseActionSchema,
  type CreateExpenseInput,
} from '../data/validators'
import { raiseFreightError } from '../lib/errors'
import { amountToString, computeLineEnvelope, computeQuantityAmount } from '../lib/money'
import { emitFreightEvent } from '../events'
import { resolveScope } from './crud'
import {
  FREIGHT_ORDER_EXPENSE_ENTITY_ID,
  freightExpenseEvents,
  freightExpenseIndexer,
} from './entities'

type Scope = { tenantId: string; organizationId: string }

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

async function lockOrder(tx: EntityManager, scope: Scope, orderId: string): Promise<FreightOrder> {
  const order = await tx.findOne(
    FreightOrder,
    { id: orderId, tenantId: scope.tenantId, organizationId: scope.organizationId, deletedAt: null },
    { lockMode: LockMode.PESSIMISTIC_WRITE },
  )
  if (!order) return raiseFreightError(404, 'order_not_found', 'Freight order not found.')
  if (order.orderType !== 'port_import') {
    return raiseFreightError(409, 'not_port_order', 'Expenses are only available for port-import orders.')
  }
  if (order.closeStatus !== 'open' && order.closeStatus !== 'failed') {
    return raiseFreightError(409, 'order_closed', 'A closed order cannot be changed.')
  }
  if (order.status === 'cancelled' || order.status === 'invoiced') {
    return raiseFreightError(409, 'order_not_editable', 'A cancelled or invoiced order cannot be changed.')
  }
  return order
}

async function lockExpense(
  ctx: CommandRuntimeContext,
  tx: EntityManager,
  scope: Scope,
  expenseId: string,
): Promise<{ order: FreightOrder; expense: FreightOrderExpense }> {
  const rows = await tx.getConnection().execute<Array<{ order_id: string }>>(
    `select order_id from freight_order_expenses
     where id = ? and tenant_id = ? and organization_id = ? and deleted_at is null
     limit 1`,
    [expenseId, scope.tenantId, scope.organizationId],
  )
  const orderId = rows[0]?.order_id
  if (!orderId) return raiseFreightError(404, 'expense_not_found', 'Freight expense not found.')
  const order = await lockOrder(tx, scope, orderId)
  const expense = await tx.findOne(
    FreightOrderExpense,
    { id: expenseId, tenantId: scope.tenantId, organizationId: scope.organizationId, deletedAt: null },
    { lockMode: LockMode.PESSIMISTIC_WRITE },
  )
  if (!expense) return raiseFreightError(404, 'expense_not_found', 'Freight expense not found.')
  await enforceCommandOptimisticLockWithGuards(ctx.container, {
    resourceKind: FREIGHT_ORDER_EXPENSE_ENTITY_ID,
    resourceId: expense.id,
    current: expense.updatedAt,
    request: ctx.request ?? null,
  })
  return { order, expense }
}

async function resolveVendorName(
  tx: EntityManager,
  scope: Scope,
  vendorId: string | null | undefined,
): Promise<string | null> {
  if (!vendorId) return null
  try {
    const rows = await tx.getConnection().execute<Array<{ name: string }>>(
      `select name from ap_vendors
       where id = ? and tenant_id = ? and organization_id = ? and deleted_at is null
       limit 1`,
      [vendorId, scope.tenantId, scope.organizationId],
    )
    return rows[0]?.name ?? null
  } catch {
    return null
  }
}

async function resolveCarrier(
  tx: EntityManager,
  scope: Scope,
  carrierId: string | null | undefined,
): Promise<FreightCarrier | null> {
  if (!carrierId) return null
  return tx.findOne(FreightCarrier, {
    id: carrierId,
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    deletedAt: null,
  })
}

function computeAmounts(input: {
  quantity?: string | null
  unitAmountNet?: string | null
  vatRate?: string | null
}, fallbackVatRate: string): {
  quantity: string
  unitAmountNet: string
  netAmount: string
  vatRate: string
  vatAmount: string
  grossAmount: string
} {
  const quantity = input.quantity ?? '1'
  const unitAmountNet = input.unitAmountNet ?? '0'
  const net = computeQuantityAmount(quantity, unitAmountNet)
  const vatRate = input.vatRate ?? fallbackVatRate
  const envelope = computeLineEnvelope(net, vatRate)
  return {
    quantity,
    unitAmountNet,
    netAmount: amountToString(net),
    vatRate: amountToString(Number(vatRate)),
    vatAmount: amountToString(envelope.tax),
    grossAmount: amountToString(envelope.gross),
  }
}

async function emitExpenseChange(
  ctx: CommandRuntimeContext,
  expense: FreightOrderExpense,
  scope: Scope,
  action: 'created' | 'updated' | 'deleted',
): Promise<void> {
  const dataEngine = ctx.container.resolve('dataEngine') as DataEngine
  await emitCrudSideEffects({
    dataEngine,
    action,
    entity: expense,
    identifiers: { id: expense.id, ...scope },
    actorUserId: ctx.auth?.sub ?? null,
    events: freightExpenseEvents,
    indexer: freightExpenseIndexer,
  })
}

function emitExpenseLifecycle(
  expense: FreightOrderExpense,
  scope: Scope,
  eventId: 'freight_operations.expense.received' | 'freight_operations.expense.voided',
): Promise<void> {
  return emitFreightEvent(eventId, {
    id: expense.id,
    orderId: expense.orderId,
    kind: expense.kind,
    status: expense.status,
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
  })
}

const createExpenseCommand: CommandHandler<CreateExpenseInput, { expenseId: string }> = {
  id: 'freight_operations.expenses.create',
  async execute(rawInput, ctx) {
    const input = createExpenseSchema.parse(rawInput)
    const scope = resolveScope(ctx)
    const em = entityManager(ctx)
    const expense = await em.transactional(async (tx) => {
      const order = await lockOrder(tx, scope, input.orderId)
      if (input.movementId) {
        const movement = await tx.findOne(FreightOrderMovement, {
          id: input.movementId,
          tenantId: scope.tenantId,
          organizationId: scope.organizationId,
          orderId: order.id,
          deletedAt: null,
        })
        if (!movement) return raiseFreightError(400, 'movement_not_in_order', 'The movement does not belong to this order.')
      }
      const currencyCode = (input.currencyCode ?? order.currencyCode).toUpperCase()
      if (currencyCode !== order.currencyCode.toUpperCase()) {
        return raiseFreightError(409, 'currency_mismatch', 'The expense currency must match the order currency.')
      }
      const carrier = await resolveCarrier(tx, scope, input.carrierId)
      const amounts = computeAmounts(
        {
          quantity: optionalString(input.quantity),
          unitAmountNet: String(input.unitAmountNet),
          vatRate: input.vatRate === undefined || input.vatRate === null ? null : String(input.vatRate),
        },
        order.vatRate,
      )
      const created = tx.create(FreightOrderExpense, {
        tenantId: scope.tenantId,
        organizationId: scope.organizationId,
        orderId: order.id,
        movementId: input.movementId ?? null,
        kind: input.kind,
        status: 'planned',
        serviceProviderType: input.serviceProviderType ?? (carrier ? 'carrier' : 'other'),
        carrierId: carrier?.id ?? null,
        vendorId: input.vendorId ?? null,
        vendorNameSnapshot: optionalString(input.vendorNameSnapshot)
          ?? (carrier ? carrier.name : await resolveVendorName(tx, scope, input.vendorId)),
        reference: optionalString(input.reference),
        slotNumber: optionalString(input.slotNumber),
        bookingReference: optionalString(input.bookingReference),
        reservedFrom: toDate(input.reservedFrom),
        reservedTo: toDate(input.reservedTo),
        description: input.description,
        serviceDate: toDate(input.serviceDate),
        quantity: amounts.quantity,
        unitAmountNet: amounts.unitAmountNet,
        netAmount: amounts.netAmount,
        vatRate: amounts.vatRate,
        vatAmount: amounts.vatAmount,
        grossAmount: amounts.grossAmount,
        currencyCode,
        isBillable: Boolean(input.isBillable ?? false),
        customerChargeNet: optionalString(input.customerChargeNet),
        invoiceNumber: optionalString(input.invoiceNumber),
        invoiceDate: toDate(input.invoiceDate),
        invoiceAttachmentId: input.invoiceAttachmentId ?? null,
        extractionId: input.extractionId ?? null,
        position: input.position ?? 0,
        notes: optionalString(input.notes),
        createdBy: ctx.auth?.sub ?? null,
      })
      tx.persist(created)
      await tx.flush()
      return created
    })
    await emitExpenseChange(ctx, expense, scope, 'created')
    return { expenseId: expense.id }
  },
  buildLog: ({ result, ctx }) => {
    const scope = resolveScope(ctx)
    return {
      actionLabel: 'Create freight expense',
      resourceKind: FREIGHT_ORDER_EXPENSE_ENTITY_ID,
      resourceId: result.expenseId,
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    }
  },
}

const updateExpenseCommand: CommandHandler<Record<string, unknown>, { expenseId: string }> = {
  id: 'freight_operations.expenses.update',
  async execute(rawInput, ctx) {
    const input = updateExpenseSchema.parse(rawInput)
    const scope = resolveScope(ctx)
    const em = entityManager(ctx)
    const expense = await em.transactional(async (tx) => {
      const { order, expense: current } = await lockExpense(ctx, tx, scope, input.id)
      if (current.status !== 'planned' && current.status !== 'received') {
        return raiseFreightError(409, 'expense_not_editable', 'Only planned or received expenses can be edited.')
      }
      if (input.movementId) {
        const movement = await tx.findOne(FreightOrderMovement, {
          id: input.movementId,
          tenantId: scope.tenantId,
          organizationId: scope.organizationId,
          orderId: order.id,
          deletedAt: null,
        })
        if (!movement) return raiseFreightError(400, 'movement_not_in_order', 'The movement does not belong to this order.')
      }
      const currencyCode = input.currencyCode
        ? input.currencyCode.toUpperCase()
        : current.currencyCode
      if (currencyCode !== order.currencyCode.toUpperCase()) {
        return raiseFreightError(409, 'currency_mismatch', 'The expense currency must match the order currency.')
      }
      const amounts = computeAmounts(
        {
          quantity: input.quantity === undefined ? current.quantity : optionalString(input.quantity),
          unitAmountNet: input.unitAmountNet === undefined ? current.unitAmountNet : String(input.unitAmountNet),
          vatRate: input.vatRate === undefined
            ? current.vatRate
            : input.vatRate === null ? null : String(input.vatRate),
        },
        order.vatRate,
      )
      Object.assign(current, compact({
        movementId: input.movementId,
        kind: input.kind,
        serviceProviderType: input.serviceProviderType,
        carrierId: input.carrierId,
        vendorId: input.vendorId,
        vendorNameSnapshot:
          input.vendorNameSnapshot === undefined ? undefined : optionalString(input.vendorNameSnapshot),
        reference: input.reference === undefined ? undefined : optionalString(input.reference),
        slotNumber: input.slotNumber === undefined ? undefined : optionalString(input.slotNumber),
        bookingReference: input.bookingReference === undefined ? undefined : optionalString(input.bookingReference),
        reservedFrom: input.reservedFrom === undefined ? undefined : toDate(input.reservedFrom),
        reservedTo: input.reservedTo === undefined ? undefined : toDate(input.reservedTo),
        description: input.description === undefined ? undefined : String(input.description),
        serviceDate: input.serviceDate === undefined ? undefined : toDate(input.serviceDate),
        quantity: amounts.quantity,
        unitAmountNet: amounts.unitAmountNet,
        netAmount: amounts.netAmount,
        vatRate: amounts.vatRate,
        vatAmount: amounts.vatAmount,
        grossAmount: amounts.grossAmount,
        currencyCode,
        isBillable: input.isBillable,
        customerChargeNet:
          input.customerChargeNet === undefined ? undefined : optionalString(input.customerChargeNet),
        invoiceNumber: input.invoiceNumber === undefined ? undefined : optionalString(input.invoiceNumber),
        invoiceDate: input.invoiceDate === undefined ? undefined : toDate(input.invoiceDate),
        invoiceAttachmentId: input.invoiceAttachmentId,
        extractionId: input.extractionId ?? undefined,
        position: input.position,
        notes: input.notes === undefined ? undefined : optionalString(input.notes),
        updatedAt: new Date(),
      }))
      tx.persist(current)
      await tx.flush()
      return current
    })
    await emitExpenseChange(ctx, expense, scope, 'updated')
    return { expenseId: expense.id }
  },
  buildLog: ({ input, ctx }) => {
    const scope = resolveScope(ctx)
    return {
      actionLabel: 'Update freight expense',
      resourceKind: FREIGHT_ORDER_EXPENSE_ENTITY_ID,
      resourceId: String(input.id ?? ''),
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    }
  },
}

const deleteExpenseCommand: CommandHandler<Record<string, unknown>, { id: string }> = {
  id: 'freight_operations.expenses.delete',
  async execute(rawInput, ctx) {
    const input = expenseActionSchema.parse(rawInput)
    const scope = resolveScope(ctx)
    const em = entityManager(ctx)
    const expense = await em.transactional(async (tx) => {
      const { expense: current } = await lockExpense(ctx, tx, scope, input.id)
      if (current.status !== 'planned') {
        return raiseFreightError(409, 'expense_not_deletable', 'Only planned expenses can be deleted.')
      }
      current.deletedAt = new Date()
      current.updatedAt = new Date()
      tx.persist(current)
      await tx.flush()
      return current
    })
    await emitExpenseChange(ctx, expense, scope, 'deleted')
    return { id: expense.id }
  },
  buildLog: ({ input, ctx }) => {
    const scope = resolveScope(ctx)
    return {
      actionLabel: 'Delete freight expense',
      resourceKind: FREIGHT_ORDER_EXPENSE_ENTITY_ID,
      resourceId: String(input.id ?? ''),
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    }
  },
}

const receiveExpenseCommand: CommandHandler<Record<string, unknown>, { expenseId: string }> = {
  id: 'freight_operations.expenses.receive',
  async execute(rawInput, ctx) {
    const input = expenseActionSchema.parse(rawInput)
    const scope = resolveScope(ctx)
    const em = entityManager(ctx)
    const expense = await em.transactional(async (tx) => {
      const { expense: current } = await lockExpense(ctx, tx, scope, input.id)
      if (current.status !== 'planned') {
        return raiseFreightError(409, 'expense_not_receivable', 'Only planned expenses can be received.')
      }
      current.status = 'received'
      current.updatedAt = new Date()
      tx.persist(current)
      await tx.flush()
      return current
    })
    await emitExpenseChange(ctx, expense, scope, 'updated')
    await emitExpenseLifecycle(expense, scope, 'freight_operations.expense.received')
    return { expenseId: expense.id }
  },
  buildLog: ({ input, ctx }) => {
    const scope = resolveScope(ctx)
    return {
      actionLabel: 'Receive freight expense',
      resourceKind: FREIGHT_ORDER_EXPENSE_ENTITY_ID,
      resourceId: String(input.id ?? ''),
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    }
  },
}

const voidExpenseCommand: CommandHandler<Record<string, unknown>, { expenseId: string }> = {
  id: 'freight_operations.expenses.void',
  async execute(rawInput, ctx) {
    const input = expenseActionSchema.parse(rawInput)
    const scope = resolveScope(ctx)
    const em = entityManager(ctx)
    const expense = await em.transactional(async (tx) => {
      const { expense: current } = await lockExpense(ctx, tx, scope, input.id)
      if (current.status !== 'planned' && current.status !== 'received') {
        return raiseFreightError(409, 'expense_not_voidable', 'Only planned or received expenses can be voided.')
      }
      current.status = 'void'
      current.updatedAt = new Date()
      tx.persist(current)
      await tx.flush()
      return current
    })
    await emitExpenseChange(ctx, expense, scope, 'updated')
    await emitExpenseLifecycle(expense, scope, 'freight_operations.expense.voided')
    return { expenseId: expense.id }
  },
  buildLog: ({ input, ctx }) => {
    const scope = resolveScope(ctx)
    return {
      actionLabel: 'Void freight expense',
      resourceKind: FREIGHT_ORDER_EXPENSE_ENTITY_ID,
      resourceId: String(input.id ?? ''),
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    }
  },
}

registerCommand(createExpenseCommand)
registerCommand(updateExpenseCommand)
registerCommand(deleteExpenseCommand)
registerCommand(receiveExpenseCommand)
registerCommand(voidExpenseCommand)
