import { LockMode } from '@mikro-orm/core'
import type { EntityManager } from '@mikro-orm/postgresql'
import { registerCommand, type CommandBus, type CommandHandler, type CommandRuntimeContext } from '@open-mercato/shared/lib/commands'
import { emitCrudSideEffects } from '@open-mercato/shared/lib/commands/helpers'
import type { DataEngine } from '@open-mercato/shared/lib/data/engine'
import { createLogger } from '@open-mercato/shared/lib/logger'
import {
  FreightContainerType,
  FreightDocumentExtraction,
  FreightDocumentLink,
  FreightOrder,
  FreightOrderContainer,
  FreightOrderExpense,
  FreightPort,
  type DocumentKind,
  type ExpenseKind,
} from '../data/entities'
import {
  applyExtractionSchema,
  createExtractionSchema,
  extractionActionSchema,
  type ApplyExtractionInput,
  type CreateExtractionInput,
} from '../data/validators'
import { normalizeExtractionData } from '../lib/extraction/normalize'
import { EXTRACTION_SCHEMA_VERSION, extractionSchemaForKind } from '../lib/extraction/schemas'
import { raiseFreightError } from '../lib/errors'
import { toAmountNumber } from '../lib/money'
import { emitFreightEvent } from '../events'
import { resolveScope } from './crud'
import {
  FREIGHT_DOCUMENT_EXTRACTION_ENTITY_ID,
  freightDocumentExtractionEvents,
  freightDocumentExtractionIndexer,
} from './entities'

const logger = createLogger('freight_operations')

type Scope = { tenantId: string; organizationId: string }

type RecordExtractionInput = {
  id: string
  status: 'completed' | 'failed'
  source?: 'ai' | 'manual'
  extractedData?: Record<string, unknown> | null
  normalizedData?: Record<string, unknown> | null
  confidence?: number | null
  warnings?: string[] | null
  errorCode?: string | null
  errorMessage?: string | null
  provider?: string | null
  model?: string | null
}

type ApplySummary = {
  fields: string[]
  containersAdded: number
  containersUpdated: number
  expensesCreated: number
  expensesSkipped: number
  warnings: string[]
}

const BILL_FIELDS: Array<{ key: string; field: keyof FreightOrder }> = [
  { key: 'blNumber', field: 'blNumber' },
  { key: 'blIssueDate', field: 'blIssueDate' },
  { key: 'importerName', field: 'importerName' },
  { key: 'shippingLine', field: 'shippingLine' },
  { key: 'vesselName', field: 'vesselName' },
  { key: 'voyageNumber', field: 'voyageNumber' },
  { key: 'countryOfOrigin', field: 'countryOfOrigin' },
  { key: 'shipmentWeightKg', field: 'shipmentWeightKg' },
  { key: 'cargoDescription', field: 'cargoDescription' },
]

function entityManager(ctx: CommandRuntimeContext): EntityManager {
  return (ctx.container.resolve('em') as EntityManager).fork()
}

function commandBusOf(ctx: CommandRuntimeContext): CommandBus {
  return ctx.container.resolve('commandBus') as CommandBus
}

function readString(source: Record<string, unknown>, key: string): string | null {
  const value = source[key]
  if (typeof value !== 'string') return null
  const text = value.trim()
  return text.length > 0 ? text : null
}

function readNumber(source: Record<string, unknown>, key: string): number | null {
  const value = source[key]
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function readRecordArray(source: Record<string, unknown>, key: string): Record<string, unknown>[] {
  const value = source[key]
  if (!Array.isArray(value)) return []
  return value.filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object' && !Array.isArray(entry))
}

function isEmptyValue(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim().length === 0)
}

function toIsoDate(value: string | null): string | null {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null
}

