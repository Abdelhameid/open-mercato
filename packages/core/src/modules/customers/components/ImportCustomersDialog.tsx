"use client"

import * as React from 'react'
import { Button } from '@open-mercato/ui/primitives/button'
import { Badge } from '@open-mercato/ui/primitives/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@open-mercato/ui/primitives/dialog'
import { useDialogKeyHandler } from '@open-mercato/ui/hooks/useDialogKeyHandler'
import { useT } from '@open-mercato/shared/lib/i18n/context'
import { apiCallOrThrow } from '@open-mercato/ui/backend/utils/apiCall'
import { useGuardedMutation } from '@open-mercato/ui/backend/injection/useGuardedMutation'
import { flash } from '@open-mercato/ui/backend/FlashMessages'
import { Spinner } from '@open-mercato/ui/primitives/spinner'
import { isSpreadsheetAccepted, readSpreadsheetFile, sheetToObjects } from '@open-mercato/shared/lib/browser/spreadsheet'
import {
  buildCustomerImportTemplateCsv,
  parseCustomerImportRows,
  type CustomerImportKind,
  type CustomerImportRow,
} from '../lib/customerImport'

type RowReport = {
  rowNumber: number
  status: 'valid' | 'invalid' | 'created' | 'failed'
  errors: string[]
}

type ImportSummary = {
  total: number
  valid?: number
  invalid: number
  created?: number
  failed?: number
}

