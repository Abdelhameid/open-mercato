"use client"

import * as React from 'react'
import { CrudForm, type CrudField, type CrudFormGroup } from '@open-mercato/ui/backend/CrudForm'
import { ErrorMessage, RecordNotFoundState } from '@open-mercato/ui/backend/detail'
import { createCrud, deleteCrud, fetchCrudList, updateCrud } from '@open-mercato/ui/backend/utils/crud'
import { withFlash } from '@open-mercato/ui/backend/utils/flash'
import { createCrudFormError } from '@open-mercato/ui/backend/utils/serverErrors'
import { useLocale, useT } from '@open-mercato/shared/lib/i18n/context'
import { buildCountryOptions } from '@open-mercato/shared/lib/location/countries'
import {
  LOCATION_CITY_SUGGESTIONS,
  SHIPPING_LINE_SUGGESTIONS,
  useCustomerOptions,
  useOrderFieldSuggestions,
  usePortOptions,
  type FreightCustomerOption,
  type FreightCustomerSnapshot,
  type FreightPortOption,
} from './freightOptions'
import { OrderExtractionField } from './OrderExtractionField'
import { OrderLocationField } from './OrderLocationField'
import type { FreightOrderRow } from './FreightOrdersTable'
import { LIST_HREF } from './orderListMeta'
import { ORDER_TYPE_VALUES } from '../lib/freightEnums'

// Literal on purpose: this is a client component, so importing the command module
// (entities, ORM decorators) would drag server-only code into the browser bundle.
const ENTITY_ID = 'freight_operations:freight_order'
const RESOURCE = 'freight_operations/orders'

export const TRUCK_TYPE_VALUES = ['flatbed', 'curtain_side', 'refrigerated', 'tanker', 'tipper', 'lowbed', 'other'] as const
export const CARGO_UNIT_VALUES = ['trip', 'ton', 'kg', 'm3', 'pallet', 'container', 'other'] as const

const IMPORT_ORIGIN_PRIORITY = ['CN', 'AE', 'IN', 'TR', 'EG', 'US', 'DE', 'GB', 'IT', 'ES', 'FR', 'KR', 'JP']

type FieldOption = { value: string; label: string }

type OrderFieldConfig = {
  ports: FreightPortOption[]
  customers: FreightCustomerOption[]
  countryOptions: FieldOption[]
  importerOptions: FieldOption[]
  shippingLineOptions: FieldOption[]
  vesselOptions: FieldOption[]
  pickupSuggestions: string[]
  dropoffSuggestions: string[]
}

function uniqueStrings(values: Array<string | null | undefined>): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of values) {
    const trimmed = typeof value === 'string' ? value.trim() : ''
    if (!trimmed || seen.has(trimmed)) continue
    seen.add(trimmed)
    result.push(trimmed)
  }
  return result
}

function toFieldOptions(values: string[]): FieldOption[] {
  return values.map((value) => ({ value, label: value }))
}

export type OrderFormValues = {
  id: string
  customerId: string
  orderType: string
  blNumber: string
  blIssueDate: string
  importerName: string
  shippingLine: string
  vesselName: string
  voyageNumber: string
  countryOfOrigin: string
  portOfLoadingId: string
  portOfDischargeId: string
  shipmentWeightKg: string
  includeContainerTare: boolean
  billableWeightOverrideKg: string
  cargoDescription: string
  cargoWeightKg: string
  cargoVolumeM3: string
  cargoQuantity: string
  cargoUnit: string
  catalogProductId: string
  packageCount: string
  cargoHazardous: boolean
  cargoRefrigerated: boolean
  temperatureMinC: string
  temperatureMaxC: string
  pickupLocation: string
  dropoffLocation: string
  pickupLatitude: string
  pickupLongitude: string
  dropoffLatitude: string
  dropoffLongitude: string
  requestedPickupAt: string
  requestedDeliveryAt: string
  truckTypeRequired: string
  agreedAmountNet: string
  adjustmentAmountNet: string
  adjustmentNote: string
  vatRate: string
  currencyCode: string
  notes: string
  updatedAt?: string | null
}

/**
 * ISO instant → the `YYYY-MM-DDTHH:mm` a `datetime-local` input expects, in the
 * operator's own zone (the stored value is UTC; the input is wall-clock).
 */
