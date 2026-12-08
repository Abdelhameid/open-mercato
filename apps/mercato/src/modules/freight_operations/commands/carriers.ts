import type { EntityManager } from '@mikro-orm/postgresql'
import type { CommandRuntimeContext } from '@open-mercato/shared/lib/commands'
import { FreightCarrier } from '../data/entities'
import { createCarrierSchema, updateCarrierSchema } from '../data/validators'
import { raiseFreightError } from '../lib/errors'
import { registerCrudCommands, resolveScope, type CrudCommandConfig } from './crud'
import { FREIGHT_CARRIER_ENTITY_ID, freightCarrierEvents, freightCarrierIndexer } from './entities'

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

type Scope = { tenantId: string; organizationId: string }

async function readVendorSnapshot(
  ctx: CommandRuntimeContext,
  scope: Scope,
  vendorId: string,
): Promise<Record<string, unknown> | null> {
  const em = entityManager(ctx)
  try {
    const rows = await em.getConnection().execute<Array<{
      id: string
      code: string
      name: string
      vat_number: string | null
    }>>(
      `select id, code, name, vat_number from ap_vendors
       where id = ? and tenant_id = ? and organization_id = ? and deleted_at is null
       limit 1`,
      [vendorId, scope.tenantId, scope.organizationId],
    )
    const row = rows[0]
    if (!row) return null
    return { id: row.id, code: row.code, name: row.name, vatNumber: row.vat_number ?? null }
  } catch {
    // The financial module is optional; a carrier may be registered before AP exists.
    return null
  }
}

async function assertCodeAvailable(
  ctx: CommandRuntimeContext,
  code: string,
  excludeId?: string,
): Promise<void> {
  const scope = resolveScope(ctx)
  const em = entityManager(ctx)
  const existing = await em.findOne(FreightCarrier, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    code,
    deletedAt: null,
  })
  if (existing && existing.id !== excludeId) {
    return raiseFreightError(409, 'carrier_code_exists', 'A carrier with this code already exists.')
  }
}

const carrierCrudConfig: CrudCommandConfig<FreightCarrier> = {
  entity: FreightCarrier,
  entityId: FREIGHT_CARRIER_ENTITY_ID,
  resource: 'carriers',
  createSchema: createCarrierSchema,
  updateSchema: updateCarrierSchema,
  toCreateData: async (input, ctx) => {
    const code = String(input.code).trim().toUpperCase()
    await assertCodeAvailable(ctx, code)
    const scope = resolveScope(ctx)
    const apVendorId = (input.apVendorId as string | null | undefined) ?? null
    const apVendorSnapshot =
      (input.apVendorSnapshot as Record<string, unknown> | null | undefined)
      ?? (apVendorId ? await readVendorSnapshot(ctx, scope, apVendorId) : null)
    return {
      code,
      name: String(input.name).trim(),
      nameAr: optionalString(input.nameAr),
      apVendorId,
      apVendorSnapshot,
      vatNumber: optionalString(input.vatNumber),
      crNumber: optionalString(input.crNumber),
      contactName: optionalString(input.contactName),
      phone: optionalString(input.phone),
      email: optionalString(input.email),
      defaultExpenseAccountId: (input.defaultExpenseAccountId as string | null | undefined) ?? null,
      isActive: input.isActive === undefined ? true : Boolean(input.isActive),
      notes: optionalString(input.notes),
    }
  },
  toUpdateData: async (input, current, ctx) => {
    const code = input.code === undefined ? undefined : String(input.code).trim().toUpperCase()
    if (code !== undefined) await assertCodeAvailable(ctx, code, current.id)
    let apVendorSnapshot = input.apVendorSnapshot
    if (input.apVendorId !== undefined) {
      apVendorSnapshot = input.apVendorId
        ? (input.apVendorSnapshot
            ?? await readVendorSnapshot(ctx, resolveScope(ctx), String(input.apVendorId)))
        : null
    }
    return compact({
      code,
      name: input.name === undefined ? undefined : String(input.name).trim(),
      nameAr: input.nameAr === undefined ? undefined : optionalString(input.nameAr),
      apVendorId: input.apVendorId,
      apVendorSnapshot,
      vatNumber: input.vatNumber === undefined ? undefined : optionalString(input.vatNumber),
      crNumber: input.crNumber === undefined ? undefined : optionalString(input.crNumber),
      contactName: input.contactName === undefined ? undefined : optionalString(input.contactName),
      phone: input.phone === undefined ? undefined : optionalString(input.phone),
      email: input.email === undefined ? undefined : optionalString(input.email),
      defaultExpenseAccountId: input.defaultExpenseAccountId,
      isActive: input.isActive,
      notes: input.notes === undefined ? undefined : optionalString(input.notes),
    })
  },
  events: freightCarrierEvents,
  indexer: freightCarrierIndexer,
}

registerCrudCommands(carrierCrudConfig)
