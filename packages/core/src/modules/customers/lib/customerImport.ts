export type CustomerImportKind = 'person' | 'company'

export type CustomerImportRow = {
  rowNumber: number
  payload: Record<string, unknown>
  errors: string[]
}

export type CustomerImportParseResult = {
  rows: CustomerImportRow[]
  unknownHeaders: string[]
  missingRequiredHeaders: string[]
}

export const PERSON_IMPORT_COLUMNS: Record<string, string[]> = {
  firstName: ['firstName', 'first_name', 'first name', 'givenName', 'given_name', 'first', 'الاسم الأول', 'الاسم الاول'],
  lastName: ['lastName', 'last_name', 'last name', 'familyName', 'family_name', 'last', 'اسم العائلة'],
  fullName: ['fullName', 'full_name', 'full name', 'name', 'الاسم الكامل', 'الاسم'],
  displayName: ['displayName', 'display_name', 'display name', 'اسم العرض'],
  primaryEmail: ['primaryEmail', 'primary_email', 'email', 'e-mail', 'email address', 'البريد الإلكتروني', 'البريد الالكتروني'],
  primaryPhone: ['primaryPhone', 'primary_phone', 'phone', 'mobile', 'phone number', 'الهاتف', 'رقم الهاتف'],
  jobTitle: ['jobTitle', 'job_title', 'job title', 'title', 'المسمى الوظيفي'],
  department: ['department', 'dep', 'department name', 'القسم'],
  seniority: ['seniority', 'level', 'المستوى'],
  preferredName: ['preferredName', 'preferred_name', 'preferred name', 'الاسم المفضل'],
  status: ['status', 'الحالة'],
  lifecycleStage: ['lifecycleStage', 'lifecycle_stage', 'lifecycle stage', 'مرحلة دورة الحياة'],
  source: ['source', 'lead source', 'المصدر'],
  description: ['description', 'notes', 'note', 'comments', 'الوصف', 'ملاحظات'],
}

export const COMPANY_IMPORT_COLUMNS: Record<string, string[]> = {
  displayName: ['displayName', 'display_name', 'display name', 'name', 'companyName', 'company_name', 'company name', 'اسم الشركة', 'الاسم'],
  primaryEmail: ['primaryEmail', 'primary_email', 'email', 'e-mail', 'email address', 'البريد الإلكتروني', 'البريد الالكتروني'],
  primaryPhone: ['primaryPhone', 'primary_phone', 'phone', 'mobile', 'phone number', 'الهاتف', 'رقم الهاتف'],
  legalName: ['legalName', 'legal_name', 'legal name', 'الاسم القانوني'],
  brandName: ['brandName', 'brand_name', 'brand name', 'اسم العلامة التجارية'],
  domain: ['domain', 'website domain', 'النطاق'],
  websiteUrl: ['websiteUrl', 'website_url', 'website', 'url', 'الموقع الإلكتروني'],
  industry: ['industry', 'sector', 'القطاع', 'الصناعة'],
  sizeBucket: ['sizeBucket', 'size_bucket', 'size', 'company size', 'حجم الشركة'],
  annualRevenue: ['annualRevenue', 'annual_revenue', 'annual revenue', 'revenue', 'الإيرادات السنوية'],
  status: ['status', 'الحالة'],
  lifecycleStage: ['lifecycleStage', 'lifecycle_stage', 'lifecycle stage', 'مرحلة دورة الحياة'],
  source: ['source', 'lead source', 'المصدر'],
  description: ['description', 'notes', 'note', 'comments', 'الوصف', 'ملاحظات'],
}

const PERSON_NUMBER_FIELDS = new Set<string>()
const COMPANY_NUMBER_FIELDS = new Set(['annualRevenue'])

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[\s-]+/g, '_')
}

