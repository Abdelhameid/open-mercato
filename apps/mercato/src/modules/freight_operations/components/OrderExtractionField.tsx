"use client"

import * as React from 'react'
import { Button } from '@open-mercato/ui/primitives/button'
import { Input } from '@open-mercato/ui/primitives/input'
import { apiCallOrThrow } from '@open-mercato/ui/backend/utils/apiCall'
import { useT } from '@open-mercato/shared/lib/i18n/context'
import { buildOrderPrefill, type OrderPrefillResult } from '../lib/extraction/prefill'
import type { FreightCustomerOption, FreightPortOption } from './freightOptions'

const PREVIEW_ENDPOINT = '/api/freight_operations/orders/extractions/preview'

type PreviewResponse = {
  ok: boolean
  status: 'ok' | 'notConfigured' | 'aiUnavailable'
  normalizedData?: Record<string, unknown>
  warnings?: string[]
}

export type OrderExtractionFieldProps = {
  ports: FreightPortOption[]
  customers: FreightCustomerOption[]
  values?: Record<string, unknown>
  setFormValue?: (id: string, value: unknown) => void
  disabled?: boolean
}

export function OrderExtractionField({
  ports,
  customers,
  values,
  setFormValue,
  disabled,
}: OrderExtractionFieldProps) {
  const t = useT()
  const [file, setFile] = React.useState<File | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [summary, setSummary] = React.useState<{ filled: number; prefill: OrderPrefillResult } | null>(null)

  const runExtraction = React.useCallback(async () => {
    if (!file) {
      setError(t('freight_operations.orders.extraction.fileRequired', 'Choose a bill of lading file.'))
      return
    }
    setLoading(true)
    setError(null)
    setSummary(null)
    try {
      const form = new FormData()
      form.set('documentKind', 'bill_of_lading')
      form.set('file', file)
      const call = await apiCallOrThrow<PreviewResponse>(PREVIEW_ENDPOINT, {
        method: 'POST',
        body: form,
      }, {
        errorMessage: t('freight_operations.orders.extraction.error', 'Unable to extract the document.'),
      })
      const result = call.result
      if (!result || result.status !== 'ok' || !result.normalizedData) {
        if (result?.status === 'notConfigured') {
          setError(t('freight_operations.orders.extraction.notConfigured', 'AI extraction is not configured. Enter the fields manually.'))
        } else if (result?.status === 'aiUnavailable') {
          setError(t('freight_operations.orders.extraction.aiUnavailable', 'AI extraction is not available right now. Enter the fields manually.'))
        } else {
          setError(t('freight_operations.orders.extraction.error', 'Unable to extract the document.'))
        }
        return
      }
      const prefill = buildOrderPrefill({
        normalized: result.normalizedData,
        ports,
        customers,
        current: {
          customerId: typeof values?.customerId === 'string' ? values.customerId : '',
          pickupLocation: typeof values?.pickupLocation === 'string' ? values.pickupLocation : '',
          cargoDescription: typeof values?.cargoDescription === 'string' ? values.cargoDescription : '',
        },
      })
      let filled = 0
      if (setFormValue) {
        for (const [key, value] of Object.entries(prefill.values)) {
          if (value === undefined) continue
          setFormValue(key, value)
          filled += 1
        }
      }
      setSummary({ filled, prefill })
      if (filled === 0) {
        setError(t('freight_operations.orders.extraction.nothingFilled', 'No usable fields were found in the document.'))
      }
    } catch (caught) {
      setError(caught instanceof Error && caught.message
        ? caught.message
        : t('freight_operations.orders.extraction.error', 'Unable to extract the document.'))
    } finally {
      setLoading(false)
    }
  }, [customers, file, ports, setFormValue, t, values])

  const notices = React.useMemo(() => {
    if (!summary) return []
    const prefill = summary.prefill
    const items = [...prefill.warnings]
    if (prefill.unmatchedPortOfLoadingName) {
      items.push(t('freight_operations.orders.extraction.unmatchedPortOfLoading', 'Port of loading “{port}” was not found in the port list.', {
        port: prefill.unmatchedPortOfLoadingName,
      }))
    }
    if (prefill.unmatchedPortOfDischargeName) {
      items.push(t('freight_operations.orders.extraction.unmatchedPortOfDischarge', 'Port of discharge “{port}” was not found in the port list.', {
        port: prefill.unmatchedPortOfDischargeName,
      }))
    }
    if (prefill.containersDetected > 0) {
      items.push(t('freight_operations.orders.extraction.containersDetected', '{count} container(s) detected. Review them in the order Documents section after saving.', {
        count: prefill.containersDetected,
      }))
    }
    if (prefill.matchedCustomerName) {
      items.push(t('freight_operations.orders.extraction.customerMatched', 'Customer matched to {name}.', {
        name: prefill.matchedCustomerName,
      }))
    }
    return items
  }, [summary, t])

  return (
    <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
      <p className="text-xs text-muted-foreground">
        {t('freight_operations.orders.extraction.description', 'Upload the bill of lading (PDF, JPEG, PNG or WebP, up to 10 MB) to fill the order fields from the document. Review the values before saving.')}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null)
            setError(null)
            setSummary(null)
          }}
          aria-label={t('freight_operations.orders.extraction.file', 'Bill of lading file')}
          disabled={disabled || loading}
          className="max-w-sm"
        />
        <Button type="button" onClick={() => { void runExtraction() }} disabled={disabled || loading || !file}>
          {loading
            ? t('freight_operations.orders.extraction.extracting', 'Extracting…')
            : t('freight_operations.orders.extraction.action', 'Extract and fill form')}
        </Button>
      </div>
      {summary && summary.filled > 0 ? (
        <p className="text-sm text-muted-foreground">
          {t('freight_operations.orders.extraction.success', 'Filled {count} field(s) from the document.', { count: summary.filled })}
        </p>
      ) : null}
      {notices.length > 0 ? (
        <ul className="list-disc space-y-1 ps-5 text-xs text-status-warning-text">
          {notices.map((notice, index) => (
            <li key={`${index}-${notice}`}>{notice}</li>
          ))}
        </ul>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  )
}
