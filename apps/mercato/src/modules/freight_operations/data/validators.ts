import { z } from 'zod'
import {
  ABSTRACT_LINE_RESOLUTIONS,
  ADJUSTMENT_NOTE_TYPES,
  ASSIGNMENT_MODES,
  BILLING_CYCLES,
  CARGO_UNITS,
  CHARGE_KINDS,
  COMMISSION_BASES,
  CONTAINER_SOURCES,
  DOCUMENT_KINDS,
  DRIVER_INCENTIVE_TYPES,
  EXPENSE_KINDS,
  MOVEMENT_STATUSES,
  ORDER_LEG_TYPES,
  ORDER_TYPES,
  PAYMENT_METHODS,
  PORT_TYPES,
  RATE_BASES,
  SERVICE_PROVIDER_TYPES,
  TRIP_SOURCES,
  TRUCK_TYPES,
} from './entities'

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export const dateOnlySchema = z.string().trim().regex(DATE_PATTERN, 'Expected a YYYY-MM-DD date')

function decimalAmount(options: { min?: number; max?: number } = {}) {
  return z
    .union([z.string(), z.number()])
    .transform((value) => (typeof value === 'number' ? String(value) : value.trim()))
    .refine((value) => /^-?\d+(\.\d+)?$/.test(value), { message: 'Must be a decimal number' })
    .refine((value) => options.min === undefined || Number(value) >= options.min, {
      message: options.min === undefined ? 'Invalid amount' : `Must be at least ${options.min}`,
    })
    .refine((value) => options.max === undefined || Number(value) <= options.max, {
      message: options.max === undefined ? 'Invalid amount' : `Must be at most ${options.max}`,
    })
}

const nonNegativeAmount = decimalAmount({ min: 0 })
const signedAmount = decimalAmount()

export const customerSnapshotSchema = z.object({
  id: z.string().uuid(),
  kind: z.enum(['company', 'person']),
  displayName: z.string().trim().min(1).max(500),
  primaryEmail: z.string().trim().max(320).optional().nullable(),
  primaryPhone: z.string().trim().max(50).optional().nullable(),
  contactId: z.string().uuid().optional().nullable(),
})

export type CustomerSnapshot = z.infer<typeof customerSnapshotSchema>

export const portSnapshotSchema = z
  .object({
    id: z.string().uuid(),
    code: z.string().trim().min(1).max(20),
    name: z.string().trim().min(1).max(200),
    nameAr: z.string().trim().max(200).optional().nullable(),
    countryCode: z.string().trim().length(2),
  })
  .passthrough()

export type PortSnapshot = z.infer<typeof portSnapshotSchema>

export const containerTypeSnapshotSchema = z
  .object({
    id: z.string().uuid(),
    code: z.string().trim().min(1).max(20),
    name: z.string().trim().min(1).max(200),
    tareWeightKg: z.string().trim().max(30).optional().nullable(),
  })
  .passthrough()

export type ContainerTypeSnapshot = z.infer<typeof containerTypeSnapshotSchema>

export const carrierSnapshotSchema = z
  .object({
    id: z.string().uuid(),
    code: z.string().trim().min(1).max(20),
    name: z.string().trim().min(1).max(200),
    apVendorId: z.string().uuid().optional().nullable(),
  })
  .passthrough()

export type CarrierSnapshot = z.infer<typeof carrierSnapshotSchema>

const countryCodeSchema = z
  .string()
  .trim()
  .length(2)
  .transform((value) => value.toUpperCase())

const vatRateSchema = z.coerce.number().min(0).max(100)

export const createOrderSchema = z.object({
  customerId: z.string().uuid(),
  customerSnapshot: customerSnapshotSchema,
  orderType: z.enum(ORDER_TYPES).optional(),
  blNumber: z.string().trim().max(100).optional().nullable(),
  blIssueDate: dateOnlySchema.optional().nullable(),
  importerName: z.string().trim().max(500).optional().nullable(),
  shippingLine: z.string().trim().max(500).optional().nullable(),
  vesselName: z.string().trim().max(500).optional().nullable(),
  voyageNumber: z.string().trim().max(100).optional().nullable(),
  countryOfOrigin: countryCodeSchema.optional().nullable(),
  portOfLoadingId: z.string().uuid().optional().nullable(),
  portOfLoadingSnapshot: portSnapshotSchema.optional().nullable(),
  portOfDischargeId: z.string().uuid().optional().nullable(),
  portOfDischargeSnapshot: portSnapshotSchema.optional().nullable(),
  shipmentWeightKg: nonNegativeAmount.optional().nullable(),
  includeContainerTare: z.boolean().optional(),
  billableWeightOverrideKg: nonNegativeAmount.optional().nullable(),
  cargoDescription: z.string().trim().min(1).max(2000),
  cargoWeightKg: nonNegativeAmount.optional().nullable(),
  cargoVolumeM3: nonNegativeAmount.optional().nullable(),
  cargoQuantity: nonNegativeAmount.optional().nullable(),
  cargoUnit: z.enum(CARGO_UNITS).optional().nullable(),
  catalogProductId: z.string().uuid().optional().nullable(),
  packageCount: z.coerce.number().int().min(0).optional().nullable(),
  cargoHazardous: z.boolean().optional(),
  cargoRefrigerated: z.boolean().optional(),
  temperatureMinC: signedAmount.optional().nullable(),
  temperatureMaxC: signedAmount.optional().nullable(),
  pickupLocation: z.string().trim().min(1).max(500),
  dropoffLocation: z.string().trim().min(1).max(500),
  pickupAddressSnapshot: z.record(z.string(), z.unknown()).optional().nullable(),
  dropoffAddressSnapshot: z.record(z.string(), z.unknown()).optional().nullable(),
  requestedPickupAt: z.string().datetime().or(z.date()).optional().nullable(),
  requestedDeliveryAt: z.string().datetime().or(z.date()).optional().nullable(),
  truckTypeRequired: z.enum(TRUCK_TYPES).optional(),
  agreedAmountNet: nonNegativeAmount,
  adjustmentAmountNet: signedAmount.optional().nullable(),
  adjustmentNote: z.string().trim().max(2000).optional().nullable(),
  currencyCode: z.string().trim().length(3).optional(),
  vatRate: vatRateSchema.optional(),
  notes: z.string().trim().max(4000).optional().nullable(),
})