export function toDateTimeLocal(value: string | null | undefined): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (input: number) => String(input).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function fromDateTimeLocal(value: string): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString()
}

function textOf(value: unknown): string {
  return value === null || value === undefined ? '' : String(value)
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
}

function coordinateText(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return typeof value === 'string' ? value.trim() : ''
}

function buildLocationSnapshot(latitudeText: string, longitudeText: string): Record<string, unknown> | null {
  if (!latitudeText.trim() || !longitudeText.trim()) return null
  const latitude = Number(latitudeText)
  const longitude = Number(longitudeText)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null
  return { latitude, longitude, source: 'map' }
}

export function toOrderFormValues(row: FreightOrderRow): OrderFormValues {
  const raw = row as unknown as Record<string, unknown>
  const blIssueDate = textOf(raw.bl_issue_date)
  const pickupSnapshot = asRecord(raw.pickup_address_snapshot)
  const dropoffSnapshot = asRecord(raw.dropoff_address_snapshot)
  return {
    id: row.id,
    customerId: row.customer_id ?? '',
    orderType: textOf(raw.order_type) || 'land',
    blNumber: textOf(raw.bl_number),
    blIssueDate: blIssueDate.slice(0, 10),
    importerName: textOf(raw.importer_name),
    shippingLine: textOf(raw.shipping_line),
    vesselName: textOf(raw.vessel_name),
    voyageNumber: textOf(raw.voyage_number),
    countryOfOrigin: textOf(raw.country_of_origin),
    portOfLoadingId: textOf(raw.port_of_loading_id),
    portOfDischargeId: textOf(raw.port_of_discharge_id),
    shipmentWeightKg: textOf(raw.shipment_weight_kg),
    includeContainerTare: raw.include_container_tare !== false,
    billableWeightOverrideKg: textOf(raw.billable_weight_override_kg),
    cargoDescription: textOf(row.cargo_description),
    cargoWeightKg: textOf((row as unknown as Record<string, unknown>).cargo_weight_kg),
    cargoVolumeM3: textOf((row as unknown as Record<string, unknown>).cargo_volume_m3),
    cargoQuantity: textOf((row as unknown as Record<string, unknown>).cargo_quantity),
    cargoUnit: textOf((row as unknown as Record<string, unknown>).cargo_unit),
    catalogProductId: textOf((row as unknown as Record<string, unknown>).catalog_product_id),
    packageCount: textOf((row as unknown as Record<string, unknown>).package_count),
    cargoHazardous: Boolean((row as unknown as Record<string, unknown>).cargo_hazardous),
    cargoRefrigerated: Boolean((row as unknown as Record<string, unknown>).cargo_refrigerated),
    temperatureMinC: textOf((row as unknown as Record<string, unknown>).temperature_min_c),
    temperatureMaxC: textOf((row as unknown as Record<string, unknown>).temperature_max_c),
    pickupLocation: textOf(row.pickup_location),
    dropoffLocation: textOf(row.dropoff_location),
    pickupLatitude: coordinateText(pickupSnapshot?.latitude),
    pickupLongitude: coordinateText(pickupSnapshot?.longitude),
    dropoffLatitude: coordinateText(dropoffSnapshot?.latitude),
    dropoffLongitude: coordinateText(dropoffSnapshot?.longitude),
    requestedPickupAt: toDateTimeLocal(row.requested_pickup_at),
    requestedDeliveryAt: toDateTimeLocal((row as unknown as Record<string, unknown>).requested_delivery_at as string | null),
    truckTypeRequired: textOf(row.truck_type_required) || 'other',
    agreedAmountNet: textOf(row.agreed_amount_net),
    adjustmentAmountNet: textOf(row.adjustment_amount_net),
    adjustmentNote: textOf((row as unknown as Record<string, unknown>).adjustment_note),
    vatRate: textOf((row as unknown as Record<string, unknown>).vat_rate) || '15',
    currencyCode: textOf(row.currency_code) || 'SAR',
    notes: textOf((row as unknown as Record<string, unknown>).notes),
    updatedAt: row.updatedAt ?? row.updated_at ?? null,
  }
}