async function emitExtractionChange(
  ctx: CommandRuntimeContext,
  extraction: FreightDocumentExtraction,
  scope: Scope,
  action: 'created' | 'updated' | 'deleted',
): Promise<void> {
  const dataEngine = ctx.container.resolve('dataEngine') as DataEngine
  await emitCrudSideEffects({
    dataEngine,
    action,
    entity: extraction,
    identifiers: { id: extraction.id, ...scope },
    actorUserId: ctx.auth?.sub ?? null,
    events: freightDocumentExtractionEvents,
    indexer: freightDocumentExtractionIndexer,
  })
}

async function resolveScopedOrder(
  tx: EntityManager,
  scope: Scope,
  orderId: string,
): Promise<FreightOrder> {
  const order = await tx.findOne(FreightOrder, {
    id: orderId,
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    deletedAt: null,
  })
  if (!order) return raiseFreightError(404, 'order_not_found', 'Freight order not found.')
  if (order.orderType !== 'port_import') {
    return raiseFreightError(409, 'not_port_order', 'Document extraction is only available for port-import orders.')
  }
  return order
}

async function findLink(
  tx: EntityManager,
  scope: Scope,
  input: { orderId: string; attachmentId: string; documentKind: DocumentKind },
): Promise<FreightDocumentLink | null> {
  return tx.findOne(FreightDocumentLink, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    orderId: input.orderId,
    attachmentId: input.attachmentId,
    documentKind: input.documentKind,
    deletedAt: null,
  })
}

const createExtractionCommand: CommandHandler<CreateExtractionInput, { extractionId: string }> = {
  id: 'freight_operations.extractions.create',
  async execute(rawInput, ctx) {
    const input = createExtractionSchema.parse(rawInput)
    const scope = resolveScope(ctx)
    const em = entityManager(ctx)
    const extraction = await em.transactional(async (tx) => {
      const order = await resolveScopedOrder(tx, scope, input.orderId)
      if (order.closeStatus !== 'open' && order.closeStatus !== 'failed') {
        return raiseFreightError(409, 'order_closed', 'A closed order cannot receive new documents.')
      }
      const existing = await tx.findOne(FreightDocumentExtraction, {
        tenantId: scope.tenantId,
        organizationId: scope.organizationId,
        attachmentId: input.attachmentId,
        documentKind: input.documentKind,
        deletedAt: null,
      })
      if (existing) {
        return raiseFreightError(409, 'extraction_exists', 'This attachment was already registered for the order.')
      }
      const created = tx.create(FreightDocumentExtraction, {
        tenantId: scope.tenantId,
        organizationId: scope.organizationId,
        orderId: order.id,
        movementId: input.movementId ?? null,
        attachmentId: input.attachmentId,
        documentKind: input.documentKind,
        status: 'pending',
        source: 'ai',
        schemaVersion: EXTRACTION_SCHEMA_VERSION,
        createdBy: ctx.auth?.sub ?? null,
      })
      tx.persist(created)
      await tx.flush()
      const link = tx.create(FreightDocumentLink, {
        tenantId: scope.tenantId,
        organizationId: scope.organizationId,
        orderId: order.id,
        movementId: input.movementId ?? null,
        extractionId: created.id,
        attachmentId: input.attachmentId,
        documentKind: input.documentKind,
        reference: input.reference ?? null,
        linkedBy: ctx.auth?.sub ?? null,
        linkedAt: new Date(),
      })
      tx.persist(link)
      await tx.flush()
      return created
    })
    await emitExtractionChange(ctx, extraction, scope, 'created')
    return { extractionId: extraction.id }
  },
  buildLog: ({ result, ctx }) => {
    const scope = resolveScope(ctx)
    return {
      actionLabel: 'Register freight document extraction',
      resourceKind: FREIGHT_DOCUMENT_EXTRACTION_ENTITY_ID,
      resourceId: result.extractionId,
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    }
  },
}

