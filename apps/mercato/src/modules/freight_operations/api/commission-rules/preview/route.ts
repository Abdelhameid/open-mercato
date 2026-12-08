import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { isCrudHttpError } from '@open-mercato/shared/lib/crud/errors'
import { FreightCommissionRule, FreightOrder, FreightOrderMovement } from '../../../data/entities'
import { commissionRulePreviewSchema } from '../../../data/validators'
import { previewCommission } from '../../../lib/commissionAccrual'
import { resolveFreightActionContext } from '../../../lib/apiAction'

export const metadata = {
  path: '/freight_operations/commission-rules/preview',
  POST: { requireAuth: true, requireFeatures: ['freight.commissions.manage'] },
}

export async function POST(req: Request) {
  try {
    const context = await resolveFreightActionContext(req)
    const raw = await req.json().catch(() => ({}))
    const input = commissionRulePreviewSchema.parse(raw ?? {})
    const em = (context.ctx.container.resolve('em') as EntityManager).fork()
    const scope = { tenantId: context.tenantId, organizationId: context.organizationId }
    const [rule, order] = await Promise.all([
      em.findOne(FreightCommissionRule, { id: input.id, ...scope, deletedAt: null }),
      em.findOne(FreightOrder, { id: input.orderId, ...scope, deletedAt: null }),
    ])
    if (!rule) return NextResponse.json({ error: 'Commission rule not found' }, { status: 404 })
    if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    const movement = input.movementId
      ? await em.findOne(FreightOrderMovement, {
          id: input.movementId,
          ...scope,
          orderId: order.id,
          deletedAt: null,
        })
      : await em.findOne(
          FreightOrderMovement,
          { ...scope, orderId: order.id, deletedAt: null, status: { $ne: 'cancelled' } },
          { orderBy: { sequence: 'asc' } },
        )
    if (!movement) {
      return NextResponse.json({ error: 'No movement is available for the preview' }, { status: 400 })
    }
    const preview = await previewCommission(em, scope, rule, order, movement)
    return NextResponse.json({
      status: 'ok',
      rule: {
        id: rule.id,
        code: rule.code,
        name: rule.name,
        basis: rule.basis,
        rateAmount: rule.rateAmount,
        minimumAmount: rule.minimumAmount ?? null,
        maximumAmount: rule.maximumAmount ?? null,
      },
      movementId: movement.id,
      ...preview,
    })
  } catch (err) {
    if (isCrudHttpError(err)) return NextResponse.json(err.body, { status: err.status })
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid input', details: err.issues }, { status: 400 })
    }
    return NextResponse.json({ error: 'Unable to preview the commission.' }, { status: 500 })
  }
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'Preview a commission rule against an order movement',
  methods: {
    POST: {
      summary: 'Compute the commission amount without persisting an accrual',
      requestBody: { contentType: 'application/json', schema: commissionRulePreviewSchema },
      responses: [{
        status: 200,
        description: 'Preview result',
        schema: z.object({
          status: z.literal('ok'),
          basisQuantity: z.string(),
          amount: z.string(),
          revenueNet: z.number(),
          currencyCode: z.string(),
        }),
      }],
    },
  },
}
