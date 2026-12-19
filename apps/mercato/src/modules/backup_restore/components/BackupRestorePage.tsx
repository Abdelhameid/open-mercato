"use client"

import * as React from 'react'
import { PageHeader } from '@open-mercato/ui/backend/Page'
import { Alert, AlertDescription, AlertTitle } from '@open-mercato/ui/primitives/alert'
import { Badge } from '@open-mercato/ui/primitives/badge'
import { Button } from '@open-mercato/ui/primitives/button'
import { Card, CardContent, CardHeader, CardTitle } from '@open-mercato/ui/primitives/card'
import { Checkbox } from '@open-mercato/ui/primitives/checkbox'
import { Input } from '@open-mercato/ui/primitives/input'
import { Label } from '@open-mercato/ui/primitives/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@open-mercato/ui/primitives/select'
import { Spinner } from '@open-mercato/ui/primitives/spinner'
import { flash } from '@open-mercato/ui/backend/FlashMessages'
import { apiCall, apiCallOrThrow } from '@open-mercato/ui/backend/utils/apiCall'
import { useGuardedMutation } from '@open-mercato/ui/backend/injection/useGuardedMutation'
import { useCurrentOrganization } from '@open-mercato/ui/backend/BackendChromeProvider'
import { useT } from '@open-mercato/shared/lib/i18n/context'

const EXPORT_API = '/api/backup_restore/export'
const RESTORE_API = '/api/backup_restore/restore'
const CONTEXT_ID = 'backup_restore.restore'
const BACKUP_FORMAT = 'open-mercato-organization-backup'

type BackupPayload = {
  format?: string
  version?: number
  exportedAt?: string
  tenantId?: string
  organizationId?: string
  tables?: Record<string, Record<string, unknown>[]>
  totalRows?: number
}

type ParsedRestoreFile = {
  backup: BackupPayload
  exportedAt: string | null
  tableCount: number
  totalRows: number
  tables: Array<{ table: string; rows: number }>
  scopeMismatch: boolean
}

type RestoreSummary = {
  mode: 'merge' | 'replace'
  tables: number
  rowsInBackup: number
  inserted: number
  skipped: number
  deleted: number
}

function parseRestoreFile(text: string): ParsedRestoreFile {
  const raw = JSON.parse(text) as unknown
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('invalid_format')
  }
  const record = raw as Record<string, unknown>
  if (record.format !== BACKUP_FORMAT || !record.tables || typeof record.tables !== 'object' || Array.isArray(record.tables)) {
    throw new Error('invalid_format')
  }
  const tables: Array<{ table: string; rows: number }> = []
  let totalRows = 0
  for (const [table, rows] of Object.entries(record.tables as Record<string, unknown>)) {
    if (!Array.isArray(rows)) throw new Error('invalid_format')
    tables.push({ table, rows: rows.length })
    totalRows += rows.length
  }
  tables.sort((left, right) => right.rows - left.rows || left.table.localeCompare(right.table))
  const backup: BackupPayload = {
    format: typeof record.format === 'string' ? record.format : undefined,
    version: typeof record.version === 'number' ? record.version : undefined,
    exportedAt: typeof record.exportedAt === 'string' ? record.exportedAt : undefined,
    tenantId: typeof record.tenantId === 'string' ? record.tenantId : undefined,
    organizationId: typeof record.organizationId === 'string' ? record.organizationId : undefined,
    tables: record.tables as Record<string, Record<string, unknown>[]>,
    totalRows,
  }
  return {
    backup,
    exportedAt: backup.exportedAt ?? null,
    tableCount: tables.length,
    totalRows,
    tables,
    scopeMismatch: false,
  }
}

