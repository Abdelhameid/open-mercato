import type { EntityManager } from '@mikro-orm/postgresql'
import type { CommandRuntimeContext } from '@open-mercato/shared/lib/commands'
import { FreightCommissionRule } from '../data/entities'
import { createCommissionRuleSchema, updateCommissionRuleSchema } from '../data/validators'
import { raiseFreightError } from '../lib/errors'
import { registerCrudCommands, resolveScope, type CrudCommandConfig } from './crud'
import {
  FREIGHT_COMMISSION_RULE_ENTITY_ID,
  freightCommissionRuleEvents,
  freightCommissionRuleIndexer,
} from './entities'

function compact(input: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined))
}

function optionalString(value: unknown): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text.length ? text : null
}

function toDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null
  if (value instanceof Date) return value
  const parsed = new Date(`${String(value)}T00:00:00.000Z`)
  return Number.isNaN(parsed.getTime()) ? null : parsed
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
  const existing = await em.findOne(FreightCommissionRule, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    code,
    deletedAt: null,
  })
  if (existing && existing.id !== excludeId) {
    return raiseFreightError(409, 'commission_rule_code_exists', 'A commission rule with this code already exists.')
  }
}

const commissionRuleCrudConfig: CrudCommandConfig<FreightCommissionRule> = {
  entity: FreightCommissionRule,
  entityId: FREIGHT_COMMISSION_RULE_ENTITY_ID,
  resource: 'commission-rules',
  createSchema: createCommissionRuleSchema,
  updateSchema: updateCommissionRuleSchema,
  toCreateData: async (input, ctx) => {
    const code = String(input.code).trim().toUpperCase()
    await assertCodeAvailable(ctx, code)
    return {
      code,
      name: String(input.name).trim(),
      isActive: input.isActive === undefined ? true : Boolean(input.isActive),
      priority: input.priority === undefined ? 100 : Number(input.priority),
      effectiveFrom: toDate(input.effectiveFrom),
      effectiveTo: toDate(input.effectiveTo),
      customerId: (input.customerId as string | null | undefined) ?? null,
      legType: (input.legType as FreightCommissionRule['legType']) ?? null,
      portOfLoadingId: (input.portOfLoadingId as string | null | undefined) ?? null,
      portOfDischargeId: (input.portOfDischargeId as string | null | undefined) ?? null,
      originText: optionalString(input.originText),
      destinationText: optionalString(input.destinationText),
      vehicleTypeId: (input.vehicleTypeId as string | null | undefined) ?? null,
      equipmentType: optionalString(input.equipmentType),
      basis: input.basis as FreightCommissionRule['basis'],
      rateAmount: String(input.rateAmount),
      minimumAmount: optionalString(input.minimumAmount),
      maximumAmount: optionalString(input.maximumAmount),
      currencyCode: typeof input.currencyCode === 'string' ? input.currencyCode.toUpperCase() : 'SAR',
      includeBillableExpensesInRevenue: Boolean(input.includeBillableExpensesInRevenue ?? false),
    }
  },
  toUpdateData: async (input, current, ctx) => {
    const code = input.code === undefined ? undefined : String(input.code).trim().toUpperCase()
    if (code !== undefined) await assertCodeAvailable(ctx, code, current.id)
    return compact({
      code,
      name: input.name === undefined ? undefined : String(input.name).trim(),
      isActive: input.isActive,
      priority: input.priority === undefined ? undefined : Number(input.priority),
      effectiveFrom: input.effectiveFrom === undefined ? undefined : toDate(input.effectiveFrom),
      effectiveTo: input.effectiveTo === undefined ? undefined : toDate(input.effectiveTo),
      customerId: input.customerId,
      legType: input.legType,
      portOfLoadingId: input.portOfLoadingId,
      portOfDischargeId: input.portOfDischargeId,
      originText: input.originText === undefined ? undefined : optionalString(input.originText),
      destinationText: input.destinationText === undefined ? undefined : optionalString(input.destinationText),
      vehicleTypeId: input.vehicleTypeId,
      equipmentType: input.equipmentType === undefined ? undefined : optionalString(input.equipmentType),
      basis: input.basis,
      rateAmount: input.rateAmount === undefined ? undefined : String(input.rateAmount),
      minimumAmount: input.minimumAmount === undefined ? undefined : optionalString(input.minimumAmount),
      maximumAmount: input.maximumAmount === undefined ? undefined : optionalString(input.maximumAmount),
      currencyCode: typeof input.currencyCode === 'string' ? input.currencyCode.toUpperCase() : undefined,
      includeBillableExpensesInRevenue: input.includeBillableExpensesInRevenue,
    })
  },
  events: freightCommissionRuleEvents,
  indexer: freightCommissionRuleIndexer,
}

registerCrudCommands(commissionRuleCrudConfig)