const recordExtractionCommand: CommandHandler<RecordExtractionInput, { extractionId: string }> = {
  id: 'freight_operations.extractions.record',
  async execute(rawInput, ctx) {
    const input = rawInput
    const scope = resolveScope(ctx)
    const em = entityManager(ctx)
    const extraction = await em.transactional(async (tx) => {
      const current = await tx.findOne(
        FreightDocumentExtraction,
        { id: input.id, tenantId: scope.tenantId, organizationId: scope.organizationId, deletedAt: null },
        { lockMode: LockMode.PESSIMISTIC_WRITE },
      )
      if (!current) return raiseFreightError(404, 'extraction_not_found', 'Freight document extraction not found.')
      if (current.status === 'applied' || current.status === 'discarded') {
        return raiseFreightError(409, 'extraction_locked', 'An applied or discarded extraction cannot change.')
      }
      current.status = input.status
      current.source = input.source ?? 'ai'
      current.extractedData = input.extractedData ?? current.extractedData ?? null
      current.normalizedData = input.normalizedData ?? null
      current.confidence = input.confidence === null || input.confidence === undefined
        ? null
        : String(input.confidence)
      current.warnings = input.warnings ?? null
      current.errorCode = input.errorCode ?? null
      current.errorMessage = input.errorMessage ?? null
      current.provider = input.provider ?? current.provider ?? null
      current.model = input.model ?? current.model ?? null
      current.extractedAt = input.status === 'completed' ? new Date() : current.extractedAt ?? null
      current.updatedAt = new Date()
      tx.persist(current)
      await tx.flush()
      return current
    })
    await emitExtractionChange(ctx, extraction, scope, 'updated')
    await emitFreightEvent(
      input.status === 'completed'
        ? 'freight_operations.document.extraction_completed'
        : 'freight_operations.document.extraction_failed',
      {
        id: extraction.id,
        orderId: extraction.orderId,
        documentKind: extraction.documentKind,
        status: extraction.status,
        errorCode: extraction.errorCode ?? null,
        tenantId: scope.tenantId,
        organizationId: scope.organizationId,
      },
    )
    return { extractionId: extraction.id }
  },
  buildLog: ({ input, ctx }) => {
    const scope = resolveScope(ctx)
    return {
      actionLabel: 'Record freight document extraction',
      resourceKind: FREIGHT_DOCUMENT_EXTRACTION_ENTITY_ID,
      resourceId: String(input.id),
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    }
  },
}

type ExistingContainerInput = {
  containerTypeId: string | null
  containerTypeSnapshot: Record<string, unknown> | null
  containerNumber: string | null
  sealNumber: string | null
  tareWeightKg: string | null
  grossWeightKg: string | null
  payloadWeightKg: string | null
  source: FreightOrderContainer['source']
  position: number
}

async function resolvePortByText(
  tx: EntityManager,
  scope: Scope,
  text: string,
): Promise<FreightPort | null> {
  const ports = await tx.find(FreightPort, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    deletedAt: null,
  })
  const needle = text.trim().toLowerCase()
  return ports.find((port) =>
    port.code.toLowerCase() === needle
    || port.name.toLowerCase() === needle
    || (port.nameAr ?? '').trim().toLowerCase() === needle) ?? null
}

function portSnapshot(port: FreightPort): Record<string, unknown> {
  return {
    id: port.id,
    code: port.code,
    name: port.name,
    nameAr: port.nameAr ?? null,
    countryCode: port.countryCode,
  }
}

