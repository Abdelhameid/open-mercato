import type { ExpenseKind } from '../../data/entities'
import type {
  BillOfLadingExtraction,
  CarrierInvoiceExtraction,
  DocumentKind,
  ExtractedContainer,
  ExtractedInvoiceLine,
  ExtractionData,
  ShippingInvoiceExtraction,
  YardInvoiceExtraction,
} from './schemas'
import { billOfLadingExtractionSchema, isInvoiceDocumentKind } from './schemas'
import { ISO_COUNTRIES, matchCountryCodes } from '@open-mercato/shared/lib/location/countries'

export type NormalizedContainer = {
  containerNumber?: string
  sealNumber?: string
  containerTypeCode?: string
  tareWeightKg?: string
  grossWeightKg?: string
}

export type NormalizedBillOfLading = {
  blNumber?: string
  blIssueDate?: string
  importerName?: string
  shippingLine?: string
  vesselName?: string
  voyageNumber?: string
  countryOfOrigin?: string
  portOfLoadingName?: string
  portOfDischargeName?: string
  shipmentWeightKg?: string
  cargoDescription?: string
  containers: NormalizedContainer[]
  confidence: number
  warnings: string[]
}

export type NormalizedInvoiceLine = {
  description?: string
  serviceDate?: string
  kind?: ExpenseKind
  quantity?: string
  unitAmountNet?: string
  netAmount?: string
  vatRate?: string
  vatAmount?: string
  reference?: string
}

export type NormalizedInvoice = {
  invoiceNumber?: string
  invoiceDate?: string
  vendorName?: string
  carrierName?: string
  currencyCode?: string
  netAmount?: string
  vatAmount?: string
  grossAmount?: string
  blNumber?: string
  slotNumber?: string
  bookingReference?: string
  reservedFrom?: string
  reservedTo?: string
  lines: NormalizedInvoiceLine[]
  confidence: number
  warnings: string[]
}

export type NormalizedExtraction = NormalizedBillOfLading | NormalizedInvoice | { notes?: string; confidence: number; warnings: string[] }

function cleanText(value: string | null | undefined): string | undefined {
  if (value === null || value === undefined) return undefined
  const text = value.trim()
  return text.length > 0 ? text : undefined
}

/**
 * Amounts arrive as printed text ("SR 1,250.50", "(40.00)"). Normalization keeps
 * the sign and decimal value so a human reviewer sees the amount the document
 * shows; validity is enforced by the expense validator at apply time.
 */
export function normalizeAmount(value: string | null | undefined): string | undefined {
  const text = cleanText(value)
  if (!text) return undefined
  const negative = /^\(.*\)$/.test(text) || text.startsWith('-')
  const digits = text.replace(/[^0-9.]/g, '')
  if (!digits) return undefined
  const firstDot = digits.indexOf('.')
  const normalized = firstDot === -1
    ? digits
    : `${digits.slice(0, firstDot)}.${digits.slice(firstDot + 1).replace(/\./g, '')}`
  const parsed = Number(normalized)
  if (!Number.isFinite(parsed)) return undefined
  return `${negative ? '-' : ''}${normalized}`
}

export function normalizeWeightKg(value: string | null | undefined): string | undefined {
  const text = cleanText(value)
  if (!text) return undefined
  if (/\b(?:t|ton|tons)\b/i.test(text) && !/kg/i.test(text)) {
    const tons = normalizeAmount(text)
    return tons === undefined ? undefined : normalizeAmount(String(Number(tons) * 1000))
  }
  return normalizeAmount(text)
}

export function normalizeDateText(value: string | null | undefined): string | undefined {
  const text = cleanText(value)
  if (!text) return undefined
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const dayFirst = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text)
  if (dayFirst) {
    const day = dayFirst[1].padStart(2, '0')
    const month = dayFirst[2].padStart(2, '0')
    return `${dayFirst[3]}-${month}-${day}`
  }
  const yearFirst = /^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/.exec(text)
  if (yearFirst) {
    const month = yearFirst[2].padStart(2, '0')
    const day = yearFirst[3].padStart(2, '0')
    return `${yearFirst[1]}-${month}-${day}`
  }
  const parsed = new Date(text)
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString().slice(0, 10)
}

export function normalizeCountryCode(value: string | null | undefined): string | undefined {
  const text = cleanText(value)
  if (!text) return undefined
  if (/^[a-z]{2}$/i.test(text)) return text.toUpperCase()
  const needle = text.toLowerCase()
  const exact = ISO_COUNTRIES.find((country) => country.name.toLowerCase() === needle)
  if (exact) return exact.code
  const prefixMatches = ISO_COUNTRIES.filter((country) => country.name.toLowerCase().startsWith(needle))
  if (prefixMatches.length === 1) return prefixMatches[0].code
  const matches = matchCountryCodes(text, { locales: ['en', 'ar'] })
  return matches.length === 1 ? matches[0] : undefined
}

