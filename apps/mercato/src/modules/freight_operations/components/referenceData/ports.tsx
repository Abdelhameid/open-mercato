"use client"

import * as React from 'react'
import type { LegacyColumnDef as ColumnDef } from '@tanstack/react-table/legacy'
import { Badge } from '@open-mercato/ui/primitives/badge'
import type { CrudField, CrudFormGroup } from '@open-mercato/ui/backend/CrudForm'
import { useT } from '@open-mercato/shared/lib/i18n/context'
import { PORT_TYPE_FALLBACKS, PORT_TYPE_VALUES } from '../../lib/freightEnums'
import { formatFreightDate } from '../freightOptions'
import type { ReferenceRow, ReferenceValues } from './ReferenceDataForm'

export const PORTS_HREF = '/backend/freight/ports'
export const PORTS_RESOURCE = 'freight_operations/ports'
export const PORTS_ENTITY_ID = 'freight_operations:freight_port'

export type PortFormValues = ReferenceValues & {
  code: string
  name: string
  nameAr: string
  countryCode: string
  city: string
  unLocode: string
  portType: string
  isActive: boolean
  notes: string
}

export const PORT_FORM_DEFAULTS: PortFormValues = {
  code: '',
  name: '',
  nameAr: '',
  countryCode: 'SA',
  city: '',
  unLocode: '',
  portType: 'sea',
  isActive: true,
  notes: '',
  updatedAt: null,
}

function textOf(value: unknown): string {
  return value === null || value === undefined ? '' : String(value)
}

export function toPortFormValues(row: ReferenceRow): PortFormValues {
  return {
    id: row.id,
    code: textOf(row.code),
    name: textOf(row.name),
    nameAr: textOf(row.name_ar),
    countryCode: textOf(row.country_code) || 'SA',
    city: textOf(row.city),
    unLocode: textOf(row.un_locode),
    portType: textOf(row.port_type) || 'sea',
    isActive: row.is_active !== false,
    notes: textOf(row.notes),
    updatedAt: (row.updatedAt as string | null | undefined) ?? (row.updated_at as string | null | undefined) ?? null,
  }
}

function optional(value: string): string | null {
  return value.trim().length ? value.trim() : null
}

export function toPortPayload(values: PortFormValues): Record<string, unknown> {
  return {
    code: values.code.trim().toUpperCase(),
    name: values.name.trim(),
    nameAr: optional(values.nameAr),
    countryCode: values.countryCode.trim().toUpperCase(),
    city: optional(values.city),
    unLocode: optional(values.unLocode),
    portType: values.portType,
    isActive: values.isActive,
    notes: optional(values.notes),
  }
}

export function usePortFields(): CrudField[] {
  const t = useT()
  return React.useMemo(() => [
    {
      id: 'code',
      label: t('freight_operations.ports.fields.code', 'Port code'),
      type: 'text',
      required: true,
      layout: 'half',
      description: t('freight_operations.ports.fields.codeHelp', 'Short uppercase code used on orders, e.g. JED.'),
    },
    {
      id: 'name',
      label: t('freight_operations.ports.fields.name', 'Name'),
      type: 'text',
      required: true,
      layout: 'half',
    },
    {
      id: 'nameAr',
      label: t('freight_operations.ports.fields.nameAr', 'Arabic name'),
      type: 'text',
      layout: 'half',
    },
    {
      id: 'countryCode',
      label: t('freight_operations.ports.fields.country', 'Country code'),
      type: 'text',
      required: true,
      layout: 'half',
      description: t('freight_operations.ports.fields.countryHelp', 'Two-letter ISO country code.'),
    },
    {
      id: 'city',
      label: t('freight_operations.ports.fields.city', 'City'),
      type: 'text',
      layout: 'half',
    },
    {
      id: 'unLocode',
      label: t('freight_operations.ports.fields.unLocode', 'UN/LOCODE'),
      type: 'text',
      layout: 'half',
    },
    {
      id: 'portType',
      label: t('freight_operations.ports.fields.type', 'Port type'),
      type: 'select',
      layout: 'half',
      options: PORT_TYPE_VALUES.map((value) => ({
        value,
        label: t(`freight_operations.ports.type.${value}`, PORT_TYPE_FALLBACKS[value] ?? value),
      })),
    },
    {
      id: 'isActive',
      label: t('freight_operations.ports.fields.active', 'Active'),
      type: 'checkbox',
      layout: 'half',
    },
    {
      id: 'notes',
      label: t('freight_operations.ports.fields.notes', 'Notes'),
      type: 'textarea',
      rows: 3,
    },
  ], [t])
}

export function usePortGroups(): CrudFormGroup[] {
  const t = useT()
  return React.useMemo(() => [{
    id: 'port',
    title: t('freight_operations.ports.form.group', 'Port'),
    fields: ['code', 'name', 'nameAr', 'countryCode', 'city', 'unLocode', 'portType', 'isActive', 'notes'],
  }], [t])
}

export function usePortColumns(): ColumnDef<ReferenceRow>[] {
  const t = useT()
  return React.useMemo(() => [
    {
      accessorKey: 'code',
      header: t('freight_operations.ports.columns.code', 'Code'),
      cell: ({ row }) => <span className="font-medium">{String(row.original.code ?? '')}</span>,
      meta: { priority: 1 },
    },
    {
      accessorKey: 'name',
      header: t('freight_operations.ports.columns.name', 'Port'),
      meta: { priority: 1 },
    },
    {
      accessorKey: 'country_code',
      header: t('freight_operations.ports.columns.country', 'Country'),
      meta: { priority: 2 },
    },
    {
      accessorKey: 'city',
      header: t('freight_operations.ports.columns.city', 'City'),
      meta: { priority: 2 },
    },
    {
      accessorKey: 'port_type',
      header: t('freight_operations.ports.columns.type', 'Type'),
      cell: ({ row }) => {
        const value = String(row.original.port_type ?? '')
        return t(`freight_operations.ports.type.${value}`, PORT_TYPE_FALLBACKS[value] ?? value)
      },
      meta: { priority: 2 },
    },
    {
      id: 'isActive',
      header: t('freight_operations.ports.columns.active', 'Active'),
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