export const updateOrderSchema = createOrderSchema.partial().extend({
  id: z.string().uuid(),
})

export type CreateOrderInput = z.infer<typeof createOrderSchema>
export type UpdateOrderInput = z.infer<typeof updateOrderSchema>

export const orderActionSchema = z.object({ id: z.string().uuid() })

export const assignOrderSchema = z.object({
  id: z.string().uuid(),
  vehicleId: z.string().uuid(),
  driverId: z.string().uuid(),
  transportTripId: z.string().uuid().optional().nullable(),
})

export const createPortSchema = z.object({
  code: z.string().trim().min(1).max(20),
  name: z.string().trim().min(1).max(200),
  nameAr: z.string().trim().max(200).optional().nullable(),
  countryCode: countryCodeSchema,
  city: z.string().trim().max(200).optional().nullable(),
  unLocode: z.string().trim().max(20).optional().nullable(),
  portType: z.enum(PORT_TYPES).optional(),
  isActive: z.boolean().optional(),
  notes: z.string().trim().max(2000).optional().nullable(),
})

export const updatePortSchema = createPortSchema.partial().extend({
  id: z.string().uuid(),
})

export type CreatePortInput = z.infer<typeof createPortSchema>
export type UpdatePortInput = z.infer<typeof updatePortSchema>

export const createContainerTypeSchema = z.object({
  code: z.string().trim().min(1).max(20),
  name: z.string().trim().min(1).max(200),
  isoCode: z.string().trim().max(20).optional().nullable(),
  teu: nonNegativeAmount.optional().nullable(),
  tareWeightKg: nonNegativeAmount.optional(),
  maxGrossWeightKg: nonNegativeAmount.optional().nullable(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).optional(),
})

export const updateContainerTypeSchema = createContainerTypeSchema.partial().extend({
  id: z.string().uuid(),
})

export type CreateContainerTypeInput = z.infer<typeof createContainerTypeSchema>
export type UpdateContainerTypeInput = z.infer<typeof updateContainerTypeSchema>

export const createCarrierSchema = z.object({
  code: z.string().trim().min(1).max(20),
  name: z.string().trim().min(1).max(200),
  nameAr: z.string().trim().max(200).optional().nullable(),
  apVendorId: z.string().uuid().optional().nullable(),
  apVendorSnapshot: z.record(z.string(), z.unknown()).optional().nullable(),
  vatNumber: z.string().trim().max(50).optional().nullable(),
  crNumber: z.string().trim().max(50).optional().nullable(),
  contactName: z.string().trim().max(200).optional().nullable(),
  phone: z.string().trim().max(50).optional().nullable(),
  email: z.string().trim().email().max(320).optional().nullable(),
  defaultExpenseAccountId: z.string().uuid().optional().nullable(),
  isActive: z.boolean().optional(),
  notes: z.string().trim().max(2000).optional().nullable(),
})

export const updateCarrierSchema = createCarrierSchema.partial().extend({
  id: z.string().uuid(),
})

export type CreateCarrierInput = z.infer<typeof createCarrierSchema>
export type UpdateCarrierInput = z.infer<typeof updateCarrierSchema>

const orderContainerInputSchema = z.object({
  containerTypeId: z.string().uuid().optional().nullable(),
  containerTypeSnapshot: containerTypeSnapshotSchema.optional().nullable(),
  containerNumber: z.string().trim().max(20).optional().nullable(),
  sealNumber: z.string().trim().max(50).optional().nullable(),
  tareWeightKg: nonNegativeAmount.optional().nullable(),
  grossWeightKg: nonNegativeAmount.optional().nullable(),
  payloadWeightKg: nonNegativeAmount.optional().nullable(),
  source: z.enum(CONTAINER_SOURCES).optional(),
  position: z.coerce.number().int().min(0).optional(),
  notes: z.string().trim().max(2000).optional().nullable(),
})

export const setOrderContainersSchema = z.object({
  id: z.string().uuid(),
  containers: z.array(orderContainerInputSchema).max(200),
})

export type SetOrderContainersInput = z.infer<typeof setOrderContainersSchema>
export type OrderContainerInput = z.infer<typeof orderContainerInputSchema>

