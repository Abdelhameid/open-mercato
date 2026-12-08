"use client"

import * as React from 'react'
import type { LegacyColumnDef as ColumnDef } from '@tanstack/react-table/legacy'
import { Badge } from '@open-mercato/ui/primitives/badge'
import type { CrudField, CrudFormGroup } from '@open-mercato/ui/backend/CrudForm'
import { fetchCrudList } from '@open-mercato/ui/backend/utils/crud'
import { useT } from '@open-mercato/shared/lib/i18n/context'
import { formatFreightDate } from '../freightOptions'
import type { ReferenceRow, ReferenceValues } from './ReferenceDataForm'

export const CARRIERS_HREF = '/backend/freight/carriers'
export const CARRIERS_RESOURCE = 'freight_operations/carriers'
export const CARRIERS_ENTITY_ID = 'freight_operations:freight_carrier'

export type CarrierFormValues = ReferenceValues & {
  code: string
  name: string
  nameAr: string
  apVendorId: string
  vatNumber: string
  crNumber: string
  contactName: string
  phone: string
  email: string
  isActive: boolean
  notes: string
}

export const CARRIER_FORM_DEFAULTS: CarrierFormValues = {
  code: '',
  name: '',
  nameAr: '',
  apVendorId: '',
  vatNumber: '',
  crNumber: '',
  contactName: '',
  phone: '',
  email: '',
  isActive: true,
  notes: '',
  updatedAt: null,
}

function textOf(value: unknown): string {
  return value === null || value === undefined ? '' : String(value)
}

export function toCarrierFormValues(row: ReferenceRow): CarrierFormValues {
  return {
    id: row.id,
    code: textOf(row.code),
    name: textOf(row.name),
    nameAr: textOf(row.name_ar),
    apVendorId: textOf(row.ap_vendor_id),
    vatNumber: textOf(row.vat_number),
    crNumber: textOf(row.cr_number),
    contactName: textOf(row.contact_name),
    phone: textOf(row.phone),
    email: textOf(row.email),
    isActive: row.is_active !== false,
    notes: textOf(row.notes),
    updatedAt: (row.updatedAt as string | null | undefined) ?? (row.updated_at as string | null | undefined) ?? null,
  }
}

function optional(value: string): string | null {
  return value.trim().length ? value.trim() : null
}

export function toCarrierPayload(values: CarrierFormValues): Record<string, unknown> {
  return {
    code: values.code.trim().toUpperCase(),
    name: values.name.trim(),
    nameAr: optional(values.nameAr),
    apVendorId: optional(values.apVendorId),
    vatNumber: optional(values.vatNumber),
    crNumber: optional(values.crNumber),
    contactName: optional(values.contactName),
    phone: optional(values.phone),
    email: optional(values.email),
    isActive: values.isActive,
    notes: optional(values.notes),
  }
}