export function buildOrderFormDefaults(id = ''): OrderFormValues {
  return {
    id,
    customerId: '',
    orderType: 'land',
    blNumber: '',
    blIssueDate: '',
    importerName: '',
    shippingLine: '',
    vesselName: '',
    voyageNumber: '',
    countryOfOrigin: '',
    portOfLoadingId: '',
    portOfDischargeId: '',
    shipmentWeightKg: '',
    includeContainerTare: true,
    billableWeightOverrideKg: '',
    cargoDescription: '',
    cargoWeightKg: '',
    cargoVolumeM3: '',
    cargoQuantity: '',
    cargoUnit: '',
    catalogProductId: '',
    packageCount: '',
    cargoHazardous: false,
    cargoRefrigerated: false,
    temperatureMinC: '',
    temperatureMaxC: '',
    pickupLocation: '',
    dropoffLocation: '',
    pickupLatitude: '',
    pickupLongitude: '',
    dropoffLatitude: '',
    dropoffLongitude: '',
    requestedPickupAt: '',
    requestedDeliveryAt: '',
    truckTypeRequired: 'other',
    agreedAmountNet: '',
    adjustmentAmountNet: '',
    adjustmentNote: '',
    vatRate: '15',
    currencyCode: 'SAR',
    notes: '',
    updatedAt: null,
  }
}

function optional(value: string): string | null {
  return value && value.trim().length ? value.trim() : null
}

/**
 * The API requires the billing party's snapshot beside its id (that snapshot is
 * what the invoice keeps if the CRM record changes later). The picker is the
 * only place that data exists on the client, so a submit without it is refused
 * with a field-level error instead of a raw validation failure from the server.
 */
export function toOrderPayload(
  values: OrderFormValues,
  snapshot: FreightCustomerSnapshot | null,
  t: (key: string, fallback: string) => string,
  portsById?: Map<string, FreightPortOption>,
): Record<string, unknown> {
  if (!snapshot) {
    throw createCrudFormError(t('freight_operations.orders.form.error.customerMissing', 'Choose a customer from the list.'))
  }
  const pickupAt = fromDateTimeLocal(values.requestedPickupAt)
  const deliveryAt = fromDateTimeLocal(values.requestedDeliveryAt)
  const portSnapshot = (portId: string): Record<string, unknown> | null => {
    if (!portId) return null
    const port = portsById?.get(portId)
    if (!port) return null
    return {
      id: port.id,
      code: port.code,
      name: port.name,
      nameAr: port.nameAr,
      countryCode: port.countryCode,
    }
  }
  return {
    customerId: values.customerId,
    customerSnapshot: snapshot,
    orderType: values.orderType || 'land',
    blNumber: optional(values.blNumber),
    blIssueDate: optional(values.blIssueDate),
    importerName: optional(values.importerName),
    shippingLine: optional(values.shippingLine),
    vesselName: optional(values.vesselName),
    voyageNumber: optional(values.voyageNumber),
    countryOfOrigin: optional(values.countryOfOrigin)?.toUpperCase() ?? null,
    portOfLoadingId: optional(values.portOfLoadingId),
    portOfLoadingSnapshot: portSnapshot(values.portOfLoadingId),
    portOfDischargeId: optional(values.portOfDischargeId),
    portOfDischargeSnapshot: portSnapshot(values.portOfDischargeId),
    shipmentWeightKg: optional(values.shipmentWeightKg),
    includeContainerTare: values.includeContainerTare,
    billableWeightOverrideKg: optional(values.billableWeightOverrideKg),
    cargoDescription: values.cargoDescription.trim(),
    cargoWeightKg: optional(values.cargoWeightKg),
    cargoVolumeM3: optional(values.cargoVolumeM3),
    cargoQuantity: optional(values.cargoQuantity),
    cargoUnit: optional(values.cargoUnit),
    catalogProductId: optional(values.catalogProductId),
    packageCount: values.packageCount.trim().length > 0 ? Number.parseInt(values.packageCount.trim(), 10) : null,
    cargoHazardous: values.cargoHazardous,
    cargoRefrigerated: values.cargoRefrigerated,
    temperatureMinC: values.cargoRefrigerated ? optional(values.temperatureMinC) : null,
    temperatureMaxC: values.cargoRefrigerated ? optional(values.temperatureMaxC) : null,
    pickupLocation: values.pickupLocation.trim(),
    dropoffLocation: values.dropoffLocation.trim(),
    pickupAddressSnapshot: buildLocationSnapshot(values.pickupLatitude, values.pickupLongitude),
    dropoffAddressSnapshot: buildLocationSnapshot(values.dropoffLatitude, values.dropoffLongitude),
    ...(pickupAt ? { requestedPickupAt: pickupAt } : {}),
    ...(deliveryAt ? { requestedDeliveryAt: deliveryAt } : {}),
    truckTypeRequired: values.truckTypeRequired || 'other',
    agreedAmountNet: values.agreedAmountNet,
    adjustmentAmountNet: optional(values.adjustmentAmountNet),
    adjustmentNote: optional(values.adjustmentNote),
    vatRate: optional(values.vatRate) ?? '15',
    currencyCode: optional(values.currencyCode) ?? 'SAR',
    notes: optional(values.notes),
  }
}

