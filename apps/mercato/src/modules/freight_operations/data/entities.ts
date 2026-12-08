import { OptionalProps } from '@mikro-orm/core'
import { Entity, Enum, Index, ManyToOne, PrimaryKey, Property } from '@mikro-orm/decorators/legacy'

export const ORDER_STATUSES = ['draft', 'confirmed', 'assigned', 'in_transit', 'delivered', 'completed', 'invoiced', 'cancelled'] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

export const ORDER_SOURCES = ['staff', 'customer_portal'] as const
export type OrderSource = (typeof ORDER_SOURCES)[number]

export const TRUCK_TYPES = ['flatbed', 'curtain_side', 'refrigerated', 'tanker', 'tipper', 'lowbed', 'other'] as const
export type TruckType = (typeof TRUCK_TYPES)[number]

export const CARGO_UNITS = ['trip', 'ton', 'kg', 'm3', 'pallet', 'container', 'other'] as const
export type CargoUnit = (typeof CARGO_UNITS)[number]

export const ORDER_TYPES = ['land', 'port_import'] as const
export type OrderType = (typeof ORDER_TYPES)[number]

export const PORT_TYPES = ['sea', 'land', 'air', 'dry_port'] as const
export type PortType = (typeof PORT_TYPES)[number]

export const CONTAINER_SOURCES = ['manual', 'extracted'] as const
export type ContainerSource = (typeof CONTAINER_SOURCES)[number]

export const CLOSE_STATUSES = ['open', 'in_progress', 'closed', 'failed'] as const
export type CloseStatus = (typeof CLOSE_STATUSES)[number]

export const ORDER_LEG_TYPES = ['port_to_yard', 'yard_to_warehouse', 'warehouse_to_destination', 'port_to_destination', 'other'] as const
export type OrderLegType = (typeof ORDER_LEG_TYPES)[number]

export const MOVEMENT_STATUSES = ['planned', 'assigned', 'in_transit', 'delivered', 'completed', 'cancelled'] as const
export type MovementStatus = (typeof MOVEMENT_STATUSES)[number]

export const ASSIGNMENT_MODES = ['own_fleet', 'subcontracted'] as const
export type AssignmentMode = (typeof ASSIGNMENT_MODES)[number]

export const EXPENSE_KINDS = ['carrier_freight', 'appointment_slot', 'parking', 'waiting_area', 'yard_storage', 'handling', 'toll', 'other'] as const
export type ExpenseKind = (typeof EXPENSE_KINDS)[number]

export const EXPENSE_STATUSES = ['planned', 'received', 'billed', 'void'] as const
export type ExpenseStatus = (typeof EXPENSE_STATUSES)[number]

export const SERVICE_PROVIDER_TYPES = ['carrier', 'yard', 'parking', 'port', 'other'] as const
export type ServiceProviderType = (typeof SERVICE_PROVIDER_TYPES)[number]

export const COMMISSION_BASES = ['per_movement', 'per_km', 'per_ton', 'percentage_of_revenue', 'fixed_per_order'] as const
export type CommissionBasis = (typeof COMMISSION_BASES)[number]

export const COMMISSION_STATUSES = ['accrued', 'included', 'paid', 'voided', 'skipped'] as const
export type CommissionStatus = (typeof COMMISSION_STATUSES)[number]

export const DOCUMENT_KINDS = [
  'bill_of_lading',
  'shipping_invoice',
  'carrier_invoice',
  'yard_invoice',
  'appointment_invoice',
  'other',
] as const
export type DocumentKind = (typeof DOCUMENT_KINDS)[number]

export const EXTRACTION_STATUSES = ['pending', 'processing', 'completed', 'failed', 'applied', 'discarded'] as const
export type ExtractionStatus = (typeof EXTRACTION_STATUSES)[number]

export const EXTRACTION_SOURCES = ['ai', 'manual'] as const
export type ExtractionSource = (typeof EXTRACTION_SOURCES)[number]

export const HR_SYNC_STATUSES = ['pending', 'created', 'failed', 'skipped'] as const
export type HrSyncStatus = (typeof HR_SYNC_STATUSES)[number]

export const CONTRACT_STATUSES = ['draft', 'active', 'suspended', 'terminated'] as const
export type ContractStatus = (typeof CONTRACT_STATUSES)[number]

export const BILLING_CYCLES = ['monthly', 'biweekly', 'weekly', 'per_abstract', 'on_demand'] as const
export type BillingCycle = (typeof BILLING_CYCLES)[number]

export const RATE_BASES = ['per_trip', 'per_ton', 'per_km', 'per_hour', 'per_day', 'round_trip', 'flat_monthly'] as const
export type RateBasis = (typeof RATE_BASES)[number]

// How a rate line pays the driver: a flat figure per unit of work, a share of
// the line's net, or nothing (the driver is on a salary the payroll module
// owns). The value's meaning follows the type — an amount, or a percentage.
export const DRIVER_INCENTIVE_TYPES = ['none', 'per_trip', 'per_km', 'per_hour', 'percentage_of_rate', 'fixed_monthly'] as const
export type DriverIncentiveType = (typeof DRIVER_INCENTIVE_TYPES)[number]

export const TRIP_SOURCES = ['contract', 'spot'] as const
export type TripSource = (typeof TRIP_SOURCES)[number]

export const TRIP_EXECUTION_STATUSES = ['planned', 'dispatched', 'in_transit', 'delivered', 'cancelled'] as const
export type TripExecutionStatus = (typeof TRIP_EXECUTION_STATUSES)[number]

export const TRIP_BILLING_STATUSES = ['unbilled', 'in_abstract', 'billed', 'excluded'] as const
export type TripBillingStatus = (typeof TRIP_BILLING_STATUSES)[number]

export const CHARGE_KINDS = ['waiting', 'toll', 'border', 'loading', 'unloading', 'other'] as const
export type ChargeKind = (typeof CHARGE_KINDS)[number]

export const ABSTRACT_STATUSES = ['draft', 'submitted', 'disputed', 'approved', 'invoiced', 'cancelled'] as const
export type AbstractStatus = (typeof ABSTRACT_STATUSES)[number]

export const ABSTRACT_APPROVAL_MODES = ['customer_portal', 'customer_offline', 'staff_internal'] as const
export type AbstractApprovalMode = (typeof ABSTRACT_APPROVAL_MODES)[number]

export const ABSTRACT_LINE_DISPUTE_STATUSES = ['none', 'disputed', 'resolved'] as const
export type AbstractLineDisputeStatus = (typeof ABSTRACT_LINE_DISPUTE_STATUSES)[number]

export const ABSTRACT_LINE_RESOLUTIONS = ['accepted_as_disputed', 'rejected_dispute', 'adjusted', 'removed'] as const
export type AbstractLineResolution = (typeof ABSTRACT_LINE_RESOLUTIONS)[number]

export const PAYMENT_METHODS = ['bank_transfer', 'cheque', 'cash', 'adjustment'] as const
export type FreightPaymentMethod = (typeof PAYMENT_METHODS)[number]

export const PAYMENT_STATUSES = ['recorded', 'voided'] as const
export type FreightPaymentStatus = (typeof PAYMENT_STATUSES)[number]

export const DELIVERY_NOTE_STATUSES = ['draft', 'issued', 'delivered', 'cancelled'] as const
export type DeliveryNoteStatus = (typeof DELIVERY_NOTE_STATUSES)[number]

export const EXTERNAL_WAYBILL_STATUSES = ['not_recorded', 'recorded', 'cancelled'] as const
export type ExternalWaybillStatus = (typeof EXTERNAL_WAYBILL_STATUSES)[number]

export const CHECKLIST_RUN_STATUSES = ['pending', 'completed'] as const
export type ChecklistRunStatus = (typeof CHECKLIST_RUN_STATUSES)[number]

export type ChecklistTemplateItem = {
  key: string
  label: string
  description?: string | null
  required: boolean
  requiresAttachment: boolean
}

export type ChecklistRunItem = ChecklistTemplateItem & {
  checked: boolean
  attachmentId?: string | null
  notes?: string | null
}

export const DOCUMENT_SEQUENCE_KINDS = ['order', 'port_order', 'movement', 'contract', 'trip', 'abstract', 'delivery_note', 'adjustment_note', 'receipt_voucher'] as const
export type DocumentSequenceKind = (typeof DOCUMENT_SEQUENCE_KINDS)[number]

