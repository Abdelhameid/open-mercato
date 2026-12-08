import { z } from 'zod'
import { makeCrudRoute } from '@open-mercato/shared/lib/crud/factory'
import { escapeLikePattern } from '@open-mercato/shared/lib/db/escapeLikePattern'
import { parseBooleanToken } from '@open-mercato/shared/lib/boolean'
import { parseScopedCommandInput, resolveCrudRecordId } from '@open-mercato/shared/lib/api/scoped'
import { resolveTranslations } from '@open-mercato/shared/lib/i18n/server'
import { COMMISSION_BASES, FreightCommissionRule, ORDER_LEG_TYPES } from '../../data/entities'
import { createCommissionRuleSchema, updateCommissionRuleSchema } from '../../data/validators'
import { withOrConditions } from '../../lib/crudFilters'
import { createFreightCrudOpenApi, createPagedListResponseSchema, defaultOkResponseSchema } from '../openapi'
import { FREIGHT_COMMISSION_RULE_ENTITY_ID } from '../../commands/entities'
import '../../commands/commissionRules'

const rawBodySchema = z.object({}).passthrough()

const booleanQuerySchema = z.preprocess(
  (value) => (typeof value === 'string' ? parseBooleanToken(value) ?? undefined : value),
  z.boolean().optional(),
)

const listSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
    id: z.string().uuid().optional(),
    ids: z.string().optional(),
    isActive: booleanQuerySchema,
    legType: z.enum(ORDER_LEG_TYPES).optional(),
    customerId: z.string().uuid().optional(),
    search: z.string().optional(),
    sortField: z.string().optional(),
    sortDir: z.enum(['asc', 'desc']).optional(),
  })
  .passthrough()

const routeMetadata = {
  GET: { requireAuth: true, requireFeatures: ['freight.read'] },
  POST: { requireAuth: true, requireFeatures: ['freight.commissions.manage'] },
  PUT: { requireAuth: true, requireFeatures: ['freight.commissions.manage'] },
  DELETE: { requireAuth: true, requireFeatures: ['freight.commissions.manage'] },
}

export const metadata = { path: '/freight_operations/commission-rules', ...routeMetadata }

const crud = makeCrudRoute({
  metadata: routeMetadata,
  orm: {
    entity: FreightCommissionRule,
    idField: 'id',
    orgField: 'organizationId',
    tenantField: 'tenantId',
    softDeleteField: 'deletedAt',
  },
  indexer: { entityType: FREIGHT_COMMISSION_RULE_ENTITY_ID },
  list: {
    schema: listSchema,
    entityId: FREIGHT_COMMISSION_RULE_ENTITY_ID,
    fields: [
      'id', 'organization_id', 'tenant_id', 'code', 'name', 'is_active', 'priority',
      'effective_from', 'effective_to', 'customer_id', 'leg_type', 'port_of_loading_id',
      'port_of_discharge_id', 'origin_text', 'destination_text', 'vehicle_type_id', 'equipment_type',
      'basis', 'rate_amount', 'minimum_amount', 'maximum_amount', 'currency_code',
      'include_billable_expenses_in_revenue', 'created_at', 'updated_at',
    ],
    sortFieldMap: {
      code: 'code',
      name: 'name',
      priority: 'priority',
      basis: 'basis',
      isActive: 'is_active',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    },
    buildFilters: (query) =>
      withOrConditions(
        {
          ...(query.id ? { id: { $eq: query.id } } : {}),
          ...(query.ids ? { id: { $in: query.ids.split(',').map((value) => value.trim()).filter(Boolean) } } : {}),
          ...(query.isActive !== undefined ? { is_active: { $eq: query.isActive } } : {}),
          ...(query.legType ? { leg_type: { $eq: query.legType } } : {}),
          ...(query.customerId ? { customer_id: { $eq: query.customerId } } : {}),
        },
        query.search
          ? [
              {
                $or: [
                  { code: { $ilike: `%${escapeLikePattern(query.search)}%` } },
                  { name: { $ilike: `%${escapeLikePattern(query.search)}%` } },
                  { origin_text: { $ilike: `%${escapeLikePattern(query.search)}%` } },
                  { destination_text: { $ilike: `%${escapeLikePattern(query.search)}%` } },
                ],
              },
            ]
          : [],
      ),
    transformItem: (item) => ({ ...item, updatedAt: item.updated_at ?? null }),
  },
  actions: {
    create: {
      commandId: 'freight_operations.commission-rules.create',
      schema: rawBodySchema,
      mapInput: async ({ raw, ctx }) => {
        const { translate } = await resolveTranslations()
        return parseScopedCommandInput(createCommissionRuleSchema, raw ?? {}, ctx, translate)
      },
      response: ({ result }) => ({ id: result?.id ?? null, updatedAt: result?.updatedAt?.toISOString?.() ?? null }),
      status: 201,
    },
    update: {
      commandId: 'freight_operations.commission-rules.update',
      schema: rawBodySchema,
      mapInput: async ({ raw, ctx }) => {
        const { translate } = await resolveTranslations()
        return parseScopedCommandInput(updateCommissionRuleSchema, raw ?? {}, ctx, translate)
      },
      response: () => ({ ok: true }),
    },
    delete: {
      commandId: 'freight_operations.commission-rules.delete',
      schema: rawBodySchema,
      mapInput: async ({ parsed, ctx }) => {
        const { translate } = await resolveTranslations()
        return { id: resolveCrudRecordId(parsed, ctx, translate) }
      },
      response: () => ({ ok: true }),
    },
  },
})

export const GET = crud.GET
export const POST = crud.POST
export const PUT = crud.PUT
export const DELETE = crud.DELETE

const ruleListItemSchema = z.object({
  id: z.string().uuid(),
  organization_id: z.string().uuid(),
  tenant_id: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  is_active: z.boolean().optional(),
  priority: z.number().optional(),
  basis: z.enum(COMMISSION_BASES),
  rate_amount: z.string(),
  currency_code: z.string(),
  created_at: z.string().nullable().optional(),
  updated_at: z.string().nullable().optional(),
  updatedAt: z.string().nullable().optional(),
})

export const openApi = createFreightCrudOpenApi({
  resourceName: 'FreightCommissionRule',
  pluralName: 'Freight Commission Rules',
  querySchema: listSchema,
  listResponseSchema: createPagedListResponseSchema(ruleListItemSchema),
  create: { schema: createCommissionRuleSchema, description: 'Creates a driver commission rule for a shipping route or leg.' },
  update: { schema: updateCommissionRuleSchema, responseSchema: defaultOkResponseSchema, description: 'Updates a commission rule.' },
  del: { schema: z.object({ id: z.string().uuid() }), responseSchema: defaultOkResponseSchema, description: 'Soft-deletes a commission rule.' },
})
