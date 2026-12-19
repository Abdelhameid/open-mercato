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
  buildAccountImportTemplateCsv,
  parseAccountImportRows,
  type AccountImportRow,
} from '../lib/accountImport'

const API_PATH = '/api/financial/accounts/import'
const CONTEXT_ID = 'financial.accounts.import'
const ENTITY_ID = 'financial:gl_account'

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

export function ImportAccountsDialog({
  open,
  onOpenChange,
  onImported,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onImported: () => void
}) {
  const t = useT()
  const [rows, setRows] = React.useState<AccountImportRow[]>([])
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
    contextId: CONTEXT_ID,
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
    const blob = new Blob([buildAccountImportTemplateCsv()], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'financial-accounts-template.csv'
    anchor.click()
    URL.revokeObjectURL(url)
  }, [])

  const onPickFile = React.useCallback(async (file: File) => {
    setError(null)
    setReport(null)
    setSummary(null)
    setFileName(file.name)
    if (!isSpreadsheetAccepted(file.name)) {
      setError(t('financial.import.error.fileType', 'Upload a .csv or .xlsx file.'))
      setRows([])
      return
    }
    try {
      const sheet = await readSpreadsheetFile(file)
      const parsed = parseAccountImportRows(sheetToObjects(sheet))
      setRows(parsed.rows)
      setUnknownHeaders(parsed.unknownHeaders)
      setMissingHeaders(parsed.missingRequiredHeaders)
      if (!parsed.rows.length) {
        setError(t('financial.import.error.empty', 'The file has no data rows.'))
      }
    } catch (caught) {
      setRows([])
      setError(
        caught instanceof Error && caught.message
          ? caught.message
          : t('financial.import.error.read', 'Could not read the file.'),
      )
    }
  }, [t])

  const runImport = React.useCallback(async (mode: 'dry-run' | 'commit') => {
    setBusy(true)
    setError(null)
    try {
      const response = await runMutation<Awaited<ReturnType<typeof apiCallOrThrow>>>({
        operation: () => apiCallOrThrow(API_PATH, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            mode,
            rows: rows.map((row) => ({ rowNumber: row.rowNumber, payload: row.payload })),
          }),
        }, {
          errorMessage: t('financial.import.error.failed', 'The import could not be completed.'),
        }),
        mutationPayload: { operation: 'accounts.import', mode, count: rows.length },
        context: { formId: CONTEXT_ID, resourceKind: ENTITY_ID, resourceId: 'import:accounts', retryLastMutation },
      })
      const payload = response.result as { summary?: ImportSummary; rows?: RowReport[] } | null
      setSummary(payload?.summary ?? null)
      setReport(payload?.rows ?? [])
      if (mode === 'commit') {
        const created = payload?.summary?.created ?? 0
        if (created > 0) {
          flash(t('financial.accounts.import.success', '{count} account(s) imported.', { count: created }), 'success')
          onImported()
        }
        if ((payload?.summary?.failed ?? 0) > 0) {
          setError(t('financial.import.error.partial', 'Some rows could not be imported — see the report below.'))
        }
      }
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message
          ? caught.message
          : t('financial.import.error.failed', 'The import could not be completed.'),
      )
    } finally {
      setBusy(false)
    }
  }, [onImported, retryLastMutation, rows, runMutation, t])

  const handleKeyDown = useDialogKeyHandler({
    onConfirm: () => { if (canSubmit && !busy) void runImport('dry-run') },
    onCancel: () => onOpenChange(false),
  })

  const reportFor = (rowNumber: number): RowReport | undefined => report?.find((entry) => entry.rowNumber === rowNumber)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl" onKeyDown={handleKeyDown}>
        <DialogHeader>
          <DialogTitle>{t('financial.accounts.import.title', 'Import accounts')}</DialogTitle>
          <DialogDescription>
            {t(
              'financial.accounts.import.description',
              'Upload a CSV or Excel sheet of accounts. Review the validation report, then confirm to save the valid rows.',
            )}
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
              {t('financial.import.chooseFile', 'Choose a file')}
            </Button>
            <Button type="button" variant="ghost" onClick={downloadTemplate}>
              {t('financial.import.downloadTemplate', 'Download template')}
            </Button>
            {fileName ? <span className="text-sm text-muted-foreground">{fileName}</span> : null}
          </div>

          {missingHeaders.length ? (
            <p className="text-sm text-status-error-text">
              {t('financial.import.missingHeaders', 'Missing required columns: {columns}', {
                columns: missingHeaders.join(', '),
              })}
            </p>
          ) : null}
          {unknownHeaders.length ? (
            <p className="text-sm text-muted-foreground">
              {t('financial.import.unknownHeaders', 'Ignored columns: {columns}', {
                columns: unknownHeaders.join(', '),
              })}
            </p>
          ) : null}

          {rows.length ? (
            <div className="max-h-[45vh] overflow-auto rounded-md border border-border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-card">
                  <tr className="border-b border-border text-start text-muted-foreground">
                    <th className="px-3 py-2 text-start font-medium">{t('financial.import.row', 'Row')}</th>
                    <th className="px-3 py-2 text-start font-medium">{t('financial.accounts.columns.code', 'Code')}</th>
                    <th className="px-3 py-2 text-start font-medium">{t('financial.accounts.columns.name', 'Account')}</th>
                    <th className="px-3 py-2 text-start font-medium">{t('financial.accounts.columns.class', 'Class')}</th>
                    <th className="px-3 py-2 text-start font-medium">{t('financial.accounts.columns.normalBalance', 'Normal balance')}</th>
                    <th className="px-3 py-2 text-start font-medium">{t('financial.accounts.columns.currency', 'Currency')}</th>
                    <th className="px-3 py-2 text-start font-medium">{t('financial.import.status', 'Status')}</th>
                    <th className="px-3 py-2 text-start font-medium">{t('financial.import.problems', 'Problems')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const serverReport = reportFor(row.rowNumber)
                    const problems = serverReport?.errors ?? row.errors
                    const status = serverReport?.status ?? (row.errors.length ? 'invalid' : 'valid')
                    return (
                      <tr key={row.rowNumber} className="border-b border-border/60">
                        <td className="px-3 py-2">{row.rowNumber}</td>
                        <td className="px-3 py-2 font-mono text-xs">{String(row.payload.code ?? '')}</td>
                        <td className="px-3 py-2">{String(row.payload.name ?? '')}</td>
                        <td className="px-3 py-2">{String(row.payload.accountClass ?? '')}</td>
                        <td className="px-3 py-2">{String(row.payload.normalBalance ?? '')}</td>
                        <td className="px-3 py-2">{String(row.payload.currencyCode ?? 'SAR')}</td>
                        <td className="px-3 py-2">
                          <Badge variant="secondary">
                            {t(`financial.import.status.${status}`, status)}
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
                ? t('financial.import.summaryCommit', 'Rows: {total} · imported: {created} · failed: {failed} · invalid: {invalid}', {
                  total: summary.total,
                  created: summary.created,
                  failed: summary.failed ?? 0,
                  invalid: summary.invalid,
                })
                : t('financial.import.summaryDryRun', 'Rows: {total} · valid: {valid} · invalid: {invalid}', {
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
            {t('financial.import.validate', 'Validate')}
          </Button>
          <Button
            type="button"
            disabled={!canSubmit || busy || !report || (summary?.valid ?? 0) === 0}
            onClick={() => { void runImport('commit') }}
          >
            {t('financial.accounts.import.commit', 'Import {count} accounts', { count: summary?.valid ?? rows.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
