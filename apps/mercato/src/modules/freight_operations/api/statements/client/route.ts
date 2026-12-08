import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { isCrudHttpError } from '@open-mercato/shared/lib/crud/errors'
import { resolveFreightActionContext } from '../../../lib/apiAction'
import { buildClientStatement } from '../../../lib/clientStatement'
import { buildJobSummary } from '../../../lib/jobSummary'

export const metadata = {
  path: '/freight_operations/statements/client',
  GET: { requireAuth: true, requireFeatures: ['freight.read'] },
}

const querySchema = z.object({
  customerId: z.string().uuid(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  currencyCode: z.string().trim().length(3).optional(),
})

export async function GET(req: Request) {
  try {
    const context = await resolveFreightActionContext(req)
    const url = new URL(req.url)
    const parsed = querySchema.parse({
      customerId: url.searchParams.get('customerId'),
      from: url.searchParams.get('from') ?? undefined,
      to: url.searchParams.get('to') ?? undefined,
      currencyCode: url.searchParams.get('currencyCode') ?? undefined,
    })
    const em = (context.ctx.container.resolve('em') as EntityManager).fork()
    const scope = { tenantId: context.tenantId, organizationId: context.organizationId }
    const range = { customerId: parsed.customerId, from: parsed.from ?? null, to: parsed.to ?? null }
    const [statement, jobSummary] = await Promise.all([
      buildClientStatement(em, scope, { ...range, currencyCode: parsed.currencyCode ?? null }),
      buildJobSummary(em, scope, range),
    ])
    return NextResponse.json({ statement, jobSummary })
  } catch (err) {
    if (isCrudHttpError(err)) return NextResponse.json(err.body, { status: err.status })
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid input', details: err.issues }, { status: 400 })
    }
    return NextResponse.json({ error: 'Unable to build the client statement.' }, { status: 500 })
  }
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'Client account statement and per-order job summary',
  methods: {
    GET: {
      summary: 'Opening balance, period lines and the matching job summary',
      responses: [{
        status: 200,
        description: 'Statement and job summary',
        schema: z.object({
          statement: z.record(z.string(), z.unknown()),
          jobSummary: z.record(z.string(), z.unknown()),
        }),
      }],
    },
  },
}
