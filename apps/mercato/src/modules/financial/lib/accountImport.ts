import { parseBooleanToken } from '@open-mercato/shared/lib/boolean'

export type AccountImportRow = {
  rowNumber: number
  payload: Record<string, unknown>
  errors: string[]
}

export type AccountImportParseResult = {
  rows: AccountImportRow[]
  unknownHeaders: string[]
  missingRequiredHeaders: string[]
}

export const ACCOUNT_IMPORT_COLUMNS: Record<string, string[]> = {
  code: ['code', 'accountCode', 'account_code', 'account code', 'رمز الحساب', 'الرمز'],
  name: ['name', 'accountName', 'account_name', 'account name', 'اسم الحساب', 'الاسم'],
  description: ['description', 'desc', 'notes', 'الوصف', 'ملاحظات'],
  accountClass: ['accountClass', 'account_class', 'account class', 'class', 'accountClass', 'التصنيف'],
  accountType: ['accountType', 'account_type', 'account type', 'نوع الحساب'],
  normalBalance: ['normalBalance', 'normal_balance', 'normal balance', 'balance', 'طبيعة الرصيد'],
  currencyCode: ['currencyCode', 'currency_code', 'currency', 'العملة'],
  countryCode: ['countryCode', 'country_code', 'country', 'الدولة'],
  parentCode: ['parentCode', 'parent_code', 'parent code', 'parent', 'رمز الحساب الأب'],
  isActive: ['isActive', 'is_active', 'active', 'status', 'نشط'],
  isReconciliationRequired: ['isReconciliationRequired', 'is_reconciliation_required', 'reconciliation', 'يتطلب مطابقة'],
}

const REQUIRED_FIELDS = ['code', 'name', 'accountClass', 'normalBalance'] as const
const BOOLEAN_FIELDS = new Set(['isActive', 'isReconciliationRequired'])

const ACCOUNT_CLASS_ALIASES: Record<string, string> = {
  asset: 'asset',
  assets: 'asset',
  liability: 'liability',
  liabilities: 'liability',
  equity: 'equity',
  equities: 'equity',
  revenue: 'revenue',
  revenues: 'revenue',
  expense: 'expense',
  expenses: 'expense',
}

const NORMAL_BALANCE_ALIASES: Record<string, string> = {
  debit: 'debit',
  dr: 'debit',
  credit: 'credit',
  cr: 'credit',
}

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[\s-]+/g, '_')
}

function buildHeaderIndex(headers: string[]): { byField: Map<string, string>; unknown: string[] } {
  const normalized = new Map<string, string>()
  for (const header of headers) {
    const key = normalizeHeader(header)
    if (key && !normalized.has(key)) normalized.set(key, header.trim())
  }
  const byField = new Map<string, string>()
  const claimed = new Set<string>()
  for (const [field, aliases] of Object.entries(ACCOUNT_IMPORT_COLUMNS)) {
    for (const alias of aliases) {
      const match = normalized.get(normalizeHeader(alias))
      if (match && !claimed.has(match)) {
        byField.set(field, match)
        claimed.add(match)
        break
      }
    }
  }
  const unknown = Array.from(normalized.values()).filter((header) => !claimed.has(header))
  return { byField, unknown }
}

export function parseAccountImportRows(objects: Array<Record<string, string>>): AccountImportParseResult {
  const headers = objects.length ? Object.keys(objects[0]) : []
  const { byField, unknown } = buildHeaderIndex(headers)
  const missingRequiredHeaders = REQUIRED_FIELDS.filter((field) => !byField.has(field))

  const rows: AccountImportRow[] = objects.map((object, index) => {
    const payload: Record<string, unknown> = {}
    const errors: string[] = []
    for (const [field, header] of byField.entries()) {
      const raw = (object[header] ?? '').trim()
      if (!raw.length) continue
      if (BOOLEAN_FIELDS.has(field)) {
        const parsed = parseBooleanToken(raw)
        if (parsed === null) errors.push(`${header}: not a yes/no value`)
        else payload[field] = parsed
        continue
      }
      if (field === 'accountClass') {
        const normalized = raw.toLowerCase().replace(/[\s-]+/g, '_')
        const mapped = ACCOUNT_CLASS_ALIASES[normalized]
        if (!mapped) errors.push(`${header}: expected one of asset, liability, equity, revenue, expense`)
        else payload[field] = mapped
        continue
      }
      if (field === 'normalBalance') {
        const normalized = raw.toLowerCase().replace(/[\s-]+/g, '')
        const mapped = NORMAL_BALANCE_ALIASES[normalized]
        if (!mapped) errors.push(`${header}: expected debit or credit`)
        else payload[field] = mapped
        continue
      }
      if (field === 'currencyCode') {
        payload[field] = raw.toUpperCase()
        continue
      }
      if (field === 'countryCode') {
        if (!/^[a-zA-Z]{2}$/.test(raw)) errors.push(`${header}: expected a two-letter country code`)
        else payload[field] = raw.toUpperCase()
        continue
      }
      payload[field] = raw
    }
    if (!payload.currencyCode) payload.currencyCode = 'SAR'
    for (const field of REQUIRED_FIELDS) {
      if (!payload[field]) errors.push(`${field}: is required`)
    }
    return { rowNumber: index + 2, payload, errors }
  })

  return { rows, unknownHeaders: unknown, missingRequiredHeaders: [...missingRequiredHeaders] }
}

export const ACCOUNT_IMPORT_TEMPLATE_HEADERS = [
  'code',
  'name',
  'accountClass',
  'normalBalance',
  'currencyCode',
  'accountType',
  'parentCode',
  'description',
  'isActive',
  'isReconciliationRequired',
  'countryCode',
]

export function buildAccountImportTemplateCsv(): string {
  const escape = (value: string) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)
  const sample = [
    '1000',
    'Cash on hand',
    'asset',
    'debit',
    'SAR',
    'cash',
    '',
    'Main cash account',
    'yes',
    'no',
    'SA',
  ]
  return `${ACCOUNT_IMPORT_TEMPLATE_HEADERS.join(',')}\n${sample.map(escape).join(',')}\n`
}
