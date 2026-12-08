"use client"

import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@open-mercato/ui/primitives/button'
import { Textarea } from '@open-mercato/ui/primitives/textarea'
import { Checkbox } from '@open-mercato/ui/primitives/checkbox'
import { Badge } from '@open-mercato/ui/primitives/badge'
import { Input } from '@open-mercato/ui/primitives/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@open-mercato/ui/primitives/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@open-mercato/ui/primitives/dialog'
import { useDialogKeyHandler } from '@open-mercato/ui/hooks/useDialogKeyHandler'
import { LoadingMessage } from '@open-mercato/ui/backend/detail'
import { flash } from '@open-mercato/ui/backend/FlashMessages'
import { apiCall, apiCallOrThrow } from '@open-mercato/ui/backend/utils/apiCall'
import { useGuardedMutation } from '@open-mercato/ui/backend/injection/useGuardedMutation'
import { useT } from '@open-mercato/shared/lib/i18n/context'

const CONTEXT_ID = 'freight_operations.orders.documents'
const ENTITY_ID = 'freight_operations:freight_document_extraction'
const RESOURCE = '/api/freight_operations/orders/extractions'

const DOCUMENT_KIND_VALUES = [
  'bill_of_lading',
  'shipping_invoice',
  'carrier_invoice',
  'yard_invoice',
  'appointment_invoice',
  'other',
] as const

type DocumentKind = (typeof DOCUMENT_KIND_VALUES)[number]

export type ExtractionRow = {
  id: string
  orderId: string
  attachmentId: string
  documentKind: DocumentKind
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'applied' | 'discarded'
  source: 'ai' | 'manual'
  normalizedData: Record<string, unknown> | null
  appliedData: Record<string, unknown> | null
  confidence: string | null
  warnings: string[] | null
  errorCode: string | null
  errorMessage: string | null
  fileName: string | null
  mimeType: string | null
  fileSize: number | null
  createdAt: string | null
  updatedAt: string | null
}

function kindLabel(kind: string, t: ReturnType<typeof useT>): string {
  return t(`freight_operations.documents.kind.${kind}`, kind.replaceAll('_', ' '))
}

function statusLabel(status: string, t: ReturnType<typeof useT>): string {
  return t(`freight_operations.orders.documents.status.${status}`, status)
}

function templateForKind(kind: DocumentKind): Record<string, unknown> {
  if (kind === 'bill_of_lading') {
    return {
      blNumber: null,
      issueDate: null,
      importerName: null,
      shippingLine: null,
      vesselName: null,
      voyageNumber: null,
      countryOfOrigin: null,
      portOfLoadingName: null,
      portOfDischargeName: null,
      shipmentWeightKg: null,
      cargoDescription: null,
      containers: [],
      confidence: 1,
      warnings: [],
    }
  }
  if (kind === 'other') {
    return { notes: null, confidence: 1, warnings: [] }
  }
  return {
    invoiceNumber: null,
    invoiceDate: null,
    vendorName: null,
    currencyCode: null,
    netAmount: null,
    vatAmount: null,
    grossAmount: null,
    lines: [],
    confidence: 1,
    warnings: [],
  }
}