@Entity({ tableName: 'freight_orders' })
@Index({ name: 'freight_orders_tenant_org_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_orders_status_idx', properties: ['organizationId', 'status'] })
@Index({ name: 'freight_orders_customer_idx', properties: ['organizationId', 'customerId'] })
@Index({ name: 'freight_orders_requested_pickup_idx', properties: ['organizationId', 'requestedPickupAt'] })
@Index({ name: 'freight_orders_product_idx', properties: ['organizationId', 'catalogProductId'] })
@Index({ name: 'freight_orders_type_status_idx', properties: ['organizationId', 'orderType', 'status'] })
@Index({ name: 'freight_orders_bl_idx', properties: ['organizationId', 'blNumber'] })
@Index({ name: 'freight_orders_close_status_idx', properties: ['organizationId', 'closeStatus'] })
@Index({
  name: 'freight_orders_number_unique_idx',
  expression:
    'create unique index "freight_orders_number_unique_idx" on "freight_orders" ("organization_id", "tenant_id", "order_number") where deleted_at is null',
})
@Index({
  name: 'freight_orders_tracking_token_unique_idx',
  expression:
    'create unique index "freight_orders_tracking_token_unique_idx" on "freight_orders" ("tracking_token") where tracking_token is not null and deleted_at is null',
})
export class FreightOrder {
  [OptionalProps]?: 'status' | 'source' | 'orderType' | 'submittedAt' | 'trackingToken' | 'currencyCode' | 'vatRate' | 'cargoHazardous' | 'cargoRefrigerated' | 'includeContainerTare' | 'containerTareTotalKg' | 'closeStatus' | 'closeAttempt' | 'closeWarnings' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'order_number', type: 'text' })
  orderNumber!: string

  @Enum({ items: [...ORDER_STATUSES], type: 'text', name: 'status', default: 'draft' })
  status: OrderStatus = 'draft'

  @Enum({ items: [...ORDER_TYPES], type: 'text', name: 'order_type', default: 'land' })
  orderType: OrderType = 'land'

  @Enum({ items: [...ORDER_SOURCES], type: 'text', name: 'source', default: 'staff' })
  source: OrderSource = 'staff'

  @Property({ name: 'submitted_at', type: Date, nullable: true })
  submittedAt?: Date | null

  @Property({ name: 'tracking_token', type: 'text', nullable: true })
  trackingToken?: string | null

  @Property({ name: 'customer_id', type: 'uuid' })
  customerId!: string

  @Property({ name: 'customer_snapshot', type: 'jsonb' })
  customerSnapshot: Record<string, unknown> = {}

  @Property({ name: 'bl_number', type: 'text', nullable: true })
  blNumber?: string | null

  @Property({ name: 'bl_issue_date', type: 'date', nullable: true })
  blIssueDate?: Date | null

  @Property({ name: 'importer_name', type: 'text', nullable: true })
  importerName?: string | null

  @Property({ name: 'shipping_line', type: 'text', nullable: true })
  shippingLine?: string | null

  @Property({ name: 'vessel_name', type: 'text', nullable: true })
  vesselName?: string | null

  @Property({ name: 'voyage_number', type: 'text', nullable: true })
  voyageNumber?: string | null

  @Property({ name: 'country_of_origin', type: 'text', nullable: true })
  countryOfOrigin?: string | null

  @Property({ name: 'port_of_loading_id', type: 'uuid', nullable: true })
  portOfLoadingId?: string | null

  @Property({ name: 'port_of_loading_snapshot', type: 'jsonb', nullable: true })
  portOfLoadingSnapshot?: Record<string, unknown> | null

  @Property({ name: 'port_of_discharge_id', type: 'uuid', nullable: true })
  portOfDischargeId?: string | null

  @Property({ name: 'port_of_discharge_snapshot', type: 'jsonb', nullable: true })
  portOfDischargeSnapshot?: Record<string, unknown> | null

  @Property({ name: 'shipment_weight_kg', type: 'numeric', precision: 18, scale: 3, nullable: true })
  shipmentWeightKg?: string | null

  @Property({ name: 'include_container_tare', type: 'boolean', default: true })
  includeContainerTare: boolean = true

  @Property({ name: 'container_tare_total_kg', type: 'numeric', precision: 18, scale: 3, default: '0' })
  containerTareTotalKg: string = '0'

  @Property({ name: 'billable_weight_kg', type: 'numeric', precision: 18, scale: 3, nullable: true })
  billableWeightKg?: string | null

  @Property({ name: 'billable_weight_override_kg', type: 'numeric', precision: 18, scale: 3, nullable: true })
  billableWeightOverrideKg?: string | null

  @Property({ name: 'cargo_description', type: 'text' })
  cargoDescription!: string

  @Property({ name: 'cargo_weight_kg', type: 'numeric', precision: 18, scale: 3, nullable: true })
  cargoWeightKg?: string | null

  @Property({ name: 'cargo_volume_m3', type: 'numeric', precision: 18, scale: 3, nullable: true })
  cargoVolumeM3?: string | null

  @Property({ name: 'cargo_quantity', type: 'numeric', precision: 18, scale: 3, nullable: true })
  cargoQuantity?: string | null

  @Enum({ items: [...CARGO_UNITS], type: 'text', name: 'cargo_unit', nullable: true })
  cargoUnit?: CargoUnit | null

  // Catalog product and package count link the free-text cargo to the product
  // master. The product is copied onto the sales invoice line when the order is
  // billed; the id is a reference only (no cross-module ORM relation).
  @Property({ name: 'catalog_product_id', type: 'uuid', nullable: true })
  catalogProductId?: string | null

  @Property({ name: 'package_count', type: 'integer', nullable: true })
  packageCount?: number | null

  @Property({ name: 'cargo_hazardous', type: 'boolean', default: false })
  cargoHazardous: boolean = false

  @Property({ name: 'cargo_refrigerated', type: 'boolean', default: false })
  cargoRefrigerated: boolean = false

  @Property({ name: 'temperature_min_c', type: 'numeric', precision: 5, scale: 1, nullable: true })
  temperatureMinC?: string | null

  @Property({ name: 'temperature_max_c', type: 'numeric', precision: 5, scale: 1, nullable: true })
  temperatureMaxC?: string | null

  @Property({ name: 'pickup_location', type: 'text' })
  pickupLocation!: string

  @Property({ name: 'dropoff_location', type: 'text' })
  dropoffLocation!: string

  @Property({ name: 'pickup_address_snapshot', type: 'jsonb', nullable: true })
  pickupAddressSnapshot?: Record<string, unknown> | null

  @Property({ name: 'dropoff_address_snapshot', type: 'jsonb', nullable: true })
  dropoffAddressSnapshot?: Record<string, unknown> | null

  @Property({ name: 'requested_pickup_at', type: Date, nullable: true })
  requestedPickupAt?: Date | null

  @Property({ name: 'requested_delivery_at', type: Date, nullable: true })
  requestedDeliveryAt?: Date | null

  @Enum({ items: [...TRUCK_TYPES], type: 'text', name: 'truck_type_required', default: 'other' })
  truckTypeRequired: TruckType = 'other'

  @Property({ name: 'vehicle_id', type: 'uuid', nullable: true })
  vehicleId?: string | null

  @Property({ name: 'driver_id', type: 'uuid', nullable: true })
  driverId?: string | null

  @Property({ name: 'vehicle_snapshot', type: 'jsonb', nullable: true })
  vehicleSnapshot?: Record<string, unknown> | null

  @Property({ name: 'driver_snapshot', type: 'jsonb', nullable: true })
  driverSnapshot?: Record<string, unknown> | null

  @Property({ name: 'transport_trip_id', type: 'uuid', nullable: true })
  transportTripId?: string | null

  @Property({ name: 'assigned_at', type: Date, nullable: true })
  assignedAt?: Date | null

  @Property({ name: 'dispatched_at', type: Date, nullable: true })
  dispatchedAt?: Date | null

  @Property({ name: 'delivered_at', type: Date, nullable: true })
  deliveredAt?: Date | null

  @Property({ name: 'completed_at', type: Date, nullable: true })
  completedAt?: Date | null

  @Property({ name: 'pod_document_id', type: 'uuid', nullable: true })
  podDocumentId?: string | null

  @Property({ name: 'pod_signature_document_id', type: 'uuid', nullable: true })
  podSignatureDocumentId?: string | null

  @Property({ name: 'pod_reference', type: 'text', nullable: true })
  podReference?: string | null

  @Property({ name: 'pod_received_by_name', type: 'text', nullable: true })
  podReceivedByName?: string | null

  @Property({ name: 'pod_received_at', type: Date, nullable: true })
  podReceivedAt?: Date | null

  @Property({ name: 'agreed_amount_net', type: 'numeric', precision: 18, scale: 4, default: '0' })
  agreedAmountNet: string = '0'

  @Property({ name: 'adjustment_amount_net', type: 'numeric', precision: 18, scale: 4, nullable: true })
  adjustmentAmountNet?: string | null

  @Property({ name: 'adjustment_note', type: 'text', nullable: true })
  adjustmentNote?: string | null

  @Property({ name: 'currency_code', type: 'text', default: 'SAR' })
  currencyCode: string = 'SAR'

  @Property({ name: 'vat_rate', type: 'numeric', precision: 5, scale: 2, default: '15' })
  vatRate: string = '15'

  @Property({ name: 'sales_order_id', type: 'uuid', nullable: true })
  salesOrderId?: string | null

  @Property({ name: 'sales_invoice_id', type: 'uuid', nullable: true })
  salesInvoiceId?: string | null

  @Property({ name: 'invoiced_at', type: Date, nullable: true })
  invoicedAt?: Date | null

  @Property({ name: 'cancellation_reason', type: 'text', nullable: true })
  cancellationReason?: string | null

  @Property({ name: 'notes', type: 'text', nullable: true })
  notes?: string | null

  @Enum({ items: [...CLOSE_STATUSES], type: 'text', name: 'close_status', default: 'open' })
  closeStatus: CloseStatus = 'open'

  @Property({ name: 'close_attempt', type: 'integer', default: 0 })
  closeAttempt: number = 0

  @Property({ name: 'close_attempted_at', type: Date, nullable: true })
  closeAttemptedAt?: Date | null

  @Property({ name: 'close_key', type: 'uuid', nullable: true })
  closeKey?: string | null

  @Property({ name: 'close_error', type: 'text', nullable: true })
  closeError?: string | null

  @Property({ name: 'close_warnings', type: 'jsonb', default: [], nullable: false })
  closeWarnings: string[] = []

  @Property({ name: 'closed_at', type: Date, nullable: true })
  closedAt?: Date | null

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_contracts' })
@Index({ name: 'freight_contracts_tenant_org_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_contracts_status_idx', properties: ['organizationId', 'status'] })
@Index({ name: 'freight_contracts_customer_idx', properties: ['organizationId', 'customerId'] })
@Index({
  name: 'freight_contracts_number_unique_idx',
  expression:
    'create unique index "freight_contracts_number_unique_idx" on "freight_contracts" ("organization_id", "tenant_id", "contract_number") where deleted_at is null',
})
export class FreightContract {
  [OptionalProps]?: 'status' | 'billingCycle' | 'paymentTermsDays' | 'currencyCode' | 'vatRate' | 'requiresCustomerApproval' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'contract_number', type: 'text' })
  contractNumber!: string

  @Enum({ items: [...CONTRACT_STATUSES], type: 'text', name: 'status', default: 'draft' })
  status: ContractStatus = 'draft'

  @Property({ name: 'customer_id', type: 'uuid' })
  customerId!: string

  @Property({ name: 'customer_snapshot', type: 'jsonb' })
  customerSnapshot: Record<string, unknown> = {}

  @Property({ type: 'text' })
  title!: string

  @Property({ name: 'valid_from', type: 'date' })
  validFrom!: Date

  @Property({ name: 'valid_to', type: 'date' })
  validTo!: Date

  @Enum({ items: [...BILLING_CYCLES], type: 'text', name: 'billing_cycle', default: 'monthly' })
  billingCycle: BillingCycle = 'monthly'

  @Property({ name: 'payment_terms_days', type: 'integer', default: 30 })
  paymentTermsDays: number = 30

  @Property({ name: 'currency_code', type: 'text', default: 'SAR' })
  currencyCode: string = 'SAR'

  @Property({ name: 'vat_rate', type: 'numeric', precision: 5, scale: 2, default: '15' })
  vatRate: string = '15'

  @Property({ name: 'requires_customer_approval', type: 'boolean', default: true })
  requiresCustomerApproval: boolean = true

  @Property({ name: 'sales_channel_id', type: 'uuid', nullable: true })
  salesChannelId?: string | null

  @Property({ name: 'signed_at', type: Date, nullable: true })
  signedAt?: Date | null

  @Property({ name: 'notes', type: 'text', nullable: true })
  notes?: string | null

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_contract_routes' })
@Index({ name: 'freight_contract_routes_tenant_org_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_contract_routes_contract_idx', properties: ['organizationId', 'contract'] })
@Index({
  name: 'freight_contract_routes_line_unique_idx',
  expression:
    'create unique index "freight_contract_routes_line_unique_idx" on "freight_contract_routes" ("contract_id", "line_number") where deleted_at is null',
})
export class FreightContractRoute {
  [OptionalProps]?: 'rateBasis' | 'isActive' | 'position' | 'includesTolls' | 'includesWaiting' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @ManyToOne(() => FreightContract, { fieldName: 'contract_id' })
  contract!: FreightContract

  @Property({ name: 'line_number', type: 'integer' })
  lineNumber!: number

