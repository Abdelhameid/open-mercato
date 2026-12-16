import { z } from 'zod'
import { DOCUMENT_KINDS, EXPENSE_KINDS, type DocumentKind } from '../../data/entities'

export { DOCUMENT_KINDS }
export type { DocumentKind }

export const EXTRACTION_SCHEMA_VERSION = '2026-12-08.v1'

const nullableText = (max: number) => z.string().trim().min(1).max(max).nullable()
const nullableAmount = z.string().trim().min(1).max(80).nullable()
const dateText = z.string().trim().min(1).max(40).nullable()

export const extractedContainerSchema = z.object({
  containerNumber: nullableText(40),
  sealNumber: nullableText(60),
  containerTypeCode: nullableText(20),
  tareWeightKg: nullableAmount,
  grossWeightKg: nullableAmount,
}).strict()

export const billOfLadingExtractionSchema = z.object({
  blNumber: nullableText(100),
  issueDate: dateText,
  importerName: nullableText(300),
  shippingLine: nullableText(300),
  vesselName: nullableText(200),
  voyageNumber: nullableText(60),
  countryOfOrigin: nullableText(60),
  portOfLoadingName: nullableText(300),
  portOfDischargeName: nullableText(300),
  shipmentWeightKg: nullableAmount,
  cargoDescription: nullableText(1000),
  containers: z.array(extractedContainerSchema).max(200),
  confidence: z.number().min(0).max(1),
  warnings: z.array(z.string().trim().min(1).max(500)).max(20),
}).strict()

export const extractedInvoiceLineSchema = z.object({
  description: nullableText(500),
  serviceDate: dateText,
  kind: z.enum(EXPENSE_KINDS).nullable(),
  quantity: nullableAmount,
  unitAmountNet: nullableAmount,
  netAmount: nullableAmount,
  vatRate: nullableAmount,
  vatAmount: nullableAmount,
  reference: nullableText(200),
}).strict()

const invoiceCommon = {
  invoiceNumber: nullableText(100),
  invoiceDate: dateText,
  vendorName: nullableText(300),
  currencyCode: nullableText(3),
  netAmount: nullableAmount,
  vatAmount: nullableAmount,
  grossAmount: nullableAmount,
  lines: z.array(extractedInvoiceLineSchema).max(100),
  confidence: z.number().min(0).max(1),
  warnings: z.array(z.string().trim().min(1).max(500)).max(20),
}

export const shippingInvoiceExtractionSchema = z.object({
  blNumber: nullableText(100),
  ...invoiceCommon,
}).strict()

export const carrierInvoiceExtractionSchema = z.object({
  carrierName: nullableText(300),
  ...invoiceCommon,
}).strict()

export const yardInvoiceExtractionSchema = z.object({
  ...invoiceCommon,
  slotNumber: nullableText(100),
  bookingReference: nullableText(100),
  reservedFrom: dateText,
  reservedTo: dateText,
}).strict()

export type ExtractedContainer = z.infer<typeof extractedContainerSchema>
export type BillOfLadingExtraction = z.infer<typeof billOfLadingExtractionSchema>
export type ExtractedInvoiceLine = z.infer<typeof extractedInvoiceLineSchema>
export type ShippingInvoiceExtraction = z.infer<typeof shippingInvoiceExtractionSchema>
export type CarrierInvoiceExtraction = z.infer<typeof carrierInvoiceExtractionSchema>
export type YardInvoiceExtraction = z.infer<typeof yardInvoiceExtractionSchema>
export type OtherExtraction = {
  notes: string | null
  confidence: number
  warnings: string[]
}
export type ExtractionData =
  | BillOfLadingExtraction
  | ShippingInvoiceExtraction
  | CarrierInvoiceExtraction
  | YardInvoiceExtraction
  | OtherExtraction

export function extractionSchemaForKind(kind: DocumentKind): z.ZodType<ExtractionData> {
  switch (kind) {
    case 'bill_of_lading':
      return billOfLadingExtractionSchema
    case 'shipping_invoice':
      return shippingInvoiceExtractionSchema
    case 'carrier_invoice':
      return carrierInvoiceExtractionSchema
    case 'yard_invoice':
    case 'appointment_invoice':
      return yardInvoiceExtractionSchema
    case 'other':
    default:
      return z.object({
        notes: nullableText(2000),
        confidence: z.number().min(0).max(1),
        warnings: z.array(z.string().trim().min(1).max(500)).max(20),
      }).strict()
  }
}

export function isInvoiceDocumentKind(kind: DocumentKind): boolean {
  return kind === 'shipping_invoice' || kind === 'carrier_invoice' || kind === 'yard_invoice' || kind === 'appointment_invoice'
}
