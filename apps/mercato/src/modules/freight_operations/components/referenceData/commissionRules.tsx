"use client"

import * as React from 'react'
import type { LegacyColumnDef as ColumnDef } from '@tanstack/react-table/legacy'
import { Badge } from '@open-mercato/ui/primitives/badge'
import type { CrudField, CrudFormGroup } from '@open-mercato/ui/backend/CrudForm'
import { useT } from '@open-mercato/shared/lib/i18n/context'
import { COMMISSION_BASES, ORDER_LEG_TYPES } from '../../data/entities'
import { formatFreightAmount, formatFreightDate } from '../freightOptions'
import type { ReferenceRow, ReferenceValues } from './ReferenceDataForm'

export const COMMISSION_RULES_HREF = '/backend/freight/commission-rules'
export const COMMISSION_RULES_RESOURCE = 'freight_operations/commission-rules'
export const COMMISSION_RULES_ENTITY_ID = 'freight_operations:freight_commission_rule'

export type CommissionRuleFormValues = ReferenceValues & {
  code: string
  name: string
  basis: string
  rateAmount: string
  minimumAmount: string
  maximumAmount: string
  currencyCode: string
  priority: string
  legType: string
  originText: string
  destinationText: string
  isActive: boolean
}

export const COMMISSION_RULE_FORM_DEFAULTS: CommissionRuleFormValues = {
  code: '',
  name: '',
  basis: 'per_movement',
  rateAmount: '',
  minimumAmount: '',
  maximumAmount: '',
  currencyCode: 'SAR',
  priority: '100',
  legType: 'any',
  originText: '',
  destinationText: '',
  isActive: true,
  updatedAt: null,
}

function textOf(value: unknown): string {
  return value === null || value === undefined ? '' : String(value)
}

export function toCommissionRuleFormValues(row: ReferenceRow): CommissionRuleFormValues {
  return {
    id: row.id,
    code: textOf(row.code),
    name: textOf(row.name),
    basis: textOf(row.basis) || 'per_movement',
    rateAmount: textOf(row.rate_amount),
    minimumAmount: textOf(row.minimum_amount),
    maximumAmount: textOf(row.maximum_amount),
    currencyCode: textOf(row.currency_code) || 'SAR',
    priority: textOf(row.priority) || '100',
    legType: textOf(row.leg_type) || 'any',
    originText: textOf(row.origin_text),
    destinationText: textOf(row.destination_text),
    isActive: row.is_active !== false,
    updatedAt: (row.updatedAt as string | null | undefined) ?? (row.updated_at as string | null | undefined) ?? null,
  }
}

function optional(value: unknown): string | null {
  const text = textOf(value).trim()
  return text.length ? text : null
}

export function toCommissionRulePayload(values: CommissionRuleFormValues): Record<string, unknown> {
  const rateAmount = textOf(values.rateAmount).trim()
  const priority = textOf(values.priority).trim()
  return {
    code: values.code.trim().toUpperCase(),
    name: values.name.trim(),
    basis: values.basis,
    rateAmount: rateAmount || '0',
    minimumAmount: optional(values.minimumAmount),
    maximumAmount: optional(values.maximumAmount),
    currencyCode: values.currencyCode.trim().toUpperCase() || 'SAR',
    priority: priority ? Number.parseInt(priority, 10) : 100,
    legType: values.legType === 'any' ? null : values.legType,
    originText: optional(values.originText),
    destinationText: optional(values.destinationText),
    isActive: values.isActive,
  }
}

