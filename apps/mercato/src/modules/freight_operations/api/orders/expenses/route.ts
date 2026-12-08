import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { isCrudHttpError } from '@open-mercato/shared/lib/crud/errors'
import { FreightOrderExpense } from '../../../data/entities'
import {
  createExpenseSchema,
  expenseActionSchema,
  updateExpenseSchema,
} from '../../../data/validators'
import { executeFreightAction, resolveFreightActionContext } from '../../../lib/apiAction'
import {
  FREIGHT_ORDER_ENTITY_ID,
  FREIGHT_ORDER_EXPENSE_ENTITY_ID,
} from '../../../commands/entities'
import '../../../commands/expenses'

export const metadata = {
  path: '/freight_operations/orders/expenses',
  GET: { requireAuth: true, requireFeatures: ['freight.read'] },
  POST: { requireAuth: true, requireFeatures: ['freight.expenses.manage'] },
  PUT: { requireAuth: true, requireFeatures: ['freight.expenses.manage'] },
  DELETE: { requireAuth: true, requireFeatures: ['freight.expenses.manage'] },
}

const querySchema = z.object({ orderId: z.string().uuid() })

function serializeExpense(row: FreightOrderExpense) {
  return {
    id: row.id,
    orderId: row.orderId,
    movementId: row.movementId ?? null,
    kind: row.kind,
    status: row.status,
    serviceProviderType: row.serviceProviderType,
    carrierId: row.carrierId ?? null,
    vendorId: row.vendorId ?? null,
    vendorNameSnapshot: row.vendorNameSnapshot ?? null,
    reference: row.reference ?? null,
    slotNumber: row.slotNumber ?? null,
    bookingReference: row.bookingReference ?? null,
    reservedFrom: row.reservedFrom ?? null,
    reservedTo: row.reservedTo ?? null,
    description: row.description,
    serviceDate: row.serviceDate ?? null,
    quantity: row.quantity,
    unitAmountNet: row.unitAmountNet,
    netAmount: row.netAmount,
    vatRate: row.vatRate,
    vatAmount: row.vatAmount,
    grossAmount: row.grossAmount,
    currencyCode: row.currencyCode,
    isBillable: row.isBillable,
    customerChargeNet: row.customerChargeNet ?? null,
    invoiceNumber: row.invoiceNumber ?? null,
    invoiceDate: row.invoiceDate ?? null,
    invoiceAttachmentId: row.invoiceAttachmentId ?? null,
    extractionId: row.extractionId ?? null,
    apVendorInvoiceId: row.apVendorInvoiceId ?? null,
    position: row.position,
    notes: row.notes ?? null,
    updatedAt: row.updatedAt ?? null,
  }
}

export async function GET(req: Request) {
  try {
    const context = await resolveFreightActionContext(req)
    const url = new URL(req.url)
    const parsed = querySchema.parse({ orderId: url.searchParams.get('orderId') })
    const em = (context.ctx.container.resolve('em') as EntityManager).fork()
    const rows = await em.find(
      FreightOrderExpense,
      {
        tenantId: context.tenantId,
        organizationId: context.organizationId,
        orderId: parsed.orderId,
        deletedAt: null,
      },
      { orderBy: { position: 'asc', createdAt: 'asc' } },
    )
    return NextResponse.json({ items: rows.map(serializeExpense) })
  } catch (err) {
    if (isCrudHttpError(err)) return NextResponse.json(err.body, { status: err.status })
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid input', details: err.issues }, { status: 400 })
    }
    return NextResponse.json({ error: 'Unable to load the order expenses.' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  return executeFreightAction<{ expenseId: string }>(req, {
    parse: (raw) => createExpenseSchema.parse(raw),
    resourceKind: FREIGHT_ORDER_ENTITY_ID,
    resourceId: (input) => String(input.orderId),
    operation: 'create',
    commandId: 'freight_operations.expenses.create',
    errorMessageKey: 'expense_create_failed',
    errorFallback: 'Unable to create the expense.',
    toResponse: (result) => ({ expenseId: result.expenseId }),
  })
}

export async function PUT(req: Request) {
  return executeFreightAction<{ expenseId: string }>(req, {
    parse: (raw) => updateExpenseSchema.parse(raw),
    resourceKind: FREIGHT_ORDER_EXPENSE_ENTITY_ID,
    resourceId: (input) => String(input.id),
    commandId: 'freight_operations.expenses.update',
    errorMessageKey: 'expense_update_failed',
    errorFallback: 'Unable to update the expense.',
    toResponse: (result) => ({ expenseId: result.expenseId }),
  })
}

export async function DELETE(req: Request) {
  return executeFreightAction<{ id: string }>(req, {
    parse: (raw) => expenseActionSchema.parse(raw),
    resourceKind: FREIGHT_ORDER_EXPENSE_ENTITY_ID,
    resourceId: (input) => String(input.id),
    operation: 'delete',
    commandId: 'freight_operations.expenses.delete',
    errorMessageKey: 'expense_delete_failed',
    errorFallback: 'Unable to delete the expense.',
    toResponse: (result) => ({ id: result.id }),
  })
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'List, create, update or delete port-import expenses',
  methods: {
    GET: {
      summary: 'List the expenses of an order',
      responses: [{
        status: 200,
        description: 'Expenses in display order',
        schema: z.object({ items: z.array(z.record(z.string(), z.unknown())) }),
      }],
    },
    POST: {
      summary: 'Create a planned expense',
      requestBody: { contentType: 'application/json', schema: createExpenseSchema },
      responses: [{
        status: 200,
        description: 'Expense created',
        schema: z.object({ ok: z.boolean(), expenseId: z.string().uuid() }),
      }],
    },
    PUT: {
      summary: 'Update a planned or received expense',
      requestBody: { contentType: 'application/json', schema: updateExpenseSchema },
      responses: [{
        status: 200,
        description: 'Expense updated',
        schema: z.object({ ok: z.boolean(), expenseId: z.string().uuid() }),
      }],
    },
    DELETE: {
      summary: 'Delete a planned expense',
      requestBody: { contentType: 'application/json', schema: expenseActionSchema },
      responses: [{
        status: 200,
        description: 'Expense deleted',
        schema: z.object({ ok: z.boolean(), id: z.string().uuid() }),
      }],
    },
  },
}
