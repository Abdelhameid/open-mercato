"use client"

import * as React from 'react'
import { ReferenceDataTable } from './ReferenceDataTable'
import { ReferenceDataForm } from './ReferenceDataForm'
import {
  CONTAINER_TYPES_ENTITY_ID,
  CONTAINER_TYPES_HREF,
  CONTAINER_TYPES_RESOURCE,
  CONTAINER_TYPE_FORM_DEFAULTS,
  toContainerTypeFormValues,
  toContainerTypePayload,
  useContainerTypeColumns,
  useContainerTypeFields,
  useContainerTypeGroups,
  type ContainerTypeFormValues,
} from './containerTypes'

export function ContainerTypesTable() {
  const columns = useContainerTypeColumns()
  return (
    <ReferenceDataTable
      title="Container types"
      titleKey="freight_operations.container_types.page.title"
      resource={CONTAINER_TYPES_RESOURCE}
      entityId={CONTAINER_TYPES_ENTITY_ID}
      columns={columns}
      listHref={CONTAINER_TYPES_HREF}
      createLabelKey="freight_operations.container_types.actions.create"
      createFallback="New container type"
      sortField="sort_order"
    />
  )
}

export function ContainerTypeCreateForm() {
  const fields = useContainerTypeFields()
  const groups = useContainerTypeGroups()
  return (
    <ReferenceDataForm
      resource={CONTAINER_TYPES_RESOURCE}
      entityId={CONTAINER_TYPES_ENTITY_ID}
      listHref={CONTAINER_TYPES_HREF}
      fields={fields}
      groups={groups}
      defaults={CONTAINER_TYPE_FORM_DEFAULTS}
      toValues={() => ({ ...CONTAINER_TYPE_FORM_DEFAULTS })}
      toPayload={(values) => toContainerTypePayload(values as ContainerTypeFormValues)}
      title="Container type"
      createTitle="New container type"
      editTitle="Edit container type"
      createSubmit="Create container type"
      editSubmit="Save changes"
      loadingMessage="Loading container type…"
    />
  )
}

export function ContainerTypeEditForm({ id }: { id: string }) {
  const fields = useContainerTypeFields()
  const groups = useContainerTypeGroups()
  return (
    <ReferenceDataForm
      id={id}
      resource={CONTAINER_TYPES_RESOURCE}
      entityId={CONTAINER_TYPES_ENTITY_ID}
      listHref={CONTAINER_TYPES_HREF}
      fields={fields}
      groups={groups}
      defaults={CONTAINER_TYPE_FORM_DEFAULTS}
      toValues={(row) => toContainerTypeFormValues(row)}
      toPayload={(values) => toContainerTypePayload(values as ContainerTypeFormValues)}
      title="Container type"
      createTitle="New container type"
      editTitle="Edit container type"
      createSubmit="Create container type"
      editSubmit="Save changes"
      loadingMessage="Loading container type…"
    />
  )
}