async function applyBillOfLading(
  tx: EntityManager,
  ctx: CommandRuntimeContext,
  scope: Scope,
  order: FreightOrder,
  data: Record<string, unknown>,
  input: ApplyExtractionInput,
  summary: ApplySummary,
): Promise<void> {
  const overwrite = new Set(input.overwriteFields ?? [])
  const patch: Record<string, unknown> = {}
  for (const { key, field } of BILL_FIELDS) {
    const raw = readString(data, key)
    if (!raw) continue
    const currentValue = order[field]
    if (!overwrite.has(key) && !isEmptyValue(currentValue)) continue
    if (key === 'blIssueDate') {
      const isoDate = toIsoDate(raw)
      if (!isoDate) {
        summary.warnings.push(`The B/L issue date "${raw}" is not a valid ISO date and was skipped.`)
        continue
      }
      patch[key] = isoDate
    } else if (key === 'countryOfOrigin') {
      patch[key] = raw.length === 2 ? raw.toUpperCase() : raw
    } else {
      patch[key] = raw
    }
    summary.fields.push(key)
  }
  const loadingName = readString(data, 'portOfLoadingName')
  if (loadingName && (overwrite.has('portOfLoadingId') || !order.portOfLoadingId)) {
    const port = await resolvePortByText(tx, scope, loadingName)
    if (port) {
      patch.portOfLoadingId = port.id
      patch.portOfLoadingSnapshot = portSnapshot(port)
      summary.fields.push('portOfLoadingId')
    } else {
      summary.warnings.push(`The port of loading "${loadingName}" is not in the port master data.`)
    }
  }
  const dischargeName = readString(data, 'portOfDischargeName')
  if (dischargeName && (overwrite.has('portOfDischargeId') || !order.portOfDischargeId)) {
    const port = await resolvePortByText(tx, scope, dischargeName)
    if (port) {
      patch.portOfDischargeId = port.id
      patch.portOfDischargeSnapshot = portSnapshot(port)
      summary.fields.push('portOfDischargeId')
    } else {
      summary.warnings.push(`The port of discharge "${dischargeName}" is not in the port master data.`)
    }
  }
  if (Object.keys(patch).length > 0) {
    await commandBusOf(ctx).execute('freight_operations.orders.update', {
      input: { id: order.id, ...patch },
      ctx,
    })
  }

  const containers = readRecordArray(data, 'containers')
  if (containers.length === 0) return
  const existingRows = await tx.find(FreightOrderContainer, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    orderId: order.id,
    deletedAt: null,
  })
  const containerTypes = await tx.find(FreightContainerType, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    deletedAt: null,
  })
  const typeByCode = new Map(containerTypes.map((type) => [type.code.toUpperCase(), type]))
  const merged: ExistingContainerInput[] = existingRows.map((row, index) => ({
    containerTypeId: row.containerTypeId ?? null,
    containerTypeSnapshot: (row.containerTypeSnapshot as Record<string, unknown> | null | undefined) ?? null,
    containerNumber: row.containerNumber ?? null,
    sealNumber: row.sealNumber ?? null,
    tareWeightKg: row.tareWeightKg ?? null,
    grossWeightKg: row.grossWeightKg ?? null,
    payloadWeightKg: row.payloadWeightKg ?? null,
    source: row.source,
    position: row.position ?? index,
  }))
  const byNumber = new Map(merged.filter((row) => row.containerNumber).map((row) => [row.containerNumber as string, row]))
  let position = merged.length
  for (const container of containers) {
    const number = readString(container, 'containerNumber')
    const typeCode = readString(container, 'containerTypeCode')?.toUpperCase() ?? null
    const type = typeCode ? typeByCode.get(typeCode) ?? null : null
    const tareWeightKg = readString(container, 'tareWeightKg')
    const grossWeightKg = readString(container, 'grossWeightKg')
    const sealNumber = readString(container, 'sealNumber')
    const existing = number ? byNumber.get(number) : undefined
    if (existing && !input.overwriteContainers) continue
    if (existing) {
      if (type) {
        existing.containerTypeId = type.id
        existing.containerTypeSnapshot = {
          id: type.id,
          code: type.code,
          name: type.name,
          tareWeightKg: type.tareWeightKg,
        }
      }
      existing.sealNumber = sealNumber ?? existing.sealNumber
      existing.tareWeightKg = tareWeightKg ?? existing.tareWeightKg
      existing.grossWeightKg = grossWeightKg ?? existing.grossWeightKg
      summary.containersUpdated += 1
      continue
    }
    merged.push({
      containerTypeId: type?.id ?? null,
      containerTypeSnapshot: type
        ? { id: type.id, code: type.code, name: type.name, tareWeightKg: type.tareWeightKg }
        : null,
      containerNumber: number,
      sealNumber,
      tareWeightKg,
      grossWeightKg,
      payloadWeightKg: null,
      source: 'extracted',
      position,
    })
    position += 1
    summary.containersAdded += 1
  }
  if (summary.containersAdded === 0 && summary.containersUpdated === 0) return
  await commandBusOf(ctx).execute('freight_operations.orders.containers.replace', {
    input: { id: order.id, containers: merged },
    ctx,
  })
}