const movementBaseSchema = z.object({
  legType: z.enum(ORDER_LEG_TYPES).optional(),
  origin: z.string().trim().min(1).max(500),
  destination: z.string().trim().min(1).max(500),
  originPortId: z.string().uuid().optional().nullable(),
  originSnapshot: z.record(z.string(), z.unknown()).optional().nullable(),
  destinationPortId: z.string().uuid().optional().nullable(),
  destinationSnapshot: z.record(z.string(), z.unknown()).optional().nullable(),
  plannedStartAt: z.string().datetime().or(z.date()).optional().nullable(),
  plannedEndAt: z.string().datetime().or(z.date()).optional().nullable(),
  distanceKm: nonNegativeAmount.optional().nullable(),
  subcontractCostNet: nonNegativeAmount.optional().nullable(),
  subcontractVatRate: vatRateSchema.optional().nullable(),
  carrierInvoiceNumber: z.string().trim().max(200).optional().nullable(),
  freightRevenueNet: nonNegativeAmount.optional().nullable(),
  commissionExcluded: z.boolean().optional(),
  notes: z.string().trim().max(4000).optional().nullable(),
})

export const createMovementSchema = movementBaseSchema.extend({
  orderId: z.string().uuid(),
})

export const updateMovementSchema = movementBaseSchema.partial().extend({
  id: z.string().uuid(),
})

export type CreateMovementInput = z.infer<typeof createMovementSchema>
export type UpdateMovementInput = z.infer<typeof updateMovementSchema>

export const movementActionSchema = z.object({ id: z.string().uuid() })

export const assignMovementSchema = z
  .object({
    id: z.string().uuid(),
    assignmentMode: z.enum(ASSIGNMENT_MODES),
    vehicleId: z.string().uuid().optional().nullable(),
    driverId: z.string().uuid().optional().nullable(),
    vehicleSnapshot: z.record(z.string(), z.unknown()).optional().nullable(),
    driverSnapshot: z.record(z.string(), z.unknown()).optional().nullable(),
    transportTripId: z.string().uuid().optional().nullable(),
    carrierId: z.string().uuid().optional().nullable(),
    carrierSnapshot: z.record(z.string(), z.unknown()).optional().nullable(),
    carrierDriverName: z.string().trim().max(500).optional().nullable(),
    carrierVehiclePlate: z.string().trim().max(50).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.assignmentMode === 'own_fleet') {
      if (!data.vehicleId) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'A vehicle is required for an own-fleet movement', path: ['vehicleId'] })
      }
      if (!data.driverId) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'A driver is required for an own-fleet movement', path: ['driverId'] })
      }
      return
    }
    if (!data.carrierId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'A carrier is required for a subcontracted movement', path: ['carrierId'] })
    }
    if (data.vehicleId || data.driverId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'A subcontracted movement cannot use an own-fleet vehicle or driver',
        path: ['carrierId'],
      })
    }
  })

export type AssignMovementInput = z.infer<typeof assignMovementSchema>

export const deliverMovementSchema = z.object({
  id: z.string().uuid(),
  podDocumentId: z.string().uuid().optional().nullable(),
  podReference: z.string().trim().max(500).optional().nullable(),
  podReceivedAt: z.string().datetime().or(z.date()).optional().nullable(),
  podReceivedByName: z.string().trim().max(500).optional().nullable(),
})

export type DeliverMovementInput = z.infer<typeof deliverMovementSchema>

export const MOVEMENT_STATUS_QUERY_VALUES = MOVEMENT_STATUSES

const expenseBaseSchema = z.object({
  movementId: z.string().uuid().optional().nullable(),
  kind: z.enum(EXPENSE_KINDS),
  serviceProviderType: z.enum(SERVICE_PROVIDER_TYPES).optional(),
  carrierId: z.string().uuid().optional().nullable(),
  vendorId: z.string().uuid().optional().nullable(),
  vendorNameSnapshot: z.string().trim().max(500).optional().nullable(),
  reference: z.string().trim().max(200).optional().nullable(),
  slotNumber: z.string().trim().max(100).optional().nullable(),
  bookingReference: z.string().trim().max(100).optional().nullable(),
  reservedFrom: z.string().datetime().or(z.date()).optional().nullable(),
  reservedTo: z.string().datetime().or(z.date()).optional().nullable(),
  description: z.string().trim().min(1).max(1000),
  serviceDate: dateOnlySchema.optional().nullable(),
  quantity: nonNegativeAmount.optional(),
  unitAmountNet: nonNegativeAmount,
  vatRate: vatRateSchema.optional().nullable(),
  currencyCode: z.string().trim().length(3).optional(),
  isBillable: z.boolean().optional(),
  customerChargeNet: nonNegativeAmount.optional().nullable(),
  invoiceNumber: z.string().trim().max(100).optional().nullable(),
  invoiceDate: dateOnlySchema.optional().nullable(),
  invoiceAttachmentId: z.string().uuid().optional().nullable(),
  extractionId: z.string().uuid().optional().nullable(),
  position: z.coerce.number().int().min(0).optional(),
  notes: z.string().trim().max(2000).optional().nullable(),
})

export const createExpenseSchema = expenseBaseSchema.extend({
  orderId: z.string().uuid(),
})

