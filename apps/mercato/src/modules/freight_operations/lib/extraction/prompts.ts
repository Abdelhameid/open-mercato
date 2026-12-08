import type { DocumentKind } from './schemas'

const COMMON_SYSTEM = [
  'You extract structured facts from freight transport documents for an internal operations desk.',
  'Use only facts visible in the attached document. Never invent numbers, dates, names or identifiers.',
  'Return null for missing or unreadable fields and add a short warning when a field is ambiguous.',
  'Dates must be ISO YYYY-MM-DD when unambiguous; otherwise return the visible date text.',
  'Amounts must be the printed value as a string, without currency symbols.',
].join(' ')

const INVOICE_LINE_FIELDS = [
  'For each line return description, serviceDate, kind, quantity, unitAmountNet, netAmount, vatRate, vatAmount and reference.',
  'Classify kind as one of: carrier_freight, appointment_slot, parking, waiting_area, yard_storage, handling, toll, other.',
  'Use appointment_slot or booking references from the document; leave unknown fields null.',
].join(' ')

export function buildExtractionPrompt(kind: DocumentKind): { system: string; prompt: string } {
  switch (kind) {
    case 'bill_of_lading':
      return {
        system: `${COMMON_SYSTEM} You are reading a bill of lading.`,
        prompt: [
          'Extract the bill-of-lading header and container rows.',
          'Header: blNumber, issueDate, importerName, shippingLine, vesselName, voyageNumber, countryOfOrigin (ISO-2), portOfLoadingName, portOfDischargeName, shipmentWeightKg, cargoDescription.',
          'Containers: one row per container with containerNumber, sealNumber, containerTypeCode (20GP/40HC/...), tareWeightKg and grossWeightKg.',
          'Weights must be kilograms; convert tons to kilograms when the document states tons.',
          'Also return a confidence score between 0 and 1 and a list of warnings.',
        ].join('\n'),
      }
    case 'shipping_invoice':
      return {
        system: `${COMMON_SYSTEM} You are reading a shipping line invoice.`,
        prompt: [
          'Extract invoiceNumber, invoiceDate, vendorName, currencyCode, netAmount, vatAmount, grossAmount and blNumber.',
          INVOICE_LINE_FIELDS,
          'Also return a confidence score between 0 and 1 and a list of warnings.',
        ].join('\n'),
      }
    case 'carrier_invoice':
      return {
        system: `${COMMON_SYSTEM} You are reading a road carrier invoice for port drayage.`,
        prompt: [
          'Extract invoiceNumber, invoiceDate, vendorName, carrierName, currencyCode, netAmount, vatAmount, grossAmount.',
          INVOICE_LINE_FIELDS,
          'Carrier transport lines default to kind carrier_freight.',
          'Also return a confidence score between 0 and 1 and a list of warnings.',
        ].join('\n'),
      }
    case 'yard_invoice':
    case 'appointment_invoice':
      return {
        system: `${COMMON_SYSTEM} You are reading a container yard or appointment invoice.`,
        prompt: [
          'Extract invoiceNumber, invoiceDate, vendorName, currencyCode, netAmount, vatAmount, grossAmount, slotNumber, bookingReference, reservedFrom and reservedTo.',
          INVOICE_LINE_FIELDS,
          'Yard storage lines default to kind yard_storage; appointment, waiting and parking lines default to appointment_slot, waiting_area or parking.',
          'Also return a confidence score between 0 and 1 and a list of warnings.',
        ].join('\n'),
      }
    case 'other':
    default:
      return {
        system: COMMON_SYSTEM,
        prompt: 'Summarize the visible document in a short notes field and return a confidence score and warnings.',
      }
  }
}