export function useCarrierFields(): CrudField[] {
  const t = useT()
  return React.useMemo(() => [
    {
      id: 'code',
      label: t('freight_operations.carriers.fields.code', 'Code'),
      type: 'text',
      required: true,
      layout: 'half',
    },
    {
      id: 'name',
      label: t('freight_operations.carriers.fields.name', 'Carrier'),
      type: 'text',
      required: true,
      layout: 'half',
    },
    {
      id: 'nameAr',
      label: t('freight_operations.carriers.fields.nameAr', 'Arabic name'),
      type: 'text',
      layout: 'half',
    },
    {
      id: 'apVendorId',
      label: t('freight_operations.carriers.fields.apVendor', 'AP vendor'),
      type: 'combobox',
      layout: 'half',
      allowCustomValues: false,
      description: t('freight_operations.carriers.fields.apVendorHelp', 'The vendor used for carrier bills at order close.'),
      loadOptions: async (query?: string) => {
        const params: Record<string, string | number> = { pageSize: 20 }
        if (query?.trim()) params.search = query.trim()
        const data = await fetchCrudList<{ id: string; code?: string | null; name?: string | null }>('financial/ap/vendors', params)
        return (data?.items ?? []).map((vendor) => ({
          value: vendor.id,
          label: [vendor.code, vendor.name].filter(Boolean).join(' — '),
        }))
      },
      resolveLabel: async (value: string) => {
        if (!value) return ''
        try {
          const data = await fetchCrudList<{ id: string; code?: string | null; name?: string | null }>('financial/ap/vendors', {
            ids: value,
            pageSize: 1,
          })
          const vendor = data?.items?.[0]
          return vendor ? [vendor.code, vendor.name].filter(Boolean).join(' — ') : value
        } catch {
          return value
        }
      },
    },
    {
      id: 'vatNumber',
      label: t('freight_operations.carriers.fields.vatNumber', 'VAT number'),
      type: 'text',
      layout: 'half',
    },
    {
      id: 'crNumber',
      label: t('freight_operations.carriers.fields.crNumber', 'CR number'),
      type: 'text',
      layout: 'half',
    },
    {
      id: 'contactName',
      label: t('freight_operations.carriers.fields.contact', 'Contact name'),
      type: 'text',
      layout: 'half',
    },
    {
      id: 'phone',
      label: t('freight_operations.carriers.fields.phone', 'Phone'),
      type: 'text',
      layout: 'half',
    },
    {
      id: 'email',
      label: t('freight_operations.carriers.fields.email', 'Email'),
      type: 'text',
      layout: 'half',
    },
    {
      id: 'isActive',
      label: t('freight_operations.carriers.fields.active', 'Active'),
      type: 'checkbox',
      layout: 'half',
    },
    {
      id: 'notes',
      label: t('freight_operations.carriers.fields.notes', 'Notes'),
      type: 'textarea',
      rows: 3,
    },
  ], [t])
}

export function useCarrierGroups(): CrudFormGroup[] {
  const t = useT()
  return React.useMemo(() => [{
    id: 'carrier',
    title: t('freight_operations.carriers.form.group', 'Carrier'),
    fields: ['code', 'name', 'nameAr', 'apVendorId', 'vatNumber', 'crNumber', 'contactName', 'phone', 'email', 'isActive', 'notes'],
  }], [t])
}

export function useCarrierColumns(): ColumnDef<ReferenceRow>[] {
  const t = useT()
  return React.useMemo(() => [
    {
      accessorKey: 'code',
      header: t('freight_operations.carriers.columns.code', 'Code'),
      cell: ({ row }) => <span className="font-medium">{String(row.original.code ?? '')}</span>,
      meta: { priority: 1 },
    },
    {
      accessorKey: 'name',
      header: t('freight_operations.carriers.columns.name', 'Carrier'),
      meta: { priority: 1 },
    },
    {
      accessorKey: 'vat_number',
      header: t('freight_operations.carriers.columns.vat', 'VAT number'),
      meta: { priority: 2 },
    },
    {
      id: 'apVendor',
      header: t('freight_operations.carriers.columns.apVendor', 'AP vendor'),
      enableSorting: false,
      cell: ({ row }) => {
        const snapshot = row.original.ap_vendor_snapshot as Record<string, unknown> | null | undefined
        const label = snapshot ? [snapshot.code, snapshot.name].filter(Boolean).join(' — ') : ''
        return label || (row.original.ap_vendor_id ? String(row.original.ap_vendor_id) : '—')
      },
      meta: { priority: 2 },
    },
    {
      id: 'isActive',
      header: t('freight_operations.carriers.columns.active', 'Active'),
      enableSorting: false,
      cell: ({ row }) => (
        <Badge variant={row.original.is_active === false ? 'secondary' : 'default'}>
          {row.original.is_active === false
            ? t('freight_operations.reference_data.status.inactive', 'Inactive')
            : t('freight_operations.reference_data.status.active', 'Active')}
        </Badge>
      ),
      meta: { priority: 3 },
    },
    {
      accessorKey: 'updated_at',
      header: t('freight_operations.reference_data.columns.updated', 'Updated'),
      cell: ({ row }) => formatFreightDate(row.original.updated_at as string | null | undefined),
      meta: { priority: 3 },
    },
  ], [t])
}