export function ImportCustomersDialog({
  kind,
  open,
  onOpenChange,
  onImported,
}: {
  kind: CustomerImportKind
  open: boolean
  onOpenChange: (open: boolean) => void
  onImported: () => void
}) {
  const t = useT()
  const isPerson = kind === 'person'
  const apiPath = isPerson ? '/api/customers/people/import' : '/api/customers/companies/import'
  const contextId = isPerson ? 'customers.people.import' : 'customers.companies.import'
  const entityId = isPerson ? 'customers:customer_entity' : 'customers:customer_entity'
  const resourceKind = isPerson ? 'customers.person' : 'customers.company'
  const entityLabel = isPerson ? t('customers.import.entity.people', 'people') : t('customers.import.entity.companies', 'companies')
  const [rows, setRows] = React.useState<CustomerImportRow[]>([])
  const [unknownHeaders, setUnknownHeaders] = React.useState<string[]>([])
  const [missingHeaders, setMissingHeaders] = React.useState<string[]>([])
  const [fileName, setFileName] = React.useState<string | null>(null)
  const [report, setReport] = React.useState<RowReport[] | null>(null)
  const [summary, setSummary] = React.useState<ImportSummary | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const inputRef = React.useRef<HTMLInputElement | null>(null)

  const { runMutation, retryLastMutation } = useGuardedMutation<{
    formId: string
    resourceKind: string
    resourceId?: string
    retryLastMutation: () => Promise<boolean>
  }>({
    contextId,
    blockedMessage: t('ui.forms.flash.saveBlocked', 'Save blocked by validation'),
  })

  React.useEffect(() => {
    if (!open) return
    setRows([])
    setReport(null)
    setSummary(null)
    setError(null)
    setFileName(null)
    setUnknownHeaders([])
    setMissingHeaders([])
  }, [open])

  const clientInvalid = rows.filter((row) => row.errors.length > 0).length
  const canSubmit = rows.length > 0 && missingHeaders.length === 0 && clientInvalid === 0

  const downloadTemplate = React.useCallback(() => {
    const blob = new Blob([buildCustomerImportTemplateCsv(kind)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = isPerson ? 'customers-people-template.csv' : 'customers-companies-template.csv'
    anchor.click()
    URL.revokeObjectURL(url)
  }, [isPerson, kind])

  const onPickFile = React.useCallback(async (file: File) => {
    setError(null)
    setReport(null)
    setSummary(null)
    setFileName(file.name)
    if (!isSpreadsheetAccepted(file.name)) {
      setError(t('customers.import.error.fileType', 'Upload a .csv or .xlsx file.'))
      setRows([])
      return
    }
    try {
      const sheet = await readSpreadsheetFile(file)
      const parsed = parseCustomerImportRows(kind, sheetToObjects(sheet))
      setRows(parsed.rows)
      setUnknownHeaders(parsed.unknownHeaders)
      setMissingHeaders(parsed.missingRequiredHeaders)
      if (!parsed.rows.length) {
        setError(t('customers.import.error.empty', 'The file has no data rows.'))
      }
    } catch (caught) {
      setRows([])
      setError(
        caught instanceof Error && caught.message
          ? caught.message
          : t('customers.import.error.read', 'Could not read the file.'),
      )
    }
  }, [kind, t])

  const runImport = React.useCallback(async (mode: 'dry-run' | 'commit') => {
    setBusy(true)
    setError(null)
    try {
      const response = await runMutation<Awaited<ReturnType<typeof apiCallOrThrow>>>({
        operation: () => apiCallOrThrow(apiPath, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            mode,
            rows: rows.map((row) => ({ rowNumber: row.rowNumber, payload: row.payload })),
          }),
        }, {
          errorMessage: t('customers.import.error.failed', 'The customer could not be imported.'),
        }),
        mutationPayload: { operation: `${kind}.import`, mode, count: rows.length },
        context: { formId: contextId, resourceKind, resourceId: `import:${entityId}`, retryLastMutation },
      })
      const payload = response.result as { summary?: ImportSummary; rows?: RowReport[] } | null
      setSummary(payload?.summary ?? null)
      setReport(payload?.rows ?? [])
      if (mode === 'commit') {
        const created = payload?.summary?.created ?? 0
        if (created > 0) {
          flash(t('customers.import.success', '{count} {entity} imported.', { count: created, entity: entityLabel }), 'success')
          onImported()
        }
        if ((payload?.summary?.failed ?? 0) > 0) {
          setError(t('customers.import.error.partial', 'Some rows could not be imported — see the report below.'))
        }
      }
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message
          ? caught.message
          : t('customers.import.error.failed', 'The customer could not be imported.'),
      )
    } finally {
      setBusy(false)
    }
  }, [apiPath, contextId, entityId, entityLabel, kind, onImported, resourceKind, retryLastMutation, rows, runMutation, t])

  const handleKeyDown = useDialogKeyHandler({
    onConfirm: () => { if (canSubmit && !busy) void runImport('dry-run') },
    onCancel: () => onOpenChange(false),
  })

  const reportFor = (rowNumber: number): RowReport | undefined => report?.find((entry) => entry.rowNumber === rowNumber)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl" onKeyDown={handleKeyDown}>
        <DialogHeader>
          <DialogTitle>
            {isPerson
              ? t('customers.people.import.title', 'Import people')
              : t('customers.companies.import.title', 'Import companies')}
          </DialogTitle>
          <DialogDescription>
            {isPerson
              ? t('customers.people.import.description', 'Upload a CSV or Excel sheet of people. Review the validation report, then confirm to save the valid rows.')
              : t('customers.companies.import.description', 'Upload a CSV or Excel sheet of companies. Review the validation report, then confirm to save the valid rows.')}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept=".csv,.xlsx,.tsv"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void onPickFile(file)
                event.target.value = ''
              }}
            />
            <Button type="button" variant="outline" onClick={() => inputRef.current?.click()}>
              {t('customers.import.chooseFile', 'Choose a file')}
            </Button>
            <Button type="button" variant="ghost" onClick={downloadTemplate}>
              {t('customers.import.downloadTemplate', 'Download template')}
            </Button>
            {fileName ? <span className="text-sm text-muted-foreground">{fileName}</span> : null}
          </div>

          {missingHeaders.length ? (
            <p className="text-sm text-status-error-text">
              {t('customers.import.missingHeaders', 'Missing required columns: {columns}', {
                columns: missingHeaders.join(', '),
              })}
            </p>
          ) : null}
          {unknownHeaders.length ? (
            <p className="text-sm text-muted-foreground">
              {t('customers.import.unknownHeaders', 'Ignored columns: {columns}', {
                columns: unknownHeaders.join(', '),
              })}
            </p>
          ) : null}

          {rows.length ? (
            <div className="max-h-[45vh] overflow-auto rounded-md border border-border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-card">
                  <tr className="border-b border-border text-start text-muted-foreground">
                    <th className="px-3 py-2 text-start font-medium">{t('customers.import.row', 'Row')}</th>
                    <th className="px-3 py-2 text-start font-medium">{t('customers.import.columns.name', 'Name')}</th>
                    <th className="px-3 py-2 text-start font-medium">{t('customers.import.columns.email', 'Email')}</th>
                    <th className="px-3 py-2 text-start font-medium">{t('customers.import.columns.phone', 'Phone')}</th>
                    <th className="px-3 py-2 text-start font-medium">
                      {isPerson ? t('customers.import.columns.jobTitle', 'Job title') : t('customers.import.columns.industry', 'Industry')}
                    </th>
                    <th className="px-3 py-2 text-start font-medium">{t('customers.import.status', 'Status')}</th>
                    <th className="px-3 py-2 text-start font-medium">{t('customers.import.problems', 'Problems')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const serverReport = reportFor(row.rowNumber)
                    const problems = serverReport?.errors ?? row.errors
                    const status = serverReport?.status ?? (row.errors.length ? 'invalid' : 'valid')
                    const name = isPerson
                      ? [row.payload.firstName, row.payload.lastName].filter(Boolean).join(' ') || String(row.payload.displayName ?? '')
                      : String(row.payload.displayName ?? '')
                    return (
                      <tr key={row.rowNumber} className="border-b border-border/60">
                        <td className="px-3 py-2">{row.rowNumber}</td>
                        <td className="px-3 py-2">{name}</td>
                        <td className="px-3 py-2">{String(row.payload.primaryEmail ?? '')}</td>
                        <td className="px-3 py-2">{String(row.payload.primaryPhone ?? '')}</td>
                        <td className="px-3 py-2">
                          {isPerson ? String(row.payload.jobTitle ?? '') : String(row.payload.industry ?? '')}
                        </td>
                        <td className="px-3 py-2">
                          <Badge variant="secondary">
                            {t(`customers.import.status.${status}`, status)}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-status-error-text">{problems.join('; ')}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : null}

          {summary ? (
            <p className="text-sm text-muted-foreground">
              {summary.created !== undefined
                ? t('customers.import.summaryCommit', 'Rows: {total} · imported: {created} · failed: {failed} · invalid: {invalid}', {
                  total: summary.total,
                  created: summary.created,
                  failed: summary.failed ?? 0,
                  invalid: summary.invalid,
                })
                : t('customers.import.summaryDryRun', 'Rows: {total} · valid: {valid} · invalid: {invalid}', {
                  total: summary.total,
                  valid: summary.valid ?? 0,
                  invalid: summary.invalid,
                })}
            </p>
          ) : null}

          {error ? <p className="text-sm text-status-error-text">{error}</p> : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel', 'Cancel')}
          </Button>
          <Button type="button" variant="outline" disabled={!canSubmit || busy} onClick={() => { void runImport('dry-run') }}>
            {busy ? <Spinner className="me-2 size-4" /> : null}
            {t('customers.import.validate', 'Validate')}
          </Button>
          <Button
            type="button"
            disabled={!canSubmit || busy || !report || (summary?.valid ?? 0) === 0}
            onClick={() => { void runImport('commit') }}
          >
            {t('customers.import.commit', 'Import {count} {entity}', {
              count: summary?.valid ?? rows.length,
              entity: entityLabel,
            })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
