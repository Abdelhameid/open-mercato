"use client"

import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@open-mercato/ui/primitives/button'
import { Badge } from '@open-mercato/ui/primitives/badge'
import { LoadingMessage } from '@open-mercato/ui/backend/detail'
import { flash } from '@open-mercato/ui/backend/FlashMessages'
import { apiCall, apiCallOrThrow, withScopedApiRequestHeaders } from '@open-mercato/ui/backend/utils/apiCall'
import { buildOptimisticLockHeader } from '@open-mercato/ui/backend/utils/optimisticLock'
import { useGuardedMutation } from '@open-mercato/ui/backend/injection/useGuardedMutation'
import { useT } from '@open-mercato/shared/lib/i18n/context'
import { formatFreightAmount } from './freightOptions'

const ENTITY_ID = 'freight_operations:freight_commission_accrual'
const CONTEXT_ID = 'freight_operations.orders.commissions'
const RESOURCE = '/api/freight_operations/orders/commissions'

export type CommissionRow = {
  id: string
  orderId: string
  movementId: string
  ruleId: string | null
  ruleSnapshot: Record<string, unknown> | null
  driverId: string | null
  employeeId: string | null
  driverSnapshot: Record<string, unknown> | null
  basis: string
  basisQuantity: string
  rateAmount: string
  computedAmountNet: string
  currencyCode: string
  status: string
  skipReason: string | null
  hrIncentiveId: string | null
  hrSyncStatus: string
  hrSyncedAt: string | null
  payrollRunId: string | null
  voidedAt: string | null
  voidReason: string | null
  createdAt: string | null
  updatedAt: string | null
}

function driverLabel(row: CommissionRow): string {
  const snapshot = row.driverSnapshot ?? {}
  const name = [snapshot.fullName].filter(Boolean).join(' ')
  return name || row.driverId || ''
}

function ruleLabel(row: CommissionRow): string {
  const snapshot = row.ruleSnapshot ?? {}
  return [snapshot.code, snapshot.name].filter(Boolean).join(' · ')
}

function statusVariant(status: string): 'default' | 'secondary' | 'outline' {
  if (status === 'paid' || status === 'included') return 'default'
  if (status === 'voided' || status === 'skipped') return 'secondary'
  return 'outline'
}