export function normalizeCurrencyCode(value: string | null | undefined): string | undefined {
  const text = cleanText(value)
  return text && /^[a-z]{3}$/i.test(text) ? text.toUpperCase() : undefined
}

export function normalizeContainerNumber(value: string | null | undefined): string | undefined {
  const text = cleanText(value)
  return text ? text.toUpperCase().replace(/[^A-Z0-9]/g, '') : undefined
}

function normalizeContainer(container: ExtractedContainer): NormalizedContainer {
  return {
    containerNumber: normalizeContainerNumber(container.containerNumber),
    sealNumber: cleanText(container.sealNumber)?.toUpperCase(),
    containerTypeCode: cleanText(container.containerTypeCode)?.toUpperCase(),
    tareWeightKg: normalizeWeightKg(container.tareWeightKg),
    grossWeightKg: normalizeWeightKg(container.grossWeightKg),
  }
}

function normalizeInvoiceLine(line: ExtractedInvoiceLine): NormalizedInvoiceLine {
  return {
    description: cleanText(line.description),
    serviceDate: normalizeDateText(line.serviceDate),
    kind: line.kind ?? undefined,
    quantity: normalizeAmount(line.quantity),
    unitAmountNet: normalizeAmount(line.unitAmountNet),
    netAmount: normalizeAmount(line.netAmount),
    vatRate: normalizeAmount(line.vatRate),
    vatAmount: normalizeAmount(line.vatAmount),
    reference: cleanText(line.reference),
  }
}

function normalizeBillOfLading(data: BillOfLadingExtraction): NormalizedBillOfLading {
  return {
    blNumber: cleanText(data.blNumber),
    blIssueDate: normalizeDateText(data.issueDate),
    importerName: cleanText(data.importerName),
    shippingLine: cleanText(data.shippingLine),
    vesselName: cleanText(data.vesselName),
    voyageNumber: cleanText(data.voyageNumber),
    countryOfOrigin: normalizeCountryCode(data.countryOfOrigin),
    portOfLoadingName: cleanText(data.portOfLoadingName),
    portOfDischargeName: cleanText(data.portOfDischargeName),
    shipmentWeightKg: normalizeWeightKg(data.shipmentWeightKg),
    cargoDescription: cleanText(data.cargoDescription),
    containers: data.containers.map(normalizeContainer),
    confidence: data.confidence,
    warnings: data.warnings,
  }
}

function normalizeInvoice(
  data: ShippingInvoiceExtraction | CarrierInvoiceExtraction | YardInvoiceExtraction,
): NormalizedInvoice {
  const base: NormalizedInvoice = {
    invoiceNumber: cleanText(data.invoiceNumber),
    invoiceDate: normalizeDateText(data.invoiceDate),
    vendorName: cleanText(data.vendorName),
    currencyCode: normalizeCurrencyCode(data.currencyCode),
    netAmount: normalizeAmount(data.netAmount),
    vatAmount: normalizeAmount(data.vatAmount),
    grossAmount: normalizeAmount(data.grossAmount),
    lines: data.lines.map(normalizeInvoiceLine),
    confidence: data.confidence,
    warnings: data.warnings,
  }
  if ('carrierName' in data) base.carrierName = cleanText(data.carrierName)
  if ('blNumber' in data) base.blNumber = cleanText(data.blNumber)
  if ('slotNumber' in data) {
    base.slotNumber = cleanText(data.slotNumber)
    base.bookingReference = cleanText(data.bookingReference)
    base.reservedFrom = normalizeDateText(data.reservedFrom)
    base.reservedTo = normalizeDateText(data.reservedTo)
  }
  return base
}

export function normalizeExtractionData(kind: DocumentKind, raw: ExtractionData): NormalizedExtraction {
  if (kind === 'bill_of_lading') {
    return normalizeBillOfLading(billOfLadingExtractionSchema.parse(raw))
  }
  if (isInvoiceDocumentKind(kind)) {
    return normalizeInvoice(raw as ShippingInvoiceExtraction | CarrierInvoiceExtraction | YardInvoiceExtraction)
  }
  const other = raw as { notes?: string | null; confidence: number; warnings: string[] }
  return {
    notes: cleanText(other.notes),
    confidence: other.confidence,
    warnings: other.warnings,
  }
}