type Translate = ReturnType<typeof useT>

function useOrderFields(
  t: Translate,
  customerOptions: Array<{ value: string; label: string }>,
  portOptions: Array<{ value: string; label: string }>,
  config: OrderFieldConfig,
): CrudField[] {
  return React.useMemo<CrudField[]>(() => {
    const portImport = { field: 'orderType', equals: 'port_import' } as const
    return [
    {
      id: 'documentExtraction',
      label: t('freight_operations.orders.extraction.title', 'Auto-fill from Bill of Lading'),
      type: 'custom',
      component: ({ values, setFormValue, disabled }) => (
        <OrderExtractionField
          ports={config.ports}
          customers={config.customers}
          values={values}
          setFormValue={setFormValue}
          disabled={disabled}
        />
      ),
    },
    {
      id: 'orderType',
      label: t('freight_operations.orders.form.fields.orderType', 'Order type'),
      type: 'select',
      options: ORDER_TYPE_VALUES.map((value) => ({
        value,
        label: t(`freight_operations.orders.order_type.${value}`, value === 'port_import' ? 'Port import' : 'Land / factory'),
      })),
    },
    {
      id: 'customerId',
      label: t('freight_operations.orders.form.fields.customer', 'Customer'),
      type: 'select',
      required: true,
      options: customerOptions,
    },
    {
      id: 'blNumber',
      label: t('freight_operations.orders.form.fields.blNumber', 'Bill of lading number'),
      type: 'text',
      layout: 'half',
      visibleWhen: portImport,
    },
    {
      id: 'blIssueDate',
      label: t('freight_operations.orders.form.fields.blIssueDate', 'B/L issue date'),
      type: 'date',
      layout: 'half',
      visibleWhen: portImport,
    },
    {
      id: 'importerName',
      label: t('freight_operations.orders.form.fields.importerName', 'Importer'),
      type: 'combobox',
      layout: 'half',
      options: config.importerOptions,
      allowCustomValues: true,
      placeholder: t('freight_operations.orders.form.fields.importerPlaceholder', 'Choose a customer or type the importer name'),
      visibleWhen: portImport,
    },
    {
      id: 'shippingLine',
      label: t('freight_operations.orders.form.fields.shippingLine', 'Shipping line'),
      type: 'combobox',
      layout: 'half',
      options: config.shippingLineOptions,
      allowCustomValues: true,
      placeholder: t('freight_operations.orders.form.fields.shippingLinePlaceholder', 'Choose or type the shipping line'),
      visibleWhen: portImport,
    },
    {
      id: 'vesselName',
      label: t('freight_operations.orders.form.fields.vesselName', 'Vessel'),
      type: 'combobox',
      layout: 'half',
      options: config.vesselOptions,
      allowCustomValues: true,
      placeholder: t('freight_operations.orders.form.fields.vesselPlaceholder', 'Choose or type the vessel'),
      visibleWhen: portImport,
    },
    {
      id: 'voyageNumber',
      label: t('freight_operations.orders.form.fields.voyageNumber', 'Voyage'),
      type: 'text',
      layout: 'half',
      visibleWhen: portImport,
    },
    {
      id: 'countryOfOrigin',
      label: t('freight_operations.orders.form.fields.countryOfOrigin', 'Country of origin'),
      type: 'combobox',
      layout: 'half',
      options: config.countryOptions,
      allowCustomValues: false,
      description: t('freight_operations.orders.form.fields.countryOfOriginHelp', 'Search by country name or ISO code.'),
      visibleWhen: portImport,
    },
    {
      id: 'portOfLoadingId',
      label: t('freight_operations.orders.form.fields.portOfLoading', 'Port of loading'),
      type: 'select',
      layout: 'half',
      options: portOptions,
      visibleWhen: portImport,
    },
    {
      id: 'portOfDischargeId',
      label: t('freight_operations.orders.form.fields.portOfDischarge', 'Port of discharge'),
      type: 'select',
      layout: 'half',
      options: portOptions,
      visibleWhen: portImport,
    },
    {
      id: 'shipmentWeightKg',
      label: t('freight_operations.orders.form.fields.shipmentWeight', 'Shipment weight (kg)'),
      type: 'number',
      layout: 'third',
      visibleWhen: portImport,
    },
    {
      id: 'includeContainerTare',
      label: t('freight_operations.orders.form.fields.includeContainerTare', 'Add container tare'),
      type: 'checkbox',
      layout: 'third',
      description: t('freight_operations.orders.form.fields.includeContainerTareHelp', 'Adds the container tare weights to the shipment weight automatically.'),
      visibleWhen: portImport,
    },
    {
      id: 'billableWeightOverrideKg',
      label: t('freight_operations.orders.form.fields.billableWeightOverride', 'Billable weight override (kg)'),
      type: 'number',
      layout: 'third',
      description: t('freight_operations.orders.form.fields.billableWeightOverrideHelp', 'When set, wins over the derived weight.'),
      visibleWhen: portImport,
    },
    {
      id: 'cargoDescription',
      label: t('freight_operations.orders.form.fields.cargoDescription', 'Cargo description'),
      type: 'text',
      required: true,
    },
    {
      id: 'cargoWeightKg',
      label: t('freight_operations.orders.form.fields.cargoWeight', 'Cargo weight (kg)'),
      type: 'number',
      layout: 'third',
    },
    {
      id: 'cargoVolumeM3',
      label: t('freight_operations.orders.form.fields.cargoVolume', 'Cargo volume (m³)'),
      type: 'number',
      layout: 'third',
    },
    {
      id: 'cargoQuantity',
      label: t('freight_operations.orders.form.fields.cargoQuantity', 'Quantity'),
      type: 'number',
      layout: 'third',
    },
    {
      id: 'cargoUnit',
      label: t('freight_operations.orders.form.fields.cargoUnit', 'Quantity unit'),
      type: 'select',
      layout: 'third',
      options: CARGO_UNIT_VALUES.map((value) => ({
        value,
        label: t(`freight_operations.orders.cargo_unit.${value}`, value),
      })),
    },
    {
      id: 'catalogProductId',
      label: t('freight_operations.orders.form.fields.catalogProduct', 'Catalog product'),
      type: 'combobox',
      layout: 'half',
      allowCustomValues: false,
      loadOptions: async (query?: string) => {
        const params: Record<string, string | number> = { pageSize: 20, sortField: 'title', sortDir: 'asc' }
        if (query?.trim()) params.search = query.trim()
        const data = await fetchCrudList<{ id: string; title?: string | null; sku?: string | null }>('catalog/products', params)
        return (data?.items ?? []).map((product) => ({
          value: product.id,
          label: [product.sku, product.title].filter(Boolean).join(' — '),
        }))
      },
      resolveLabel: async (value: string) => {
        if (!value) return ''
        const data = await fetchCrudList<{ id: string; title?: string | null; sku?: string | null }>('catalog/products', {
          ids: value,
          pageSize: 1,
        })
        const product = data?.items?.[0]
        return product ? [product.sku, product.title].filter(Boolean).join(' — ') : value
      },
    },
    {
      id: 'packageCount',
      label: t('freight_operations.orders.form.fields.packageCount', 'Packages'),
      type: 'number',
      layout: 'third',
    },
    {
      id: 'cargoHazardous',
      label: t('freight_operations.orders.form.fields.cargoHazardous', 'Hazardous cargo'),
      type: 'checkbox',
      layout: 'third',
    },
    {
      id: 'cargoRefrigerated',
      label: t('freight_operations.orders.form.fields.cargoRefrigerated', 'Refrigerated cargo'),
      type: 'checkbox',
      layout: 'third',
    },
    {
      id: 'temperatureMinC',
      label: t('freight_operations.orders.form.fields.temperatureMin', 'Temperature min (°C)'),
      type: 'number',
      layout: 'third',
      visibleWhen: { field: 'cargoRefrigerated', equals: true },
    },
    {
      id: 'temperatureMaxC',
      label: t('freight_operations.orders.form.fields.temperatureMax', 'Temperature max (°C)'),
      type: 'number',
      layout: 'third',
      visibleWhen: { field: 'cargoRefrigerated', equals: true },
    },
    {
      id: 'pickupLocation',
      label: t('freight_operations.orders.form.fields.pickupLocation', 'Pickup location'),
      type: 'custom',
      required: true,
      layout: 'half',
      component: ({ id, value, setValue, values, setFormValue, disabled }) => (
        <OrderLocationField
          id={id}
          value={typeof value === 'string' ? value : ''}
          onChange={(next) => setValue(next)}
          latitude={textOf(values?.pickupLatitude)}
          longitude={textOf(values?.pickupLongitude)}
          onCoordinatesChange={(latitude, longitude) => {
            setFormValue?.('pickupLatitude', latitude)
            setFormValue?.('pickupLongitude', longitude)
          }}
          suggestions={config.pickupSuggestions}
          placeholder={t('freight_operations.orders.form.fields.locationPlaceholder', 'City, port or address')}
          disabled={disabled}
        />
      ),
    },
    {
      id: 'dropoffLocation',
      label: t('freight_operations.orders.form.fields.dropoffLocation', 'Drop-off location'),
      type: 'custom',
      required: true,
      layout: 'half',
      component: ({ id, value, setValue, values, setFormValue, disabled }) => (
        <OrderLocationField
          id={id}
          value={typeof value === 'string' ? value : ''}
          onChange={(next) => setValue(next)}
          latitude={textOf(values?.dropoffLatitude)}
          longitude={textOf(values?.dropoffLongitude)}
          onCoordinatesChange={(latitude, longitude) => {
            setFormValue?.('dropoffLatitude', latitude)
            setFormValue?.('dropoffLongitude', longitude)
          }}
          suggestions={config.dropoffSuggestions}
          placeholder={t('freight_operations.orders.form.fields.locationPlaceholder', 'City, port or address')}
          disabled={disabled}
        />
      ),
    },
    {
      id: 'requestedPickupAt',
      label: t('freight_operations.orders.form.fields.requestedPickup', 'Requested pickup'),
      type: 'datetime-local',
      layout: 'half',
    },
    {
      id: 'requestedDeliveryAt',
      label: t('freight_operations.orders.form.fields.requestedDelivery', 'Requested delivery'),
      type: 'datetime-local',
      layout: 'half',
    },
    {
      id: 'truckTypeRequired',
      label: t('freight_operations.orders.form.fields.truckType', 'Truck type'),
      type: 'select',
      options: TRUCK_TYPE_VALUES.map((value) => ({
        value,
        label: t(`freight_operations.orders.truck_type.${value}`, value),
      })),
    },
    {
      id: 'agreedAmountNet',
      label: t('freight_operations.orders.form.fields.agreedAmount', 'Agreed amount (net, of VAT)'),
      type: 'number',
      required: true,
      layout: 'half',
    },
    {
      id: 'currencyCode',
      label: t('freight_operations.orders.form.fields.currency', 'Currency'),
      type: 'text',
      layout: 'half',
    },
    {
      id: 'adjustmentAmountNet',
      label: t('freight_operations.orders.form.fields.adjustment', 'Adjustment (signed, net)'),
      type: 'number',
      layout: 'half',
    },
    {
      id: 'vatRate',
      label: t('freight_operations.orders.form.fields.vatRate', 'VAT rate (%)'),
      type: 'number',
      layout: 'half',
    },
    {
      id: 'adjustmentNote',
      label: t('freight_operations.orders.form.fields.adjustmentNote', 'Adjustment note'),
      type: 'text',
    },
    {
      id: 'notes',
      label: t('freight_operations.orders.form.fields.notes', 'Notes'),
      type: 'textarea',
    },
    ]
  }, [config, customerOptions, portOptions, t])
}