export const updateExpenseSchema = expenseBaseSchema.partial().extend({
  id: z.string().uuid(),
})

export const expenseActionSchema = z.object({ id: z.string().uuid() })

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>

export const createCommissionRuleSchema = z.object({
  code: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(200),
  isActive: z.boolean().optional(),
  priority: z.coerce.number().int().min(0).optional(),
  effectiveFrom: dateOnlySchema.optional().nullable(),
  effectiveTo: dateOnlySchema.optional().nullable(),
  customerId: z.string().uuid().optional().nullable(),
  legType: z.enum(ORDER_LEG_TYPES).optional().nullable(),
  portOfLoadingId: z.string().uuid().optional().nullable(),
  portOfDischargeId: z.string().uuid().optional().nullable(),
  originText: z.string().trim().max(500).optional().nullable(),
  destinationText: z.string().trim().max(500).optional().nullable(),
  vehicleTypeId: z.string().uuid().optional().nullable(),
  equipmentType: z.string().trim().max(200).optional().nullable(),
  basis: z.enum(COMMISSION_BASES),
  rateAmount: nonNegativeAmount,
  minimumAmount: nonNegativeAmount.optional().nullable(),
  maximumAmount: nonNegativeAmount.optional().nullable(),
  currencyCode: z.string().trim().length(3).optional(),
  includeBillableExpensesInRevenue: z.boolean().optional(),
})

export const updateCommissionRuleSchema = createCommissionRuleSchema.partial().extend({
  id: z.string().uuid(),
})

export const commissionRulePreviewSchema = z.object({
  id: z.string().uuid(),
  orderId: z.string().uuid(),
  movementId: z.string().uuid().optional().nullable(),
})

export const commissionAccrualActionSchema = z.object({ id: z.string().uuid() })
export const commissionRecomputeSchema = z.object({ orderId: z.string().uuid() })
export const commissionVoidSchema = z.object({
  id: z.string().uuid(),
  reason: z.string().trim().max(2000).optional().nullable(),
})
export const commissionSyncPayrollSchema = z.object({ orderId: z.string().uuid() })

export type CreateCommissionRuleInput = z.infer<typeof createCommissionRuleSchema>
export type UpdateCommissionRuleInput = z.infer<typeof updateCommissionRuleSchema>

export const checklistTemplateItemSchema = z.object({
  key: z.string().trim().min(1).max(100),
  label: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1000).optional().nullable(),
  required: z.boolean(),
  requiresAttachment: z.boolean(),
})

export const checklistTemplateItemsSchema = z
  .array(checklistTemplateItemSchema)
  .min(1)
  .max(50)
  .superRefine((items, ctx) => {
    const seen = new Set<string>()
    items.forEach((item, index) => {
      if (seen.has(item.key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Checklist item keys must be unique',
          path: [index, 'key'],
        })
      }
      seen.add(item.key)
      if (item.requiresAttachment && !item.required) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'An attachment-required checklist item must also be required',
          path: [index, 'requiresAttachment'],
        })
      }
    })
  })

export const createChecklistTemplateSchema = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional().nullable(),
  items: checklistTemplateItemsSchema,
  isActive: z.boolean().optional(),
  isDefault: z.boolean().optional(),
})

export const updateChecklistTemplateSchema = createChecklistTemplateSchema.partial().extend({
  id: z.string().uuid(),
})

export const checklistAnswerSchema = z.object({
  key: z.string().trim().min(1).max(100),
  checked: z.boolean(),
  attachmentId: z.string().uuid().optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
})

export const checklistSubmissionSchema = z.object({
  templateId: z.string().uuid(),
  items: z.array(checklistAnswerSchema).max(100),
})

export type ChecklistSubmissionInput = z.infer<typeof checklistSubmissionSchema>
export type CreateChecklistTemplateInput = z.infer<typeof createChecklistTemplateSchema>
export type UpdateChecklistTemplateInput = z.infer<typeof updateChecklistTemplateSchema>

export const deliverOrderSchema = z.object({
  id: z.string().uuid(),
  podDocumentId: z.string().uuid().optional().nullable(),
  podSignatureDocumentId: z.string().uuid().optional().nullable(),
  podReference: z.string().trim().max(500).optional().nullable(),
  podReceivedByName: z.string().trim().max(500).optional().nullable(),
  podReceivedAt: z.string().datetime().or(z.date()).optional().nullable(),
  checklist: checklistSubmissionSchema.optional().nullable(),
  enforceChecklist: z.boolean().optional(),
})

export const cancelOrderSchema = z.object({
  id: z.string().uuid(),
  reason: z.string().trim().max(2000).optional().nullable(),
})

export const createPortalOrderSchema = z.object({
  cargoDescription: z.string().trim().min(1).max(2000),
  pickupLocation: z.string().trim().min(1).max(500),
  dropoffLocation: z.string().trim().min(1).max(500),
  requestedPickupAt: z.string().datetime().or(z.date()).optional().nullable(),
  requestedDeliveryAt: z.string().datetime().or(z.date()).optional().nullable(),
  truckTypeRequired: z.enum(TRUCK_TYPES).optional(),
  cargoQuantity: nonNegativeAmount.optional().nullable(),
  cargoUnit: z.enum(CARGO_UNITS).optional().nullable(),
  cargoWeightKg: nonNegativeAmount.optional().nullable(),
  cargoVolumeM3: nonNegativeAmount.optional().nullable(),
  catalogProductId: z.string().uuid().optional().nullable(),
  packageCount: z.coerce.number().int().min(0).optional().nullable(),
  cargoHazardous: z.boolean().optional(),
  cargoRefrigerated: z.boolean().optional(),
  notes: z.string().trim().max(4000).optional().nullable(),
})