function defaultExpenseKind(kind: DocumentKind): ExpenseKind {
  switch (kind) {
    case 'carrier_invoice':
      return 'carrier_freight'
    case 'yard_invoice':
      return 'yard_storage'
    case 'appointment_invoice':
      return 'appointment_slot'
    default:
      return 'other'
  }
}

function defaultBillable(kind: DocumentKind): boolean {
  return kind === 'yard_invoice' || kind === 'appointment_invoice'
}

async function applyInvoice(
  tx: EntityManager,
  ctx: CommandRuntimeContext,
  scope: Scope,
  order: FreightOrder,
  extraction: FreightDocumentExtraction,
  data: Record<string, unknown>,
  input: ApplyExtractionInput,
  summary: ApplySummary,
): Promise<void> {
  if (input.createExpenses === false) return
  const dataCurrency = readString(data, 'currencyCode')?.toUpperCase() ?? null
  if (dataCurrency && dataCurrency !== order.currencyCode.toUpperCase()) {
    summary.warnings.push(
      `The invoice currency ${dataCurrency} differs from the order currency ${order.currencyCode}; no expenses were created.`,
    )
    return
  }
  const lines = readRecordArray(data, 'lines')
  if (lines.length === 0) {
    summary.warnings.push('The invoice contains no readable lines, so no expenses were created.')
    return
  }
  const invoiceNumber = readString(data, 'invoiceNumber')
  const invoiceDate = toIsoDate(readString(data, 'invoiceDate'))
  const vendorName = readString(data, 'vendorName') ?? readString(data, 'carrierName')
  const existingExpenses = await tx.find(FreightOrderExpense, {
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    orderId: order.id,
    deletedAt: null,
  })
  const billedKinds: ExpenseKind[] = ['carrier_freight', 'appointment_slot', 'parking', 'waiting_area', 'yard_storage', 'handling', 'toll', 'other']
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    const lineKind = readString(line, 'kind')
    const kind: ExpenseKind = lineKind && (billedKinds as string[]).includes(lineKind)
      ? lineKind as ExpenseKind
      : defaultExpenseKind(extraction.documentKind)
    const quantity = readNumber(line, 'quantity')
    const unitAmountNet = readNumber(line, 'unitAmountNet')
    const computedNet = quantity !== null && unitAmountNet !== null ? quantity * unitAmountNet : null
    const netAmount = readNumber(line, 'netAmount') ?? computedNet ?? unitAmountNet
    if (netAmount === null || netAmount <= 0) {
      summary.warnings.push(`Invoice line ${index + 1} has no readable amount and was skipped.`)
      continue
    }
    const netString = netAmount.toFixed(4)
    const duplicate = existingExpenses.some((expense) =>
      expense.kind === kind
      && Math.abs(toAmountNumber(expense.netAmount) - netAmount) < 0.005
      && (invoiceNumber ? expense.invoiceNumber === invoiceNumber : true))
    if (duplicate) {
      summary.expensesSkipped += 1
      continue
    }
    const billable = defaultBillable(extraction.documentKind)
      || kind === 'appointment_slot'
      || kind === 'parking'
      || kind === 'waiting_area'
      || kind === 'yard_storage'
    const description = readString(line, 'description')
      ?? `${extraction.documentKind.replace(/_/g, ' ')} line ${index + 1}`
    try {
      const { result } = await commandBusOf(ctx).execute<Record<string, unknown>, { expenseId: string }>(
        'freight_operations.expenses.create',
        {
          input: {
            orderId: order.id,
            kind,
            description,
            quantity: '1',
            unitAmountNet: netString,
            vatRate: readNumber(line, 'vatRate') ?? order.vatRate,
            serviceDate: toIsoDate(readString(line, 'serviceDate')),
            currencyCode: order.currencyCode,
            isBillable: billable,
            customerChargeNet: billable ? netString : null,
            invoiceNumber,
            invoiceDate,
            vendorNameSnapshot: vendorName,
            reference: readString(line, 'reference'),
            invoiceAttachmentId: extraction.attachmentId,
            extractionId: extraction.id,
            position: index,
          },
          ctx,
        },
      )
      summary.expensesCreated += 1
    } catch (err) {
      const message = err instanceof Error ? err.message : 'unknown error'
      summary.warnings.push(`Invoice line ${index + 1} could not be recorded as an expense: ${message}`)
    }
  }
}