export function OrderCommissionsSection({
  orderId,
  canEdit,
  onChanged,
}: {
  orderId: string
  canEdit: boolean
  onChanged?: () => void
}) {
  const t = useT()
  const { runMutation, retryLastMutation } = useGuardedMutation<{
    formId: string
    resourceKind: string
    resourceId?: string
    retryLastMutation: () => Promise<boolean>
  }>({
    contextId: CONTEXT_ID,
    blockedMessage: t('ui.forms.flash.saveBlocked', 'Save blocked by validation'),
  })

  const query = useQuery({
    queryKey: ['freight-order-commissions', orderId],
    queryFn: async (): Promise<CommissionRow[]> => {
      const call = await apiCall<{ items?: CommissionRow[] }>(`${RESOURCE}?orderId=${encodeURIComponent(orderId)}`)
      return call.result?.items ?? []
    },
  })

  const refetch = React.useCallback(() => {
    void query.refetch()
    onChanged?.()
  }, [onChanged, query])

  const runOrderAction = React.useCallback(async (action: 'recompute' | 'sync-payroll') => {
    try {
      await runMutation<Awaited<ReturnType<typeof apiCallOrThrow>>>({
        operation: () => apiCallOrThrow(`${RESOURCE}/${action}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ orderId }),
        }, { errorMessage: t('freight_operations.orders.commissions.actionError', 'Unable to update the commissions.') }),
        mutationPayload: { operation: `commissions.${action}`, id: orderId },
        context: { formId: CONTEXT_ID, resourceKind: 'freight_operations:freight_order', resourceId: orderId, retryLastMutation },
      })
      flash(t('freight_operations.orders.commissions.actionSaved', 'Commissions updated.'), 'success')
      refetch()
    } catch (caught) {
      flash(caught instanceof Error && caught.message
        ? caught.message
        : t('freight_operations.orders.commissions.actionError', 'Unable to update the commissions.'), 'error')
    }
  }, [orderId, refetch, retryLastMutation, runMutation, t])

  const voidAccrual = React.useCallback(async (row: CommissionRow) => {
    try {
      await runMutation<Awaited<ReturnType<typeof apiCallOrThrow>>>({
        operation: () => withScopedApiRequestHeaders(
          buildOptimisticLockHeader(row.updatedAt),
          () => apiCallOrThrow(`${RESOURCE}/void`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ id: row.id }),
          }, { errorMessage: t('freight_operations.orders.commissions.voidError', 'Unable to void the commission.') }),
        ),
        mutationPayload: { operation: 'commissions.void', id: row.id, updatedAt: row.updatedAt },
        context: { formId: CONTEXT_ID, resourceKind: ENTITY_ID, resourceId: row.id, retryLastMutation },
      })
      flash(t('freight_operations.orders.commissions.voided', 'Commission voided.'), 'success')
      refetch()
    } catch (caught) {
      flash(caught instanceof Error && caught.message
        ? caught.message
        : t('freight_operations.orders.commissions.voidError', 'Unable to void the commission.'), 'error')
    }
  }, [refetch, retryLastMutation, runMutation, t])

  const rows = query.data ?? []
  const activeRows = rows.filter((row) => row.status !== 'skipped')

  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">
          {t('freight_operations.orders.commissions.sectionTitle', 'Driver commissions')}
        </h2>
        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => { void runOrderAction('recompute') }}>
              {t('freight_operations.orders.commissions.recompute', 'Recompute')}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => { void runOrderAction('sync-payroll') }}>
              {t('freight_operations.orders.commissions.syncPayroll', 'Sync payroll')}
            </Button>
          </div>
        ) : null}
      </div>

      {query.isLoading ? (
        <LoadingMessage label={t('freight_operations.orders.commissions.loading', 'Loading commissions…')} />
      ) : query.isError ? (
        <p className="text-sm text-destructive">
          {t('freight_operations.orders.commissions.loadError', 'Could not load the commissions.')}
        </p>
      ) : activeRows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t('freight_operations.orders.commissions.empty', 'No commission accruals yet.')}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-start text-muted-foreground">
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.commissions.columns.driver', 'Driver')}</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.commissions.columns.rule', 'Rule')}</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.commissions.columns.basis', 'Basis')}</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.commissions.columns.amount', 'Amount')}</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.commissions.columns.status', 'Status')}</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.commissions.columns.payroll', 'Payroll')}</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.commissions.columns.actions', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {activeRows.map((row) => (
                <tr key={row.id} className="border-b border-border/60 align-top">
                  <td className="py-2">{driverLabel(row)}</td>
                  <td className="py-2">{ruleLabel(row) || '—'}</td>
                  <td className="py-2">{row.basis.replaceAll('_', ' ')} · {row.basisQuantity}</td>
                  <td className="py-2">{formatFreightAmount(row.computedAmountNet, row.currencyCode)}</td>
                  <td className="py-2">
                    <Badge variant={statusVariant(row.status)}>
                      {t(`freight_operations.orders.commissions.status.${row.status}`, row.status)}
                    </Badge>
                    {row.skipReason ? (
                      <span className="ms-2 text-xs text-muted-foreground">{row.skipReason.replaceAll('_', ' ')}</span>
                    ) : null}
                  </td>
                  <td className="py-2">{row.payrollRunId ?? row.hrSyncStatus}</td>
                  <td className="py-2">
                    {canEdit && (row.status === 'accrued' || row.status === 'included') && !row.hrIncentiveId ? (
                      <Button size="sm" variant="outline" onClick={() => { void voidAccrual(row) }}>
                        {t('freight_operations.orders.commissions.actions.void', 'Void')}
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
