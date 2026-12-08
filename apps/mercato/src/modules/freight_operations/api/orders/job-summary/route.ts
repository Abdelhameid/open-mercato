import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { isCrudHttpError } from '@open-mercato/shared/lib/crud/errors'
import { FreightOrder } from '../../../data/entities'
import { resolveFreightActionContext } from '../../../lib/apiAction'
import { buildJobSummary } from '../../../lib/jobSummary'

export const metadata = {
  path: '/freight_operations/orders/job-summary',
  GET: { requireAuth: true, requireFeatures: ['freight.read'] },
}

const querySchema = z.object({ id: z.string().uuid() })

export async function GET(req: Request) {
  try {
    const context = await resolveFreightActionContext(req)
    const url = new URL(req.url)
    const parsed = querySchema.parse({ id: url.searchParams.get('id') })
    const em = (context.ctx.container.resolve('em') as EntityManager).fork()
    const scope = { tenantId: context.tenantId, organizationId: context.organizationId }
    const order = await em.findOne(FreightOrder, {
      id: parsed.id,
      ...scope,
      deletedAt: null,
    })
    if (!order) return NextResponse.json({ error: 'Freight order not found.' }, { status: 404 })
    if (order.closeStatus !== 'closed') {
      return NextResponse.json({ error: 'The order is not closed yet.' }, { status: 409 })
    }
    const summary = await buildJobSummary(em, scope, { customerId: order.customerId })
    const row = summary.rows.find((entry) => entry.orderId === order.id) ?? null
    return NextResponse.json({ item: row, orderId: order.id })
  } catch (err) {
    if (isCrudHttpError(err)) return NextResponse.json(err.body, { status: err.status })
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid input', details: err.issues }, { status: 400 })
    }
    return NextResponse.json({ error: 'Unable to build the job summary.' }, { status: 500 })
  }
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'Job summary of a closed port-import order',
  methods: {
    GET: {
      summary: 'Revenue, AP cost, commission and margin for the order',
      responses: [{
        status: 200,
        description: 'Job summary row',
        schema: z.object({
          orderId: z.string().uuid(),
          item: z.record(z.string(), z.unknown()).nullable(),
        }),
      }],
    },
  },
}
