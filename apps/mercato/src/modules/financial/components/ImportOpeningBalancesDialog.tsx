"use client"

import * as React from 'react'
import { Button } from '@open-mercato/ui/primitives/button'
import { Badge } from '@open-mercato/ui/primitives/badge'
import { Input } from '@open-mercato/ui/primitives/input'
import { Label } from '@open-mercato/ui/primitives/label'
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
  buildOpeningBalanceImportTemplateCsv,
  parseOpeningBalanceImportRows,
  type OpeningBalanceImportParseResult,
  type OpeningBalanceImportRow,
} from '../lib/openingBalanceImport'

const API_PATH = '/api/financial/opening-balances/import'
const CONTEXT_ID = 'financial.opening-balances.import'
const ENTITY_ID = 'financial:gl_journal_entry'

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

type ImportResponse = {
  ok: boolean
  mode: 'dry-run' | 'commit'
  summary?: ImportSummary
  rows?: RowReport[]
  totals?: { debit: string; credit: string; balanced: boolean }
  errors?: string[]
  entry?: { id?: string; entryNumber?: string; total?: string }
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

export function ImportOpeningBalancesDialog({
  open,
  onOpenChange,
  onImported,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onImported: () => void
}) {
  const t = useT()
  const [openingDate, setOpeningDate] = React.useState(today())
  const [description, setDescription] = React.useState('')
  const [currencyCode, setCurrencyCode] = React.useState('SAR')
  const [rows, setRows] = React.useState<OpeningBalanceImportRow[]>([])
  const [unknownHeaders, setUnknownHeaders] = React.useState<string[]>([])
  const [missingHeaders, setMissingHeaders] = React.useState<string[]>([])
  const [clientTotals, setClientTotals] = React.useState<OpeningBalanceImportParseResult['totals'] | null>(null)
  const [fileName, setFileName] = React.useState<string | null>(null)
  const [report, setReport] = React.useState<RowReport[] | null>(null)
  const [summary, setSummary] = React.useState<ImportSummary | null>(null)
  const [serverTotals, setServerTotals] = React.useState<ImportResponse['totals'] | null>(null)
  const [serverErrors, setServerErrors] = React.useState<string[]>([])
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
    setOpeningDate(today())
    setDescription(t('financial.openingBalances.import.defaultDescription', 'Opening balances'))
    setCurrencyCode('SAR')
    setRows([])
    setReport(null)
    setSummary(null)
    setServerTotals(null)
    setServerErrors([])
    setClientTotals(null)
    setError(null)
    setFileName(null)
    setUnknownHeaders([])
    setMissingHeaders([])
  }, [open, t])

  const headerValid =
    openingDate.trim().length > 0
    && description.trim().length > 0
    && /^[a-zA-Z]{3}$/.test(currencyCode.trim())
  const clientInvalid = rows.filter((row) => row.errors.length > 0).length
  const canValidate = headerValid && rows.length > 0 && missingHeaders.length === 0 && clientInvalid === 0
  const canCommit = canValidate && !!report && (summary?.valid ?? 0) > 0 && (summary?.invalid ?? 0) === 0 && serverErrors.length === 0 && (serverTotals?.balanced ?? false)

  const downloadTemplate = React.useCallback(() => {
    const blob = new Blob([buildOpeningBalanceImportTemplateCsv()], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'opening-balances-template.csv'
    anchor.click()
    URL.revokeObjectURL(url)
  }, [])

  const onPickFile = React.useCallback(async (file: File) => {
    setError(null)
    setReport(null)
    setSummary(null)
    setServerTotals(null)
    setServerErrors([])
    setFileName(file.name)
    if (!isSpreadsheetAccepted(file.name)) {
      setError(t('financial.import.error.fileType', 'Upload a .csv or .xlsx file.'))
      setRows([])
      setClientTotals(null)
      return
    }
    try {
      const sheet = await readSpreadsheetFile(file)
      const parsed = parseOpeningBalanceImportRows(sheetToObjects(sheet))
      setRows(parsed.rows)
      setUnknownHeaders(parsed.unknownHeaders)
      setMissingHeaders(parsed.missingRequiredHeaders)
      setClientTotals(parsed.totals)
      if (!parsed.rows.length) {
        setError(t('financial.import.error.empty', 'The file has no data rows.'))
      }
    } catch (caught) {
      setRows([])
      setClientTotals(null)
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
            openingDate,
            description: description.trim(),
            currencyCode: currencyCode.trim().toUpperCase(),
            rows: rows.map((row) => ({ rowNumber: row.rowNumber, payload: row.payload })),
          }),
        }, {
          errorMessage: t('financial.openingBalances.import.error.failed', 'Unable to import the opening balances.'),
        }),
        mutationPayload: { operation: 'opening_balances.import', mode, count: rows.length },
        context: { formId: CONTEXT_ID, resourceKind: ENTITY_ID, resourceId: 'import:opening-balances', retryLastMutation },
      })
      const payload = response.result as ImportResponse | null
      setSummary(payload?.summary ?? null)
      setReport(payload?.rows ?? [])
      setServerTotals(payload?.totals ?? null)
      setServerErrors(payload?.errors ?? [])
      if (mode === 'commit') {
        flash(t('financial.openingBalances.import.success', 'Opening balances imported and posted.'), 'success')
        onOpenChange(false)
        onImported()
      }
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message
          ? caught.message
          : t('financial.openingBalances.import.error.failed', 'Unable to import the opening balances.'),
      )
    } finally {
      setBusy(false)
    }
  }, [currencyCode, description, onImported, onOpenChange, openingDate, retryLastMutation, rows, runMutation, t])

  const handleKeyDown = useDialogKeyHandler({
    onConfirm: () => { if (canValidate && !busy) void runImport('dry-run') },
    onCancel: () => onOpenChange(false),
  })

  const reportFor = (rowNumber: number): RowReport | undefined => report?.find((entry) => entry.rowNumber === rowNumber)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl" onKeyDown={handleKeyDown}>
        <DialogHeader>
          <DialogTitle>{t('financial.openingBalances.import.title', 'Import opening balances')}</DialogTitle>
          <DialogDescription>
            {t(
              'financial.openingBalances.import.description',
              'Upload a CSV or Excel sheet of account balances, review the validation and totals, then confirm to post the opening entry.',
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="opening-balances-import-date">{t('financial.openingBalances.fields.openingDate', 'Books open at')}</Label>
              <Input
                id="opening-balances-import-date"
                type="date"
                value={openingDate}
                onChange={(event) => setOpeningDate(event.target.value)}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="opening-balances-import-description">{t('financial.openingBalances.fields.description', 'Description')}</Label>
              <Input
                id="opening-balances-import-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="opening-balances-import-currency">{t('financial.openingBalances.fields.currencyCode', 'Currency (ISO 4217)')}</Label>
              <Input
                id="opening-balances-import-currency"
                value={currencyCode}
                maxLength={3}
                onChange={(event) => setCurrencyCode(event.target.value.toUpperCase())}
              />
            </div>
          </div>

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
            <div className="max-h-[40vh] overflow-auto rounded-md border border-border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-card">
                  <tr className="border-b border-border text-start text-muted-foreground">
                    <th className="px-3 py-2 text-start font-medium">{t('financial.import.row', 'Row')}</th>
                    <th className="px-3 py-2 text-start font-medium">{t('financial.accounts.columns.name', 'Account')}</th>
                    <th className="px-3 py-2 text-end font-medium">{t('financial.journal.columns.debit', 'Debit')}</th>
                    <th className="px-3 py-2 text-end font-medium">{t('financial.journal.columns.credit', 'Credit')}</th>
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
                        <td className="px-3 py-2">
                          <span className="font-mono text-xs">{String(row.payload.accountCode ?? '')}</span>
                          {row.payload.accountName ? (
                            <span className="ms-2 text-muted-foreground">{String(row.payload.accountName)}</span>
                          ) : null}
                        </td>
                        <td className="px-3 py-2 text-end tabular-nums">{String(row.payload.debitAmount ?? '')}</td>
                        <td className="px-3 py-2 text-end tabular-nums">{String(row.payload.creditAmount ?? '')}</td>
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

          {(serverTotals ?? clientTotals) ? (
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <span>
                {t('financial.openingBalances.import.totalDebit', 'Total debit')}:{' '}
                <span className="tabular-nums">{(serverTotals ?? clientTotals)?.debit}</span>
              </span>
              <span>
                {t('financial.openingBalances.import.totalCredit', 'Total credit')}:{' '}
                <span className="tabular-nums">{(serverTotals ?? clientTotals)?.credit}</span>
              </span>
              <Badge variant={(serverTotals ?? clientTotals)?.balanced ? 'secondary' : 'destructive'}>
                {(serverTotals ?? clientTotals)?.balanced
                  ? t('financial.openingBalances.import.balanced', 'Balanced')
                  : t('financial.openingBalances.import.unbalanced', 'Not balanced')}
              </Badge>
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

          {serverErrors.length ? (
            <ul className="list-disc space-y-1 ps-5 text-sm text-status-error-text">
              {serverErrors.map((message, index) => (
                <li key={`${index}-${message}`}>{message}</li>
              ))}
            </ul>
          ) : null}

          {error ? <p className="text-sm text-status-error-text">{error}</p> : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel', 'Cancel')}
          </Button>
          <Button type="button" variant="outline" disabled={!canValidate || busy} onClick={() => { void runImport('dry-run') }}>
            {busy ? <Spinner className="me-2 size-4" /> : null}
            {t('financial.import.validate', 'Validate')}
          </Button>
          <Button type="button" disabled={!canCommit || busy} onClick={() => { void runImport('commit') }}>
            {t('financial.openingBalances.import.commit', 'Import and post opening balances')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
