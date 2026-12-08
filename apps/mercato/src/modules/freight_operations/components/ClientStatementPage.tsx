"use client"

import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { Input } from '@open-mercato/ui/primitives/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@open-mercato/ui/primitives/select'
import { useT } from '@open-mercato/shared/lib/i18n/context'
import { apiCall } from '@open-mercato/ui/backend/utils/apiCall'
import { useCustomerOptions } from './freightOptions'
import {
  ClientStatementView,
  type ClientStatementViewData,
  type JobSummaryViewData,
} from './ClientStatementView'

function firstOfMonth(): string {
  const now = new Date()
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10)
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

export function ClientStatementPage() {
  const t = useT()
  const customerOptions = useCustomerOptions()
  const [customerId, setCustomerId] = React.useState('')
  const [from, setFrom] = React.useState(firstOfMonth())
  const [to, setTo] = React.useState(today())

  React.useEffect(() => {
    if (!customerId && customerOptions.options.length > 0) {
      setCustomerId(customerOptions.options[0].value)
    }
  }, [customerId, customerOptions.options])

  const query = useQuery({
    queryKey: ['freight-client-statement', customerId, from, to],
    enabled: Boolean(customerId),
    queryFn: async (): Promise<{ statement: ClientStatementViewData; jobSummary: JobSummaryViewData } | null> => {
      const params = new URLSearchParams({ customerId })
      if (from) params.set('from', from)
      if (to) params.set('to', to)
      const call = await apiCall<{ statement?: ClientStatementViewData; jobSummary?: JobSummaryViewData }>(
        `/api/freight_operations/statements/client?${params.toString()}`,
      )
      if (!call.ok || !call.result?.statement) return null
      return {
        statement: call.result.statement,
        jobSummary: call.result.jobSummary ?? { rows: [], totals: { revenueNet: '0', apCostNet: '0', commissionNet: '0', marginNet: '0', marginPercent: null } },
      }
    },
  })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56">
          <label className="mb-1 block text-xs text-muted-foreground" htmlFor="statement-customer">
            {t('freight_operations.statements.customer', 'Customer')}
          </label>
          <Select value={customerId} onValueChange={setCustomerId}>
            <SelectTrigger id="statement-customer">
              <SelectValue placeholder={t('freight_operations.statements.chooseCustomer', 'Choose a customer')} />
            </SelectTrigger>
            <SelectContent>
              {customerOptions.options.map((option) => (
                <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground" htmlFor="statement-from">
            {t('freight_operations.statements.from', 'From')}
          </label>
          <Input id="statement-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground" htmlFor="statement-to">
            {t('freight_operations.statements.to', 'To')}
          </label>
          <Input id="statement-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} />
        </div>
      </div>
      <ClientStatementView
        statement={query.data?.statement ?? null}
        jobSummary={query.data?.jobSummary ?? null}
        loading={query.isLoading || query.isFetching}
        error={query.isError ? t('freight_operations.statements.loadError', 'Unable to load the statement.') : null}
      />
    </div>
  )
}