  @Property({ name: 'transport_route_id', type: 'uuid', nullable: true })
  transportRouteId?: string | null

  @Property({ name: 'route_code_snapshot', type: 'text', nullable: true })
  routeCodeSnapshot?: string | null

  @Property({ type: 'text' })
  origin!: string

  @Property({ type: 'text' })
  destination!: string

  @Enum({ items: [...RATE_BASES], type: 'text', name: 'rate_basis', default: 'per_trip' })
  rateBasis: RateBasis = 'per_trip'

  @Property({ name: 'rate_amount', type: 'numeric', precision: 18, scale: 4, default: '0' })
  rateAmount: string = '0'

  @Property({ name: 'minimum_charge', type: 'numeric', precision: 18, scale: 4, nullable: true })
  minimumCharge?: string | null

  @Property({ name: 'currency_code', type: 'text' })
  currencyCode!: string

  @Property({ name: 'includes_tolls', type: 'boolean', default: false })
  includesTolls: boolean = false

  @Property({ name: 'includes_waiting', type: 'boolean', default: false })
  includesWaiting: boolean = false

  @Property({ name: 'free_waiting_minutes', type: 'integer', nullable: true })
  freeWaitingMinutes?: number | null

  @Property({ name: 'waiting_rate_per_hour', type: 'numeric', precision: 18, scale: 4, nullable: true })
  waitingRatePerHour?: string | null

  // The equipment the rate is quoted for. `vehicleTypeId` points at the fleet
  // module's vehicle type when it ships one; `equipmentType` is the free-text
  // fallback so a rate survives that module being absent.
  @Property({ name: 'vehicle_type_id', type: 'uuid', nullable: true })
  vehicleTypeId?: string | null

  @Property({ name: 'equipment_type', type: 'text', nullable: true })
  equipmentType?: string | null

  @Enum({ items: [...DRIVER_INCENTIVE_TYPES], type: 'text', name: 'driver_incentive_type', default: 'none' })
  driverIncentiveType: DriverIncentiveType = 'none'

  @Property({ name: 'driver_incentive_value', type: 'numeric', precision: 18, scale: 4, nullable: true })
  driverIncentiveValue?: string | null

  @Property({ name: 'vat_rate_override', type: 'numeric', precision: 5, scale: 2, nullable: true })
  vatRateOverride?: string | null