function useOrderGroups(t: Translate): CrudFormGroup[] {
  return React.useMemo<CrudFormGroup[]>(() => [
    {
      id: 'extraction',
      title: t('freight_operations.orders.form.groups.extraction', 'Document extraction'),
      column: 1,
      fields: ['documentExtraction'],
    },
    {
      id: 'customer',
      title: t('freight_operations.orders.form.groups.customer', 'Customer'),
      column: 1,
      fields: ['orderType', 'customerId'],
    },
    {
      id: 'cargo',
      title: t('freight_operations.orders.form.groups.cargo', 'Cargo'),
      column: 2,
      fields: [
        'cargoDescription', 'cargoWeightKg', 'cargoVolumeM3', 'cargoQuantity', 'cargoUnit',
        'cargoHazardous', 'cargoRefrigerated', 'temperatureMinC', 'temperatureMaxC',
      ],
    },
    {
      id: 'route',
      title: t('freight_operations.orders.form.groups.route', 'Route and schedule'),
      column: 1,
      fields: [
        'blNumber', 'blIssueDate', 'importerName', 'shippingLine', 'vesselName', 'voyageNumber',
        'countryOfOrigin', 'portOfLoadingId', 'portOfDischargeId', 'shipmentWeightKg',
        'includeContainerTare', 'billableWeightOverrideKg',
        'pickupLocation', 'dropoffLocation', 'requestedPickupAt', 'requestedDeliveryAt', 'truckTypeRequired',
      ],
    },
    {
      id: 'pricing',
      title: t('freight_operations.orders.form.groups.pricing', 'Pricing'),
      column: 2,
      fields: ['agreedAmountNet', 'currencyCode', 'adjustmentAmountNet', 'vatRate', 'adjustmentNote'],
    },
    {
      id: 'notes',
      title: t('freight_operations.orders.form.groups.notes', 'Notes'),
      column: 1,
      fields: ['notes'],
    },
  ], [t])
}

