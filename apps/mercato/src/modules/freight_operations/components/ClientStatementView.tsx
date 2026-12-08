"use client"

import * as React from 'react'
import { Button } from '@open-mercato/ui/primitives/button'
import { Badge } from '@open-mercato/ui/primitives/badge'
import { LoadingMessage } from '@open-mercato/ui/backend/detail'
import { useT } from '@open-mercato/shared/lib/i18n/context'
import { formatFreightAmount, formatFreightDate } from './freightOptions'

export type ClientStatementLineView = {
  id: string
  kind: 'invoice' | 'payment' | 'credit_note' | 'debit_note'
  reference: string | null
  description: string | null
  occurredAt: string
  currencyCode: string
  debit: string
  credit: string
}

export type ClientStatementViewData = {
  customerId: string
  from: string | null
  to: string | null
  currencyCode: string | null
  mixedCurrency: boolean
  openingBalance: string
  periodLines: ClientStatementLineView[]
  totalDebits: string
  totalCredits: string
  closingBalance: string
}

export type JobSummaryRowView = {
  orderId: string
  orderNumber: string
  blNumber: string | null
  closeStatus: string
  closedAt: string | null
  movementCount: number
  revenueNet: string
  apCostNet: string
  commissionNet: string
  marginNet: string
  marginPercent: string | null
}

export type JobSummaryViewData = {
  rows: JobSummaryRowView[]
  totals: {
    revenueNet: string
    apCostNet: string
    commissionNet: string
    marginNet: string
    marginPercent: string | null
  }
}

function kindLabel(kind: string, t: ReturnType<typeof useT>): string {
  return t(`freight_operations.statements.kind.${kind}`, kind.replaceAll('_', ' '))
}