  @Property({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean = true

  @Property({ name: 'effective_from', type: 'date', nullable: true })
  effectiveFrom?: Date | null

  @Property({ name: 'effective_to', type: 'date', nullable: true })
  effectiveTo?: Date | null

  @Property({ type: 'integer', default: 0 })
  position: number = 0

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_trips' })
@Index({ name: 'freight_trips_tenant_org_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_trips_customer_billing_idx', properties: ['organizationId', 'customerId', 'billingStatus'] })
@Index({ name: 'freight_trips_contract_date_idx', properties: ['organizationId', 'contractId', 'executionDate'] })
@Index({ name: 'freight_trips_execution_status_idx', properties: ['organizationId', 'executionStatus'] })
@Index({ name: 'freight_trips_active_abstract_idx', properties: ['organizationId', 'activeAbstractId'] })
@Index({
  name: 'freight_trips_number_unique_idx',
  expression:
    'create unique index "freight_trips_number_unique_idx" on "freight_trips" ("organization_id", "tenant_id", "trip_number") where deleted_at is null',
})
@Index({
  name: 'freight_trips_transport_trip_unique_idx',
  expression:
    'create unique index "freight_trips_transport_trip_unique_idx" on "freight_trips" ("organization_id", "tenant_id", "transport_trip_id") where transport_trip_id is not null and deleted_at is null',
})
export class FreightTrip {
  [OptionalProps]?: 'source' | 'quantity' | 'chargesTotalNet' | 'totalNetAmount' | 'taxAmount' | 'totalGrossAmount' | 'currencyCode' | 'executionStatus' | 'billingStatus' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'trip_number', type: 'text' })
  tripNumber!: string

  @Enum({ items: [...TRIP_SOURCES], type: 'text', name: 'source', default: 'contract' })
  source: TripSource = 'contract'

  @Property({ name: 'contract_id', type: 'uuid', nullable: true })
  contractId?: string | null

  @Property({ name: 'contract_route_id', type: 'uuid', nullable: true })
  contractRouteId?: string | null

  @Property({ name: 'freight_order_id', type: 'uuid', nullable: true })
  freightOrderId?: string | null

  @Property({ name: 'customer_id', type: 'uuid' })
  customerId!: string

  @Property({ name: 'customer_snapshot', type: 'jsonb' })
  customerSnapshot: Record<string, unknown> = {}

  @Property({ name: 'execution_date', type: 'date' })
  executionDate!: Date

  @Property({ name: 'transport_route_id', type: 'uuid', nullable: true })
  transportRouteId?: string | null

  @Property({ name: 'route_code_snapshot', type: 'text', nullable: true })
  routeCodeSnapshot?: string | null

  @Property({ type: 'text' })
  origin!: string

  @Property({ type: 'text' })
  destination!: string

  @Enum({ items: [...RATE_BASES], type: 'text', name: 'rate_basis', default: 'per_trip' })
  rateBasis: RateBasis = 'per_trip'

  @Property({ type: 'numeric', precision: 18, scale: 4, default: '1' })
  quantity: string = '1'

  @Property({ name: 'unit_price_net', type: 'numeric', precision: 18, scale: 4, default: '0' })
  unitPriceNet: string = '0'

  @Property({ name: 'minimum_charge_applied', type: 'numeric', precision: 18, scale: 4, nullable: true })
  minimumChargeApplied?: string | null

  @Property({ name: 'base_amount_net', type: 'numeric', precision: 18, scale: 4, default: '0' })
  baseAmountNet: string = '0'

  @Property({ name: 'charges_total_net', type: 'numeric', precision: 18, scale: 4, default: '0' })
  chargesTotalNet: string = '0'

  @Property({ name: 'total_net_amount', type: 'numeric', precision: 18, scale: 4, default: '0' })
  totalNetAmount: string = '0'

  @Property({ name: 'tax_rate', type: 'numeric', precision: 5, scale: 2, default: '15' })
  taxRate: string = '15'

  @Property({ name: 'tax_amount', type: 'numeric', precision: 18, scale: 4, default: '0' })
  taxAmount: string = '0'

  @Property({ name: 'total_gross_amount', type: 'numeric', precision: 18, scale: 4, default: '0' })
  totalGrossAmount: string = '0'

  @Property({ name: 'currency_code', type: 'text', default: 'SAR' })
  currencyCode: string = 'SAR'

  @Property({ name: 'vehicle_id', type: 'uuid', nullable: true })
  vehicleId?: string | null

  @Property({ name: 'driver_id', type: 'uuid', nullable: true })
  driverId?: string | null

  @Property({ name: 'vehicle_snapshot', type: 'jsonb', nullable: true })
  vehicleSnapshot?: Record<string, unknown> | null

  @Property({ name: 'driver_snapshot', type: 'jsonb', nullable: true })
  driverSnapshot?: Record<string, unknown> | null

  @Property({ name: 'transport_trip_id', type: 'uuid', nullable: true })
  transportTripId?: string | null

  @Enum({ items: [...TRIP_EXECUTION_STATUSES], type: 'text', name: 'execution_status', default: 'planned' })
  executionStatus: TripExecutionStatus = 'planned'

  @Enum({ items: [...TRIP_BILLING_STATUSES], type: 'text', name: 'billing_status', default: 'unbilled' })
  billingStatus: TripBillingStatus = 'unbilled'

  @Property({ name: 'active_abstract_id', type: 'uuid', nullable: true })
  activeAbstractId?: string | null

  @Property({ name: 'actual_start_at', type: Date, nullable: true })
  actualStartAt?: Date | null

  @Property({ name: 'actual_end_at', type: Date, nullable: true })
  actualEndAt?: Date | null

  @Property({ name: 'waiting_minutes', type: 'integer', nullable: true })
  waitingMinutes?: number | null

  @Property({ name: 'distance_km', type: 'numeric', precision: 18, scale: 2, nullable: true })
  distanceKm?: string | null

  @Property({ name: 'pod_document_id', type: 'uuid', nullable: true })
  podDocumentId?: string | null

  @Property({ name: 'pod_signature_document_id', type: 'uuid', nullable: true })
  podSignatureDocumentId?: string | null

  @Property({ name: 'pod_reference', type: 'text', nullable: true })
  podReference?: string | null

  @Property({ name: 'pod_received_at', type: Date, nullable: true })
  podReceivedAt?: Date | null

  @Property({ name: 'pod_received_by_name', type: 'text', nullable: true })
  podReceivedByName?: string | null

  @Property({ name: 'notes', type: 'text', nullable: true })
  notes?: string | null

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_trip_charges' })
@Index({ name: 'freight_trip_charges_tenant_org_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_trip_charges_trip_idx', properties: ['organizationId', 'trip'] })
export class FreightTripCharge {
  [OptionalProps]?: 'kind' | 'quantity' | 'isTaxable' | 'billable' | 'position' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @ManyToOne(() => FreightTrip, { fieldName: 'trip_id' })
  trip!: FreightTrip

  @Enum({ items: [...CHARGE_KINDS], type: 'text', name: 'kind', default: 'other' })
  kind: ChargeKind = 'other'

  @Property({ type: 'text', nullable: true })
  description?: string | null

  @Property({ type: 'numeric', precision: 18, scale: 3, default: '1' })
  quantity: string = '1'

  @Property({ name: 'unit_amount_net', type: 'numeric', precision: 18, scale: 4, default: '0' })
  unitAmountNet: string = '0'

  @Property({ name: 'amount_net', type: 'numeric', precision: 18, scale: 4, default: '0' })
  amountNet: string = '0'

  @Property({ name: 'is_taxable', type: 'boolean', default: true })
  isTaxable: boolean = true

  @Property({ type: 'boolean', default: true })
  billable: boolean = true

  @Property({ type: 'integer', default: 0 })
  position: number = 0

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_trip_abstracts' })
@Index({ name: 'freight_trip_abstracts_tenant_org_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_trip_abstracts_status_idx', properties: ['organizationId', 'status'] })
@Index({ name: 'freight_trip_abstracts_contract_idx', properties: ['organizationId', 'contractId', 'periodFrom'] })
@Index({ name: 'freight_trip_abstracts_customer_idx', properties: ['organizationId', 'customerId'] })
@Index({
  name: 'freight_trip_abstracts_number_unique_idx',
  expression:
    'create unique index "freight_trip_abstracts_number_unique_idx" on "freight_trip_abstracts" ("organization_id", "tenant_id", "abstract_number") where deleted_at is null',
})
export class FreightTripAbstract {
  [OptionalProps]?: 'status' | 'requiresCustomerApproval' | 'tripCount' | 'subtotalNetAmount' | 'taxTotalAmount' | 'grandTotalGrossAmount' | 'paidTotalAmount' | 'outstandingAmount' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'abstract_number', type: 'text' })
  abstractNumber!: string

  @Property({ name: 'contract_id', type: 'uuid' })
  contractId!: string

  @Property({ name: 'customer_id', type: 'uuid' })
  customerId!: string

  @Property({ name: 'customer_snapshot', type: 'jsonb' })
  customerSnapshot: Record<string, unknown> = {}

  @Property({ name: 'period_from', type: 'date' })
  periodFrom!: Date

  @Property({ name: 'period_to', type: 'date' })
  periodTo!: Date

  @Property({ name: 'billing_cycle_snapshot', type: 'text', nullable: true })
  billingCycleSnapshot?: string | null

  @Property({ name: 'currency_code', type: 'text', default: 'SAR' })
  currencyCode: string = 'SAR'

  @Property({ name: 'vat_rate', type: 'numeric', precision: 5, scale: 2, default: '15' })
  vatRate: string = '15'

  @Enum({ items: [...ABSTRACT_STATUSES], type: 'text', name: 'status', default: 'draft' })
  status: AbstractStatus = 'draft'

  @Property({ name: 'requires_customer_approval', type: 'boolean', default: true })
  requiresCustomerApproval: boolean = true

  @Enum({ items: [...ABSTRACT_APPROVAL_MODES], type: 'text', name: 'approval_mode', nullable: true })
  approvalMode?: AbstractApprovalMode | null

  @Property({ name: 'trip_count', type: 'integer', default: 0 })
  tripCount: number = 0

  @Property({ name: 'subtotal_net_amount', type: 'numeric', precision: 18, scale: 4, default: '0' })
  subtotalNetAmount: string = '0'

  @Property({ name: 'tax_total_amount', type: 'numeric', precision: 18, scale: 4, default: '0' })
  taxTotalAmount: string = '0'

  @Property({ name: 'grand_total_gross_amount', type: 'numeric', precision: 18, scale: 4, default: '0' })
  grandTotalGrossAmount: string = '0'

  @Property({ name: 'submitted_at', type: Date, nullable: true })
  submittedAt?: Date | null

  @Property({ name: 'submitted_by', type: 'uuid', nullable: true })
  submittedBy?: string | null

  @Property({ name: 'customer_approved_at', type: Date, nullable: true })
  customerApprovedAt?: Date | null

  @Property({ name: 'customer_approved_by_user_id', type: 'uuid', nullable: true })
  customerApprovedByUserId?: string | null

  @Property({ name: 'offline_approved_at', type: Date, nullable: true })
  offlineApprovedAt?: Date | null

  @Property({ name: 'offline_approved_by', type: 'uuid', nullable: true })
  offlineApprovedBy?: string | null

  @Property({ name: 'offline_approval_reference', type: 'text', nullable: true })
  offlineApprovalReference?: string | null

  @Property({ name: 'offline_approval_note', type: 'text', nullable: true })
  offlineApprovalNote?: string | null

  @Property({ name: 'staff_finalized_at', type: Date, nullable: true })
  staffFinalizedAt?: Date | null

  @Property({ name: 'staff_finalized_by', type: 'uuid', nullable: true })
  staffFinalizedBy?: string | null

  @Property({ name: 'staff_finalize_note', type: 'text', nullable: true })
  staffFinalizeNote?: string | null

  @Property({ name: 'disputed_at', type: Date, nullable: true })
  disputedAt?: Date | null

  @Property({ name: 'disputed_by_user_id', type: 'uuid', nullable: true })
  disputedByUserId?: string | null

  @Property({ name: 'resolved_at', type: Date, nullable: true })
  resolvedAt?: Date | null

  @Property({ name: 'resolved_by', type: 'uuid', nullable: true })
  resolvedBy?: string | null

  @Property({ name: 'cancelled_at', type: Date, nullable: true })
  cancelledAt?: Date | null

  @Property({ name: 'cancelled_by', type: 'uuid', nullable: true })
  cancelledBy?: string | null

  @Property({ name: 'cancellation_reason', type: 'text', nullable: true })
  cancellationReason?: string | null

  @Property({ name: 'sales_order_id', type: 'uuid', nullable: true })
  salesOrderId?: string | null

  @Property({ name: 'sales_invoice_id', type: 'uuid', nullable: true })
  salesInvoiceId?: string | null

  @Property({ name: 'sales_invoice_number', type: 'text', nullable: true })
  salesInvoiceNumber?: string | null

  @Property({ name: 'invoice_issued_at', type: Date, nullable: true })
  invoiceIssuedAt?: Date | null

  @Property({ name: 'due_date', type: Date, nullable: true })
  dueDate?: Date | null

  @Property({ name: 'paid_total_amount', type: 'numeric', precision: 18, scale: 4, default: '0' })
  paidTotalAmount: string = '0'

  @Property({ name: 'outstanding_amount', type: 'numeric', precision: 18, scale: 4, default: '0' })
  outstandingAmount: string = '0'

  @Property({ name: 'invoice_lines_map', type: 'jsonb', nullable: true })
  invoiceLinesMap?: Record<string, unknown>[] | null

  @Property({ name: 'notes', type: 'text', nullable: true })
  notes?: string | null

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_trip_abstract_lines' })
@Index({ name: 'freight_trip_abstract_lines_tenant_org_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_trip_abstract_lines_abstract_idx', properties: ['organizationId', 'abstract'] })
@Index({
  name: 'freight_trip_abstract_lines_trip_live_unique_idx',
  expression:
    'create unique index "freight_trip_abstract_lines_trip_live_unique_idx" on "freight_trip_abstract_lines" ("organization_id", "tenant_id", "trip_id") where is_billable = true and deleted_at is null',
})
export class FreightTripAbstractLine {
  [OptionalProps]?: 'isBillable' | 'disputeStatus' | 'rateBasis' | 'quantity' | 'baseAmountNet' | 'chargesTotalNet' | 'totalNetAmount' | 'taxRate' | 'taxAmount' | 'totalGrossAmount' | 'currencyCode' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @ManyToOne(() => FreightTripAbstract, { fieldName: 'abstract_id' })
  abstract!: FreightTripAbstract

  @Property({ name: 'trip_id', type: 'uuid' })
  tripId!: string

  @Property({ name: 'line_number', type: 'integer' })
  lineNumber!: number

  @Property({ name: 'execution_date', type: 'date' })
  executionDate!: Date

  @Property({ name: 'route_code_snapshot', type: 'text', nullable: true })
  routeCodeSnapshot?: string | null

  @Property({ type: 'text' })
  origin!: string

  @Property({ type: 'text' })
  destination!: string

  @Enum({ items: [...RATE_BASES], type: 'text', name: 'rate_basis', default: 'per_trip' })
  rateBasis: RateBasis = 'per_trip'

  @Property({ type: 'numeric', precision: 18, scale: 4, default: '1' })
  quantity: string = '1'

  @Property({ name: 'unit_price_net', type: 'numeric', precision: 18, scale: 4, default: '0' })
  unitPriceNet: string = '0'

  @Property({ name: 'base_amount_net', type: 'numeric', precision: 18, scale: 4, default: '0' })
  baseAmountNet: string = '0'

  @Property({ name: 'charges_total_net', type: 'numeric', precision: 18, scale: 4, default: '0' })
  chargesTotalNet: string = '0'

  @Property({ name: 'charges_summary', type: 'jsonb', nullable: true })
  chargesSummary?: Record<string, unknown>[] | null

  @Property({ name: 'total_net_amount', type: 'numeric', precision: 18, scale: 4, default: '0' })
  totalNetAmount: string = '0'

  @Property({ name: 'tax_rate', type: 'numeric', precision: 5, scale: 2, default: '15' })
  taxRate: string = '15'

  @Property({ name: 'tax_amount', type: 'numeric', precision: 18, scale: 4, default: '0' })
  taxAmount: string = '0'

  @Property({ name: 'total_gross_amount', type: 'numeric', precision: 18, scale: 4, default: '0' })
  totalGrossAmount: string = '0'

  @Property({ name: 'currency_code', type: 'text', default: 'SAR' })
  currencyCode: string = 'SAR'

  @Property({ type: 'text', nullable: true })
  description?: string | null

  @Property({ name: 'is_billable', type: 'boolean', default: true })
  isBillable: boolean = true

  @Enum({ items: [...ABSTRACT_LINE_DISPUTE_STATUSES], type: 'text', name: 'dispute_status', default: 'none' })
  disputeStatus: AbstractLineDisputeStatus = 'none'

  @Property({ name: 'dispute_note', type: 'text', nullable: true })
  disputeNote?: string | null

  @Property({ name: 'disputed_at', type: Date, nullable: true })
  disputedAt?: Date | null

  @Property({ name: 'disputed_by_user_id', type: 'uuid', nullable: true })
  disputedByUserId?: string | null

  @Enum({ items: ['customer_portal', 'staff'], type: 'text', name: 'dispute_origin', nullable: true })
  disputeOrigin?: 'customer_portal' | 'staff' | null

  @Enum({ items: [...ABSTRACT_LINE_RESOLUTIONS], type: 'text', name: 'resolution', nullable: true })
  resolution?: AbstractLineResolution | null

  @Property({ name: 'resolution_note', type: 'text', nullable: true })
  resolutionNote?: string | null

  @Property({ name: 'resolved_at', type: Date, nullable: true })
  resolvedAt?: Date | null

  @Property({ name: 'resolved_by', type: 'uuid', nullable: true })
  resolvedBy?: string | null

  @Property({ name: 'adjusted_amount_net', type: 'numeric', precision: 18, scale: 4, nullable: true })
  adjustedAmountNet?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_payments' })
@Index({ name: 'freight_payments_tenant_org_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_payments_order_idx', properties: ['organizationId', 'orderId'] })
@Index({ name: 'freight_payments_abstract_idx', properties: ['organizationId', 'abstractId'] })
@Index({ name: 'freight_payments_customer_idx', properties: ['organizationId', 'customerId'] })
@Index({
  name: 'freight_payments_receipt_number_unique_idx',
  expression:
    'create unique index "freight_payments_receipt_number_unique_idx" on "freight_payments" ("organization_id", "tenant_id", "receipt_number") where receipt_number is not null and deleted_at is null',
})
export class FreightPayment {
  [OptionalProps]?: 'method' | 'status' | 'currencyCode' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'order_id', type: 'uuid', nullable: true })
  orderId?: string | null

  @Property({ name: 'abstract_id', type: 'uuid', nullable: true })
  abstractId?: string | null

  @Property({ name: 'customer_id', type: 'uuid' })
  customerId!: string

  @Property({ name: 'currency_code', type: 'text', default: 'SAR' })
  currencyCode: string = 'SAR'

  // Sequential receipt voucher number, allocated when the payment is recorded.
  @Property({ name: 'receipt_number', type: 'text', nullable: true })
  receiptNumber?: string | null

  @Property({ type: 'numeric', precision: 18, scale: 4 })
  amount!: string

  @Enum({ items: [...PAYMENT_METHODS], type: 'text', name: 'method', default: 'bank_transfer' })
  method: FreightPaymentMethod = 'bank_transfer'

  @Property({ type: 'text', nullable: true })
  reference?: string | null

  @Property({ name: 'received_at', type: 'date' })
  receivedAt!: Date

  @Enum({ items: [...PAYMENT_STATUSES], type: 'text', name: 'status', default: 'recorded' })
  status: FreightPaymentStatus = 'recorded'

  @Property({ name: 'sales_payment_id', type: 'uuid', nullable: true })
  salesPaymentId?: string | null

  @Property({ name: 'invoice_synced_at', type: Date, nullable: true })
  invoiceSyncedAt?: Date | null

  @Property({ name: 'voided_at', type: Date, nullable: true })
  voidedAt?: Date | null

  @Property({ name: 'voided_by', type: 'uuid', nullable: true })
  voidedBy?: string | null

  @Property({ name: 'void_reason', type: 'text', nullable: true })
  voidReason?: string | null

  @Property({ type: 'text', nullable: true })
  notes?: string | null

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_delivery_notes' })
@Index({ name: 'freight_delivery_notes_tenant_org_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_delivery_notes_status_idx', properties: ['organizationId', 'status'] })
@Index({ name: 'freight_delivery_notes_order_idx', properties: ['organizationId', 'freightOrderId'] })
@Index({ name: 'freight_delivery_notes_trip_idx', properties: ['organizationId', 'freightTripId'] })
@Index({ name: 'freight_delivery_notes_customer_idx', properties: ['organizationId', 'customerId'] })
@Index({
  name: 'freight_delivery_notes_number_unique_idx',
  expression:
    'create unique index "freight_delivery_notes_number_unique_idx" on "freight_delivery_notes" ("organization_id", "tenant_id", "note_number") where deleted_at is null',
})
@Index({
  name: 'freight_delivery_notes_share_token_unique_idx',
  expression:
    'create unique index "freight_delivery_notes_share_token_unique_idx" on "freight_delivery_notes" ("share_token") where share_token is not null and deleted_at is null',
})
export class FreightDeliveryNote {
  [OptionalProps]?: 'status' | 'cargoHazardous' | 'cargoRefrigerated' | 'externalWaybillStatus' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'note_number', type: 'text' })
  noteNumber!: string