function buildHeaderIndex(
  headers: string[],
  columns: Record<string, string[]>,
): { byField: Map<string, string>; unknown: string[] } {
  const normalized = new Map<string, string>()
  for (const header of headers) {
    const key = normalizeHeader(header)
    if (key && !normalized.has(key)) normalized.set(key, header.trim())
  }
  const byField = new Map<string, string>()
  const claimed = new Set<string>()
  for (const [field, aliases] of Object.entries(columns)) {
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

function splitFullName(fullName: string): { firstName: string; lastName: string } | null {
  const tokens = fullName.trim().split(/\s+/).filter(Boolean)
  if (tokens.length < 2) return null
  return {
    firstName: tokens.slice(0, -1).join(' '),
    lastName: tokens[tokens.length - 1],
  }
}

export function parseCustomerImportRows(
  kind: CustomerImportKind,
  objects: Array<Record<string, string>>,
): CustomerImportParseResult {
  const columns = kind === 'person' ? PERSON_IMPORT_COLUMNS : COMPANY_IMPORT_COLUMNS
  const numberFields = kind === 'person' ? PERSON_NUMBER_FIELDS : COMPANY_NUMBER_FIELDS
  const headers = objects.length ? Object.keys(objects[0]) : []
  const { byField, unknown } = buildHeaderIndex(headers, columns)

  const missingRequiredHeaders: string[] = []
  if (kind === 'company') {
    if (!byField.has('displayName')) missingRequiredHeaders.push('displayName')
  } else {
    if (!byField.has('fullName')) {
      if (!byField.has('firstName')) missingRequiredHeaders.push('firstName')
      if (!byField.has('lastName')) missingRequiredHeaders.push('lastName')
    }
  }

  const rows: CustomerImportRow[] = objects.map((object, index) => {
    const payload: Record<string, unknown> = {}
    const errors: string[] = []
    for (const [field, header] of byField.entries()) {
      const raw = (object[header] ?? '').trim()
      if (!raw.length) continue
      if (numberFields.has(field)) {
        const normalized = raw.replace(/,/g, '')
        if (!/^\d+(\.\d+)?$/.test(normalized)) {
          errors.push(`${header}: not a number`)
        } else {
          payload[field] = normalized
        }
        continue
      }
      payload[field] = raw
    }
    if (kind === 'person') {
      const fullName = typeof payload.fullName === 'string' ? payload.fullName : null
      delete payload.fullName
      if (fullName) {
        const derived = splitFullName(fullName)
        if (!derived) {
          errors.push('fullName: include both a first and a last name')
        } else {
          if (!payload.firstName) payload.firstName = derived.firstName
          if (!payload.lastName) payload.lastName = derived.lastName
        }
      }
      if (!payload.firstName) errors.push('firstName: is required')
      if (!payload.lastName) errors.push('lastName: is required')
    } else if (!payload.displayName) {
      errors.push('displayName: is required')
    }
    return { rowNumber: index + 2, payload, errors }
  })

  return { rows, unknownHeaders: unknown, missingRequiredHeaders }
}

export const PERSON_IMPORT_TEMPLATE_HEADERS = [
  'firstName',
  'lastName',
  'displayName',
  'primaryEmail',
  'primaryPhone',
  'jobTitle',
  'department',
  'status',
  'lifecycleStage',
  'source',
  'description',
]

export const COMPANY_IMPORT_TEMPLATE_HEADERS = [
  'displayName',
  'primaryEmail',
  'primaryPhone',
  'legalName',
  'brandName',
  'domain',
  'websiteUrl',
  'industry',
  'sizeBucket',
  'annualRevenue',
  'status',
  'lifecycleStage',
  'source',
  'description',
]

export function buildCustomerImportTemplateCsv(kind: CustomerImportKind): string {
  const escape = (value: string) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)
  if (kind === 'person') {
    const headers = PERSON_IMPORT_TEMPLATE_HEADERS
    const sample = [
      'Ahmed',
      'Alharbi',
      'Ahmed Alharbi',
      'ahmed@example.com',
      '+966500000000',
      'Operations Manager',
      'Operations',
      'active',
      'lead',
      'import',
      'Imported person',
    ]
    return `${headers.join(',')}\n${sample.map(escape).join(',')}\n`
  }
  const headers = COMPANY_IMPORT_TEMPLATE_HEADERS
  const sample = [
    'Example Logistics Co',
    'info@example.com',
    '+966500000000',
    'Example Logistics Company LLC',
    'Example Logistics',
    'example.com',
    'https://example.com',
    'Transportation',
    '51-200',
    '1000000',
    'active',
    'customer',
    'import',
    'Imported company',
  ]
  return `${headers.join(',')}\n${sample.map(escape).join(',')}\n`
}