function downloadCsv(filename: string, rows: string[][]): void {
  const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`).join(',')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold text-foreground">{value}</p>
    </div>
  )
}

export function ClientStatementView({
  statement,
  jobSummary,
  loading,
  error,
}: {
  statement: ClientStatementViewData | null
  jobSummary: JobSummaryViewData | null
  loading?: boolean
  error?: string | null
}) {
  const t = useT()
  const currency = statement?.currencyCode ?? statement?.periodLines[0]?.currencyCode ?? 'SAR'
  const exportStatement = React.useCallback(() => {
    if (!statement) return
    downloadCsv(`statement-${statement.customerId}.csv`, [
      [t('freight_operations.statements.columns.date', 'Date'), t('freight_operations.statements.columns.type', 'Type'), t('freight_operations.statements.columns.reference', 'Reference'), t('freight_operations.statements.columns.debit', 'Debit'), t('freight_operations.statements.columns.credit', 'Credit'), t('freight_operations.statements.columns.currency', 'Currency')],
      ...statement.periodLines.map((line) => [line.occurredAt.slice(0, 10), line.kind, line.reference ?? '', line.debit, line.credit, line.currencyCode]),
    ])
  }, [statement, t])

  if (loading) return <LoadingMessage label={t('freight_operations.statements.loading', 'Loading statement…')} />
  if (error) return <p className="text-sm text-destructive">{error}</p>
  if (!statement) {
    return <p className="text-sm text-muted-foreground">{t('freight_operations.statements.empty', 'Choose a customer and period to load the statement.')}</p>
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {statement.mixedCurrency ? (
            <Badge variant="secondary">{t('freight_operations.statements.mixedCurrency', 'Multiple currencies')}</Badge>
          ) : null}
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={exportStatement}>
            {t('freight_operations.statements.export', 'Export CSV')}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
            {t('freight_operations.statements.print', 'Print')}
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SummaryCard label={t('freight_operations.statements.opening', 'Opening balance')} value={formatFreightAmount(statement.openingBalance, currency)} />
        <SummaryCard label={t('freight_operations.statements.debits', 'Total debits')} value={formatFreightAmount(statement.totalDebits, currency)} />
        <SummaryCard label={t('freight_operations.statements.credits', 'Total credits')} value={formatFreightAmount(statement.totalCredits, currency)} />
        <SummaryCard label={t('freight_operations.statements.closing', 'Closing balance')} value={formatFreightAmount(statement.closingBalance, currency)} />
      </div>

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-start text-muted-foreground">
              <th className="p-2 text-start font-medium">{t('freight_operations.statements.columns.date', 'Date')}</th>
              <th className="p-2 text-start font-medium">{t('freight_operations.statements.columns.type', 'Type')}</th>
              <th className="p-2 text-start font-medium">{t('freight_operations.statements.columns.reference', 'Reference')}</th>
              <th className="p-2 text-start font-medium">{t('freight_operations.statements.columns.description', 'Description')}</th>
              <th className="p-2 text-end font-medium">{t('freight_operations.statements.columns.debit', 'Debit')}</th>
              <th className="p-2 text-end font-medium">{t('freight_operations.statements.columns.credit', 'Credit')}</th>
            </tr>
          </thead>
          <tbody>
            {statement.periodLines.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-3 text-muted-foreground">
                  {t('freight_operations.statements.noLines', 'No movements in this period.')}
                </td>
              </tr>
            ) : statement.periodLines.map((line) => (
              <tr key={`${line.kind}-${line.id}`} className="border-b border-border/60">
                <td className="p-2">{formatFreightDate(line.occurredAt)}</td>
                <td className="p-2">{kindLabel(line.kind, t)}</td>
                <td className="p-2">{line.reference ?? '—'}</td>
                <td className="p-2">{line.description ?? '—'}</td>
                <td className="p-2 text-end">{Number(line.debit) > 0 ? formatFreightAmount(line.debit, line.currencyCode) : '—'}</td>
                <td className="p-2 text-end">{Number(line.credit) > 0 ? formatFreightAmount(line.credit, line.currencyCode) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {jobSummary ? (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-foreground">
            {t('freight_operations.statements.jobSummary', 'Per-order job summary')}
          </h3>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-start text-muted-foreground">
                  <th className="p-2 text-start font-medium">{t('freight_operations.statements.columns.order', 'Order')}</th>
                  <th className="p-2 text-start font-medium">{t('freight_operations.statements.columns.bl', 'B/L')}</th>
                  <th className="p-2 text-start font-medium">{t('freight_operations.statements.columns.movements', 'Movements')}</th>
                  <th className="p-2 text-end font-medium">{t('freight_operations.statements.columns.revenue', 'Revenue')}</th>
                  <th className="p-2 text-end font-medium">{t('freight_operations.statements.columns.apCost', 'AP cost')}</th>
                  <th className="p-2 text-end font-medium">{t('freight_operations.statements.columns.commission', 'Commission')}</th>
                  <th className="p-2 text-end font-medium">{t('freight_operations.statements.columns.margin', 'Margin')}</th>
                </tr>
              </thead>
              <tbody>
                {jobSummary.rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-3 text-muted-foreground">
                      {t('freight_operations.statements.noJobs', 'No closed orders in this period.')}
                    </td>
                  </tr>
                ) : jobSummary.rows.map((row) => (
                  <tr key={row.orderId} className="border-b border-border/60">
                    <td className="p-2">{row.orderNumber}</td>
                    <td className="p-2">{row.blNumber ?? '—'}</td>
                    <td className="p-2">{row.movementCount}</td>
                    <td className="p-2 text-end">{formatFreightAmount(row.revenueNet, currency)}</td>
                    <td className="p-2 text-end">{formatFreightAmount(row.apCostNet, currency)}</td>
                    <td className="p-2 text-end">{formatFreightAmount(row.commissionNet, currency)}</td>
                    <td className="p-2 text-end">
                      {formatFreightAmount(row.marginNet, currency)}
                      {row.marginPercent ? <span className="ms-1 text-xs text-muted-foreground">({row.marginPercent}%)</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-medium">
                  <td className="p-2" colSpan={3}>{t('freight_operations.statements.totals', 'Totals')}</td>
                  <td className="p-2 text-end">{formatFreightAmount(jobSummary.totals.revenueNet, currency)}</td>
                  <td className="p-2 text-end">{formatFreightAmount(jobSummary.totals.apCostNet, currency)}</td>
                  <td className="p-2 text-end">{formatFreightAmount(jobSummary.totals.commissionNet, currency)}</td>
                  <td className="p-2 text-end">{formatFreightAmount(jobSummary.totals.marginNet, currency)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  )
}