function ReviewDialog({
  row,
  open,
  onOpenChange,
  onApplied,
}: {
  row: ExtractionRow | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onApplied: () => void
}) {
  const t = useT()
  const [json, setJson] = React.useState('{}')
  const [overwriteFields, setOverwriteFields] = React.useState(false)
  const [overwriteContainers, setOverwriteContainers] = React.useState(false)
  const [createExpenses, setCreateExpenses] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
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
    if (!open || !row) return
    setJson(JSON.stringify(row.normalizedData ?? templateForKind(row.documentKind), null, 2))
    setOverwriteFields(false)
    setOverwriteContainers(false)
    setCreateExpenses(row.documentKind !== 'bill_of_lading' && row.documentKind !== 'other')
    setError(null)
  }, [open, row])

  const submit = React.useCallback(async () => {
    if (!row) return
    let data: Record<string, unknown>
    try {
      const parsed = JSON.parse(json)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error(t('freight_operations.orders.documents.invalidJsonObject', 'The reviewed facts must be a JSON object.'))
      }
      data = parsed as Record<string, unknown>
    } catch (caught) {
      setError(caught instanceof Error && caught.message
        ? caught.message
        : t('freight_operations.orders.documents.invalidJson', 'Enter valid JSON.'))
      return
    }
    try {
      if (row.status !== 'completed') {
        await runMutation<Awaited<ReturnType<typeof apiCallOrThrow>>>({
          operation: () => apiCallOrThrow(`${RESOURCE}/extract`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ id: row.id, manualData: data }),
          }, { errorMessage: t('freight_operations.orders.documents.reviewError', 'Unable to record the reviewed facts.') }),
          mutationPayload: { operation: 'documents.extract_manual', id: row.id },
          context: { formId: CONTEXT_ID, resourceKind: ENTITY_ID, resourceId: row.id, retryLastMutation },
        })
      }
      const call = await runMutation<Awaited<ReturnType<typeof apiCallOrThrow>>>({
        operation: () => apiCallOrThrow(`${RESOURCE}/apply`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            id: row.id,
            data,
            overwriteFields: overwriteFields
              ? ['blNumber', 'blIssueDate', 'importerName', 'shippingLine', 'vesselName', 'voyageNumber', 'countryOfOrigin', 'shipmentWeightKg', 'cargoDescription', 'portOfLoadingId', 'portOfDischargeId']
              : [],
            overwriteContainers,
            createExpenses,
          }),
        }, { errorMessage: t('freight_operations.orders.documents.applyError', 'Unable to apply the reviewed facts.') }),
        mutationPayload: { operation: 'documents.apply', id: row.id },
        context: { formId: CONTEXT_ID, resourceKind: ENTITY_ID, resourceId: row.id, retryLastMutation },
      })
      const applied = (call.result as { applied?: { warnings?: string[]; expensesCreated?: number } } | null)?.applied
      const warningCount = applied?.warnings?.length ?? 0
      flash(
        warningCount > 0
          ? t('freight_operations.orders.documents.appliedWithWarnings', 'Facts applied with {count} warning(s).', { count: warningCount })
          : t('freight_operations.orders.documents.applied', 'Facts applied.'),
        warningCount > 0 ? 'warning' : 'success',
      )
      onOpenChange(false)
      onApplied()
    } catch (caught) {
      setError(caught instanceof Error && caught.message
        ? caught.message
        : t('freight_operations.orders.documents.applyError', 'Unable to apply the reviewed facts.'))
    }
  }, [createExpenses, json, onApplied, onOpenChange, overwriteContainers, overwriteFields, retryLastMutation, row, runMutation, t])

  const handleKeyDown = useDialogKeyHandler({
    onConfirm: () => { void submit() },
    onCancel: () => onOpenChange(false),
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl" onKeyDown={handleKeyDown}>
        <DialogHeader>
          <DialogTitle>{t('freight_operations.orders.documents.reviewTitle', 'Review extracted facts')}</DialogTitle>
          <DialogDescription>
            {t('freight_operations.orders.documents.reviewDescription', 'Check the facts against the document, edit them if needed, then apply. Applied facts are audited.')}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Textarea
            value={json}
            onChange={(event) => setJson(event.target.value)}
            rows={18}
            className="font-mono text-xs"
            aria-label={t('freight_operations.orders.documents.facts', 'Extracted facts (JSON)')}
          />
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={overwriteFields} onCheckedChange={(value) => setOverwriteFields(value === true)} />
            {t('freight_operations.orders.documents.overwriteFields', 'Overwrite order fields that already have a value')}
          </label>
          {row?.documentKind === 'bill_of_lading' ? (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={overwriteContainers} onCheckedChange={(value) => setOverwriteContainers(value === true)} />
              {t('freight_operations.orders.documents.overwriteContainers', 'Overwrite existing container rows with the same number')}
            </label>
          ) : null}
          {row?.documentKind !== 'bill_of_lading' && row?.documentKind !== 'other' ? (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={createExpenses} onCheckedChange={(value) => setCreateExpenses(value === true)} />
              {t('freight_operations.orders.documents.createExpenses', 'Create expenses from the invoice lines')}
            </label>
          ) : null}
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('freight_operations.orders.documents.cancel', 'Cancel')}
          </Button>
          <Button type="button" onClick={() => { void submit() }}>
            {t('freight_operations.orders.documents.apply', 'Apply facts')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function UploadDialog({
  orderId,
  open,
  onOpenChange,
  onUploaded,
}: {
  orderId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onUploaded: () => void
}) {
  const t = useT()
  const [kind, setKind] = React.useState<DocumentKind>('bill_of_lading')
  const [file, setFile] = React.useState<File | null>(null)
  const [reference, setReference] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)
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
    setKind('bill_of_lading')
    setFile(null)
    setReference('')
    setError(null)
  }, [open])

  const submit = React.useCallback(async () => {
    if (!file) {
      setError(t('freight_operations.orders.documents.fileRequired', 'Choose a file to upload.'))
      return
    }
    try {
      const form = new FormData()
      form.set('orderId', orderId)
      form.set('documentKind', kind)
      form.set('file', file)
      if (reference.trim().length > 0) form.set('reference', reference.trim())
      await runMutation<Awaited<ReturnType<typeof apiCallOrThrow>>>({
        operation: () => apiCallOrThrow('/api/freight_operations/orders/attachments', {
          method: 'POST',
          body: form,
        }, { errorMessage: t('freight_operations.orders.documents.uploadError', 'Unable to upload the document.') }),
        mutationPayload: { operation: 'documents.upload', id: orderId },
        context: { formId: CONTEXT_ID, resourceKind: 'freight_operations:freight_order', resourceId: orderId, retryLastMutation },
      })
      flash(t('freight_operations.orders.documents.uploaded', 'Document uploaded.'), 'success')
      onOpenChange(false)
      onUploaded()
    } catch (caught) {
      setError(caught instanceof Error && caught.message
        ? caught.message
        : t('freight_operations.orders.documents.uploadError', 'Unable to upload the document.'))
    }
  }, [file, kind, onOpenChange, onUploaded, orderId, reference, retryLastMutation, runMutation, t])

  const handleKeyDown = useDialogKeyHandler({
    onConfirm: () => { void submit() },
    onCancel: () => onOpenChange(false),
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" onKeyDown={handleKeyDown}>
        <DialogHeader>
          <DialogTitle>{t('freight_operations.orders.documents.uploadTitle', 'Upload document')}</DialogTitle>
          <DialogDescription>
            {t('freight_operations.orders.documents.uploadDescription', 'PDF, JPEG, PNG or WebP up to 10 MB. The file stays attached to the order and is never sent for extraction automatically.')}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Select value={kind} onValueChange={(value) => setKind(value as DocumentKind)}>
            <SelectTrigger aria-label={t('freight_operations.orders.documents.documentKind', 'Document kind')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DOCUMENT_KIND_VALUES.map((value) => (
                <SelectItem key={value} value={value}>{kindLabel(value, t)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            aria-label={t('freight_operations.orders.documents.file', 'Document file')}
          />
          <Input
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            placeholder={t('freight_operations.orders.documents.reference', 'Reference (optional)')}
          />
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('freight_operations.orders.documents.cancel', 'Cancel')}
          </Button>
          <Button type="button" onClick={() => { void submit() }}>
            {t('freight_operations.orders.documents.upload', 'Upload')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function OrderDocumentsSection({
  orderId,
  canEdit,
  onChanged,
}: {
  orderId: string
  canEdit: boolean
  onChanged?: () => void
}) {
  const t = useT()
  const [uploadOpen, setUploadOpen] = React.useState(false)
  const [reviewing, setReviewing] = React.useState<ExtractionRow | null>(null)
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
    queryKey: ['freight-order-documents', orderId],
    queryFn: async (): Promise<ExtractionRow[]> => {
      const call = await apiCall<{ items?: ExtractionRow[] }>(`${RESOURCE}?orderId=${encodeURIComponent(orderId)}`)
      return call.result?.items ?? []
    },
  })

  const refetch = React.useCallback(() => {
    void query.refetch()
    onChanged?.()
  }, [onChanged, query])

  const runExtract = React.useCallback(async (row: ExtractionRow) => {
    try {
      const call = await runMutation<Awaited<ReturnType<typeof apiCallOrThrow>>>({
        operation: () => apiCallOrThrow(`${RESOURCE}/extract`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id: row.id }),
        }, { errorMessage: t('freight_operations.orders.documents.extractError', 'Unable to extract the document facts.') }),
        mutationPayload: { operation: 'documents.extract', id: row.id },
        context: { formId: CONTEXT_ID, resourceKind: ENTITY_ID, resourceId: row.id, retryLastMutation },
      })
      const status = (call.result as { status?: string } | null)?.status
      if (status === 'notConfigured' || status === 'aiUnavailable') {
        flash(
          t('freight_operations.orders.documents.aiUnavailable', 'AI extraction is not available. Enter the facts manually.'),
          'warning',
        )
      } else {
        flash(t('freight_operations.orders.documents.extracted', 'Facts extracted. Review them before applying.'), 'success')
      }
      refetch()
    } catch (caught) {
      flash(caught instanceof Error && caught.message
        ? caught.message
        : t('freight_operations.orders.documents.extractError', 'Unable to extract the document facts.'), 'error')
    }
  }, [refetch, retryLastMutation, runMutation, t])

  const runDiscard = React.useCallback(async (row: ExtractionRow) => {
    try {
      await runMutation<Awaited<ReturnType<typeof apiCallOrThrow>>>({
        operation: () => apiCallOrThrow(`${RESOURCE}/discard`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id: row.id }),
        }, { errorMessage: t('freight_operations.orders.documents.discardError', 'Unable to discard the extraction.') }),
        mutationPayload: { operation: 'documents.discard', id: row.id },
        context: { formId: CONTEXT_ID, resourceKind: ENTITY_ID, resourceId: row.id, retryLastMutation },
      })
      flash(t('freight_operations.orders.documents.discarded', 'Extraction discarded.'), 'success')
      refetch()
    } catch (caught) {
      flash(caught instanceof Error && caught.message
        ? caught.message
        : t('freight_operations.orders.documents.discardError', 'Unable to discard the extraction.'), 'error')
    }
  }, [refetch, retryLastMutation, runMutation, t])

  const rows = query.data ?? []

  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">
          {t('freight_operations.orders.documents.sectionTitle', 'Documents and extraction')}
        </h2>
        {canEdit ? (
          <Button type="button" size="sm" variant="outline" onClick={() => setUploadOpen(true)}>
            {t('freight_operations.orders.documents.uploadAction', 'Upload document')}
          </Button>
        ) : null}
      </div>

      {query.isLoading ? (
        <LoadingMessage label={t('freight_operations.orders.documents.loading', 'Loading documents…')} />
      ) : query.isError ? (
        <p className="text-sm text-destructive">
          {t('freight_operations.orders.documents.loadError', 'Could not load the documents.')}
        </p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t('freight_operations.orders.documents.empty', 'No documents uploaded yet.')}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-start text-muted-foreground">
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.documents.columns.file', 'File')}</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.documents.columns.kind', 'Kind')}</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.documents.columns.status', 'Status')}</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.documents.columns.confidence', 'Confidence')}</th>
                <th className="py-2 text-start font-medium">{t('freight_operations.orders.documents.columns.actions', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const locked = row.status === 'applied' || row.status === 'discarded'
                const confidence = row.confidence ? `${Math.round(Number(row.confidence) * 100)}%` : '—'
                return (
                  <tr key={row.id} className="border-b border-border/60 align-top">
                    <td className="py-2">
                      {row.fileName ?? row.attachmentId.slice(0, 8)}
                      {row.errorMessage ? (
                        <p className="mt-1 text-xs text-destructive">{row.errorMessage}</p>
                      ) : null}
                    </td>
                    <td className="py-2">{kindLabel(row.documentKind, t)}</td>
                    <td className="py-2">
                      <Badge variant={row.status === 'applied' ? 'default' : row.status === 'failed' ? 'destructive' : 'outline'}>
                        {statusLabel(row.status, t)}
                      </Badge>
                      {row.warnings && row.warnings.length > 0 ? (
                        <span className="ms-2 text-xs text-muted-foreground">
                          {t('freight_operations.orders.documents.warningCount', '{count} warning(s)', { count: row.warnings.length })}
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2">{confidence}</td>
                    <td className="py-2">
                      <div className="flex flex-wrap gap-2">
                        {!locked && row.status !== 'completed' ? (
                          <Button type="button" size="sm" variant="outline" onClick={() => { void runExtract(row) }}>
                            {t('freight_operations.orders.documents.extract', 'Extract')}
                          </Button>
                        ) : null}
                        {!locked ? (
                          <Button type="button" size="sm" variant={row.status === 'completed' ? 'default' : 'outline'} onClick={() => setReviewing(row)}>
                            {row.status === 'completed'
                              ? t('freight_operations.orders.documents.review', 'Review & apply')
                              : t('freight_operations.orders.documents.manual', 'Enter facts')}
                          </Button>
                        ) : null}
                        {!locked ? (
                          <Button type="button" size="sm" variant="ghost" onClick={() => { void runDiscard(row) }}>
                            {t('freight_operations.orders.documents.discard', 'Discard')}
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <UploadDialog orderId={orderId} open={uploadOpen} onOpenChange={setUploadOpen} onUploaded={refetch} />
      <ReviewDialog
        row={reviewing}
        open={reviewing !== null}
        onOpenChange={(open) => { if (!open) setReviewing(null) }}
        onApplied={refetch}
      />
    </section>
  )
}