  @Enum({ items: [...DELIVERY_NOTE_STATUSES], type: 'text', name: 'status', default: 'draft' })
  status: DeliveryNoteStatus = 'draft'

  @Property({ name: 'freight_order_id', type: 'uuid', nullable: true })
  freightOrderId?: string | null

  @Property({ name: 'freight_trip_id', type: 'uuid', nullable: true })
  freightTripId?: string | null

  @Property({ name: 'order_number_snapshot', type: 'text', nullable: true })
  orderNumberSnapshot?: string | null

  @Property({ name: 'trip_number_snapshot', type: 'text', nullable: true })
  tripNumberSnapshot?: string | null

  @Property({ name: 'customer_id', type: 'uuid' })
  customerId!: string

  @Property({ name: 'customer_snapshot', type: 'jsonb' })
  customerSnapshot: Record<string, unknown> = {}

  @Property({ name: 'seller_snapshot', type: 'jsonb' })
  sellerSnapshot: Record<string, unknown> = {}

  @Property({ name: 'consignee_name', type: 'text', nullable: true })
  consigneeName?: string | null

  @Property({ name: 'consignee_phone', type: 'text', nullable: true })
  consigneePhone?: string | null

  @Property({ name: 'consignee_address', type: 'text', nullable: true })
  consigneeAddress?: string | null

  @Property({ type: 'text' })
  origin!: string

  @Property({ type: 'text' })
  destination!: string

  @Property({ name: 'requested_pickup_at', type: Date, nullable: true })
  requestedPickupAt?: Date | null

  @Property({ name: 'requested_delivery_at', type: Date, nullable: true })
  requestedDeliveryAt?: Date | null

  @Property({ name: 'cargo_description', type: 'text' })
  cargoDescription!: string

  @Property({ name: 'cargo_quantity', type: 'numeric', precision: 18, scale: 3, nullable: true })
  cargoQuantity?: string | null

  @Enum({ items: [...CARGO_UNITS], type: 'text', name: 'cargo_unit', nullable: true })
  cargoUnit?: CargoUnit | null

  @Property({ name: 'cargo_weight_kg', type: 'numeric', precision: 18, scale: 3, nullable: true })
  cargoWeightKg?: string | null

  @Property({ name: 'cargo_volume_m3', type: 'numeric', precision: 18, scale: 3, nullable: true })
  cargoVolumeM3?: string | null

  @Property({ name: 'cargo_hazardous', type: 'boolean', default: false })
  cargoHazardous: boolean = false

  @Property({ name: 'cargo_refrigerated', type: 'boolean', default: false })
  cargoRefrigerated: boolean = false

  @Property({ name: 'seal_number', type: 'text', nullable: true })
  sealNumber?: string | null

  @Property({ name: 'vehicle_id', type: 'uuid', nullable: true })
  vehicleId?: string | null

  @Property({ name: 'driver_id', type: 'uuid', nullable: true })
  driverId?: string | null

  @Property({ name: 'vehicle_snapshot', type: 'jsonb', nullable: true })
  vehicleSnapshot?: Record<string, unknown> | null

  @Property({ name: 'driver_snapshot', type: 'jsonb', nullable: true })
  driverSnapshot?: Record<string, unknown> | null

  @Property({ name: 'issued_at', type: Date, nullable: true })
  issuedAt?: Date | null

  @Property({ name: 'delivered_at', type: Date, nullable: true })
  deliveredAt?: Date | null

  @Property({ name: 'received_by_name', type: 'text', nullable: true })
  receivedByName?: string | null

  @Property({ name: 'received_by_id_number', type: 'text', nullable: true })
  receivedByIdNumber?: string | null

  @Property({ name: 'pod_reference', type: 'text', nullable: true })
  podReference?: string | null

  @Property({ name: 'pod_document_id', type: 'uuid', nullable: true })
  podDocumentId?: string | null

  @Property({ name: 'pop_reference', type: 'text', nullable: true })
  popReference?: string | null

  @Property({ name: 'pop_document_id', type: 'uuid', nullable: true })
  popDocumentId?: string | null

  // Opaque token for the customer-facing read-only document link. Created on
  // demand by the staff "share" action; possession of the token is the only
  // authorization the public endpoint requires.
  @Property({ name: 'share_token', type: 'text', nullable: true })
  shareToken?: string | null

  @Property({ name: 'external_waybill_number', type: 'text', nullable: true })
  externalWaybillNumber?: string | null

  @Enum({ items: [...EXTERNAL_WAYBILL_STATUSES], type: 'text', name: 'external_waybill_status', default: 'not_recorded' })
  externalWaybillStatus: ExternalWaybillStatus = 'not_recorded'

  @Property({ name: 'external_waybill_url', type: 'text', nullable: true })
  externalWaybillUrl?: string | null

  @Property({ name: 'external_waybill_recorded_at', type: Date, nullable: true })
  externalWaybillRecordedAt?: Date | null

  @Property({ name: 'external_waybill_cancelled_at', type: Date, nullable: true })
  externalWaybillCancelledAt?: Date | null

  @Property({ name: 'external_waybill_notes', type: 'text', nullable: true })
  externalWaybillNotes?: string | null

  @Property({ name: 'cancellation_reason', type: 'text', nullable: true })
  cancellationReason?: string | null

  @Property({ name: 'cancelled_at', type: Date, nullable: true })
  cancelledAt?: Date | null

  @Property({ type: 'text', nullable: true })
  notes?: string | null

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_driver_rest_breaks' })
@Index({ name: 'freight_driver_rest_breaks_tenant_org_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_driver_rest_breaks_driver_idx', properties: ['organizationId', 'driverId', 'endedAt'] })
export class FreightDriverRestBreak {
  [OptionalProps]?: 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'driver_id', type: 'uuid' })
  driverId!: string

  @Property({ name: 'trip_id', type: 'uuid', nullable: true })
  tripId?: string | null

  @Property({ name: 'started_at', type: Date })
  startedAt: Date = new Date()

  @Property({ name: 'ended_at', type: Date, nullable: true })
  endedAt?: Date | null

  @Property({ type: 'text', nullable: true })
  notes?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

export const DRIVER_ALERT_KINDS = ['sos'] as const
export type DriverAlertKind = (typeof DRIVER_ALERT_KINDS)[number]

@Entity({ tableName: 'freight_driver_alerts' })
@Index({ name: 'freight_driver_alerts_tenant_org_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_driver_alerts_driver_idx', properties: ['organizationId', 'driverId', 'createdAt'] })
export class FreightDriverAlert {
  [OptionalProps]?: 'kind' | 'createdAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'driver_id', type: 'uuid' })
  driverId!: string

  @Property({ name: 'trip_id', type: 'uuid', nullable: true })
  tripId?: string | null

  @Property({ name: 'order_id', type: 'uuid', nullable: true })
  orderId?: string | null

  @Enum({ items: [...DRIVER_ALERT_KINDS], type: 'text', name: 'kind', default: 'sos' })
  kind: DriverAlertKind = 'sos'

  @Property({ type: 'numeric', precision: 10, scale: 7, nullable: true })
  latitude?: string | null

  @Property({ type: 'numeric', precision: 10, scale: 7, nullable: true })
  longitude?: string | null

  @Property({ type: 'text', nullable: true })
  note?: string | null

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()
}

@Entity({ tableName: 'freight_driver_ratings' })
@Index({ name: 'freight_driver_ratings_tenant_org_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_driver_ratings_driver_idx', properties: ['organizationId', 'driverId'] })
@Index({
  name: 'freight_driver_ratings_order_unique_idx',
  expression:
    'create unique index "freight_driver_ratings_order_unique_idx" on "freight_driver_ratings" ("organization_id", "tenant_id", "order_id") where deleted_at is null',
})
export class FreightDriverRating {
  [OptionalProps]?: 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'order_id', type: 'uuid' })
  orderId!: string

  @Property({ name: 'trip_id', type: 'uuid', nullable: true })
  tripId?: string | null

  @Property({ name: 'driver_id', type: 'uuid' })
  driverId!: string

  @Property({ name: 'customer_id', type: 'uuid' })
  customerId!: string

  @Property({ type: 'integer' })
  rating!: number

  @Property({ type: 'text', nullable: true })
  comment?: string | null

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

export const ADJUSTMENT_NOTE_TYPES = ['credit', 'debit'] as const
export type AdjustmentNoteType = (typeof ADJUSTMENT_NOTE_TYPES)[number]

export const ADJUSTMENT_NOTE_STATUSES = ['draft', 'issued', 'cancelled'] as const
export type AdjustmentNoteStatus = (typeof ADJUSTMENT_NOTE_STATUSES)[number]

