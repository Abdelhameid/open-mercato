import type { FreightDocumentExtraction, FreightDocumentLink } from '../../data/entities'

export function serializeExtraction(row: FreightDocumentExtraction): Record<string, unknown> {
  return {
    id: row.id,
    orderId: row.orderId,
    movementId: row.movementId ?? null,
    attachmentId: row.attachmentId,
    documentKind: row.documentKind,
    status: row.status,
    source: row.source,
    provider: row.provider ?? null,
    model: row.model ?? null,
    schemaVersion: row.schemaVersion,
    extractedData: row.extractedData ?? null,
    normalizedData: row.normalizedData ?? null,
    appliedData: row.appliedData ?? null,
    confidence: row.confidence ?? null,
    warnings: row.warnings ?? null,
    errorCode: row.errorCode ?? null,
    errorMessage: row.errorMessage ?? null,
    appliedAt: row.appliedAt ?? null,
    appliedBy: row.appliedBy ?? null,
    extractedAt: row.extractedAt ?? null,
    createdAt: row.createdAt ?? null,
    updatedAt: row.updatedAt ?? null,
  }
}

export function serializeDocumentLink(row: FreightDocumentLink): Record<string, unknown> {
  return {
    id: row.id,
    orderId: row.orderId,
    movementId: row.movementId ?? null,
    expenseId: row.expenseId ?? null,
    extractionId: row.extractionId ?? null,
    attachmentId: row.attachmentId,
    documentKind: row.documentKind,
    reference: row.reference ?? null,
    linkedAt: row.linkedAt ?? null,
  }
}
