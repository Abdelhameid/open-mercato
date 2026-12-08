import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { EntityManager } from '@mikro-orm/postgresql'
import { createRequestContainer } from '@open-mercato/shared/lib/di/container'
import { isCrudHttpError } from '@open-mercato/shared/lib/crud/errors'
import { createLogger } from '@open-mercato/shared/lib/logger'
import { getCustomerAuthFromRequest } from '@open-mercato/core/modules/customer_accounts/lib/customerAuth'
import type { CustomerRbacService } from '@open-mercato/core/modules/customer_accounts/services/customerRbacService'
import { buildClientStatement } from '../../../../lib/clientStatement'

const logger = createLogger('freight_operations')
const PORTAL_FEATURE = 'portal.freight.statements.view'

export const metadata = {
  path: '/portal/freight/statements',
  GET: { requireAuth: false },
}

const querySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  currencyCode: z.string().trim().length(3).optional(),
})

export async function GET(req: Request) {
  try {
    const auth = await getCustomerAuthFromRequest(req)
    if (!auth) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    if (!auth.orgId) return NextResponse.json({ error: 'Organization context is required' }, { status: 400 })
    const di = await createRequestContainer()
    const rbac = di.resolve('customerRbacService') as CustomerRbacService
    const allowed = await rbac.userHasAllFeatures(auth.sub, [PORTAL_FEATURE], {
      tenantId: auth.tenantId,
      organizationId: auth.orgId,
    })
    if (!allowed) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    const customerId = auth.customerEntityId ?? auth.personEntityId
    if (!customerId) {
      return NextResponse.json({ error: 'No customer is linked to this account.' }, { status: 403 })
    }
    const url = new URL(req.url)
    const parsed = querySchema.parse({
      from: url.searchParams.get('from') ?? undefined,
      to: url.searchParams.get('to') ?? undefined,
      currencyCode: url.searchParams.get('currencyCode') ?? undefined,
    })
    const em = di.resolve('em') as unknown as EntityManager
    const statement = await buildClientStatement(em, { tenantId: auth.tenantId, organizationId: auth.orgId }, {
      customerId,
      from: parsed.from ?? null,
      to: parsed.to ?? null,
      currencyCode: parsed.currencyCode ?? null,
    })
    return NextResponse.json({ statement })
  } catch (err) {
    if (isCrudHttpError(err)) return NextResponse.json(err.body, { status: err.status })
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid input', details: err.issues }, { status: 400 })
    }
    logger.error('freight_operations.portal_statement.failed', { err })
    return NextResponse.json({ error: 'Failed to load the statement' }, { status: 500 })
  }
}