function useOrderFormOptions() {
  const locale = useLocale()
  const { customers, options: customerOptions, toSnapshot } = useCustomerOptions()
  const { options: portOptions, ports, byId: portsById } = usePortOptions()
  const { suggestions } = useOrderFieldSuggestions()
  const countryOptions = React.useMemo<FieldOption[]>(
    () => buildCountryOptions({ locale, priority: IMPORT_ORIGIN_PRIORITY }).map((option) => ({
      value: option.code,
      label: `${option.label} (${option.code})`,
    })),
    [locale],
  )
  const importerOptions = React.useMemo<FieldOption[]>(
    () => toFieldOptions(uniqueStrings([...customers.map((customer) => customer.displayName), ...suggestions.importers])),
    [customers, suggestions.importers],
  )
  const shippingLineOptions = React.useMemo<FieldOption[]>(
    () => toFieldOptions(uniqueStrings([...SHIPPING_LINE_SUGGESTIONS, ...suggestions.shippingLines])),
    [suggestions.shippingLines],
  )
  const vesselOptions = React.useMemo<FieldOption[]>(
    () => toFieldOptions(uniqueStrings(suggestions.vesselNames)),
    [suggestions.vesselNames],
  )
  const pickupSuggestions = React.useMemo(
    () => uniqueStrings([...LOCATION_CITY_SUGGESTIONS, ...suggestions.pickupLocations]),
    [suggestions.pickupLocations],
  )
  const dropoffSuggestions = React.useMemo(
    () => uniqueStrings([...LOCATION_CITY_SUGGESTIONS, ...suggestions.dropoffLocations]),
    [suggestions.dropoffLocations],
  )
  const fieldConfig = React.useMemo<OrderFieldConfig>(() => ({
    ports,
    customers,
    countryOptions,
    importerOptions,
    shippingLineOptions,
    vesselOptions,
    pickupSuggestions,
    dropoffSuggestions,
  }), [
    ports,
    customers,
    countryOptions,
    importerOptions,
    shippingLineOptions,
    vesselOptions,
    pickupSuggestions,
    dropoffSuggestions,
  ])
  return { customerOptions, toSnapshot, portOptions, portsById, fieldConfig }
}

