import { z } from 'zod'
import { makeCrudRoute } from '@open-mercato/shared/lib/crud/factory'
import { escapeLikePattern } from '@open-mercato/shared/lib/db/escapeLikePattern'
import { parseBooleanToken } from '@open-mercato/shared/lib/boolean'
import { parseScopedCommandInput, resolveCrudRecordId } from '@open-mercato/shared/lib/api/scoped'
import { resolveTranslations } from '@open-mercato/shared/lib/i18n/server'
import { FreightPort, PORT_TYPES } from '../../data/entities'
import { createPortSchema, updatePortSchema } from '../../data/validators'
import { withOrConditions } from '../../lib/crudFilters'
import { createFreightCrudOpenApi, createPagedListResponseSchema, defaultOkResponseSchema } from '../openapi'
import { FREIGHT_PORT_ENTITY_ID } from '../../commands/entities'
import '../../commands/ports'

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
    portType: z.enum(PORT_TYPES).optional(),
    countryCode: z.string().trim().length(2).optional(),
    isActive: booleanQuerySchema,
    search: z.string().optional(),
    sortField: z.string().optional(),
    sortDir: z.enum(['asc', 'desc']).optional(),
  })
  .passthrough()

const routeMetadata = {
  GET: { requireAuth: true, requireFeatures: ['freight.read'] },
  POST: { requireAuth: true, requireFeatures: ['freight.ports.manage'] },
  PUT: { requireAuth: true, requireFeatures: ['freight.ports.manage'] },
  DELETE: { requireAuth: true, requireFeatures: ['freight.ports.manage'] },
}

export const metadata = { path: '/freight_operations/ports', ...routeMetadata }

const crud = makeCrudRoute({
  metadata: routeMetadata,
  orm: {
    entity: FreightPort,
    idField: 'id',
    orgField: 'organizationId',
    tenantField: 'tenantId',
    softDeleteField: 'deletedAt',
  },
  indexer: { entityType: FREIGHT_PORT_ENTITY_ID },
  list: {
    schema: listSchema,
    entityId: FREIGHT_PORT_ENTITY_ID,
    fields: [
      'id', 'organization_id', 'tenant_id', 'code', 'name', 'name_ar', 'country_code', 'city',
      'un_locode', 'port_type', 'is_active', 'notes', 'created_at', 'updated_at',
    ],
    sortFieldMap: {
      code: 'code',
      name: 'name',
      countryCode: 'country_code',
      portType: 'port_type',
      isActive: 'is_active',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    },
    buildFilters: (query) =>
      withOrConditions(
        {
          ...(query.id ? { id: { $eq: query.id } } : {}),
          ...(query.ids ? { id: { $in: query.ids.split(',').map((value) => value.trim()).filter(Boolean) } } : {}),
          ...(query.portType ? { port_type: { $eq: query.portType } } : {}),
          ...(query.countryCode ? { country_code: { $eq: query.countryCode.toUpperCase() } } : {}),
          ...(query.isActive !== undefined ? { is_active: { $eq: query.isActive } } : {}),
        },
        query.search
          ? [
              {
                $or: [
                  { code: { $ilike: `%${escapeLikePattern(query.search)}%` } },
                  { name: { $ilike: `%${escapeLikePattern(query.search)}%` } },
                  { name_ar: { $ilike: `%${escapeLikePattern(query.search)}%` } },
                  { city: { $ilike: `%${escapeLikePattern(query.search)}%` } },
                  { un_locode: { $ilike: `%${escapeLikePattern(query.search)}%` } },
                ],
              },
            ]
          : [],
      ),
    transformItem: (item) => ({ ...item, updatedAt: item.updated_at ?? null }),
  },
  actions: {
    create: {
      commandId: 'freight_operations.ports.create',
      schema: rawBodySchema,
      mapInput: async ({ raw, ctx }) => {
        const { translate } = await resolveTranslations()
        return parseScopedCommandInput(createPortSchema, raw ?? {}, ctx, translate)
      },
      response: ({ result }) => ({ id: result?.id ?? null, updatedAt: result?.updatedAt?.toISOString?.() ?? null }),
      status: 201,
    },
    update: {
      commandId: 'freight_operations.ports.update',
      schema: rawBodySchema,
      mapInput: async ({ raw, ctx }) => {
        const { translate } = await resolveTranslations()
        return parseScopedCommandInput(updatePortSchema, raw ?? {}, ctx, translate)
      },
      response: () => ({ ok: true }),
    },
    delete: {
      commandId: 'freight_operations.ports.delete',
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

const portListItemSchema = z.object({
  id: z.string().uuid(),
  organization_id: z.string().uuid(),
  tenant_id: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  name_ar: z.string().nullable().optional(),
  country_code: z.string(),
  city: z.string().nullable().optional(),
  un_locode: z.string().nullable().optional(),
  port_type: z.enum(PORT_TYPES),
  is_active: z.boolean().optional(),
  notes: z.string().nullable().optional(),
  created_at: z.string().nullable().optional(),
  updated_at: z.string().nullable().optional(),
  updatedAt: z.string().nullable().optional(),
})

export const openApi = createFreightCrudOpenApi({
  resourceName: 'FreightPort',
  pluralName: 'Freight Ports',
  querySchema: listSchema,
  listResponseSchema: createPagedListResponseSchema(portListItemSchema),
  create: { schema: createPortSchema, description: 'Creates a port used by port-import transport orders.' },
  update: { schema: updatePortSchema, responseSchema: defaultOkResponseSchema, description: 'Updates a port.' },
  del: { schema: z.object({ id: z.string().uuid() }), responseSchema: defaultOkResponseSchema, description: 'Soft-deletes a port.' },
})
