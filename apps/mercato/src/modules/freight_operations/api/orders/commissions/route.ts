import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { isCrudHttpError } from '@open-mercato/shared/lib/crud/errors'
import { FreightCommissionAccrual } from '../../../data/entities'
import { resolveFreightActionContext } from '../../../lib/apiAction'

export const metadata = {
  path: '/freight_operations/orders/commissions',
  GET: { requireAuth: true, requireFeatures: ['freight.read'] },
}

const querySchema = z.object({ orderId: z.string().uuid() })

function serializeAccrual(row: FreightCommissionAccrual) {
  return {
    id: row.id,
    orderId: row.orderId,
    movementId: row.movementId,
    ruleId: row.ruleId ?? null,
    ruleSnapshot: row.ruleSnapshot ?? null,
    driverId: row.driverId ?? null,
    employeeId: row.employeeId ?? null,
    driverSnapshot: row.driverSnapshot ?? null,
    basis: row.basis,
    basisQuantity: row.basisQuantity,
    rateAmount: row.rateAmount,
    computedAmountNet: row.computedAmountNet,
    currencyCode: row.currencyCode,
    status: row.status,
    skipReason: row.skipReason ?? null,
    hrIncentiveId: row.hrIncentiveId ?? null,
    hrSyncStatus: row.hrSyncStatus,
    hrSyncedAt: row.hrSyncedAt ?? null,
    payrollRunId: row.payrollRunId ?? null,
    voidedAt: row.voidedAt ?? null,
    voidReason: row.voidReason ?? null,
    createdAt: row.createdAt ?? null,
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
      FreightCommissionAccrual,
      {
        tenantId: context.tenantId,
        organizationId: context.organizationId,
        orderId: parsed.orderId,
        deletedAt: null,
      },
      { orderBy: { createdAt: 'asc' } },
    )
    return NextResponse.json({ items: rows.map(serializeAccrual) })
  } catch (err) {
    if (isCrudHttpError(err)) return NextResponse.json(err.body, { status: err.status })
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid input', details: err.issues }, { status: 400 })
    }
    return NextResponse.json({ error: 'Unable to load the order commissions.' }, { status: 500 })
  }
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'List the driver commission accruals of an order',
  methods: {
    GET: {
      summary: 'List accruals with their rule snapshot, status and payroll link',
      responses: [{
        status: 200,
        description: 'Commission accruals',
        schema: z.object({ items: z.array(z.record(z.string(), z.unknown())) }),
      }],
    },
  },
}
