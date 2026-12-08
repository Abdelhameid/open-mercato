import type { EntityManager } from '@mikro-orm/postgresql'
import type { CommandRuntimeContext } from '@open-mercato/shared/lib/commands'
import { FreightPort } from '../data/entities'
import { createPortSchema, updatePortSchema } from '../data/validators'
import { raiseFreightError } from '../lib/errors'
import { registerCrudCommands, resolveScope, type CrudCommandConfig } from './crud'
import { FREIGHT_PORT_ENTITY_ID, freightPortEvents, freightPortIndexer } from './entities'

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

async function assertCodeAvailable(ctx: CommandRuntimeContext, code: string, excludeId?: string): Promise<void> {
  const scope = resolveScope(ctx)
  const em = entityManager(ctx)
  const existing = await em.findOne(FreightPort, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    code,
    deletedAt: null,
  })
  if (existing && existing.id !== excludeId) {
    return raiseFreightError(409, 'port_code_exists', 'A port with this code already exists.')
  }
}

const portCrudConfig: CrudCommandConfig<FreightPort> = {
  entity: FreightPort,
  entityId: FREIGHT_PORT_ENTITY_ID,
  resource: 'ports',
  createSchema: createPortSchema,
  updateSchema: updatePortSchema,
  toCreateData: async (input, ctx) => {
    const code = String(input.code).trim().toUpperCase()
    await assertCodeAvailable(ctx, code)
    return {
      code,
      name: String(input.name).trim(),
      nameAr: optionalString(input.nameAr),
      countryCode: String(input.countryCode).toUpperCase(),
      city: optionalString(input.city),
      unLocode: optionalString(input.unLocode),
      portType: (input.portType as FreightPort['portType']) ?? 'sea',
      isActive: input.isActive === undefined ? true : Boolean(input.isActive),
      notes: optionalString(input.notes),
    }
  },
  toUpdateData: async (input, current, ctx) => {
    const code = input.code === undefined ? undefined : String(input.code).trim().toUpperCase()
    if (code !== undefined) await assertCodeAvailable(ctx, code, current.id)
    return compact({
      code,
      name: input.name === undefined ? undefined : String(input.name).trim(),
      nameAr: input.nameAr === undefined ? undefined : optionalString(input.nameAr),
      countryCode: input.countryCode === undefined ? undefined : String(input.countryCode).toUpperCase(),
      city: input.city === undefined ? undefined : optionalString(input.city),
      unLocode: input.unLocode === undefined ? undefined : optionalString(input.unLocode),
      portType: input.portType,
      isActive: input.isActive,
      notes: input.notes === undefined ? undefined : optionalString(input.notes),
    })
  },
  events: freightPortEvents,
  indexer: freightPortIndexer,
}

registerCrudCommands(portCrudConfig)