@Entity({ tableName: 'freight_adjustment_notes' })
@Index({ name: 'freight_adjustment_notes_scope_idx', properties: ['organizationId', 'tenantId'] })
@Index({ name: 'freight_adjustment_notes_order_idx', properties: ['organizationId', 'orderId'] })
@Index({ name: 'freight_adjustment_notes_status_idx', properties: ['organizationId', 'noteType', 'status'] })
@Index({
  name: 'freight_adjustment_notes_number_unique_idx',
  expression:
    'create unique index "freight_adjustment_notes_number_unique_idx" on "freight_adjustment_notes" ("organization_id", "tenant_id", "note_number") where deleted_at is null',
})
export class FreightAdjustmentNote {
  [OptionalProps]?: 'status' | 'currencyCode' | 'grossAmount' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'note_number', type: 'text' })
  noteNumber!: string

  @Enum({ items: [...ADJUSTMENT_NOTE_TYPES], type: 'text', name: 'note_type' })
  noteType!: AdjustmentNoteType

  @Enum({ items: [...ADJUSTMENT_NOTE_STATUSES], type: 'text', name: 'status', default: 'draft' })
  status: AdjustmentNoteStatus = 'draft'

  @Property({ name: 'order_id', type: 'uuid', nullable: true })
  orderId?: string | null

  @Property({ name: 'trip_id', type: 'uuid', nullable: true })
  tripId?: string | null

  @Property({ name: 'abstract_id', type: 'uuid', nullable: true })
  abstractId?: string | null

  @Property({ name: 'sales_invoice_id', type: 'uuid', nullable: true })
  salesInvoiceId?: string | null

  @Property({ name: 'customer_id', type: 'uuid' })
  customerId!: string

  @Property({ name: 'customer_snapshot', type: 'jsonb', nullable: true })
  customerSnapshot?: Record<string, unknown> | null

  @Property({ name: 'currency_code', type: 'text', default: 'SAR' })
  currencyCode: string = 'SAR'

  @Property({ name: 'net_amount', type: 'numeric', precision: 18, scale: 4 })
  netAmount!: string

  @Property({ name: 'tax_amount', type: 'numeric', precision: 18, scale: 4 })
  taxAmount!: string

  @Property({ name: 'gross_amount', type: 'numeric', precision: 18, scale: 4 })
  grossAmount!: string

  @Property({ name: 'vat_rate', type: 'numeric', precision: 7, scale: 4, nullable: true })
  vatRate?: string | null

  @Property({ type: 'text', nullable: true })
  reason?: string | null

  @Property({ name: 'issue_date', type: 'date', nullable: true })
  issueDate?: Date | null

  @Property({ name: 'issued_at', type: Date, nullable: true })
  issuedAt?: Date | null

  @Property({ name: 'cancelled_at', type: Date, nullable: true })
  cancelledAt?: Date | null

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_document_sequences' })
@Index({
  name: 'freight_document_sequences_kind_unique_idx',
  expression:
    'create unique index "freight_document_sequences_kind_unique_idx" on "freight_document_sequences" ("organization_id", "tenant_id", "kind")',
})
export class FreightDocumentSequence {
  [OptionalProps]?: 'currentValue' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Enum({ items: [...DOCUMENT_SEQUENCE_KINDS], type: 'text', name: 'kind' })
  kind!: DocumentSequenceKind

