"use client"

import * as React from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import type { LegacyColumnDef as ColumnDef } from '@tanstack/react-table/legacy'
import type { SortingState } from '@tanstack/react-table'
import { Plus } from 'lucide-react'
import { DataTable } from '@open-mercato/ui/backend/DataTable'
import { RowActions } from '@open-mercato/ui/backend/RowActions'
import { Button } from '@open-mercato/ui/primitives/button'
import { fetchCrudList } from '@open-mercato/ui/backend/utils/crud'
import { useT } from '@open-mercato/shared/lib/i18n/context'
import { useOrganizationScopeVersion } from '@open-mercato/shared/lib/frontend/useOrganizationScope'

export type ReferenceRow = Record<string, unknown> & { id: string }

export function ReferenceDataTable({
  title,
  titleKey,
  resource,
  entityId,
  columns,
  listHref,
  createLabelKey,
  createFallback,
  sortField = 'name',
}: {
  title: string
  titleKey: string
  resource: string
  entityId: string
  columns: ColumnDef<ReferenceRow>[]
  listHref: string
  createLabelKey: string
  createFallback: string
  sortField?: string
}) {
  const t = useT()
  const scopeVersion = useOrganizationScopeVersion()
  const [sorting, setSorting] = React.useState<SortingState>([{ id: sortField, desc: false }])
  const params = React.useMemo(() => ({
    page: 1,
    pageSize: 100,
    sortField: sorting[0]?.id ?? sortField,
    sortDir: sorting[0]?.desc ? 'desc' : 'asc',
  }), [sortField, sorting])
  const query = useQuery({
    queryKey: ['freight-reference-data', resource, params, scopeVersion],
    queryFn: () => fetchCrudList<ReferenceRow>(resource, params),
  })

  if (query.isError) {
    return (
      <div className="text-sm text-status-error-text">
        {t('freight_operations.reference_data.error.load', 'Could not load the reference data.')}
      </div>
    )
  }

  return (
    <DataTable
      title={t(titleKey, title)}
      titleHeadingLevel={1}
      actions={(
        <Button asChild>
          <Link href={`${listHref}/create`}>
            <Plus aria-hidden className="me-2 size-4" />
            {t(createLabelKey, createFallback)}
          </Link>
        </Button>
      )}
      rowActions={(row) => (
        <RowActions
          items={[{
            id: 'edit',
            label: t('freight_operations.reference_data.actions.edit', 'Edit'),
            href: `${listHref}/${row.id}/edit`,
          }]}
        />
      )}
      columns={columns}
      data={query.data?.items ?? []}
      entityId={entityId}
      sortable
      sorting={sorting}
      onSortingChange={setSorting}
      pagination={{
        page: 1,
        pageSize: 100,
        total: query.data?.total ?? 0,
        totalPages: query.data?.totalPages ?? 0,
        totalIsCapped: query.data?.totalIsCapped === true,
        onPageChange: () => undefined,
      }}
      isLoading={query.isLoading}
    />
  )
}
