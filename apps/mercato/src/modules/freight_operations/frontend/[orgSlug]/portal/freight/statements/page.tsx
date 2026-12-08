"use client"

import * as React from 'react'
import { Input } from '@open-mercato/ui/primitives/input'
import { PortalPageHeader } from '@open-mercato/ui/portal/components/PortalPageHeader'
import { useT } from '@open-mercato/shared/lib/i18n/context'
import { apiCall } from '@open-mercato/ui/backend/utils/apiCall'
import { ClientStatementView, type ClientStatementViewData } from '../../../../../components/ClientStatementView'

type Props = { params: { orgSlug: string } }

function firstOfYear(): string {
  return `${new Date().getUTCFullYear()}-01-01`
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

export default function PortalFreightStatementsPage({ params }: Props) {
  const t = useT()
  const [from, setFrom] = React.useState(firstOfYear())
  const [to, setTo] = React.useState(today())
  const [statement, setStatement] = React.useState<ClientStatementViewData | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    const query = new URLSearchParams()
    if (from) query.set('from', from)
    if (to) query.set('to', to)
    apiCall<{ statement?: ClientStatementViewData }>(`/api/portal/freight/statements?${query.toString()}`)
      .then((response) => {
        if (cancelled) return
        if (response.ok && response.result?.statement) {
          setStatement(response.result.statement)
          return
        }
        setError(t('freight_operations.portal.statements.loadError', 'Failed to load your statement.'))
      })
      .catch(() => {
        if (!cancelled) setError(t('freight_operations.portal.statements.loadError', 'Failed to load your statement.'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [from, t, to])

  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        label={t('freight_operations.portal.statements.title', 'Account statement')}
        title={t('freight_operations.portal.statements.heading', 'Your account statement')}
      />
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="mb-1 block text-xs text-muted-foreground" htmlFor="portal-statement-from">
            {t('freight_operations.statements.from', 'From')}
          </label>
          <Input id="portal-statement-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground" htmlFor="portal-statement-to">
            {t('freight_operations.statements.to', 'To')}
          </label>
          <Input id="portal-statement-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} />
        </div>
      </div>
      <ClientStatementView statement={statement} jobSummary={null} loading={loading} error={error} />
    </div>
  )
}
