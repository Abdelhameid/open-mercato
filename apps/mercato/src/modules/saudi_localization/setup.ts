import type { ModuleSetupConfig } from '@open-mercato/shared/modules/setup'

type ModuleConfigServiceLike = {
  getValue: (
    moduleId: string,
    name: string,
    options?: { scope?: { tenantId?: string | null; organizationId?: string | null } },
  ) => Promise<unknown>
  setValue: (
    moduleId: string,
    name: string,
    value: unknown,
    scope?: { tenantId?: string | null; organizationId?: string | null },
  ) => Promise<unknown>
}

const FINANCIAL_MODULE_ID = 'financial'
const FINANCIAL_JURISDICTION_KEY = 'jurisdiction'
const SAUDI_COUNTRY_CODE = 'SA'

async function ensureSaudiFinancialJurisdiction(container: unknown, tenantId: string, organizationId: string): Promise<void> {
  try {
    const resolver = container as { resolve?: (name: string) => unknown } | null
    const configService = resolver?.resolve?.('moduleConfigService') as ModuleConfigServiceLike | undefined
    if (!configService) return
    const scope = { tenantId, organizationId }
    const current = await configService.getValue(FINANCIAL_MODULE_ID, FINANCIAL_JURISDICTION_KEY, { scope })
    const raw = typeof current === 'string'
      ? current
      : (current as { countryCode?: unknown } | null)?.countryCode
    if (typeof raw === 'string' && raw.trim().length > 0) return
    await configService.setValue(FINANCIAL_MODULE_ID, FINANCIAL_JURISDICTION_KEY, SAUDI_COUNTRY_CODE, scope)
  } catch {
    // The configs module or its service may be absent in a reduced deployment.
  }
}

/**
 * Grants reach NEW tenants here; an existing tenant needs the idempotent
 * `yarn mercato auth sync-role-acls` to pick up a feature added after it was
 * created — which is exactly how a screen can be visible to one tenant's admins
 * and forbidden to another's.
 */
export const setup: ModuleSetupConfig = {
  async seedDefaults({ container, tenantId, organizationId }) {
    if (!tenantId || !organizationId) return
    // Runs before the financial module's seedDefaults (enabledModules order), so
    // its chart-of-accounts hook sees the Saudi jurisdiction and seeds the Saudi
    // chart that payroll, fleet and freight postings depend on.
    await ensureSaudiFinancialJurisdiction(container, tenantId, organizationId)
  },

  defaultRoleFeatures: {
    superadmin: ['saudi_localization.*'],
    admin: ['saudi_localization.*'],
    employee: [
      'saudi_localization.settings.view',
      'saudi_localization.vat_return.view',
      'saudi_localization.withholding.view',
      'saudi_localization.zakat.view',
      'saudi_localization.einvoicing.view',
    ],
  },
}

export default setup
