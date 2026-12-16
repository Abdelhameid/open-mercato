import { ISO_COUNTRIES } from '@open-mercato/shared/lib/location/countries'

export type OrderPrefillPort = {
  id: string
  code: string
  name: string
  nameAr?: string | null
  countryCode?: string
}

export type OrderPrefillCustomer = {
  id: string
  displayName: string
}

export type OrderPrefillValues = {
  orderType?: 'port_import'
  blNumber?: string
  blIssueDate?: string
  importerName?: string
  shippingLine?: string
  vesselName?: string
  voyageNumber?: string
  countryOfOrigin?: string
  portOfLoadingId?: string
  portOfDischargeId?: string
  shipmentWeightKg?: string
  cargoDescription?: string
  pickupLocation?: string
  customerId?: string
}

export type OrderPrefillCurrent = {
  customerId?: string
  pickupLocation?: string
  cargoDescription?: string
}

export type OrderPrefillResult = {
  values: OrderPrefillValues
  warnings: string[]
  containersDetected: number
  matchedCustomerName: string | null
  unmatchedPortOfLoadingName: string | null
  unmatchedPortOfDischargeName: string | null
}

function cleanText(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function normalizeText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9؀-ۿ]+/g, ' ')
    .trim()
}

function portScore(port: OrderPrefillPort, needle: string): number {
  const candidates = [port.code, port.name, port.nameAr ?? '']
  let best = 0
  for (const candidate of candidates) {
    const normalized = normalizeText(candidate)
    if (!normalized) continue
    if (normalized === needle) return 3
    if (needle.length >= 3 && normalized.includes(needle)) best = Math.max(best, 2)
    if (normalized.length >= 3 && needle.includes(normalized)) best = Math.max(best, 1)
  }
  return best
}

export function matchPrefillPort(ports: OrderPrefillPort[], text: string): OrderPrefillPort | null {
  const needle = normalizeText(text)
  if (!needle) return null
  let best: OrderPrefillPort | null = null
  let bestScore = 0
  for (const port of ports) {
    const score = portScore(port, needle)
    if (score > bestScore || (score === bestScore && score > 0 && best && port.code.localeCompare(best.code) < 0)) {
      best = port
      bestScore = score
    }
  }
  return best
}

function customerScore(customer: OrderPrefillCustomer, needle: string): number {
  const name = normalizeText(customer.displayName)
  if (!name) return 0
  if (name === needle) return 3
  if (needle.length >= 3 && name.includes(needle)) return 2
  if (name.length >= 3 && needle.includes(name)) return 1
  return 0
}

export function matchPrefillCustomer(customers: OrderPrefillCustomer[], name: string): OrderPrefillCustomer | null {
  const needle = normalizeText(name)
  if (!needle) return null
  let best: OrderPrefillCustomer | null = null
  let bestScore = 0
  for (const customer of customers) {
    const score = customerScore(customer, needle)
    if (score > bestScore) {
      best = customer
      bestScore = score
    }
  }
  return best
}

export function buildOrderPrefill(input: {
  normalized: Record<string, unknown>
  ports: OrderPrefillPort[]
  customers: OrderPrefillCustomer[]
  current?: OrderPrefillCurrent
}): OrderPrefillResult {
  const { normalized, ports, customers } = input
  const current = input.current ?? {}
  const values: OrderPrefillValues = { orderType: 'port_import' }
  const warnings: string[] = []

  const blNumber = cleanText(normalized.blNumber)
  if (blNumber) values.blNumber = blNumber
  const blIssueDate = cleanText(normalized.blIssueDate)
  if (blIssueDate && /^\d{4}-\d{2}-\d{2}$/.test(blIssueDate)) values.blIssueDate = blIssueDate
  const importerName = cleanText(normalized.importerName)
  if (importerName) values.importerName = importerName
  const shippingLine = cleanText(normalized.shippingLine)
  if (shippingLine) values.shippingLine = shippingLine
  const vesselName = cleanText(normalized.vesselName)
  if (vesselName) values.vesselName = vesselName
  const voyageNumber = cleanText(normalized.voyageNumber)
  if (voyageNumber) values.voyageNumber = voyageNumber

  const countryCode = cleanText(normalized.countryOfOrigin)?.toUpperCase() ?? null
  if (countryCode && ISO_COUNTRIES.some((country) => country.code === countryCode)) {
    values.countryOfOrigin = countryCode
  }

  const shipmentWeightKg = cleanText(normalized.shipmentWeightKg)
  if (shipmentWeightKg) values.shipmentWeightKg = shipmentWeightKg

  const cargoDescription = cleanText(normalized.cargoDescription)
  if (cargoDescription && !cleanText(current.cargoDescription)) {
    values.cargoDescription = cargoDescription
  }

  let unmatchedPortOfLoadingName: string | null = null
  const loadingName = cleanText(normalized.portOfLoadingName)
  if (loadingName) {
    const port = matchPrefillPort(ports, loadingName)
    if (port) values.portOfLoadingId = port.id
    else unmatchedPortOfLoadingName = loadingName
  }

  let unmatchedPortOfDischargeName: string | null = null
  let dischargePort: OrderPrefillPort | null = null
  const dischargeName = cleanText(normalized.portOfDischargeName)
  if (dischargeName) {
    dischargePort = matchPrefillPort(ports, dischargeName)
    if (dischargePort) values.portOfDischargeId = dischargePort.id
    else unmatchedPortOfDischargeName = dischargeName
  }

  let matchedCustomerName: string | null = null
  if (importerName) {
    const customer = matchPrefillCustomer(customers, importerName)
    if (customer) {
      matchedCustomerName = customer.displayName
      if (!cleanText(current.customerId)) values.customerId = customer.id
    }
  }

  if (dischargePort && !cleanText(current.pickupLocation)) {
    values.pickupLocation = dischargePort.name
  }

  const rawWarnings = Array.isArray(normalized.warnings)
    ? normalized.warnings.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
    : []
  warnings.push(...rawWarnings)

  const containersDetected = Array.isArray(normalized.containers) ? normalized.containers.length : 0

  return {
    values,
    warnings,
    containersDetected,
    matchedCustomerName,
    unmatchedPortOfLoadingName,
    unmatchedPortOfDischargeName,
  }
}