export type CreatePortalOrderInput = z.infer<typeof createPortalOrderSchema>

export type AssignOrderInput = z.infer<typeof assignOrderSchema>
export type DeliverOrderInput = z.infer<typeof deliverOrderSchema>
export type CancelOrderInput = z.infer<typeof cancelOrderSchema>

const deliveryNoteCargoSchema = z.object({
  cargoDescription: z.string().trim().min(1).max(2000).optional(),
  cargoQuantity: nonNegativeAmount.optional().nullable(),
  cargoUnit: z.enum(CARGO_UNITS).optional().nullable(),
  cargoWeightKg: nonNegativeAmount.optional().nullable(),
  cargoVolumeM3: nonNegativeAmount.optional().nullable(),
  cargoHazardous: z.boolean().optional(),
  cargoRefrigerated: z.boolean().optional(),
  sealNumber: z.string().trim().max(200).optional().nullable(),
})

const consigneeSchema = z.object({
  consigneeName: z.string().trim().max(500).optional().nullable(),
  consigneePhone: z.string().trim().max(50).optional().nullable(),
  consigneeAddress: z.string().trim().max(2000).optional().nullable(),
})

export const createDeliveryNoteSchema = z
  .object({
    freightOrderId: z.string().uuid().optional().nullable(),
    freightTripId: z.string().uuid().optional().nullable(),
    notes: z.string().trim().max(4000).optional().nullable(),
    ...consigneeSchema.shape,
    ...deliveryNoteCargoSchema.shape,
  })
  .refine((data) => Boolean(data.freightOrderId) !== Boolean(data.freightTripId), {
    message: 'Provide exactly one of freightOrderId or freightTripId',
    path: ['freightOrderId'],
  })

export const updateDeliveryNoteSchema = z.object({
  id: z.string().uuid(),
  notes: z.string().trim().max(4000).optional().nullable(),
  ...consigneeSchema.shape,
  ...deliveryNoteCargoSchema.shape,
})

export const deliveryNoteActionSchema = z.object({ id: z.string().uuid() })

export const deliverDeliveryNoteSchema = z
  .object({
    id: z.string().uuid(),
    receivedByName: z.string().trim().min(1).max(500),
    receivedByIdNumber: z.string().trim().max(100).optional().nullable(),
    podDocumentId: z.string().uuid().optional().nullable(),
    podReference: z.string().trim().max(500).optional().nullable(),
    popDocumentId: z.string().uuid().optional().nullable(),
    popReference: z.string().trim().max(500).optional().nullable(),
    deliveredAt: z.string().datetime().or(z.date()).optional().nullable(),
  })
  .refine((data) => Boolean(data.podDocumentId) || Boolean(data.podReference), {
    message: 'A proof of delivery document or reference is required',
    path: ['podReference'],
  })

export const cancelDeliveryNoteSchema = z.object({
  id: z.string().uuid(),
  reason: z.string().trim().min(1).max(2000),
})

export const recordExternalWaybillSchema = z
  .object({
    id: z.string().uuid(),
    status: z.enum(['recorded', 'cancelled']),
    waybillNumber: z.string().trim().min(1).max(200).optional().nullable(),
    url: z.string().trim().url().max(2000).optional().nullable(),
    notes: z.string().trim().max(2000).optional().nullable(),
  })
  .refine((data) => data.status !== 'recorded' || Boolean(data.waybillNumber), {
    message: 'A waybill number is required when recording a waybill',
    path: ['waybillNumber'],
  })

export type CreateDeliveryNoteInput = z.infer<typeof createDeliveryNoteSchema>
export type UpdateDeliveryNoteInput = z.infer<typeof updateDeliveryNoteSchema>
export type DeliverDeliveryNoteInput = z.infer<typeof deliverDeliveryNoteSchema>
export type CancelDeliveryNoteInput = z.infer<typeof cancelDeliveryNoteSchema>
export type RecordExternalWaybillInput = z.infer<typeof recordExternalWaybillSchema>

const contractFieldsSchema = z.object({
  customerId: z.string().uuid(),
  customerSnapshot: customerSnapshotSchema,
  title: z.string().trim().min(1).max(500),
  validFrom: dateOnlySchema,
  validTo: dateOnlySchema,
  billingCycle: z.enum(BILLING_CYCLES).optional(),
  paymentTermsDays: z.coerce.number().int().min(0).max(365).optional(),
  currencyCode: z.string().trim().length(3).optional(),
  vatRate: vatRateSchema.optional(),
  requiresCustomerApproval: z.boolean().optional(),
  salesChannelId: z.string().uuid().optional().nullable(),
  signedAt: z.string().datetime().or(z.date()).optional().nullable(),
  notes: z.string().trim().max(4000).optional().nullable(),
})

