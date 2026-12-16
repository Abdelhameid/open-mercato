"use client"

import * as React from 'react'
import type { LegacyColumnDef as ColumnDef } from '@tanstack/react-table/legacy'
import { Badge } from '@open-mercato/ui/primitives/badge'
import type { CrudField, CrudFormGroup } from '@open-mercato/ui/backend/CrudForm'
import { useT } from '@open-mercato/shared/lib/i18n/context'
import { formatFreightDate } from '../freightOptions'
import type { ReferenceRow, ReferenceValues } from './ReferenceDataForm'

export const CONTAINER_TYPES_HREF = '/backend/freight/container-types'
export const CONTAINER_TYPES_RESOURCE = 'freight_operations/container-types'
export const CONTAINER_TYPES_ENTITY_ID = 'freight_operations:freight_container_type'

export type ContainerTypeFormValues = ReferenceValues & {
  code: string
  name: string
  isoCode: string
  teu: string
  tareWeightKg: string
  maxGrossWeightKg: string
  isActive: boolean
  sortOrder: string
}

export const CONTAINER_TYPE_FORM_DEFAULTS: ContainerTypeFormValues = {
  code: '',
  name: '',
  isoCode: '',
  teu: '',
  tareWeightKg: '0',
  maxGrossWeightKg: '',
  isActive: true,
  sortOrder: '0',
  updatedAt: null,
}

function textOf(value: unknown): string {
  return value === null || value === undefined ? '' : String(value)
}

export function toContainerTypeFormValues(row: ReferenceRow): ContainerTypeFormValues {
  return {
    id: row.id,
    code: textOf(row.code),
    name: textOf(row.name),
    isoCode: textOf(row.iso_code),
    teu: textOf(row.teu),
    tareWeightKg: textOf(row.tare_weight_kg) || '0',
    maxGrossWeightKg: textOf(row.max_gross_weight_kg),
    isActive: row.is_active !== false,
    sortOrder: textOf(row.sort_order) || '0',
    updatedAt: (row.updatedAt as string | null | undefined) ?? (row.updated_at as string | null | undefined) ?? null,
  }
}

function optional(value: unknown): string | null {
  const text = textOf(value).trim()
  return text.length ? text : null
}

export function toContainerTypePayload(values: ContainerTypeFormValues): Record<string, unknown> {
  const tareWeightKg = textOf(values.tareWeightKg).trim()
  const sortOrder = textOf(values.sortOrder).trim()
  return {
    code: values.code.trim().toUpperCase(),
    name: values.name.trim(),
    isoCode: optional(values.isoCode),
    teu: optional(values.teu),
    tareWeightKg: tareWeightKg || '0',
    maxGrossWeightKg: optional(values.maxGrossWeightKg),
    isActive: values.isActive,
    sortOrder: sortOrder ? Number.parseInt(sortOrder, 10) : 0,
  }
}

export function useContainerTypeFields(): CrudField[] {
  const t = useT()
  return React.useMemo(() => [
    {
      id: 'code',
      label: t('freight_operations.container_types.fields.code', 'Code'),
      type: 'text',
      required: true,
      layout: 'half',
      description: t('freight_operations.container_types.fields.codeHelp', 'For example 20GP, 40GP, 40HC.'),
    },
    {
      id: 'name',
      label: t('freight_operations.container_types.fields.name', 'Name'),
      type: 'text',
      required: true,
      layout: 'half',
    },
    {
      id: 'isoCode',
      label: t('freight_operations.container_types.fields.isoCode', 'ISO type code'),
      type: 'text',
      layout: 'half',
    },
    {
      id: 'teu',
      label: t('freight_operations.container_types.fields.teu', 'TEU'),
      type: 'number',
      layout: 'half',
    },
    {
      id: 'tareWeightKg',
      label: t('freight_operations.container_types.fields.tare', 'Tare weight (kg)'),
      type: 'number',
      required: true,
      layout: 'half',
      description: t('freight_operations.container_types.fields.tareHelp', 'Added to the shipment weight when the order includes tare.'),
    },
    {
      id: 'maxGrossWeightKg',
      label: t('freight_operations.container_types.fields.maxGross', 'Max gross weight (kg)'),
      type: 'number',
      layout: 'half',
    },
    {
      id: 'sortOrder',
      label: t('freight_operations.container_types.fields.sortOrder', 'Sort order'),
      type: 'number',
      layout: 'half',
    },
    {
      id: 'isActive',
      label: t('freight_operations.container_types.fields.active', 'Active'),
      type: 'checkbox',
      layout: 'half',
    },
  ], [t])
}

export function useContainerTypeGroups(): CrudFormGroup[] {
  const t = useT()
  return React.useMemo(() => [{
    id: 'containerType',
    title: t('freight_operations.container_types.form.group', 'Container type'),
    fields: ['code', 'name', 'isoCode', 'teu', 'tareWeightKg', 'maxGrossWeightKg', 'sortOrder', 'isActive'],
  }], [t])
}

export function useContainerTypeColumns(): ColumnDef<ReferenceRow>[] {
  const t = useT()
  return React.useMemo(() => [
    {
      accessorKey: 'code',
      header: t('freight_operations.container_types.columns.code', 'Code'),
      cell: ({ row }) => <span className="font-medium">{String(row.original.code ?? '')}</span>,
      meta: { priority: 1 },
    },
    {
      accessorKey: 'name',
      header: t('freight_operations.container_types.columns.name', 'Type'),
      meta: { priority: 1 },
    },
    {
      accessorKey: 'tare_weight_kg',
      header: t('freight_operations.container_types.columns.tare', 'Tare (kg)'),
      meta: { priority: 2 },
    },
    {
      accessorKey: 'max_gross_weight_kg',
      header: t('freight_operations.container_types.columns.maxGross', 'Max gross (kg)'),
      meta: { priority: 2 },
    },
    {
      id: 'isActive',
      header: t('freight_operations.container_types.columns.active', 'Active'),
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