const applyExtractionCommand: CommandHandler<ApplyExtractionInput, { extractionId: string; applied: ApplySummary }> = {
  id: 'freight_operations.extractions.apply',
  async execute(rawInput, ctx) {
    const input = applyExtractionSchema.parse(rawInput)
    const scope = resolveScope(ctx)
    const em = entityManager(ctx)
    const claimed = await em.transactional(async (tx) => {
      const extraction = await tx.findOne(
        FreightDocumentExtraction,
        { id: input.id, tenantId: scope.tenantId, organizationId: scope.organizationId, deletedAt: null },
        { lockMode: LockMode.PESSIMISTIC_WRITE },
      )
      if (!extraction) return raiseFreightError(404, 'extraction_not_found', 'Freight document extraction not found.')
      if (extraction.status === 'applied') {
        return raiseFreightError(409, 'extraction_already_applied', 'The extracted facts are already applied.')
      }
      if (extraction.status === 'discarded') {
        return raiseFreightError(409, 'extraction_discarded', 'A discarded extraction cannot be applied.')
      }
      let normalized = input.data ?? (extraction.normalizedData as Record<string, unknown> | null)
      if (input.data) {
        const raw = extractionSchemaForKind(extraction.documentKind).safeParse(input.data)
        if (raw.success) {
          normalized = normalizeExtractionData(extraction.documentKind, raw.data) as Record<string, unknown>
        }
      }
      if (!normalized || Object.keys(normalized).length === 0) {
        return raiseFreightError(409, 'extraction_empty', 'Run the extraction before applying its facts.')
      }
      const order = await resolveScopedOrder(tx, scope, extraction.orderId)
      if (order.closeStatus !== 'open' && order.closeStatus !== 'failed') {
        return raiseFreightError(409, 'order_closed', 'A closed order cannot be changed by extraction.')
      }
      extraction.status = 'processing'
      extraction.updatedAt = new Date()
      tx.persist(extraction)
      await tx.flush()
      return { extraction, order, normalized }
    })
    const summary: ApplySummary = {
      fields: [],
      containersAdded: 0,
      containersUpdated: 0,
      expensesCreated: 0,
      expensesSkipped: 0,
      warnings: [...(claimed.extraction.warnings ?? [])],
    }
    const readEm = em.fork()
    try {
      if (claimed.extraction.documentKind === 'bill_of_lading') {
        await applyBillOfLading(readEm, ctx, scope, claimed.order, claimed.normalized, input, summary)
      } else if (claimed.extraction.documentKind !== 'other') {
        await applyInvoice(readEm, ctx, scope, claimed.order, claimed.extraction, claimed.normalized, input, summary)
      }
    } catch (err) {
      logger.error('freight_operations.extraction.apply_failed', { err, extractionId: claimed.extraction.id })
      throw err
    }
    const finalized = await em.transactional(async (tx) => {
      const current = await tx.findOne(
        FreightDocumentExtraction,
        { id: input.id, tenantId: scope.tenantId, organizationId: scope.organizationId, deletedAt: null },
        { lockMode: LockMode.PESSIMISTIC_WRITE },
      )
      if (!current) return raiseFreightError(404, 'extraction_not_found', 'Freight document extraction not found.')
      if (current.status === 'applied') {
        return raiseFreightError(409, 'extraction_already_applied', 'The extracted facts are already applied.')
      }
      current.status = 'applied'
      current.appliedData = { ...summary, data: claimed.normalized }
      current.appliedAt = new Date()
      current.appliedBy = ctx.auth?.sub ?? null
      current.updatedAt = new Date()
      tx.persist(current)
      const link = await findLink(tx, scope, {
        orderId: current.orderId,
        attachmentId: current.attachmentId,
        documentKind: current.documentKind,
      })
      if (link) {
        link.extractionId = current.id
        link.linkedAt = link.linkedAt ?? new Date()
        link.updatedAt = new Date()
        tx.persist(link)
      }
      await tx.flush()
      return current
    })
    await emitExtractionChange(ctx, finalized, scope, 'updated')
    await emitFreightEvent('freight_operations.document.applied', {
      id: finalized.id,
      orderId: finalized.orderId,
      documentKind: finalized.documentKind,
      fields: summary.fields,
      expensesCreated: summary.expensesCreated,
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    })
    return { extractionId: finalized.id, applied: summary }
  },
  buildLog: ({ input, ctx }) => {
    const scope = resolveScope(ctx)
    return {
      actionLabel: 'Apply freight document extraction',
      resourceKind: FREIGHT_DOCUMENT_EXTRACTION_ENTITY_ID,
      resourceId: String(input.id),
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    }
  },
}