export const createContractSchema = contractFieldsSchema.refine(
  (data) => new Date(data.validTo) >= new Date(data.validFrom),
  { message: 'validTo must not be before validFrom', path: ['validTo'] },
)

// Deliberately built from the unrefined base: zod v4 refuses `.partial()` on a
// refined object, and a partial update cannot validate the cross-field period
// anyway — the update command keeps the stored period consistent.
export const updateContractSchema = contractFieldsSchema.partial().extend({
  id: z.string().uuid(),
})

export type CreateContractInput = z.infer<typeof createContractSchema>
export type UpdateContractInput = z.infer<typeof updateContractSchema>

export const contractActionSchema = z.object({ id: z.string().uuid() })

export const createContractRouteSchema = z.object({
  contractId: z.string().uuid(),
  lineNumber: z.coerce.number().int().min(1).optional(),
  transportRouteId: z.string().uuid().optional().nullable(),
  routeCodeSnapshot: z.string().trim().max(100).optional().nullable(),
  origin: z.string().trim().min(1).max(500),
  destination: z.string().trim().min(1).max(500),
  rateBasis: z.enum(RATE_BASES).optional(),
  rateAmount: nonNegativeAmount,
  minimumCharge: nonNegativeAmount.optional().nullable(),
  currencyCode: z.string().trim().length(3).optional(),
  includesTolls: z.boolean().optional(),
  includesWaiting: z.boolean().optional(),
  freeWaitingMinutes: z.coerce.number().int().min(0).optional().nullable(),
  waitingRatePerHour: nonNegativeAmount.optional().nullable(),
  vehicleTypeId: z.string().uuid().optional().nullable(),
  equipmentType: z.string().trim().max(200).optional().nullable(),
  driverIncentiveType: z.enum(DRIVER_INCENTIVE_TYPES).optional(),
  driverIncentiveValue: nonNegativeAmount.optional().nullable(),
  vatRateOverride: vatRateSchema.optional().nullable(),
  isActive: z.boolean().optional(),
  effectiveFrom: dateOnlySchema.optional().nullable(),
  effectiveTo: dateOnlySchema.optional().nullable(),
  position: z.coerce.number().int().min(0).optional(),
})

export const updateContractRouteSchema = createContractRouteSchema
  .omit({ contractId: true })
  .partial()
  .extend({ id: z.string().uuid() })

export type CreateContractRouteInput = z.infer<typeof createContractRouteSchema>
export type UpdateContractRouteInput = z.infer<typeof updateContractRouteSchema>

const tripBaseSchema = z.object({
  source: z.enum(TRIP_SOURCES).optional(),
  contractId: z.string().uuid().optional().nullable(),
  contractRouteId: z.string().uuid().optional().nullable(),
  freightOrderId: z.string().uuid().optional().nullable(),
  executionDate: dateOnlySchema,
  quantity: nonNegativeAmount.optional(),
  vehicleId: z.string().uuid().optional().nullable(),
  driverId: z.string().uuid().optional().nullable(),
  transportTripId: z.string().uuid().optional().nullable(),
  actualStartAt: z.string().datetime().or(z.date()).optional().nullable(),
  actualEndAt: z.string().datetime().or(z.date()).optional().nullable(),
  waitingMinutes: z.coerce.number().int().min(0).optional().nullable(),
  distanceKm: nonNegativeAmount.optional().nullable(),
  notes: z.string().trim().max(4000).optional().nullable(),
})

export const createTripSchema = tripBaseSchema
  .refine(
    (data) =>
      data.source === 'spot'
        ? Boolean(data.freightOrderId)
        : Boolean(data.contractId && data.contractRouteId),
    { message: 'A contract trip needs a contract and rate line; a spot trip needs an order', path: ['contractId'] },
  )

export const updateTripSchema = tripBaseSchema.omit({ source: true }).partial().extend({
  id: z.string().uuid(),
})

export type CreateTripInput = z.infer<typeof createTripSchema>
export type UpdateTripInput = z.infer<typeof updateTripSchema>

export const tripActionSchema = z.object({ id: z.string().uuid() })

export const tripDeliverSchema = z.object({
  id: z.string().uuid(),
  podDocumentId: z.string().uuid().optional().nullable(),
  podSignatureDocumentId: z.string().uuid().optional().nullable(),
  podReference: z.string().trim().max(500).optional().nullable(),
  podReceivedByName: z.string().trim().max(500).optional().nullable(),
  podReceivedAt: z.string().datetime().or(z.date()).optional().nullable(),
  checklist: checklistSubmissionSchema.optional().nullable(),
  enforceChecklist: z.boolean().optional(),
})

const tripChargeSchema = z.object({
  kind: z.enum(CHARGE_KINDS),
  description: z.string().trim().max(500).optional().nullable(),
  quantity: nonNegativeAmount.optional(),
  unitAmountNet: signedAmount,
  isTaxable: z.boolean().optional(),
  billable: z.boolean().optional(),
  position: z.coerce.number().int().min(0).optional(),
})

export const setTripChargesSchema = z.object({
  id: z.string().uuid(),
  charges: z.array(tripChargeSchema),
})

export type SetTripChargesInput = z.infer<typeof setTripChargesSchema>
export type TripChargeInput = z.infer<typeof tripChargeSchema>