export function OrderCreateForm() {
  const t = useT()
  const { customerOptions, toSnapshot, portOptions, portsById, fieldConfig } = useOrderFormOptions()
  const fields = useOrderFields(t, customerOptions, portOptions, fieldConfig)
  const groups = useOrderGroups(t)
  const successRedirect = React.useMemo(
    () => withFlash(LIST_HREF, t('freight_operations.orders.form.flash.saved', 'Order saved.'), 'success'),
    [t],
  )

  return (
    <CrudForm<OrderFormValues>
      title={t('freight_operations.orders.form.create.title', 'New land transportation order')}
      titleHeadingLevel={1}
      backHref={LIST_HREF}
      entityId={ENTITY_ID}
      fields={fields}
      groups={groups}
      initialValues={buildOrderFormDefaults()}
      submitLabel={t('freight_operations.orders.form.create.submit', 'Create order')}
      cancelHref={LIST_HREF}
      successRedirect={successRedirect}
      onSubmit={async (values) => {
        await createCrud(RESOURCE, toOrderPayload(values, toSnapshot(values.customerId), t, portsById))
      }}
    />
  )
}

export function OrderEditForm({ id }: { id: string }) {
  const t = useT()
  const { customerOptions, toSnapshot, portOptions, portsById, fieldConfig } = useOrderFormOptions()
  const fields = useOrderFields(t, customerOptions, portOptions, fieldConfig)
  const groups = useOrderGroups(t)
  const [initial, setInitial] = React.useState<OrderFormValues | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [notFound, setNotFound] = React.useState(false)

  React.useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      setNotFound(false)
      try {
        const data = await fetchCrudList<FreightOrderRow>(RESOURCE, { ids: String(id), pageSize: 1 })
        const item = data?.items?.[0]
        if (!item) {
          if (!cancelled) setNotFound(true)
          return
        }
        if (!cancelled) setInitial(toOrderFormValues(item))
      } catch (caught: unknown) {
        if (!cancelled) {
          if ((caught as { status?: number }).status === 404) {
            setNotFound(true)
          } else {
            setError(caught instanceof Error && caught.message
              ? caught.message
              : t('freight_operations.orders.form.error.load', 'Could not load the order.'))
          }
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [id, t])

  const successRedirect = React.useMemo(
    () => withFlash(LIST_HREF, t('freight_operations.orders.form.flash.saved', 'Order saved.'), 'success'),
    [t],
  )
  const deleteRedirect = React.useMemo(
    () => withFlash(LIST_HREF, t('freight_operations.orders.form.flash.deleted', 'Order deleted.'), 'success'),
    [t],
  )

  if (notFound) {
    return (
      <RecordNotFoundState
        label={t('freight_operations.orders.form.error.notFound', 'Order not found.')}
        backHref={LIST_HREF}
        backLabel={t('freight_operations.orders.actions.backToList', 'Back to orders')}
      />
    )
  }

  if (error) return <ErrorMessage label={error} />

  return (
    <CrudForm<OrderFormValues>
      title={t('freight_operations.orders.form.edit.title', 'Edit land transportation order')}
      titleHeadingLevel={1}
      backHref={LIST_HREF}
      entityId={ENTITY_ID}
      fields={fields}
      groups={groups}
      initialValues={initial ?? buildOrderFormDefaults(id)}
      submitLabel={t('freight_operations.orders.form.edit.submit', 'Save changes')}
      cancelHref={LIST_HREF}
      successRedirect={successRedirect}
      deleteRedirect={deleteRedirect}
      isLoading={loading}
      loadingMessage={t('freight_operations.orders.form.loading', 'Loading order…')}
      onSubmit={async (values) => {
        await updateCrud(RESOURCE, { id, ...toOrderPayload(values, toSnapshot(values.customerId), t, portsById) })
      }}
      onDelete={async () => {
        await deleteCrud(RESOURCE, id)
      }}
    />
  )
}
