import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { isCrudHttpError } from '@open-mercato/shared/lib/crud/errors'
import { FreightOrderMovement } from '../../../data/entities'
import {
  createMovementSchema,
  movementActionSchema,
  updateMovementSchema,
} from '../../../data/validators'
import { executeFreightAction, resolveFreightActionContext } from '../../../lib/apiAction'
import {
  FREIGHT_ORDER_ENTITY_ID,
  FREIGHT_ORDER_MOVEMENT_ENTITY_ID,
} from '../../../commands/entities'
import '../../../commands/movements'

export const metadata = {
  path: '/freight_operations/orders/movements',
  GET: { requireAuth: true, requireFeatures: ['freight.read'] },
  POST: { requireAuth: true, requireFeatures: ['freight.movements.manage'] },
  PUT: { requireAuth: true, requireFeatures: ['freight.movements.manage'] },
  DELETE: { requireAuth: true, requireFeatures: ['freight.movements.manage'] },
}

const querySchema = z.object({ orderId: z.string().uuid() })

function serializeMovement(row: FreightOrderMovement) {
  return {
    id: row.id,
    orderId: row.orderId,
    sequence: row.sequence,
    legType: row.legType,
    status: row.status,
    origin: row.origin,
    destination: row.destination,
    originPortId: row.originPortId ?? null,
    originSnapshot: row.originSnapshot ?? null,
    destinationPortId: row.destinationPortId ?? null,
    destinationSnapshot: row.destinationSnapshot ?? null,
    plannedStartAt: row.plannedStartAt ?? null,
    plannedEndAt: row.plannedEndAt ?? null,
    actualStartAt: row.actualStartAt ?? null,
    actualEndAt: row.actualEndAt ?? null,
    assignmentMode: row.assignmentMode,
    vehicleId: row.vehicleId ?? null,
    driverId: row.driverId ?? null,
    vehicleSnapshot: row.vehicleSnapshot ?? null,
    driverSnapshot: row.driverSnapshot ?? null,
    transportTripId: row.transportTripId ?? null,
    carrierId: row.carrierId ?? null,
    carrierSnapshot: row.carrierSnapshot ?? null,
    carrierDriverName: row.carrierDriverName ?? null,
    carrierVehiclePlate: row.carrierVehiclePlate ?? null,
    distanceKm: row.distanceKm ?? null,
    subcontractCostNet: row.subcontractCostNet ?? null,
    subcontractVatRate: row.subcontractVatRate ?? null,
    carrierInvoiceNumber: row.carrierInvoiceNumber ?? null,
    carrierApInvoiceId: row.carrierApInvoiceId ?? null,
    freightRevenueNet: row.freightRevenueNet ?? null,
    commissionExcluded: row.commissionExcluded,
    podDocumentId: row.podDocumentId ?? null,
    podReference: row.podReference ?? null,
    podReceivedAt: row.podReceivedAt ?? null,
    podReceivedByName: row.podReceivedByName ?? null,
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
      FreightOrderMovement,
      {
        tenantId: context.tenantId,
        organizationId: context.organizationId,
        orderId: parsed.orderId,
        deletedAt: null,
      },
      { orderBy: { sequence: 'asc' } },
    )
    return NextResponse.json({ items: rows.map(serializeMovement) })
  } catch (err) {
    if (isCrudHttpError(err)) return NextResponse.json(err.body, { status: err.status })
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid input', details: err.issues }, { status: 400 })
    }
    return NextResponse.json({ error: 'Unable to load the order movements.' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  return executeFreightAction<{ movementId: string }>(req, {
    parse: (raw) => createMovementSchema.parse(raw),
    resourceKind: FREIGHT_ORDER_ENTITY_ID,
    resourceId: (input) => String(input.orderId),
    operation: 'create',
    commandId: 'freight_operations.movements.create',
    errorMessageKey: 'movement_create_failed',
    errorFallback: 'Unable to create the movement.',
    toResponse: (result) => ({ movementId: result.movementId }),
  })
}

export async function PUT(req: Request) {
  return executeFreightAction<{ movementId: string }>(req, {
    parse: (raw) => updateMovementSchema.parse(raw),
    resourceKind: FREIGHT_ORDER_MOVEMENT_ENTITY_ID,
    resourceId: (input) => String(input.id),
    commandId: 'freight_operations.movements.update',
    errorMessageKey: 'movement_update_failed',
    errorFallback: 'Unable to update the movement.',
    toResponse: (result) => ({ movementId: result.movementId }),
  })
}

export async function DELETE(req: Request) {
  return executeFreightAction<{ id: string }>(req, {
    parse: (raw) => movementActionSchema.parse(raw),
    resourceKind: FREIGHT_ORDER_MOVEMENT_ENTITY_ID,
    resourceId: (input) => String(input.id),
    operation: 'delete',
    commandId: 'freight_operations.movements.delete',
    errorMessageKey: 'movement_delete_failed',
    errorFallback: 'Unable to delete the movement.',
    toResponse: (result) => ({ id: result.id }),
  })
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'List, create, update or delete port-import movements',
  methods: {
    GET: {
      summary: 'List the movements of an order',
      responses: [{
        status: 200,
        description: 'Movements in sequence order',
        schema: z.object({ items: z.array(z.record(z.string(), z.unknown())) }),
      }],
    },
    POST: {
      summary: 'Create a planned movement',
      requestBody: { contentType: 'application/json', schema: createMovementSchema },
      responses: [{
        status: 200,
        description: 'Movement created',
        schema: z.object({ ok: z.boolean(), movementId: z.string().uuid() }),
      }],
    },
    PUT: {
      summary: 'Update a planned or assigned movement',
      requestBody: { contentType: 'application/json', schema: updateMovementSchema },
      responses: [{
        status: 200,
        description: 'Movement updated',
        schema: z.object({ ok: z.boolean(), movementId: z.string().uuid() }),
      }],
    },
    DELETE: {
      summary: 'Delete a planned or cancelled movement',
      requestBody: { contentType: 'application/json', schema: movementActionSchema },
      responses: [{
        status: 200,
        description: 'Movement deleted',
        schema: z.object({ ok: z.boolean(), id: z.string().uuid() }),
      }],
    },
  },
}