export default function BackupRestorePage() {
  const t = useT()
  const currentOrganization = useCurrentOrganization()
  const [exporting, setExporting] = React.useState(false)
  const [lastExport, setLastExport] = React.useState<{ at: string; tables: number; rows: number } | null>(null)
  const [restoreFileName, setRestoreFileName] = React.useState<string | null>(null)
  const [parsed, setParsed] = React.useState<ParsedRestoreFile | null>(null)
  const [restoreError, setRestoreError] = React.useState<string | null>(null)
  const [mode, setMode] = React.useState<'merge' | 'replace'>('merge')
  const [replaceConfirmed, setReplaceConfirmed] = React.useState(false)
  const [restoring, setRestoring] = React.useState(false)
  const [lastRestore, setLastRestore] = React.useState<RestoreSummary | null>(null)
  const fileInputRef = React.useRef<HTMLInputElement | null>(null)

  const { runMutation, retryLastMutation } = useGuardedMutation<{
    formId: string
    resourceKind: string
    resourceId?: string
    retryLastMutation: () => Promise<boolean>
  }>({
    contextId: CONTEXT_ID,
    blockedMessage: t('ui.forms.flash.saveBlocked', 'Save blocked by validation'),
  })

  const downloadBackup = React.useCallback(async () => {
    setExporting(true)
    try {
      const call = await apiCall<BackupPayload>(EXPORT_API)
      if (!call.ok || !call.result || call.result.format !== BACKUP_FORMAT) {
        flash(t('backup_restore.errors.export_failed', 'Unable to create the backup.'), 'error')
        return
      }
      const backup = call.result
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      const stamp = new Date().toISOString().slice(0, 10)
      anchor.download = `organization-backup-${stamp}.json`
      anchor.click()
      URL.revokeObjectURL(url)
      const tables = Object.keys(backup.tables ?? {}).length
      const rows = backup.totalRows ?? 0
      setLastExport({ at: backup.exportedAt ?? new Date().toISOString(), tables, rows })
      flash(t('backup_restore.export.success', 'Backup downloaded ({tables} tables, {rows} rows).', { tables, rows }), 'success')
    } catch (caught) {
      flash(
        caught instanceof Error && caught.message
          ? caught.message
          : t('backup_restore.errors.export_failed', 'Unable to create the backup.'),
        'error',
      )
    } finally {
      setExporting(false)
    }
  }, [t])

  const onPickFile = React.useCallback(async (file: File) => {
    setRestoreError(null)
    setRestoreFileName(file.name)
    setMode('merge')
    setReplaceConfirmed(false)
    setParsed(null)
    setLastRestore(null)
    try {
      const text = await file.text()
      const next = parseRestoreFile(text)
      const mismatch = !!currentOrganization && !!next.backup.organizationId && next.backup.organizationId !== currentOrganization.id
      setParsed({ ...next, scopeMismatch: mismatch })
      if (mismatch) {
        setRestoreError(t('backup_restore.errors.scope_mismatch', 'This backup belongs to a different organization and cannot be restored here.'))
      }
    } catch {
      setRestoreError(t('backup_restore.errors.invalid_format', 'The file is not a valid Open Mercato backup.'))
    }
  }, [currentOrganization, t])

  const restoreBackup = React.useCallback(async () => {
    if (!parsed || parsed.scopeMismatch) return
    setRestoring(true)
    setRestoreError(null)
    try {
      const call = await runMutation<Awaited<ReturnType<typeof apiCallOrThrow>>>({
        operation: () => apiCallOrThrow(RESTORE_API, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ mode, backup: parsed.backup }),
        }, {
          errorMessage: t('backup_restore.errors.restore_failed', 'Unable to restore the backup.'),
        }),
        mutationPayload: { operation: 'backup_restore.restore', mode },
        context: {
          formId: CONTEXT_ID,
          resourceKind: 'backup_restore:organization_backup',
          resourceId: 'restore',
          retryLastMutation,
        },
      })
      const summary = (call.result as { summary?: RestoreSummary } | null)?.summary
      if (summary) {
        setLastRestore(summary)
        flash(
          t('backup_restore.restore.success', 'Backup restored: {inserted} rows inserted, {skipped} skipped, {deleted} removed.', {
            inserted: summary.inserted,
            skipped: summary.skipped,
            deleted: summary.deleted,
          }),
          'success',
        )
      } else {
        flash(t('backup_restore.restore.successShort', 'Backup restored.'), 'success')
      }
    } catch (caught) {
      setRestoreError(
        caught instanceof Error && caught.message
          ? caught.message
          : t('backup_restore.errors.restore_failed', 'Unable to restore the backup.'),
      )
    } finally {
      setRestoring(false)
    }
  }, [mode, parsed, retryLastMutation, runMutation, t])

  const canRestore =
    !!parsed
    && !parsed.scopeMismatch
    && !restoring
    && (mode === 'merge' || replaceConfirmed)

  return (
    <>
      <PageHeader
        title={t('backup_restore.page.title', 'Backup & restore')}
        description={t(
          'backup_restore.page.description',
          'Download a JSON backup of the current organization records, or restore a previous backup.',
        )}
      />

      {!currentOrganization ? (
        <Alert variant="warning">
          <AlertTitle>{t('backup_restore.organization.requiredTitle', 'Select a specific organization')}</AlertTitle>
          <AlertDescription>
            {t(
              'backup_restore.organization.requiredBody',
              'Backup and restore work against one organization. Choose an organization in the organization switcher first.',
            )}
          </AlertDescription>
        </Alert>
      ) : (
        <Alert variant="info">
          <AlertTitle>{currentOrganization.name}</AlertTitle>
          <AlertDescription>
            {t(
              'backup_restore.organization.scopeBody',
              'The backup contains the business records owned by this organization. Uploaded files and derived search indexes are not included.',
            )}
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t('backup_restore.export.title', 'Create backup')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {t(
              'backup_restore.export.description',
              'The backup file includes customers, financial accounts and opening entries, HR, fleet, freight, transport, rental and other organization records.',
            )}
          </p>
          <Button type="button" onClick={() => { void downloadBackup() }} disabled={exporting || !currentOrganization}>
            {exporting ? <Spinner className="me-2 size-4" /> : null}
            {t('backup_restore.export.action', 'Download backup')}
          </Button>
          {lastExport ? (
            <p className="text-xs text-muted-foreground">
              {t('backup_restore.export.last', 'Last backup: {at} · {tables} tables · {rows} rows', {
                at: lastExport.at,
                tables: lastExport.tables,
                rows: lastExport.rows,
              })}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('backup_restore.restore.title', 'Restore backup')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {t(
              'backup_restore.restore.description',
              'Choose a backup file exported for this organization, review its contents, then confirm the restore.',
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void onPickFile(file)
                event.target.value = ''
              }}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              disabled={!currentOrganization || restoring}
            >
              {t('backup_restore.restore.chooseFile', 'Choose backup file')}
            </Button>
            {restoreFileName ? <span className="text-sm text-muted-foreground">{restoreFileName}</span> : null}
          </div>

          {parsed ? (
            <div className="space-y-3 rounded-md border border-border p-3">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span>
                  {t('backup_restore.restore.summaryTables', '{count} tables', { count: parsed.tableCount })}
                </span>
                <Badge variant="secondary">
                  {t('backup_restore.restore.summaryRows', '{count} rows', { count: parsed.totalRows })}
                </Badge>
                {parsed.exportedAt ? (
                  <span className="text-muted-foreground">
                    {t('backup_restore.restore.exportedAt', 'Exported {at}', { at: parsed.exportedAt })}
                  </span>
                ) : null}
              </div>
              {parsed.tables.length > 0 ? (
                <div className="max-h-48 overflow-auto rounded border border-border">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-card">
                      <tr className="border-b border-border text-start text-muted-foreground">
                        <th className="px-3 py-1.5 text-start font-medium">{t('backup_restore.restore.table', 'Table')}</th>
                        <th className="px-3 py-1.5 text-end font-medium">{t('backup_restore.restore.rows', 'Rows')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsed.tables.slice(0, 50).map((entry) => (
                        <tr key={entry.table} className="border-b border-border/60">
                          <td className="px-3 py-1.5 font-mono">{entry.table}</td>
                          <td className="px-3 py-1.5 text-end tabular-nums">{entry.rows}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}

              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="backup-restore-mode">{t('backup_restore.restore.mode', 'Restore mode')}</Label>
                  <Select value={mode} onValueChange={(value) => setMode(value as 'merge' | 'replace')}>
                    <SelectTrigger id="backup-restore-mode">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="merge">{t('backup_restore.restore.modeMerge', 'Merge — add missing records')}</SelectItem>
                      <SelectItem value="replace">{t('backup_restore.restore.modeReplace', 'Replace — delete current records first')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <p className="self-end text-xs text-muted-foreground">
                  {mode === 'merge'
                    ? t('backup_restore.restore.modeMergeHint', 'Existing records are kept; rows from the backup are inserted when their id is not present.')
                    : t('backup_restore.restore.modeReplaceHint', 'Current organization rows in the backed-up tables are deleted before the backup rows are inserted. This cannot be undone.')}
                </p>
              </div>

              {mode === 'replace' ? (
                <label className="flex items-start gap-2 text-sm">
                  <Checkbox
                    checked={replaceConfirmed}
                    onCheckedChange={(value) => setReplaceConfirmed(value === true)}
                  />
                  <span>
                    {t(
                      'backup_restore.restore.replaceConfirm',
                      'I understand that current records in this organization will be removed before the backup is restored.',
                    )}
                  </span>
                </label>
              ) : null}
            </div>
          ) : null}

          {restoreError ? <p className="text-sm text-status-error-text">{restoreError}</p> : null}

          {lastRestore ? (
            <p className="text-sm text-muted-foreground">
              {t(
                'backup_restore.restore.lastSummary',
                'Restored {inserted} rows ({skipped} skipped, {deleted} removed) across {tables} tables.',
                {
                  inserted: lastRestore.inserted,
                  skipped: lastRestore.skipped,
                  deleted: lastRestore.deleted,
                  tables: lastRestore.tables,
                },
              )}
            </p>
          ) : null}

          <Button
            type="button"
            variant={mode === 'replace' ? 'destructive' : 'default'}
            disabled={!canRestore || !currentOrganization}
            onClick={() => { void restoreBackup() }}
          >
            {restoring ? <Spinner className="me-2 size-4" /> : null}
            {t('backup_restore.restore.action', 'Restore backup')}
          </Button>
        </CardContent>
      </Card>
    </>
  )
}
