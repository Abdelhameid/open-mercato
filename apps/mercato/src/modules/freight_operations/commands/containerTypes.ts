import type { EntityManager } from '@mikro-orm/postgresql'
import type { CommandRuntimeContext } from '@open-mercato/shared/lib/commands'
import { FreightContainerType } from '../data/entities'
import { createContainerTypeSchema, updateContainerTypeSchema } from '../data/validators'
import { raiseFreightError } from '../lib/errors'
import { registerCrudCommands, resolveScope, type CrudCommandConfig } from './crud'
import {
  FREIGHT_CONTAINER_TYPE_ENTITY_ID,
  freightContainerTypeEvents,
  freightContainerTypeIndexer,
} from './entities'

function compact(input: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined))
}

function optionalString(value: unknown): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text.length ? text : null
}

function entityManager(ctx: CommandRuntimeContext): EntityManager {
  return (ctx.container.resolve('em') as EntityManager).fork()
}

async function assertCodeAvailable(
  ctx: CommandRuntimeContext,
  code: string,
  excludeId?: string,
): Promise<void> {
  const scope = resolveScope(ctx)
  const em = entityManager(ctx)
  const existing = await em.findOne(FreightContainerType, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    code,
    deletedAt: null,
  })
  if (existing && existing.id !== excludeId) {
    return raiseFreightError(409, 'container_type_code_exists', 'A container type with this code already exists.')
  }
}

const containerTypeCrudConfig: CrudCommandConfig<FreightContainerType> = {
  entity: FreightContainerType,
  entityId: FREIGHT_CONTAINER_TYPE_ENTITY_ID,
  resource: 'container-types',
  createSchema: createContainerTypeSchema,
  updateSchema: updateContainerTypeSchema,
  toCreateData: async (input, ctx) => {
    const code = String(input.code).trim().toUpperCase()
    await assertCodeAvailable(ctx, code)
    return {
      code,
      name: String(input.name).trim(),
      isoCode: optionalString(input.isoCode),
      teu: optionalString(input.teu),
      tareWeightKg: optionalString(input.tareWeightKg) ?? '0',
      maxGrossWeightKg: optionalString(input.maxGrossWeightKg),
      isActive: input.isActive === undefined ? true : Boolean(input.isActive),
      sortOrder: input.sortOrder === undefined ? 0 : Number(input.sortOrder),
    }
  },
  toUpdateData: async (input, current, ctx) => {
    const code = input.code === undefined ? undefined : String(input.code).trim().toUpperCase()
    if (code !== undefined) await assertCodeAvailable(ctx, code, current.id)
    return compact({
      code,
      name: input.name === undefined ? undefined : String(input.name).trim(),
      isoCode: input.isoCode === undefined ? undefined : optionalString(input.isoCode),
      teu: input.teu === undefined ? undefined : optionalString(input.teu),
      tareWeightKg: input.tareWeightKg === undefined ? undefined : optionalString(input.tareWeightKg),
      maxGrossWeightKg:
        input.maxGrossWeightKg === undefined ? undefined : optionalString(input.maxGrossWeightKg),
      isActive: input.isActive,
      sortOrder: input.sortOrder === undefined ? undefined : Number(input.sortOrder),
    })
  },
  events: freightContainerTypeEvents,
  indexer: freightContainerTypeIndexer,
}

registerCrudCommands(containerTypeCrudConfig)
