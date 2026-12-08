import { z } from 'zod'
import { makeCrudRoute } from '@open-mercato/shared/lib/crud/factory'
import { escapeLikePattern } from '@open-mercato/shared/lib/db/escapeLikePattern'
import { parseBooleanToken } from '@open-mercato/shared/lib/boolean'
import { parseScopedCommandInput, resolveCrudRecordId } from '@open-mercato/shared/lib/api/scoped'
import { resolveTranslations } from '@open-mercato/shared/lib/i18n/server'
import { FreightContainerType } from '../../data/entities'
import { createContainerTypeSchema, updateContainerTypeSchema } from '../../data/validators'
import { withOrConditions } from '../../lib/crudFilters'
import { createFreightCrudOpenApi, createPagedListResponseSchema, defaultOkResponseSchema } from '../openapi'
import { FREIGHT_CONTAINER_TYPE_ENTITY_ID } from '../../commands/entities'
import '../../commands/containerTypes'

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
    search: z.string().optional(),
    sortField: z.string().optional(),
    sortDir: z.enum(['asc', 'desc']).optional(),
  })
  .passthrough()

const routeMetadata = {
  GET: { requireAuth: true, requireFeatures: ['freight.read'] },
  POST: { requireAuth: true, requireFeatures: ['freight.container_types.manage'] },
  PUT: { requireAuth: true, requireFeatures: ['freight.container_types.manage'] },
  DELETE: { requireAuth: true, requireFeatures: ['freight.container_types.manage'] },
}

export const metadata = { path: '/freight_operations/container-types', ...routeMetadata }

const crud = makeCrudRoute({
  metadata: routeMetadata,
  orm: {
    entity: FreightContainerType,
    idField: 'id',
    orgField: 'organizationId',
    tenantField: 'tenantId',
    softDeleteField: 'deletedAt',
  },
  indexer: { entityType: FREIGHT_CONTAINER_TYPE_ENTITY_ID },
  list: {
    schema: listSchema,
    entityId: FREIGHT_CONTAINER_TYPE_ENTITY_ID,
    fields: [
      'id', 'organization_id', 'tenant_id', 'code', 'name', 'iso_code', 'teu', 'tare_weight_kg',
      'max_gross_weight_kg', 'is_active', 'sort_order', 'created_at', 'updated_at',
    ],
    sortFieldMap: {
      code: 'code',
      name: 'name',
      sortOrder: 'sort_order',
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
        },
        query.search
          ? [
              {
                $or: [
                  { code: { $ilike: `%${escapeLikePattern(query.search)}%` } },
                  { name: { $ilike: `%${escapeLikePattern(query.search)}%` } },
                ],
              },
            ]
          : [],
      ),
    transformItem: (item) => ({ ...item, updatedAt: item.updated_at ?? null }),
  },
  actions: {
    create: {
      commandId: 'freight_operations.container-types.create',
      schema: rawBodySchema,
      mapInput: async ({ raw, ctx }) => {
        const { translate } = await resolveTranslations()
        return parseScopedCommandInput(createContainerTypeSchema, raw ?? {}, ctx, translate)
      },
      response: ({ result }) => ({ id: result?.id ?? null, updatedAt: result?.updatedAt?.toISOString?.() ?? null }),
      status: 201,
    },
    update: {
      commandId: 'freight_operations.container-types.update',
      schema: rawBodySchema,
      mapInput: async ({ raw, ctx }) => {
        const { translate } = await resolveTranslations()
        return parseScopedCommandInput(updateContainerTypeSchema, raw ?? {}, ctx, translate)
      },
      response: () => ({ ok: true }),
    },
    delete: {
      commandId: 'freight_operations.container-types.delete',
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

const containerTypeListItemSchema = z.object({
  id: z.string().uuid(),
  organization_id: z.string().uuid(),
  tenant_id: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  iso_code: z.string().nullable().optional(),
  teu: z.string().nullable().optional(),
  tare_weight_kg: z.string(),
  max_gross_weight_kg: z.string().nullable().optional(),
  is_active: z.boolean().optional(),
  sort_order: z.number().optional(),
  created_at: z.string().nullable().optional(),
  updated_at: z.string().nullable().optional(),
  updatedAt: z.string().nullable().optional(),
})

export const openApi = createFreightCrudOpenApi({
  resourceName: 'FreightContainerType',
  pluralName: 'Freight Container Types',
  querySchema: listSchema,
  listResponseSchema: createPagedListResponseSchema(containerTypeListItemSchema),
  create: { schema: createContainerTypeSchema, description: 'Creates a container type with its tare and gross weights.' },
  update: { schema: updateContainerTypeSchema, responseSchema: defaultOkResponseSchema, description: 'Updates a container type.' },
  del: { schema: z.object({ id: z.string().uuid() }), responseSchema: defaultOkResponseSchema, description: 'Soft-deletes a container type.' },
})