const discardExtractionCommand: CommandHandler<{ id: string }, { extractionId: string }> = {
  id: 'freight_operations.extractions.discard',
  async execute(rawInput, ctx) {
    const input = extractionActionSchema.parse(rawInput)
    const scope = resolveScope(ctx)
    const em = entityManager(ctx)
    const extraction = await em.transactional(async (tx) => {
      const current = await tx.findOne(
        FreightDocumentExtraction,
        { id: input.id, tenantId: scope.tenantId, organizationId: scope.organizationId, deletedAt: null },
        { lockMode: LockMode.PESSIMISTIC_WRITE },
      )
      if (!current) return raiseFreightError(404, 'extraction_not_found', 'Freight document extraction not found.')
      if (current.status === 'applied') {
        return raiseFreightError(409, 'extraction_already_applied', 'An applied extraction cannot be discarded.')
      }
      current.status = 'discarded'
      current.updatedAt = new Date()
      tx.persist(current)
      await tx.flush()
      return current
    })
    await emitExtractionChange(ctx, extraction, scope, 'updated')
    await emitFreightEvent('freight_operations.document.discarded', {
      id: extraction.id,
      orderId: extraction.orderId,
      documentKind: extraction.documentKind,
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    })
    return { extractionId: extraction.id }
  },
  buildLog: ({ input, ctx }) => {
    const scope = resolveScope(ctx)
    return {
      actionLabel: 'Discard freight document extraction',
      resourceKind: FREIGHT_DOCUMENT_EXTRACTION_ENTITY_ID,
      resourceId: String(input.id),
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
    }
  },
}

registerCommand(createExtractionCommand)
registerCommand(recordExtractionCommand)
registerCommand(applyExtractionCommand)
registerCommand(discardExtractionCommand)

export const FREIGHT_EXTRACTION_APPLY_COMMAND_ID = 'freight_operations.extractions.apply'
