"use client"

import * as React from 'react'
import { ReferenceDataTable } from './ReferenceDataTable'
import { ReferenceDataForm } from './ReferenceDataForm'
import {
  CARRIERS_ENTITY_ID,
  CARRIERS_HREF,
  CARRIERS_RESOURCE,
  CARRIER_FORM_DEFAULTS,
  toCarrierFormValues,
  toCarrierPayload,
  useCarrierColumns,
  useCarrierFields,
  useCarrierGroups,
  type CarrierFormValues,
} from './carriers'

export function CarriersTable() {
  const columns = useCarrierColumns()
  return (
    <ReferenceDataTable
      title="Carriers"
      titleKey="freight_operations.carriers.page.title"
      resource={CARRIERS_RESOURCE}
      entityId={CARRIERS_ENTITY_ID}
      columns={columns}
      listHref={CARRIERS_HREF}
      createLabelKey="freight_operations.carriers.actions.create"
      createFallback="New carrier"
      sortField="code"
    />
  )
}

export function CarrierCreateForm() {
  const fields = useCarrierFields()
  const groups = useCarrierGroups()
  return (
    <ReferenceDataForm
      resource={CARRIERS_RESOURCE}
      entityId={CARRIERS_ENTITY_ID}
      listHref={CARRIERS_HREF}
      fields={fields}
      groups={groups}
      defaults={CARRIER_FORM_DEFAULTS}
      toValues={() => ({ ...CARRIER_FORM_DEFAULTS })}
      toPayload={(values) => toCarrierPayload(values as CarrierFormValues)}
      title="Carrier"
      createTitle="New carrier"
      editTitle="Edit carrier"
      createSubmit="Create carrier"
      editSubmit="Save changes"
      loadingMessage="Loading carrier…"
    />
  )
}

export function CarrierEditForm({ id }: { id: string }) {
  const fields = useCarrierFields()
  const groups = useCarrierGroups()
  return (
    <ReferenceDataForm
      id={id}
      resource={CARRIERS_RESOURCE}
      entityId={CARRIERS_ENTITY_ID}
      listHref={CARRIERS_HREF}
      fields={fields}
      groups={groups}
      defaults={CARRIER_FORM_DEFAULTS}
      toValues={(row) => toCarrierFormValues(row)}
      toPayload={(values) => toCarrierPayload(values as CarrierFormValues)}
      title="Carrier"
      createTitle="New carrier"
      editTitle="Edit carrier"
      createSubmit="Create carrier"
      editSubmit="Save changes"
      loadingMessage="Loading carrier…"
    />
  )
}
