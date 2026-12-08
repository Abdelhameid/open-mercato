import type { EntityManager } from '@mikro-orm/postgresql'
import { roundToHalalas } from './money'

export type StatementScope = { tenantId: string; organizationId: string }

export type ClientStatementLine = {
  id: string
  kind: 'invoice' | 'payment' | 'credit_note' | 'debit_note'
  reference: string | null
  description: string | null
  occurredAt: string
  currencyCode: string
  debit: string
  credit: string
}

export type ClientStatement = {
  customerId: string
  from: string | null
  to: string | null
  currencyCode: string | null
  mixedCurrency: boolean
  openingBalance: string
  periodLines: ClientStatementLine[]
  totalDebits: string
  totalCredits: string
  closingBalance: string
}

type StatementRow = {
  id: string
  kind: ClientStatementLine['kind']
  reference: string | null
  description: string | null
  occurred_at: Date | string
  currency_code: string
  debit: string | null
  credit: string | null
}

function toAmount(value: string | null | undefined): number {
  if (!value) return 0
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function toAmountString(value: number): string {
  return roundToHalalas(value).toFixed(2)
}

/**
 * Freight-owned client account statement: invoices, payments and issued
 * credit/debit notes for one customer, with an opening balance computed from
 * everything strictly before the period. Amounts stay in the document currency;
 * no FX conversion is attempted and mixed currencies are flagged.
 */
export async function buildClientStatement(
  em: EntityManager,
  scope: StatementScope,
  input: { customerId: string; from?: string | null; to?: string | null; currencyCode?: string | null },
): Promise<ClientStatement> {
  const from = input.from ?? null
  const to = input.to ?? null
  const rows = await em.getConnection().execute<StatementRow[]>(
    `select i.id, 'invoice' as kind, i.invoice_number as reference,
            o.order_number as description,
            coalesce(i.issue_date, i.created_at) as occurred_at,
            i.currency_code, i.grand_total_gross_amount as debit, '0' as credit
     from sales_invoices i
     join sales_orders o on o.id = i.order_id
     where i.tenant_id = ? and i.organization_id = ? and i.deleted_at is null
       and o.customer_entity_id = ?
       and (i.status is null or lower(i.status) not in ('void', 'voided', 'cancelled'))
       and (?::date is null or coalesce(i.issue_date, i.created_at)::date <= ?::date)
     union all
     select p.id, 'payment' as kind, p.payment_reference as reference,
            o.order_number as description,
            coalesce(p.received_at, p.created_at) as occurred_at,
            p.currency_code, '0' as debit, p.amount as credit
     from sales_payments p
     join sales_orders o on o.id = p.order_id
     where p.tenant_id = ? and p.organization_id = ? and p.deleted_at is null
       and o.customer_entity_id = ?
       and (p.status is null or lower(p.status) not in ('void', 'voided', 'cancelled'))
       and (?::date is null or coalesce(p.received_at, p.created_at)::date <= ?::date)
     union all
     select n.id,
            case when n.note_type = 'credit' then 'credit_note' else 'debit_note' end as kind,
            n.note_number as reference,
            n.reason as description,
            coalesce(n.issue_date, n.created_at) as occurred_at,
            n.currency_code,
            case when n.note_type = 'debit' then n.gross_amount else '0' end as debit,
            case when n.note_type = 'credit' then n.gross_amount else '0' end as credit
     from freight_adjustment_notes n
     where n.tenant_id = ? and n.organization_id = ? and n.deleted_at is null
       and n.customer_id = ? and n.status = 'issued'
       and (?::date is null or coalesce(n.issue_date, n.created_at)::date <= ?::date)
     order by occurred_at`,
    [
      scope.tenantId, scope.organizationId, input.customerId, to, to,
      scope.tenantId, scope.organizationId, input.customerId, to, to,
      scope.tenantId, scope.organizationId, input.customerId, to, to,
    ],
  )
  const currency = input.currencyCode ? input.currencyCode.toUpperCase() : null
  const filtered = currency
    ? rows.filter((row) => row.currency_code?.toUpperCase() === currency)
    : rows
  const currencies = new Set(filtered.map((row) => row.currency_code?.toUpperCase()).filter(Boolean))
  const isBeforeFrom = (row: StatementRow): boolean => {
    if (!from) return false
    const time = new Date(row.occurred_at).getTime()
    return Number.isFinite(time) && time < new Date(`${from}T00:00:00.000Z`).getTime()
  }
  let opening = 0
  let totalDebits = 0
  let totalCredits = 0
  const periodLines: ClientStatementLine[] = []
  for (const row of filtered) {
    const debit = toAmount(row.debit)
    const credit = toAmount(row.credit)
    if (isBeforeFrom(row)) {
      opening += debit - credit
      continue
    }
    totalDebits += debit
    totalCredits += credit
    periodLines.push({
      id: row.id,
      kind: row.kind,
      reference: row.reference ?? null,
      description: row.description ?? null,
      occurredAt: new Date(row.occurred_at).toISOString(),
      currencyCode: (row.currency_code || currency || 'SAR').toUpperCase(),
      debit: toAmountString(debit),
      credit: toAmountString(credit),
    })
  }
  return {
    customerId: input.customerId,
    from,
    to,
    currencyCode: currency,
    mixedCurrency: !currency && currencies.size > 1,
    openingBalance: toAmountString(opening),
    periodLines,
    totalDebits: toAmountString(totalDebits),
    totalCredits: toAmountString(totalCredits),
    closingBalance: toAmountString(opening + totalDebits - totalCredits),
  }
}
