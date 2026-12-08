import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { isCrudHttpError } from '@open-mercato/shared/lib/crud/errors'
import { FreightOrder, FreightOrderContainer } from '../../../data/entities'
import { setOrderContainersSchema } from '../../../data/validators'
import { executeFreightAction, resolveFreightActionContext } from '../../../lib/apiAction'
import { FREIGHT_ORDER_ENTITY_ID } from '../../../commands/entities'
import '../../../commands/ordersContainers'

export const metadata = {
  path: '/freight_operations/orders/containers',
  GET: { requireAuth: true, requireFeatures: ['freight.read'] },
  POST: { requireAuth: true, requireFeatures: ['freight.orders.manage'] },
}

const querySchema = z.object({ orderId: z.string().uuid() })

function serializeContainer(row: FreightOrderContainer) {
  return {
    id: row.id,
    containerTypeId: row.containerTypeId ?? null,
    containerTypeSnapshot: row.containerTypeSnapshot ?? null,
    containerNumber: row.containerNumber ?? null,
    sealNumber: row.sealNumber ?? null,
    tareWeightKg: row.tareWeightKg ?? null,
    grossWeightKg: row.grossWeightKg ?? null,
    payloadWeightKg: row.payloadWeightKg ?? null,
    source: row.source,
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
    const order = await em.findOne(FreightOrder, {
      id: parsed.orderId,
      tenantId: context.tenantId,
      organizationId: context.organizationId,
      deletedAt: null,
    })
    if (!order) {
      return NextResponse.json(
        { error: context.translate('freight_operations.errors.order_not_found', 'Freight order not found.') },
        { status: 404 },
      )
    }
    const rows = await em.find(
      FreightOrderContainer,
      {
        tenantId: context.tenantId,
        organizationId: context.organizationId,
        orderId: order.id,
        deletedAt: null,
      },
      { orderBy: { position: 'asc' } },
    )
    return NextResponse.json({
      items: rows.map(serializeContainer),
      containerTareTotalKg: order.containerTareTotalKg,
      billableWeightKg: order.billableWeightKg ?? null,
      shipmentWeightKg: order.shipmentWeightKg ?? null,
      includeContainerTare: order.includeContainerTare,
      billableWeightOverrideKg: order.billableWeightOverrideKg ?? null,
      updatedAt: order.updatedAt ?? null,
    })
  } catch (err) {
    if (isCrudHttpError(err)) return NextResponse.json(err.body, { status: err.status })
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid input', details: err.issues }, { status: 400 })
    }
    return NextResponse.json({ error: 'Unable to load the order containers.' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  return executeFreightAction<{
    orderId: string
    containerTareTotalKg: string
    billableWeightKg: string | null
  }>(req, {
    parse: (raw) => setOrderContainersSchema.parse(raw),
    resourceKind: FREIGHT_ORDER_ENTITY_ID,
    resourceId: (input) => String(input.id),
    commandId: 'freight_operations.orders.containers.replace',
    errorMessageKey: 'containers_replace_failed',
    errorFallback: 'Unable to save the order containers.',
    toResponse: (result) => ({
      orderId: result.orderId,
      containerTareTotalKg: result.containerTareTotalKg,
      billableWeightKg: result.billableWeightKg,
    }),
  })
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'Read or replace the containers of a port-import freight order',
  methods: {
    GET: {
      summary: 'List the containers of an order',
      responses: [{
        status: 200,
        description: 'Containers and the derived billable weight',
        schema: z.object({
          items: z.array(z.record(z.string(), z.unknown())),
          containerTareTotalKg: z.string(),
          billableWeightKg: z.string().nullable().optional(),
          includeContainerTare: z.boolean().optional(),
          billableWeightOverrideKg: z.string().nullable().optional(),
          updatedAt: z.string().nullable().optional(),
        }),
      }],
    },
    POST: {
      summary: 'Replace the whole container set and recalculate tare and billable weight',
      requestBody: { contentType: 'application/json', schema: setOrderContainersSchema },
      responses: [{
        status: 200,
        description: 'Containers saved',
        schema: z.object({
          ok: z.boolean(),
          orderId: z.string().uuid(),
          containerTareTotalKg: z.string(),
          billableWeightKg: z.string().nullable().optional(),
        }),
      }],
    },
  },
}