export const generateAbstractSchema = z
  .object({
    contractId: z.string().uuid(),
    periodFrom: dateOnlySchema,
    periodTo: dateOnlySchema,
  })
  .refine((data) => new Date(data.periodTo) >= new Date(data.periodFrom), {
    message: 'periodTo must not be before periodFrom',
    path: ['periodTo'],
  })

export type GenerateAbstractInput = z.infer<typeof generateAbstractSchema>

export const abstractActionSchema = z.object({ id: z.string().uuid() })

export const abstractRespondSchema = z.object({
  id: z.string().uuid(),
  acceptedLineIds: z.array(z.string().uuid()).optional(),
  disputedLines: z.array(z.object({ lineId: z.string().uuid(), note: z.string().trim().min(1).max(2000) })).optional(),
})

export type AbstractRespondInput = z.infer<typeof abstractRespondSchema>

export const abstractResolveSchema = z.object({
  id: z.string().uuid(),
  resolutions: z
    .array(
      z.object({
        lineId: z.string().uuid(),
        resolution: z.enum(ABSTRACT_LINE_RESOLUTIONS),
        resolutionNote: z.string().trim().min(1).max(2000),
        adjustedAmountNet: nonNegativeAmount.optional().nullable(),
      }),
    )
    .min(1),
})

export type AbstractResolveInput = z.infer<typeof abstractResolveSchema>

export const abstractOfflineApprovalSchema = z.object({
  id: z.string().uuid(),
  reference: z.string().trim().max(500).optional().nullable(),
  note: z.string().trim().min(1).max(2000),
})

export const abstractFinalizeSchema = z.object({
  id: z.string().uuid(),
  note: z.string().trim().min(1).max(2000),
})

export const abstractInvoiceSchema = z.object({
  id: z.string().uuid(),
})

export const abstractCancelSchema = z.object({
  id: z.string().uuid(),
  reason: z.string().trim().max(2000).optional().nullable(),
})

export const recordPaymentSchema = z
  .object({
    orderId: z.string().uuid().optional().nullable(),
    abstractId: z.string().uuid().optional().nullable(),
    amount: decimalAmount({ min: 0.01 }),
    currencyCode: z.string().trim().length(3).optional(),
    method: z.enum(PAYMENT_METHODS).optional(),
    reference: z.string().trim().max(500).optional().nullable(),
    receivedAt: dateOnlySchema,
    notes: z.string().trim().max(2000).optional().nullable(),
  })
  .refine((data) => Boolean(data.orderId) !== Boolean(data.abstractId), {
    message: 'Provide exactly one of orderId or abstractId',
    path: ['orderId'],
  })

export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>

export const voidPaymentSchema = z.object({
  id: z.string().uuid(),
  reason: z.string().trim().min(1).max(2000),
})

export const paymentSyncSchema = z
  .object({
    orderId: z.string().uuid().optional().nullable(),
    abstractId: z.string().uuid().optional().nullable(),
  })
  .refine((data) => Boolean(data.orderId) !== Boolean(data.abstractId), {
    message: 'Provide exactly one of orderId or abstractId',
    path: ['orderId'],
  })

export const driverActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('order_dispatch'),
    orderId: z.string().uuid(),
  }),
  z.object({
    type: z.literal('order_deliver'),
    orderId: z.string().uuid(),
    podReference: z.string().trim().max(500).optional().nullable(),
    podDocumentId: z.string().uuid().optional().nullable(),
    podSignatureDocumentId: z.string().uuid().optional().nullable(),
    podReceivedByName: z.string().trim().max(500).optional().nullable(),
    checklist: checklistSubmissionSchema.optional().nullable(),
  }),
  z.object({
    type: z.literal('trip_start'),
    tripId: z.string().uuid(),
  }),
  z.object({
    type: z.literal('trip_deliver'),
    tripId: z.string().uuid(),
    podReference: z.string().trim().max(500).optional().nullable(),
    podDocumentId: z.string().uuid().optional().nullable(),
    podSignatureDocumentId: z.string().uuid().optional().nullable(),
    podReceivedByName: z.string().trim().max(500).optional().nullable(),
    checklist: checklistSubmissionSchema.optional().nullable(),
  }),
  z.object({
    type: z.literal('movement_dispatch'),
    movementId: z.string().uuid(),
  }),
  z.object({
    type: z.literal('movement_deliver'),
    movementId: z.string().uuid(),
    podReference: z.string().trim().max(500).optional().nullable(),
    podDocumentId: z.string().uuid().optional().nullable(),
    podReceivedByName: z.string().trim().max(500).optional().nullable(),
  }),
  z.object({
    type: z.literal('rest_start'),
    tripId: z.string().uuid().optional().nullable(),
  }),
  z.object({
    type: z.literal('rest_end'),
    breakId: z.string().uuid(),
  }),
  z.object({
    type: z.literal('sos'),
    tripId: z.string().uuid().optional().nullable(),
    orderId: z.string().uuid().optional().nullable(),
    latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
    longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
    note: z.string().trim().max(2000).optional().nullable(),
  }),
])

export type DriverActionInput = z.infer<typeof driverActionSchema>
export const driverRatingSchema = z.object({
  orderId: z.string().uuid(),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional().nullable(),
})

export type DriverRatingInput = z.infer<typeof driverRatingSchema>

