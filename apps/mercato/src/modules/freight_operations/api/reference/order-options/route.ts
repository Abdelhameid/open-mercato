import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { isCrudHttpError } from '@open-mercato/shared/lib/crud/errors'
import { resolveFreightActionContext } from '../../../lib/apiAction'

export const metadata = {
  path: '/freight_operations/reference/order-options',
  GET: { requireAuth: true, requireFeatures: ['freight.read'] },
}

type SuggestionColumn = 'shipping_line' | 'vessel_name' | 'importer_name' | 'pickup_location' | 'dropoff_location'

const SUGGESTION_COLUMNS: SuggestionColumn[] = [
  'shipping_line',
  'vessel_name',
  'importer_name',
  'pickup_location',
  'dropoff_location',
]

async function listDistinctValues(
  em: EntityManager,
  scope: { tenantId: string; organizationId: string },
  column: SuggestionColumn,
): Promise<string[]> {
  const rows = await em.getConnection().execute<Array<{ value: string | null }>>(
    `select distinct btrim(${column}) as value
       from freight_orders
      where tenant_id = ? and organization_id = ? and deleted_at is null
        and ${column} is not null and btrim(${column}) <> ''
      order by value
      limit 100`,
    [scope.tenantId, scope.organizationId],
  )
  return rows
    .map((row) => (typeof row.value === 'string' ? row.value.trim() : ''))
    .filter((value) => value.length > 0)
}

export async function GET(req: Request) {
  try {
    const context = await resolveFreightActionContext(req)
    const em = (context.ctx.container.resolve('em') as EntityManager).fork()
    const scope = { tenantId: context.tenantId, organizationId: context.organizationId }
    const [shippingLines, vesselNames, importers, pickupLocations, dropoffLocations] = await Promise.all(
      SUGGESTION_COLUMNS.map((column) => listDistinctValues(em, scope, column)),
    )
    return NextResponse.json({
      shippingLines,
      vesselNames,
      importers,
      pickupLocations,
      dropoffLocations,
    })
  } catch (err) {
    if (isCrudHttpError(err)) return NextResponse.json(err.body, { status: err.status })
    return NextResponse.json({ error: 'Unable to load order field suggestions.' }, { status: 500 })
  }
}

const responseSchema = z.object({
  shippingLines: z.array(z.string()),
  vesselNames: z.array(z.string()),
  importers: z.array(z.string()),
  pickupLocations: z.array(z.string()),
  dropoffLocations: z.array(z.string()),
})

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'Previously used order values for combobox suggestions',
  methods: {
    GET: {
      summary: 'List distinct shipping lines, vessels, importers and locations from existing orders',
      responses: [{
        status: 200,
        description: 'Scoped suggestion lists',
        schema: responseSchema,
      }],
    },
  },
}