export function useCommissionRuleFields(): CrudField[] {
  const t = useT()
  return React.useMemo(() => [
    {
      id: 'code',
      label: t('freight_operations.commission_rules.fields.code', 'Code'),
      type: 'text',
      required: true,
      layout: 'half',
    },
    {
      id: 'name',
      label: t('freight_operations.commission_rules.fields.name', 'Name'),
      type: 'text',
      required: true,
      layout: 'half',
    },
    {
      id: 'basis',
      label: t('freight_operations.commission_rules.fields.basis', 'Basis'),
      type: 'select',
      required: true,
      layout: 'half',
      options: COMMISSION_BASES.map((value) => ({
        value,
        label: t(`freight_operations.commission_rules.basis.${value}`, value.replaceAll('_', ' ')),
      })),
    },
    {
      id: 'rateAmount',
      label: t('freight_operations.commission_rules.fields.rate', 'Rate'),
      type: 'number',
      required: true,
      layout: 'half',
      description: t('freight_operations.commission_rules.fields.rateHelp', 'Amount per unit, or a percentage for percentage-of-revenue rules.'),
    },
    {
      id: 'currencyCode',
      label: t('freight_operations.commission_rules.fields.currency', 'Currency'),
      type: 'text',
      layout: 'half',
    },
    {
      id: 'priority',
      label: t('freight_operations.commission_rules.fields.priority', 'Priority'),
      type: 'number',
      layout: 'half',
      description: t('freight_operations.commission_rules.fields.priorityHelp', 'Lower wins ties after specificity.'),
    },
    {
      id: 'minimumAmount',
      label: t('freight_operations.commission_rules.fields.minimum', 'Minimum amount'),
      type: 'number',
      layout: 'half',
    },
    {
      id: 'maximumAmount',
      label: t('freight_operations.commission_rules.fields.maximum', 'Maximum amount'),
      type: 'number',
      layout: 'half',
    },
    {
      id: 'legType',
      label: t('freight_operations.commission_rules.fields.legType', 'Leg type'),
      type: 'select',
      layout: 'half',
      options: [
        { value: 'any', label: t('freight_operations.commission_rules.fields.anyLeg', 'Any leg') },
        ...ORDER_LEG_TYPES.map((value) => ({
          value,
          label: t(`freight_operations.commission_rules.leg_type.${value}`, value.replaceAll('_', ' ')),
        })),
      ],
    },
    {
      id: 'isActive',
      label: t('freight_operations.commission_rules.fields.active', 'Active'),
      type: 'checkbox',
      layout: 'half',
    },
    {
      id: 'originText',
      label: t('freight_operations.commission_rules.fields.origin', 'Origin match'),
      type: 'text',
      layout: 'half',
      description: t('freight_operations.commission_rules.fields.originHelp', 'Optional exact match; leave empty for any origin.'),
    },
    {
      id: 'destinationText',
      label: t('freight_operations.commission_rules.fields.destination', 'Destination match'),
      type: 'text',
      layout: 'half',
    },
  ], [t])
}

export function useCommissionRuleGroups(): CrudFormGroup[] {
  const t = useT()
  return React.useMemo(() => [{
    id: 'rule',
    title: t('freight_operations.commission_rules.form.group', 'Commission rule'),
    fields: [
      'code', 'name', 'basis', 'rateAmount', 'currencyCode', 'priority',
      'minimumAmount', 'maximumAmount', 'legType', 'originText', 'destinationText', 'isActive',
    ],
  }], [t])
}

export function useCommissionRuleColumns(): ColumnDef<ReferenceRow>[] {
  const t = useT()
  return React.useMemo(() => [
    {
      accessorKey: 'code',
      header: t('freight_operations.commission_rules.columns.code', 'Code'),
      cell: ({ row }) => <span className="font-medium">{String(row.original.code ?? '')}</span>,
      meta: { priority: 1 },
    },
    {
      accessorKey: 'name',
      header: t('freight_operations.commission_rules.columns.name', 'Rule'),
      meta: { priority: 1 },
    },
    {
      accessorKey: 'basis',
      header: t('freight_operations.commission_rules.columns.basis', 'Basis'),
      cell: ({ row }) => {
        const value = String(row.original.basis ?? '')
        return t(`freight_operations.commission_rules.basis.${value}`, value.replaceAll('_', ' '))
      },
      meta: { priority: 2 },
    },
    {
      accessorKey: 'rate_amount',
      header: t('freight_operations.commission_rules.columns.rate', 'Rate'),
      cell: ({ row }) => formatFreightAmount(row.original.rate_amount as string | null | undefined, String(row.original.currency_code ?? 'SAR')),
      meta: { priority: 2 },
    },
    {
      id: 'isActive',
      header: t('freight_operations.commission_rules.columns.active', 'Active'),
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