  @Property({ name: 'current_value', type: 'integer', default: 0 })
  currentValue: number = 0

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_checklist_templates' })
@Index({ name: 'freight_checklist_templates_scope_idx', properties: ['tenantId', 'organizationId'] })
@Index({
  name: 'freight_checklist_templates_name_unique_idx',
  expression:
    'create unique index "freight_checklist_templates_name_unique_idx" on "freight_checklist_templates" ("organization_id", "tenant_id", "name") where deleted_at is null',
})
export class FreightChecklistTemplate {
  [OptionalProps]?: 'items' | 'isActive' | 'isDefault' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ type: 'text' })
  name!: string

  @Property({ type: 'text', nullable: true })
  description?: string | null

  @Property({ type: 'jsonb', default: [], nullable: false })
  items: ChecklistTemplateItem[] = []

  @Property({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean = true

  @Property({ name: 'is_default', type: 'boolean', default: false })
  isDefault: boolean = false

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_checklist_runs' })
@Index({ name: 'freight_checklist_runs_scope_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_checklist_runs_order_idx', properties: ['organizationId', 'freightOrderId'] })
@Index({ name: 'freight_checklist_runs_trip_idx', properties: ['organizationId', 'freightTripId'] })
@Index({
  name: 'freight_checklist_runs_order_unique_idx',
  expression:
    'create unique index "freight_checklist_runs_order_unique_idx" on "freight_checklist_runs" ("organization_id", "tenant_id", "freight_order_id") where freight_order_id is not null and deleted_at is null',
})
@Index({
  name: 'freight_checklist_runs_trip_unique_idx',
  expression:
    'create unique index "freight_checklist_runs_trip_unique_idx" on "freight_checklist_runs" ("organization_id", "tenant_id", "freight_trip_id") where freight_trip_id is not null and deleted_at is null',
})
export class FreightChecklistRun {
  [OptionalProps]?: 'status' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'freight_order_id', type: 'uuid', nullable: true })
  freightOrderId?: string | null

  @Property({ name: 'freight_trip_id', type: 'uuid', nullable: true })
  freightTripId?: string | null

  @Property({ name: 'template_id', type: 'uuid', nullable: true })
  templateId?: string | null

  @Property({ name: 'template_name_snapshot', type: 'text' })
  templateNameSnapshot!: string

  @Property({ name: 'template_snapshot', type: 'jsonb', defaultRaw: "'{}'::jsonb", nullable: false })
  templateSnapshot: Record<string, unknown> = {}

  @Property({ type: 'jsonb', default: [], nullable: false })
  items: ChecklistRunItem[] = []

  @Enum({ items: [...CHECKLIST_RUN_STATUSES], type: 'text', name: 'status', default: 'completed' })
  status: ChecklistRunStatus = 'completed'

  @Property({ name: 'completed_at', type: Date, nullable: true })
  completedAt?: Date | null

  @Property({ name: 'driver_id', type: 'uuid', nullable: true })
  driverId?: string | null

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_ports' })
@Index({ name: 'freight_ports_scope_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_ports_active_name_idx', properties: ['organizationId', 'isActive', 'name'] })
@Index({
  name: 'freight_ports_code_unique_idx',
  expression:
    'create unique index "freight_ports_code_unique_idx" on "freight_ports" ("organization_id", "tenant_id", "code") where deleted_at is null',
})
export class FreightPort {
  [OptionalProps]?: 'portType' | 'isActive' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ type: 'text' })
  code!: string

  @Property({ type: 'text' })
  name!: string

  @Property({ name: 'name_ar', type: 'text', nullable: true })
  nameAr?: string | null

  @Property({ name: 'country_code', type: 'text' })
  countryCode!: string

  @Property({ type: 'text', nullable: true })
  city?: string | null

  @Property({ name: 'un_locode', type: 'text', nullable: true })
  unLocode?: string | null

  @Enum({ items: [...PORT_TYPES], type: 'text', name: 'port_type', default: 'sea' })
  portType: PortType = 'sea'

  @Property({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean = true

  @Property({ type: 'text', nullable: true })
  notes?: string | null

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_container_types' })
@Index({ name: 'freight_container_types_scope_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_container_types_active_idx', properties: ['organizationId', 'isActive', 'sortOrder'] })
@Index({
  name: 'freight_container_types_code_unique_idx',
  expression:
    'create unique index "freight_container_types_code_unique_idx" on "freight_container_types" ("organization_id", "tenant_id", "code") where deleted_at is null',
})
export class FreightContainerType {
  [OptionalProps]?: 'tareWeightKg' | 'isActive' | 'sortOrder' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ type: 'text' })
  code!: string

  @Property({ type: 'text' })
  name!: string

  @Property({ name: 'iso_code', type: 'text', nullable: true })
  isoCode?: string | null

  @Property({ type: 'numeric', precision: 4, scale: 2, nullable: true })
  teu?: string | null

  @Property({ name: 'tare_weight_kg', type: 'numeric', precision: 18, scale: 3, default: '0' })
  tareWeightKg: string = '0'

  @Property({ name: 'max_gross_weight_kg', type: 'numeric', precision: 18, scale: 3, nullable: true })
  maxGrossWeightKg?: string | null

  @Property({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean = true

  @Property({ name: 'sort_order', type: 'integer', default: 0 })
  sortOrder: number = 0

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_carriers' })
@Index({ name: 'freight_carriers_scope_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_carriers_vendor_idx', properties: ['organizationId', 'apVendorId'] })
@Index({
  name: 'freight_carriers_code_unique_idx',
  expression:
    'create unique index "freight_carriers_code_unique_idx" on "freight_carriers" ("organization_id", "tenant_id", "code") where deleted_at is null',
})
export class FreightCarrier {
  [OptionalProps]?: 'isActive' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ type: 'text' })
  code!: string

  @Property({ type: 'text' })
  name!: string

  @Property({ name: 'name_ar', type: 'text', nullable: true })
  nameAr?: string | null

  @Property({ name: 'ap_vendor_id', type: 'uuid', nullable: true })
  apVendorId?: string | null

  @Property({ name: 'ap_vendor_snapshot', type: 'jsonb', nullable: true })
  apVendorSnapshot?: Record<string, unknown> | null

  @Property({ name: 'vat_number', type: 'text', nullable: true })
  vatNumber?: string | null

  @Property({ name: 'cr_number', type: 'text', nullable: true })
  crNumber?: string | null

  @Property({ name: 'contact_name', type: 'text', nullable: true })
  contactName?: string | null

  @Property({ type: 'text', nullable: true })
  phone?: string | null

  @Property({ type: 'text', nullable: true })
  email?: string | null

  @Property({ name: 'default_expense_account_id', type: 'uuid', nullable: true })
  defaultExpenseAccountId?: string | null

  @Property({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean = true

  @Property({ type: 'text', nullable: true })
  notes?: string | null

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_order_containers' })
@Index({ name: 'freight_order_containers_scope_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_order_containers_order_idx', properties: ['organizationId', 'orderId', 'position'] })
@Index({ name: 'freight_order_containers_type_idx', properties: ['organizationId', 'containerTypeId'] })
@Index({
  name: 'freight_order_containers_number_unique_idx',
  expression:
    'create unique index "freight_order_containers_number_unique_idx" on "freight_order_containers" ("organization_id", "tenant_id", "order_id", "container_number") where container_number is not null and deleted_at is null',
})
export class FreightOrderContainer {
  [OptionalProps]?: 'source' | 'position' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'order_id', type: 'uuid' })
  orderId!: string

  @Property({ name: 'container_type_id', type: 'uuid', nullable: true })
  containerTypeId?: string | null

  @Property({ name: 'container_type_snapshot', type: 'jsonb', nullable: true })
  containerTypeSnapshot?: Record<string, unknown> | null

  @Property({ name: 'container_number', type: 'text', nullable: true })
  containerNumber?: string | null

  @Property({ name: 'seal_number', type: 'text', nullable: true })
  sealNumber?: string | null

  @Property({ name: 'tare_weight_kg', type: 'numeric', precision: 18, scale: 3, nullable: true })
  tareWeightKg?: string | null

  @Property({ name: 'gross_weight_kg', type: 'numeric', precision: 18, scale: 3, nullable: true })
  grossWeightKg?: string | null

  @Property({ name: 'payload_weight_kg', type: 'numeric', precision: 18, scale: 3, nullable: true })
  payloadWeightKg?: string | null

  @Enum({ items: [...CONTAINER_SOURCES], type: 'text', name: 'source', default: 'manual' })
  source: ContainerSource = 'manual'

  @Property({ type: 'integer', default: 0 })
  position: number = 0

  @Property({ type: 'text', nullable: true })
  notes?: string | null

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_order_movements' })
@Index({ name: 'freight_order_movements_scope_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_order_movements_order_idx', properties: ['organizationId', 'orderId', 'sequence'] })
@Index({ name: 'freight_order_movements_status_idx', properties: ['organizationId', 'status', 'plannedStartAt'] })
@Index({ name: 'freight_order_movements_driver_idx', properties: ['organizationId', 'driverId', 'actualStartAt'] })
@Index({ name: 'freight_order_movements_carrier_idx', properties: ['organizationId', 'carrierId', 'status'] })
@Index({
  name: 'freight_order_movements_sequence_unique_idx',
  expression:
    'create unique index "freight_order_movements_sequence_unique_idx" on "freight_order_movements" ("organization_id", "tenant_id", "order_id", "sequence") where deleted_at is null',
})
export class FreightOrderMovement {
  [OptionalProps]?: 'status' | 'legType' | 'assignmentMode' | 'commissionExcluded' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'order_id', type: 'uuid' })
  orderId!: string

  @Property({ type: 'integer' })
  sequence!: number

  @Enum({ items: [...ORDER_LEG_TYPES], type: 'text', name: 'leg_type', default: 'other' })
  legType: OrderLegType = 'other'

  @Enum({ items: [...MOVEMENT_STATUSES], type: 'text', name: 'status', default: 'planned' })
  status: MovementStatus = 'planned'

  @Property({ type: 'text' })
  origin!: string

  @Property({ type: 'text' })
  destination!: string

  @Property({ name: 'origin_port_id', type: 'uuid', nullable: true })
  originPortId?: string | null

  @Property({ name: 'origin_snapshot', type: 'jsonb', nullable: true })
  originSnapshot?: Record<string, unknown> | null

  @Property({ name: 'destination_port_id', type: 'uuid', nullable: true })
  destinationPortId?: string | null

  @Property({ name: 'destination_snapshot', type: 'jsonb', nullable: true })
  destinationSnapshot?: Record<string, unknown> | null

  @Property({ name: 'planned_start_at', type: Date, nullable: true })
  plannedStartAt?: Date | null

  @Property({ name: 'planned_end_at', type: Date, nullable: true })
  plannedEndAt?: Date | null

  @Property({ name: 'actual_start_at', type: Date, nullable: true })
  actualStartAt?: Date | null

  @Property({ name: 'actual_end_at', type: Date, nullable: true })
  actualEndAt?: Date | null

  @Enum({ items: [...ASSIGNMENT_MODES], type: 'text', name: 'assignment_mode', default: 'own_fleet' })
  assignmentMode: AssignmentMode = 'own_fleet'

  @Property({ name: 'vehicle_id', type: 'uuid', nullable: true })
  vehicleId?: string | null

  @Property({ name: 'driver_id', type: 'uuid', nullable: true })
  driverId?: string | null

  @Property({ name: 'vehicle_snapshot', type: 'jsonb', nullable: true })
  vehicleSnapshot?: Record<string, unknown> | null

  @Property({ name: 'driver_snapshot', type: 'jsonb', nullable: true })
  driverSnapshot?: Record<string, unknown> | null

  @Property({ name: 'transport_trip_id', type: 'uuid', nullable: true })
  transportTripId?: string | null

  @Property({ name: 'carrier_id', type: 'uuid', nullable: true })
  carrierId?: string | null

  @Property({ name: 'carrier_snapshot', type: 'jsonb', nullable: true })
  carrierSnapshot?: Record<string, unknown> | null

  @Property({ name: 'carrier_driver_name', type: 'text', nullable: true })
  carrierDriverName?: string | null

  @Property({ name: 'carrier_vehicle_plate', type: 'text', nullable: true })
  carrierVehiclePlate?: string | null

  @Property({ name: 'distance_km', type: 'numeric', precision: 18, scale: 2, nullable: true })
  distanceKm?: string | null

  @Property({ name: 'subcontract_cost_net', type: 'numeric', precision: 18, scale: 4, nullable: true })
  subcontractCostNet?: string | null

  @Property({ name: 'subcontract_vat_rate', type: 'numeric', precision: 5, scale: 2, nullable: true })
  subcontractVatRate?: string | null

  @Property({ name: 'carrier_invoice_number', type: 'text', nullable: true })
  carrierInvoiceNumber?: string | null

  @Property({ name: 'carrier_ap_invoice_id', type: 'uuid', nullable: true })
  carrierApInvoiceId?: string | null

  @Property({ name: 'freight_revenue_net', type: 'numeric', precision: 18, scale: 4, nullable: true })
  freightRevenueNet?: string | null

  @Property({ name: 'commission_excluded', type: 'boolean', default: false })
  commissionExcluded: boolean = false

  @Property({ name: 'pod_document_id', type: 'uuid', nullable: true })
  podDocumentId?: string | null

  @Property({ name: 'pod_reference', type: 'text', nullable: true })
  podReference?: string | null

  @Property({ name: 'pod_received_at', type: Date, nullable: true })
  podReceivedAt?: Date | null

  @Property({ name: 'pod_received_by_name', type: 'text', nullable: true })
  podReceivedByName?: string | null

  @Property({ type: 'text', nullable: true })
  notes?: string | null

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_order_expenses' })
@Index({ name: 'freight_order_expenses_scope_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_order_expenses_order_idx', properties: ['organizationId', 'orderId', 'kind', 'serviceDate'] })
@Index({ name: 'freight_order_expenses_vendor_idx', properties: ['organizationId', 'vendorId', 'status'] })
@Index({ name: 'freight_order_expenses_movement_idx', properties: ['organizationId', 'movementId'] })
@Index({ name: 'freight_order_expenses_ap_idx', properties: ['organizationId', 'apVendorInvoiceId'] })
export class FreightOrderExpense {
  [OptionalProps]?: 'status' | 'serviceProviderType' | 'quantity' | 'netAmount' | 'vatRate' | 'vatAmount' | 'grossAmount' | 'currencyCode' | 'isBillable' | 'position' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'order_id', type: 'uuid' })
  orderId!: string

  @Property({ name: 'movement_id', type: 'uuid', nullable: true })
  movementId?: string | null

  @Enum({ items: [...EXPENSE_KINDS], type: 'text', name: 'kind' })
  kind!: ExpenseKind

  @Enum({ items: [...EXPENSE_STATUSES], type: 'text', name: 'status', default: 'planned' })
  status: ExpenseStatus = 'planned'

  @Enum({ items: [...SERVICE_PROVIDER_TYPES], type: 'text', name: 'service_provider_type', default: 'other' })
  serviceProviderType: ServiceProviderType = 'other'

  @Property({ name: 'carrier_id', type: 'uuid', nullable: true })
  carrierId?: string | null

  @Property({ name: 'vendor_id', type: 'uuid', nullable: true })
  vendorId?: string | null

  @Property({ name: 'vendor_name_snapshot', type: 'text', nullable: true })
  vendorNameSnapshot?: string | null

  @Property({ type: 'text', nullable: true })
  reference?: string | null

  @Property({ name: 'slot_number', type: 'text', nullable: true })
  slotNumber?: string | null

  @Property({ name: 'booking_reference', type: 'text', nullable: true })
  bookingReference?: string | null

  @Property({ name: 'reserved_from', type: Date, nullable: true })
  reservedFrom?: Date | null

  @Property({ name: 'reserved_to', type: Date, nullable: true })
  reservedTo?: Date | null

  @Property({ type: 'text' })
  description!: string

  @Property({ name: 'service_date', type: 'date', nullable: true })
  serviceDate?: Date | null

  @Property({ type: 'numeric', precision: 18, scale: 3, default: '1' })
  quantity: string = '1'

  @Property({ name: 'unit_amount_net', type: 'numeric', precision: 18, scale: 4, default: '0' })
  unitAmountNet: string = '0'

  @Property({ name: 'net_amount', type: 'numeric', precision: 18, scale: 4, default: '0' })
  netAmount: string = '0'

  @Property({ name: 'vat_rate', type: 'numeric', precision: 5, scale: 2, default: '0' })
  vatRate: string = '0'

  @Property({ name: 'vat_amount', type: 'numeric', precision: 18, scale: 4, default: '0' })
  vatAmount: string = '0'

  @Property({ name: 'gross_amount', type: 'numeric', precision: 18, scale: 4, default: '0' })
  grossAmount: string = '0'

  @Property({ name: 'currency_code', type: 'text', default: 'SAR' })
  currencyCode: string = 'SAR'

  @Property({ name: 'is_billable', type: 'boolean', default: false })
  isBillable: boolean = false

  @Property({ name: 'customer_charge_net', type: 'numeric', precision: 18, scale: 4, nullable: true })
  customerChargeNet?: string | null

  @Property({ name: 'invoice_number', type: 'text', nullable: true })
  invoiceNumber?: string | null

  @Property({ name: 'invoice_date', type: 'date', nullable: true })
  invoiceDate?: Date | null

  @Property({ name: 'invoice_attachment_id', type: 'uuid', nullable: true })
  invoiceAttachmentId?: string | null

  @Property({ name: 'extraction_id', type: 'uuid', nullable: true })
  extractionId?: string | null

  @Property({ name: 'ap_vendor_invoice_id', type: 'uuid', nullable: true })
  apVendorInvoiceId?: string | null

  @Property({ type: 'integer', default: 0 })
  position: number = 0

  @Property({ type: 'text', nullable: true })
  notes?: string | null

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_commission_rules' })
@Index({ name: 'freight_commission_rules_scope_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_commission_rules_active_idx', properties: ['organizationId', 'isActive', 'priority'] })
@Index({ name: 'freight_commission_rules_customer_idx', properties: ['organizationId', 'customerId'] })
@Index({ name: 'freight_commission_rules_ports_idx', properties: ['organizationId', 'portOfLoadingId', 'portOfDischargeId'] })
@Index({
  name: 'freight_commission_rules_code_unique_idx',
  expression:
    'create unique index "freight_commission_rules_code_unique_idx" on "freight_commission_rules" ("organization_id", "tenant_id", "code") where deleted_at is null',
})
export class FreightCommissionRule {
  [OptionalProps]?: 'isActive' | 'priority' | 'rateAmount' | 'currencyCode' | 'includeBillableExpensesInRevenue' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ type: 'text' })
  code!: string

  @Property({ type: 'text' })
  name!: string

  @Property({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean = true

  @Property({ type: 'integer', default: 100 })
  priority: number = 100

  @Property({ name: 'effective_from', type: 'date', nullable: true })
  effectiveFrom?: Date | null

  @Property({ name: 'effective_to', type: 'date', nullable: true })
  effectiveTo?: Date | null

  @Property({ name: 'customer_id', type: 'uuid', nullable: true })
  customerId?: string | null

  @Enum({ items: [...ORDER_LEG_TYPES], type: 'text', name: 'leg_type', nullable: true })
  legType?: OrderLegType | null

  @Property({ name: 'port_of_loading_id', type: 'uuid', nullable: true })
  portOfLoadingId?: string | null

  @Property({ name: 'port_of_discharge_id', type: 'uuid', nullable: true })
  portOfDischargeId?: string | null

  @Property({ name: 'origin_text', type: 'text', nullable: true })
  originText?: string | null

  @Property({ name: 'destination_text', type: 'text', nullable: true })
  destinationText?: string | null

  @Property({ name: 'vehicle_type_id', type: 'uuid', nullable: true })
  vehicleTypeId?: string | null

  @Property({ name: 'equipment_type', type: 'text', nullable: true })
  equipmentType?: string | null

  @Enum({ items: [...COMMISSION_BASES], type: 'text', name: 'basis' })
  basis!: CommissionBasis

  @Property({ name: 'rate_amount', type: 'numeric', precision: 18, scale: 4, default: '0' })
  rateAmount: string = '0'

  @Property({ name: 'minimum_amount', type: 'numeric', precision: 18, scale: 4, nullable: true })
  minimumAmount?: string | null

  @Property({ name: 'maximum_amount', type: 'numeric', precision: 18, scale: 4, nullable: true })
  maximumAmount?: string | null

  @Property({ name: 'currency_code', type: 'text', default: 'SAR' })
  currencyCode: string = 'SAR'

  @Property({ name: 'include_billable_expenses_in_revenue', type: 'boolean', default: false })
  includeBillableExpensesInRevenue: boolean = false

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_commission_accruals' })
@Index({ name: 'freight_commission_accruals_scope_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_commission_accruals_order_idx', properties: ['organizationId', 'orderId', 'status'] })
@Index({ name: 'freight_commission_accruals_driver_idx', properties: ['organizationId', 'driverId', 'status'] })
@Index({ name: 'freight_commission_accruals_hr_idx', properties: ['organizationId', 'hrIncentiveId'] })
@Index({
  name: 'freight_commission_accruals_movement_unique_idx',
  expression:
    'create unique index "freight_commission_accruals_movement_unique_idx" on "freight_commission_accruals" ("organization_id", "tenant_id", "movement_id") where voided_at is null and deleted_at is null',
})
export class FreightCommissionAccrual {
  [OptionalProps]?: 'status' | 'basisQuantity' | 'rateAmount' | 'computedAmountNet' | 'currencyCode' | 'hrSyncStatus' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'order_id', type: 'uuid' })
  orderId!: string

  @Property({ name: 'movement_id', type: 'uuid' })
  movementId!: string

  @Property({ name: 'rule_id', type: 'uuid', nullable: true })
  ruleId?: string | null

  @Property({ name: 'rule_snapshot', type: 'jsonb', nullable: true })
  ruleSnapshot?: Record<string, unknown> | null

  @Property({ name: 'driver_id', type: 'uuid', nullable: true })
  driverId?: string | null

  @Property({ name: 'employee_id', type: 'uuid', nullable: true })
  employeeId?: string | null

  @Property({ name: 'driver_snapshot', type: 'jsonb', nullable: true })
  driverSnapshot?: Record<string, unknown> | null

  @Enum({ items: [...COMMISSION_BASES], type: 'text', name: 'basis' })
  basis!: CommissionBasis

  @Property({ name: 'basis_quantity', type: 'numeric', precision: 18, scale: 4, default: '0' })
  basisQuantity: string = '0'

  @Property({ name: 'rate_amount', type: 'numeric', precision: 18, scale: 4, default: '0' })
  rateAmount: string = '0'

  @Property({ name: 'computed_amount_net', type: 'numeric', precision: 18, scale: 4, default: '0' })
  computedAmountNet: string = '0'

  @Property({ name: 'currency_code', type: 'text', default: 'SAR' })
  currencyCode: string = 'SAR'

  @Enum({ items: [...COMMISSION_STATUSES], type: 'text', name: 'status', default: 'accrued' })
  status: CommissionStatus = 'accrued'

  @Property({ name: 'skip_reason', type: 'text', nullable: true })
  skipReason?: string | null

  @Property({ name: 'hr_incentive_id', type: 'uuid', nullable: true })
  hrIncentiveId?: string | null

  @Enum({ items: [...HR_SYNC_STATUSES], type: 'text', name: 'hr_sync_status', default: 'pending' })
  hrSyncStatus: HrSyncStatus = 'pending'

  @Property({ name: 'hr_synced_at', type: Date, nullable: true })
  hrSyncedAt?: Date | null

  @Property({ name: 'payroll_run_id', type: 'uuid', nullable: true })
  payrollRunId?: string | null

  @Property({ name: 'voided_at', type: Date, nullable: true })
  voidedAt?: Date | null

  @Property({ name: 'voided_by', type: 'uuid', nullable: true })
  voidedBy?: string | null

  @Property({ name: 'void_reason', type: 'text', nullable: true })
  voidReason?: string | null

  @Property({ name: 'reversal_of_id', type: 'uuid', nullable: true })
  reversalOfId?: string | null

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_document_extractions' })
@Index({ name: 'freight_document_extractions_scope_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_document_extractions_order_idx', properties: ['organizationId', 'orderId', 'status'] })
@Index({
  name: 'freight_document_extractions_attachment_unique_idx',
  expression:
    'create unique index "freight_document_extractions_attachment_unique_idx" on "freight_document_extractions" ("organization_id", "tenant_id", "attachment_id", "document_kind") where deleted_at is null',
})
export class FreightDocumentExtraction {
  [OptionalProps]?: 'status' | 'source' | 'confidence' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'order_id', type: 'uuid' })
  orderId!: string

  @Property({ name: 'movement_id', type: 'uuid', nullable: true })
  movementId?: string | null

  @Property({ name: 'attachment_id', type: 'uuid' })
  attachmentId!: string

  @Enum({ items: [...DOCUMENT_KINDS], type: 'text', name: 'document_kind' })
  documentKind!: DocumentKind

  @Enum({ items: [...EXTRACTION_STATUSES], type: 'text', name: 'status', default: 'pending' })
  status: ExtractionStatus = 'pending'

  @Enum({ items: [...EXTRACTION_SOURCES], type: 'text', name: 'source', default: 'ai' })
  source: ExtractionSource = 'ai'

  @Property({ name: 'provider', type: 'text', nullable: true })
  provider?: string | null

  @Property({ name: 'model', type: 'text', nullable: true })
  model?: string | null

  @Property({ name: 'schema_version', type: 'text' })
  schemaVersion!: string

  @Property({ name: 'extracted_data', type: 'jsonb', nullable: true })
  extractedData?: Record<string, unknown> | null

  @Property({ name: 'normalized_data', type: 'jsonb', nullable: true })
  normalizedData?: Record<string, unknown> | null

  @Property({ name: 'applied_data', type: 'jsonb', nullable: true })
  appliedData?: Record<string, unknown> | null

  @Property({ name: 'confidence', type: 'numeric', precision: 5, scale: 4, nullable: true })
  confidence?: string | null

  @Property({ name: 'warnings', type: 'jsonb', nullable: true })
  warnings?: string[] | null

  @Property({ name: 'error_code', type: 'text', nullable: true })
  errorCode?: string | null

  @Property({ name: 'error_message', type: 'text', nullable: true })
  errorMessage?: string | null

  @Property({ name: 'applied_at', type: Date, nullable: true })
  appliedAt?: Date | null

  @Property({ name: 'applied_by', type: 'uuid', nullable: true })
  appliedBy?: string | null

  @Property({ name: 'extracted_at', type: Date, nullable: true })
  extractedAt?: Date | null

  @Property({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

@Entity({ tableName: 'freight_document_links' })
@Index({ name: 'freight_document_links_scope_idx', properties: ['tenantId', 'organizationId'] })
@Index({ name: 'freight_document_links_order_idx', properties: ['organizationId', 'orderId', 'documentKind'] })
@Index({
  name: 'freight_document_links_unique_idx',
  expression:
    'create unique index "freight_document_links_unique_idx" on "freight_document_links" ("organization_id", "tenant_id", "attachment_id", "order_id", "document_kind") where deleted_at is null',
})
export class FreightDocumentLink {
  [OptionalProps]?: 'linkedAt' | 'createdAt' | 'updatedAt' | 'deletedAt'

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id!: string

  @Property({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string

  @Property({ name: 'organization_id', type: 'uuid' })
  organizationId!: string

  @Property({ name: 'order_id', type: 'uuid' })
  orderId!: string

  @Property({ name: 'movement_id', type: 'uuid', nullable: true })
  movementId?: string | null

  @Property({ name: 'expense_id', type: 'uuid', nullable: true })
  expenseId?: string | null

  @Property({ name: 'extraction_id', type: 'uuid', nullable: true })
  extractionId?: string | null

  @Property({ name: 'attachment_id', type: 'uuid' })
  attachmentId!: string

  @Enum({ items: [...DOCUMENT_KINDS], type: 'text', name: 'document_kind' })
  documentKind!: DocumentKind

  @Property({ name: 'reference', type: 'text', nullable: true })
  reference?: string | null

  @Property({ name: 'linked_by', type: 'uuid', nullable: true })
  linkedBy?: string | null

  @Property({ name: 'linked_at', type: Date, nullable: true })
  linkedAt?: Date | null

  @Property({ name: 'created_at', type: Date, onCreate: () => new Date() })
  createdAt: Date = new Date()

  @Property({ name: 'updated_at', type: Date, onCreate: () => new Date(), onUpdate: () => new Date(), nullable: true })
  updatedAt: Date = new Date()

  @Property({ name: 'deleted_at', type: Date, nullable: true })
  deletedAt?: Date | null
}

export const FREIGHT_ENTITIES = [
  FreightOrder,
  FreightContract,
  FreightContractRoute,
  FreightTrip,
  FreightTripCharge,
  FreightTripAbstract,
  FreightTripAbstractLine,
  FreightPayment,
  FreightDeliveryNote,
  FreightDriverRestBreak,
  FreightDriverAlert,
  FreightDriverRating,
  FreightAdjustmentNote,
  FreightDocumentSequence,
  FreightChecklistTemplate,
  FreightChecklistRun,
  FreightPort,
  FreightContainerType,
  FreightCarrier,
  FreightOrderContainer,
  FreightOrderMovement,
  FreightOrderExpense,
  FreightCommissionRule,
  FreightCommissionAccrual,
  FreightDocumentExtraction,
  FreightDocumentLink,
] as const
