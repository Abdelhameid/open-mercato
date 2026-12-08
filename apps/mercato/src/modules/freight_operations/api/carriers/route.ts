import { z } from 'zod'
import { makeCrudRoute } from '@open-mercato/shared/lib/crud/factory'
import { escapeLikePattern } from '@open-mercato/shared/lib/db/escapeLikePattern'
import { parseBooleanToken } from '@open-mercato/shared/lib/boolean'
import { parseScopedCommandInput, resolveCrudRecordId } from '@open-mercato/shared/lib/api/scoped'
import { resolveTranslations } from '@open-mercato/shared/lib/i18n/server'
import { FreightCarrier } from '../../data/entities'
import { createCarrierSchema, updateCarrierSchema } from '../../data/validators'
import { withOrConditions } from '../../lib/crudFilters'
import { createFreightCrudOpenApi, createPagedListResponseSchema, defaultOkResponseSchema } from '../openapi'
import { FREIGHT_CARRIER_ENTITY_ID } from '../../commands/entities'
import '../../commands/carriers'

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
    apVendorId: z.string().uuid().optional(),
    isActive: booleanQuerySchema,
    search: z.string().optional(),
    sortField: z.string().optional(),
    sortDir: z.enum(['asc', 'desc']).optional(),
  })
  .passthrough()

const routeMetadata = {
  GET: { requireAuth: true, requireFeatures: ['freight.read'] },
  POST: { requireAuth: true, requireFeatures: ['freight.carriers.manage'] },
  PUT: { requireAuth: true, requireFeatures: ['freight.carriers.manage'] },
  DELETE: { requireAuth: true, requireFeatures: ['freight.carriers.manage'] },
}

export const metadata = { path: '/freight_operations/carriers', ...routeMetadata }

const crud = makeCrudRoute({
  metadata: routeMetadata,
  orm: {
    entity: FreightCarrier,
    idField: 'id',
    orgField: 'organizationId',
    tenantField: 'tenantId',
    softDeleteField: 'deletedAt',
  },
  indexer: { entityType: FREIGHT_CARRIER_ENTITY_ID },
  list: {
    schema: listSchema,
    entityId: FREIGHT_CARRIER_ENTITY_ID,
    fields: [
      'id', 'organization_id', 'tenant_id', 'code', 'name', 'name_ar', 'ap_vendor_id',
      'ap_vendor_snapshot', 'vat_number', 'cr_number', 'contact_name', 'phone', 'email',
      'default_expense_account_id', 'is_active', 'notes', 'created_at', 'updated_at',
    ],
    sortFieldMap: {
      code: 'code',
      name: 'name',
      isActive: 'is_active',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    },
    buildFilters: (query) =>
      withOrConditions(
        {
          ...(query.id ? { id: { $eq: query.id } } : {}),
          ...(query.ids ? { id: { $in: query.ids.split(',').map((value) => value.trim()).filter(Boolean) } } : {}),
          ...(query.apVendorId ? { ap_vendor_id: { $eq: query.apVendorId } } : {}),
          ...(query.isActive !== undefined ? { is_active: { $eq: query.isActive } } : {}),
        },
        query.search
          ? [
              {
                $or: [
                  { code: { $ilike: `%${escapeLikePattern(query.search)}%` } },
                  { name: { $ilike: `%${escapeLikePattern(query.search)}%` } },
                  { name_ar: { $ilike: `%${escapeLikePattern(query.search)}%` } },
                  { vat_number: { $ilike: `%${escapeLikePattern(query.search)}%` } },
                ],
              },
            ]
          : [],
      ),
    transformItem: (item) => ({ ...item, updatedAt: item.updated_at ?? null }),
  },
  actions: {
    create: {
      commandId: 'freight_operations.carriers.create',
      schema: rawBodySchema,
      mapInput: async ({ raw, ctx }) => {
        const { translate } = await resolveTranslations()
        return parseScopedCommandInput(createCarrierSchema, raw ?? {}, ctx, translate)
      },
      response: ({ result }) => ({ id: result?.id ?? null, updatedAt: result?.updatedAt?.toISOString?.() ?? null }),
      status: 201,
    },
    update: {
      commandId: 'freight_operations.carriers.update',
      schema: rawBodySchema,
      mapInput: async ({ raw, ctx }) => {
        const { translate } = await resolveTranslations()
        return parseScopedCommandInput(updateCarrierSchema, raw ?? {}, ctx, translate)
      },
      response: () => ({ ok: true }),
    },
    delete: {
      commandId: 'freight_operations.carriers.delete',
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

const carrierListItemSchema = z.object({
  id: z.string().uuid(),
  organization_id: z.string().uuid(),
  tenant_id: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  name_ar: z.string().nullable().optional(),
  ap_vendor_id: z.string().uuid().nullable().optional(),
  ap_vendor_snapshot: z.record(z.string(), z.unknown()).nullable().optional(),
  vat_number: z.string().nullable().optional(),
  cr_number: z.string().nullable().optional(),
  contact_name: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  default_expense_account_id: z.string().uuid().nullable().optional(),
  is_active: z.boolean().optional(),
  notes: z.string().nullable().optional(),
  created_at: z.string().nullable().optional(),
  updated_at: z.string().nullable().optional(),
  updatedAt: z.string().nullable().optional(),
})

export const openApi = createFreightCrudOpenApi({
  resourceName: 'FreightCarrier',
  pluralName: 'Freight Carriers',
  querySchema: listSchema,
  listResponseSchema: createPagedListResponseSchema(carrierListItemSchema),
  create: { schema: createCarrierSchema, description: 'Registers a third-party carrier linked to an AP vendor.' },
  update: { schema: updateCarrierSchema, responseSchema: defaultOkResponseSchema, description: 'Updates a carrier.' },
  del: { schema: z.object({ id: z.string().uuid() }), responseSchema: defaultOkResponseSchema, description: 'Soft-deletes a carrier.' },
})
