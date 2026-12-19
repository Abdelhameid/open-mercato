export type OpeningBalanceImportRow = {
  rowNumber: number
  payload: Record<string, unknown>
  errors: string[]
}

export type OpeningBalanceImportParseResult = {
  rows: OpeningBalanceImportRow[]
  unknownHeaders: string[]
  missingRequiredHeaders: string[]
  totals: { debit: string; credit: string; balanced: boolean }
}

export const OPENING_BALANCE_IMPORT_COLUMNS: Record<string, string[]> = {
  accountCode: ['accountCode', 'account_code', 'account code', 'code', 'account', 'رمز الحساب', 'الحساب'],
  accountName: ['accountName', 'account_name', 'account name', 'اسم الحساب'],
  debitAmount: ['debitAmount', 'debit_amount', 'debit', 'debit (sar)', 'مدين'],
  creditAmount: ['creditAmount', 'credit_amount', 'credit', 'credit (sar)', 'دائن'],
  description: ['description', 'desc', 'notes', 'البيان', 'الوصف'],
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
  for (const [field, aliases] of Object.entries(OPENING_BALANCE_IMPORT_COLUMNS)) {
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

function cleanAmount(value: string): { value?: string; error?: string } {
  const normalized = value.replace(/,/g, '').trim()
  if (!normalized.length) return {}
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return { error: 'not a number' }
  if (normalized.startsWith('-')) return { error: 'must not be negative' }
  return { value: normalized }
}

function toMinorUnits(value: string | undefined): bigint {
  if (!value) return 0n
  const [whole, fraction = ''] = value.split('.')
  const scaled = BigInt(whole || '0') * 10_000n + BigInt(fraction.slice(0, 4).padEnd(4, '0') || '0')
  return scaled
}

function formatMinor(value: bigint): string {
  const whole = value / 10_000n
  const fraction = (value % 10_000n).toString().padStart(4, '0').replace(/0+$/, '').padEnd(2, '0')
  return `${whole}.${fraction}`
}

export function parseOpeningBalanceImportRows(objects: Array<Record<string, string>>): OpeningBalanceImportParseResult {
  const headers = objects.length ? Object.keys(objects[0]) : []
  const { byField, unknown } = buildHeaderIndex(headers)
  const missingRequiredHeaders: string[] = []
  if (!byField.has('accountCode')) missingRequiredHeaders.push('accountCode')
  if (!byField.has('debitAmount') && !byField.has('creditAmount')) {
    missingRequiredHeaders.push('debitAmount/creditAmount')
  }

  let debitTotal = 0n
  let creditTotal = 0n
  const rows: OpeningBalanceImportRow[] = objects.map((object, index) => {
    const payload: Record<string, unknown> = {}
    const errors: string[] = []
    for (const [field, header] of byField.entries()) {
      const raw = (object[header] ?? '').trim()
      if (!raw.length) continue
      if (field === 'debitAmount' || field === 'creditAmount') {
        const parsed = cleanAmount(raw)
        if (parsed.error) errors.push(`${header}: ${parsed.error}`)
        else if (parsed.value) payload[field] = parsed.value
        continue
      }
      payload[field] = raw
    }
    if (!payload.accountCode) errors.push('accountCode: is required')
    const debit = typeof payload.debitAmount === 'string' ? toMinorUnits(payload.debitAmount) : 0n
    const credit = typeof payload.creditAmount === 'string' ? toMinorUnits(payload.creditAmount) : 0n
    if (debit <= 0n && credit <= 0n) {
      errors.push('Enter either a debit or a credit amount')
    } else if (debit > 0n && credit > 0n) {
      errors.push('Enter either a debit or a credit amount, not both')
    } else if (payload.accountCode) {
      debitTotal += debit
      creditTotal += credit
    }
    return { rowNumber: index + 2, payload, errors }
  })

  return {
    rows,
    unknownHeaders: unknown,
    missingRequiredHeaders,
    totals: {
      debit: formatMinor(debitTotal),
      credit: formatMinor(creditTotal),
      balanced: debitTotal === creditTotal,
    },
  }
}

export const OPENING_BALANCE_IMPORT_TEMPLATE_HEADERS = [
  'accountCode',
  'accountName',
  'debitAmount',
  'creditAmount',
  'description',
]

export function buildOpeningBalanceImportTemplateCsv(): string {
  const escape = (value: string) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)
  const rows = [
    ['1000', 'Cash on hand', '50000', '', 'Opening cash'],
    ['1100', 'Accounts receivable', '25000', '', 'Opening receivables'],
    ['3000', 'Share capital', '', '75000', 'Opening capital'],
  ]
  return `${OPENING_BALANCE_IMPORT_TEMPLATE_HEADERS.join(',')}\n${rows.map((row) => row.map(escape).join(',')).join('\n')}\n`
}
