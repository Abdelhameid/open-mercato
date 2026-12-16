import type { CommandBus, CommandRuntimeContext } from '@open-mercato/shared/lib/commands'
import type { FreightCommissionAccrual, FreightOrder } from '../data/entities'
import { toAmountNumber } from './money'

export type PayrollBridgeScope = { tenantId: string; organizationId: string }

export type CommissionIncentiveUpdate = { accrualId: string; incentiveId: string }

export type CommissionIncentiveResult = {
  updates: CommissionIncentiveUpdate[]
  incentiveIds: string[]
  warnings: string[]
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

/**
 * Creates one pending HR incentive per employee from the accrued commission
 * ledger. The freight accrual is the audit source; the HR incentive is the
 * payout source and still needs HR approval before a payroll run consumes it.
 */
export async function createCommissionIncentives(
  ctx: CommandRuntimeContext,
  _scope: PayrollBridgeScope,
  order: FreightOrder,
  accruals: FreightCommissionAccrual[],
  options: { enabled: boolean },
): Promise<CommissionIncentiveResult> {
  const updates: CommissionIncentiveUpdate[] = []
  const incentiveIds: string[] = []
  const warnings: string[] = []
  const active = accruals.filter((accrual) => accrual.status === 'accrued' && accrual.employeeId)
  if (active.length === 0) return { updates, incentiveIds, warnings }
  if (!options.enabled) {
    warnings.push('HR commission sync is disabled; accruals stay pending for payroll.')
    return { updates, incentiveIds, warnings }
  }
  const byEmployee = new Map<string, FreightCommissionAccrual[]>()
  for (const accrual of active) {
    const employeeId = accrual.employeeId as string
    const group = byEmployee.get(employeeId) ?? []
    group.push(accrual)
    byEmployee.set(employeeId, group)
  }
  const commandBus = ctx.container.resolve('commandBus') as CommandBus
  const today = new Date()
  for (const [employeeId, employeeAccruals] of byEmployee) {
    const amount = employeeAccruals.reduce((sum, accrual) => sum + toAmountNumber(accrual.computedAmountNet), 0)
    if (amount <= 0) continue
    const currencyCode = employeeAccruals[0]?.currencyCode ?? order.currencyCode
    try {
      const { result } = await commandBus.execute<Record<string, unknown>, { id: string }>(
        'hr_management.incentives.create',
        {
          input: {
            employeeId,
            incentiveType: 'commission',
            amount: amount.toFixed(4),
            currencyCode,
            periodStart: isoDate(today),
            periodEnd: isoDate(today),
            reason: `Freight commission ${order.orderNumber} — ${employeeAccruals.length} movement(s)`,
          },
          ctx,
        },
      )
      incentiveIds.push(result.id)
      for (const accrual of employeeAccruals) {
        updates.push({ accrualId: accrual.id, incentiveId: result.id })
      }
      try {
        const approval = await commandBus.execute<Record<string, unknown>, { submitted: boolean; approvalRequestId?: string }>(
          'hr_management.approvals.submit_for_entity',
          {
            input: {
              entityType: 'hr_employee_incentive',
              entityId: result.id,
              summary: `Freight commission ${order.orderNumber}`,
              payload: { incentiveId: result.id, employeeId, orderId: order.id },
            },
            ctx,
          },
        )
        if (!approval.result.submitted) {
          warnings.push(`No active HR approval workflow is configured for employee incentives; incentive ${result.id} stays pending until HR approves it.`)
        }
      } catch (approvalErr) {
        const approvalMessage = approvalErr instanceof Error ? approvalErr.message : 'unknown error'
        warnings.push(`Commission incentive ${result.id} could not be submitted for HR approval: ${approvalMessage}`)
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'unknown error'
      warnings.push(`Commission for employee ${employeeId} could not be sent to HR: ${message}`)
    }
  }
  if (incentiveIds.length > 0) {
    warnings.push('HR commission incentives are pending approval; approve them in the HR approvals inbox before the payroll run.')
  }
  return { updates, incentiveIds, warnings }
}