export const driverRestStartSchema = z.object({
  driverId: z.string().uuid(),
  tripId: z.string().uuid().optional().nullable(),
})

export const driverRestEndSchema = z.object({
  driverId: z.string().uuid(),
  breakId: z.string().uuid(),
})

export const driverSosSchema = z.object({
  driverId: z.string().uuid(),
  tripId: z.string().uuid().optional().nullable(),
  orderId: z.string().uuid().optional().nullable(),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  note: z.string().trim().max(2000).optional().nullable(),
})

export type DriverRestStartInput = z.infer<typeof driverRestStartSchema>
export type DriverRestEndInput = z.infer<typeof driverRestEndSchema>
export type DriverSosInput = z.infer<typeof driverSosSchema>


/**
 * A credit reduces what the customer owes (and the revenue/VAT previously
 * recognised); a debit increases it. The note carries the amounts after the
 * command computes them from `netAmount` + `vatRate`, so the GL posting and the
 * printed document can never disagree.
 */
export const createAdjustmentNoteSchema = z.object({
  noteType: z.enum(ADJUSTMENT_NOTE_TYPES),
  orderId: z.string().uuid().optional().nullable(),
  tripId: z.string().uuid().optional().nullable(),
  abstractId: z.string().uuid().optional().nullable(),
  salesInvoiceId: z.string().uuid().optional().nullable(),
  customerId: z.string().uuid().optional().nullable(),
  customerSnapshot: customerSnapshotSchema.optional().nullable(),
  currencyCode: z.string().trim().length(3).optional(),
  netAmount: nonNegativeAmount,
  taxAmount: nonNegativeAmount.optional().nullable(),
  vatRate: vatRateSchema.optional().nullable(),
  reason: z.string().trim().max(2000).optional().nullable(),
  issueDate: dateOnlySchema.optional().nullable(),
})

export const updateAdjustmentNoteSchema = createAdjustmentNoteSchema.partial().extend({
  id: z.string().uuid(),
})

export type CreateAdjustmentNoteInput = z.infer<typeof createAdjustmentNoteSchema>
export type UpdateAdjustmentNoteInput = z.infer<typeof updateAdjustmentNoteSchema>

export const createExtractionSchema = z.object({
  orderId: z.string().uuid(),
  attachmentId: z.string().uuid(),
  movementId: z.string().uuid().optional().nullable(),
  documentKind: z.enum(DOCUMENT_KINDS),
  reference: z.string().trim().max(200).optional().nullable(),
})

export const extractDocumentSchema = z.object({
  id: z.string().uuid(),
  manualData: z.record(z.string(), z.unknown()).optional().nullable(),
})

export const applyExtractionSchema = z.object({
  id: z.string().uuid(),
  data: z.record(z.string(), z.unknown()).optional().nullable(),
  overwriteFields: z.array(z.string().trim().min(1).max(80)).max(60).optional(),
  overwriteContainers: z.boolean().optional(),
  createExpenses: z.boolean().optional(),
})

export const extractionActionSchema = z.object({ id: z.string().uuid() })

export type CreateExtractionInput = z.infer<typeof createExtractionSchema>
export type ExtractDocumentInput = z.infer<typeof extractDocumentSchema>
export type ApplyExtractionInput = z.infer<typeof applyExtractionSchema>

export const freightSettingsStoredSchema = z.object({
  defaultRequiresCustomerApproval: z.boolean().optional(),
  defaultPaymentTermsDays: z.coerce.number().int().min(0).max(365).optional(),
  defaultBillingCycle: z.enum(BILLING_CYCLES).optional(),
  // Fraction, not percent (0.15 = 15%) — the same shape saudi_localization uses
  // for its VAT rate setting.
  defaultVatRate: z.coerce.number().min(0).max(1).optional(),
  salesChannelId: z.string().uuid().nullable().optional(),
  requirePodForBilling: z.boolean().optional(),
  autoCreateTripOnConfirm: z.boolean().optional(),
  orderNumberPrefix: z.string().trim().min(1).max(8).optional(),
  portOrderNumberPrefix: z.string().trim().min(1).max(8).optional(),
  movementNumberPrefix: z.string().trim().min(1).max(8).optional(),
  contractNumberPrefix: z.string().trim().min(1).max(8).optional(),
  tripNumberPrefix: z.string().trim().min(1).max(8).optional(),
  abstractNumberPrefix: z.string().trim().min(1).max(8).optional(),
  deliveryNoteNumberPrefix: z.string().trim().min(1).max(8).optional(),
  adjustmentNoteNumberPrefix: z.string().trim().min(1).max(8).optional(),
  receiptNumberPrefix: z.string().trim().min(1).max(8).optional(),
  autoIncludeContainerTare: z.boolean().optional(),
  requirePodForClose: z.boolean().optional(),
  closeAutoPostGl: z.boolean().optional(),
  commissionHrSyncEnabled: z.boolean().optional(),
  expenseAccountCodes: z.record(z.string(), z.string()).optional(),
})

export const freightSettingsInputSchema = freightSettingsStoredSchema

export type FreightSettingsInput = z.infer<typeof freightSettingsInputSchema>
export type FreightSettingsStored = z.infer<typeof freightSettingsStoredSchema>
