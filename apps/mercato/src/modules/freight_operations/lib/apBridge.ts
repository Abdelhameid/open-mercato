import type { EntityManager } from '@mikro-orm/postgresql'
import type { CommandBus, CommandRuntimeContext } from '@open-mercato/shared/lib/commands'
import { amountToString, computeLineEnvelope, toAmountNumber } from './money'

export type ApBridgeScope = { tenantId: string; organizationId: string }

export type ApDraftLine = {
  description: string
  expenseAccountId: string
  netAmount: string | number
  vatRate: string | number | null | undefined
}

export type EnsureApDraftInput = {
  vendorId: string
  internalNumber: string
  vendorInvoiceNumber?: string | null
  issueDate: string
  dueDate?: string | null
  currencyCode: string
  description: string
  lines: ApDraftLine[]
}

export type EnsureApDraftResult = {
  invoiceId: string
  status: string
  adopted: boolean
}

export function deterministicInternalNumber(parts: Array<string | null | undefined>): string {
  return parts
    .filter((part): part is string => Boolean(part && part.trim().length > 0))
    .join('-')
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 50)
}

/**
 * Creates (or adopts) the draft AP bill for one vendor/currency group. The
 * deterministic internal number makes retries idempotent: an existing bill is
 * adopted as-is, and a posted bill is never touched.
 */
export async function ensureApDraft(
  ctx: CommandRuntimeContext,
  scope: ApBridgeScope,
  input: EnsureApDraftInput,
): Promise<EnsureApDraftResult> {
  const em = (ctx.container.resolve('em') as EntityManager).fork()
  const existing = await em.getConnection().execute<Array<{ id: string; status: string }>>(
    `select id, status from ap_vendor_invoices
     where internal_number = ? and tenant_id = ? and organization_id = ? and deleted_at is null
     limit 1`,
    [input.internalNumber, scope.tenantId, scope.organizationId],
  )
  if (existing[0]) {
    return { invoiceId: existing[0].id, status: existing[0].status, adopted: true }
  }
  const lines = input.lines.map((line) => {
    const net = toAmountNumber(line.netAmount)
    const envelope = computeLineEnvelope(net, line.vatRate)
    return {
      description: line.description.slice(0, 500),
      expenseAccountId: line.expenseAccountId,
      quantity: '1',
      unitPriceNet: amountToString(net),
      totalNetAmount: amountToString(envelope.net),
      taxRate: amountToString(Number(line.vatRate ?? 0)),
      taxAmount: amountToString(envelope.tax),
      totalGrossAmount: amountToString(envelope.gross),
    }
  })
  const commandBus = ctx.container.resolve('commandBus') as CommandBus
  const { result } = await commandBus.execute<Record<string, unknown>, { id: string }>(
    'financial.ap_vendor_invoices.create',
    {
      input: {
        vendorId: input.vendorId,
        internalNumber: input.internalNumber,
        vendorInvoiceNumber: input.vendorInvoiceNumber ?? null,
        issueDate: input.issueDate,
        dueDate: input.dueDate ?? null,
        currencyCode: input.currencyCode,
        notes: input.description.slice(0, 2000),
        lines,
      },
      ctx,
    },
  )
  return { invoiceId: result.id, status: 'draft', adopted: false }
}
