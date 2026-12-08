import type { EntityManager } from '@mikro-orm/postgresql'
import { roundToHalalas, toAmountNumber } from './money'

export type JobSummaryScope = { tenantId: string; organizationId: string }

export type JobSummaryRow = {
  orderId: string
  orderNumber: string
  blNumber: string | null
  closeStatus: string
  closedAt: string | null
  movementCount: number
  revenueNet: string
  apCostNet: string
  commissionNet: string
  marginNet: string
  marginPercent: string | null
}

export type JobSummary = {
  customerId: string
  from: string | null
  to: string | null
  rows: JobSummaryRow[]
  totals: {
    revenueNet: string
    apCostNet: string
    commissionNet: string
    marginNet: string
    marginPercent: string | null
  }
}

type OrderRow = {
  id: string
  order_number: string
  bl_number: string | null
  close_status: string
  closed_at: Date | string | null
  movement_count: string | number
}

type RevenueRow = { order_id: string; revenue: string | null }
type CostRow = { order_id: string; cost: string | null }
type CommissionRow = { order_id: string; commission: string | null }

function amount(value: string | number | null | undefined): number {
  return typeof value === 'number' ? value : toAmountNumber(value)
}

function money(value: number): string {
  return roundToHalalas(value).toFixed(2)
}

function percent(margin: number, revenue: number): string | null {
  if (revenue <= 0) return null
  return ((margin / revenue) * 100).toFixed(2)
}

/**
 * Per-order job summary for the statement period: revenue from the sales
 * invoice, AP cost from the linked vendor bills, driver commission from the
 * accrual ledger, and the resulting margin. All reads are batch queries scoped
 * by tenant and organization.
 */
export async function buildJobSummary(
  em: EntityManager,
  scope: JobSummaryScope,
  input: { customerId: string; from?: string | null; to?: string | null },
): Promise<JobSummary> {
  const from = input.from ?? null
  const to = input.to ?? null
  const orders = await em.getConnection().execute<OrderRow[]>(
    `select o.id, o.order_number, o.bl_number, o.close_status, o.closed_at,
            (select count(*) from freight_order_movements m
              where m.order_id = o.id and m.deleted_at is null and m.status <> 'cancelled') as movement_count
     from freight_orders o
     where o.tenant_id = ? and o.organization_id = ? and o.deleted_at is null
       and o.customer_id = ?
       and o.order_type = 'port_import'
       and o.close_status = 'closed'
       and (?::date is null or coalesce(o.closed_at, o.invoiced_at, o.updated_at)::date >= ?::date)
       and (?::date is null or coalesce(o.closed_at, o.invoiced_at, o.updated_at)::date <= ?::date)
     order by coalesce(o.closed_at, o.invoiced_at, o.updated_at), o.order_number`,
    [scope.tenantId, scope.organizationId, input.customerId, from, from, to, to],
  )
  if (orders.length === 0) {
    return {
      customerId: input.customerId,
      from,
      to,
      rows: [],
      totals: {
        revenueNet: money(0),
        apCostNet: money(0),
        commissionNet: money(0),
        marginNet: money(0),
        marginPercent: null,
      },
    }
  }
  const orderIds = orders.map((order) => order.id)
  const placeholders = orderIds.map(() => '?').join(', ')
  const [revenues, costs, commissions] = await Promise.all([
    em.getConnection().execute<RevenueRow[]>(
      `select o.id as order_id, sum(i.grand_total_net_amount) as revenue
       from freight_orders o
       join sales_invoices i on i.id = o.sales_invoice_id
       where o.id in (${placeholders}) and o.tenant_id = ? and o.organization_id = ?
         and i.deleted_at is null
         and (i.status is null or lower(i.status) not in ('void', 'voided', 'cancelled'))
       group by o.id`,
      [...orderIds, scope.tenantId, scope.organizationId],
    ),
    em.getConnection().execute<CostRow[]>(
      `select l.order_id, sum(v.subtotal_net_amount) as cost
       from (
         select distinct m.order_id, m.carrier_ap_invoice_id as invoice_id
         from freight_order_movements m
         where m.order_id in (${placeholders}) and m.tenant_id = ? and m.organization_id = ?
           and m.deleted_at is null and m.carrier_ap_invoice_id is not null
         union
         select distinct e.order_id, e.ap_vendor_invoice_id as invoice_id
         from freight_order_expenses e
         where e.order_id in (${placeholders}) and e.tenant_id = ? and e.organization_id = ?
           and e.deleted_at is null and e.ap_vendor_invoice_id is not null
       ) l
       join ap_vendor_invoices v on v.id = l.invoice_id
       where v.deleted_at is null
         and lower(v.status) not in ('void', 'voided', 'cancelled')
       group by l.order_id`,
      [...orderIds, scope.tenantId, scope.organizationId, ...orderIds, scope.tenantId, scope.organizationId],
    ),
    em.getConnection().execute<CommissionRow[]>(
      `select order_id, sum(computed_amount_net) as commission
       from freight_commission_accruals
       where order_id in (${placeholders}) and tenant_id = ? and organization_id = ?
         and deleted_at is null and voided_at is null
         and status in ('accrued', 'included', 'paid')
       group by order_id`,
      [...orderIds, scope.tenantId, scope.organizationId],
    ),
  ])
  const revenueByOrder = new Map(revenues.map((row) => [row.order_id, amount(row.revenue)]))
  const costByOrder = new Map(costs.map((row) => [row.order_id, amount(row.cost)]))
  const commissionByOrder = new Map(commissions.map((row) => [row.order_id, amount(row.commission)]))
  let totalRevenue = 0
  let totalCost = 0
  let totalCommission = 0
  const rows: JobSummaryRow[] = orders.map((order) => {
    const revenue = revenueByOrder.get(order.id) ?? 0
    const cost = costByOrder.get(order.id) ?? 0
    const commission = commissionByOrder.get(order.id) ?? 0
    const margin = revenue - cost - commission
    totalRevenue += revenue
    totalCost += cost
    totalCommission += commission
    return {
      orderId: order.id,
      orderNumber: order.order_number,
      blNumber: order.bl_number ?? null,
      closeStatus: order.close_status,
      closedAt: order.closed_at ? new Date(order.closed_at).toISOString() : null,
      movementCount: Number(order.movement_count) || 0,
      revenueNet: money(revenue),
      apCostNet: money(cost),
      commissionNet: money(commission),
      marginNet: money(margin),
      marginPercent: percent(margin, revenue),
    }
  })
  const totalMargin = totalRevenue - totalCost - totalCommission
  return {
    customerId: input.customerId,
    from,
    to,
    rows,
    totals: {
      revenueNet: money(totalRevenue),
      apCostNet: money(totalCost),
      commissionNet: money(totalCommission),
      marginNet: money(totalMargin),
      marginPercent: percent(totalMargin, totalRevenue),
    },
  }
}
