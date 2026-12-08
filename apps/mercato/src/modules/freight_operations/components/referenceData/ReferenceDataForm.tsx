"use client"

import * as React from 'react'
import { CrudForm, type CrudField, type CrudFormGroup } from '@open-mercato/ui/backend/CrudForm'
import { ErrorMessage, RecordNotFoundState } from '@open-mercato/ui/backend/detail'
import { createCrud, deleteCrud, fetchCrudList, updateCrud } from '@open-mercato/ui/backend/utils/crud'
import { withFlash } from '@open-mercato/ui/backend/utils/flash'
import { useT } from '@open-mercato/shared/lib/i18n/context'

export type ReferenceValues = Record<string, unknown> & { id?: string; updatedAt?: string | null }
export type ReferenceRow = Record<string, unknown> & { id: string }

export function ReferenceDataForm({
  id,
  resource,
  entityId,
  listHref,
  fields,
  groups,
  defaults,
  toValues,
  toPayload,
  title,
  createTitle,
  editTitle,
  createSubmit,
  editSubmit,
  loadingMessage,
}: {
  id?: string
  resource: string
  entityId: string
  listHref: string
  fields: CrudField[]
  groups?: CrudFormGroup[]
  defaults: ReferenceValues
  toValues: (row: ReferenceRow) => ReferenceValues
  toPayload: (values: ReferenceValues) => Record<string, unknown>
  title: string
  createTitle: string
  editTitle: string
  createSubmit: string
  editSubmit: string
  loadingMessage: string
}) {
  const t = useT()
  const formGroups = React.useMemo<CrudFormGroup[]>(
    () => groups ?? [{
      id: 'main',
      title,
      fields: fields.map((field) => String(field.id)),
    }],
    [fields, groups, title],
  )
  const [initial, setInitial] = React.useState<ReferenceValues | null>(null)
  const [loading, setLoading] = React.useState(Boolean(id))
  const [error, setError] = React.useState<string | null>(null)
  const [notFound, setNotFound] = React.useState(false)

  React.useEffect(() => {
    if (!id) return
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      setNotFound(false)
      try {
        const data = await fetchCrudList<ReferenceRow>(resource, { ids: String(id), pageSize: 1 })
        const item = data?.items?.[0]
        if (!item) {
          if (!cancelled) setNotFound(true)
          return
        }
        if (!cancelled) setInitial(toValues(item))
      } catch (caught) {
        if (!cancelled) {
          if ((caught as { status?: number }).status === 404) setNotFound(true)
          else setError(caught instanceof Error && caught.message ? caught.message : loadingMessage)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [id, loadingMessage, resource, toValues])

  const successRedirect = React.useMemo(
    () => withFlash(listHref, t('freight_operations.reference_data.flash.saved', 'Saved.'), 'success'),
    [listHref, t],
  )
  const deleteRedirect = React.useMemo(
    () => withFlash(listHref, t('freight_operations.reference_data.flash.deleted', 'Deleted.'), 'success'),
    [listHref, t],
  )

  if (notFound) {
    return (
      <RecordNotFoundState
        label={t('freight_operations.reference_data.error.notFound', 'Record not found.')}
        backHref={listHref}
        backLabel={t('freight_operations.reference_data.actions.back', 'Back to the list')}
      />
    )
  }
  if (error) return <ErrorMessage label={error} />

  return (
    <CrudForm<ReferenceValues>
      title={id ? editTitle : createTitle}
      titleHeadingLevel={1}
      backHref={listHref}
      entityId={entityId}
      fields={fields}
      groups={formGroups}
      initialValues={initial ?? { ...defaults, ...(id ? { id } : {}) }}
      submitLabel={id ? editSubmit : createSubmit}
      cancelHref={listHref}
      successRedirect={successRedirect}
      deleteRedirect={id ? deleteRedirect : undefined}
      isLoading={loading}
      loadingMessage={loadingMessage}
      onSubmit={async (values) => {
        if (id) await updateCrud(resource, { id, ...toPayload(values) })
        else await createCrud(resource, toPayload(values))
      }}
      onDelete={id ? async () => { await deleteCrud(resource, id) } : undefined}
    />
  )
}
