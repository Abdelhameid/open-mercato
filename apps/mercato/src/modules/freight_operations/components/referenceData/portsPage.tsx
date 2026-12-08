"use client"

import * as React from 'react'
import { ReferenceDataTable } from './ReferenceDataTable'
import { ReferenceDataForm } from './ReferenceDataForm'
import {
  PORTS_ENTITY_ID,
  PORTS_HREF,
  PORTS_RESOURCE,
  PORT_FORM_DEFAULTS,
  toPortFormValues,
  toPortPayload,
  usePortColumns,
  usePortFields,
  usePortGroups,
  type PortFormValues,
} from './ports'

export function PortsTable() {
  const columns = usePortColumns()
  return (
    <ReferenceDataTable
      title="Ports"
      titleKey="freight_operations.ports.page.title"
      resource={PORTS_RESOURCE}
      entityId={PORTS_ENTITY_ID}
      columns={columns}
      listHref={PORTS_HREF}
      createLabelKey="freight_operations.ports.actions.create"
      createFallback="New port"
      sortField="code"
    />
  )
}

export function PortCreateForm() {
  const fields = usePortFields()
  const groups = usePortGroups()
  return (
    <ReferenceDataForm
      resource={PORTS_RESOURCE}
      entityId={PORTS_ENTITY_ID}
      listHref={PORTS_HREF}
      fields={fields}
      groups={groups}
      defaults={PORT_FORM_DEFAULTS}
      toValues={() => ({ ...PORT_FORM_DEFAULTS })}
      toPayload={(values) => toPortPayload(values as PortFormValues)}
      title="Port"
      createTitle="New port"
      editTitle="Edit port"
      createSubmit="Create port"
      editSubmit="Save changes"
      loadingMessage="Loading port…"
    />
  )
}

export function PortEditForm({ id }: { id: string }) {
  const fields = usePortFields()
  const groups = usePortGroups()
  return (
    <ReferenceDataForm
      id={id}
      resource={PORTS_RESOURCE}
      entityId={PORTS_ENTITY_ID}
      listHref={PORTS_HREF}
      fields={fields}
      groups={groups}
      defaults={PORT_FORM_DEFAULTS}
      toValues={(row) => toPortFormValues(row)}
      toPayload={(values) => toPortPayload(values as PortFormValues)}
      title="Port"
      createTitle="New port"
      editTitle="Edit port"
      createSubmit="Create port"
      editSubmit="Save changes"
      loadingMessage="Loading port…"
    />
  )
}
