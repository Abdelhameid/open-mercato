import { createCommissionIncentives } from '../payrollBridge'

const order = {
  id: 'order-1',
  orderNumber: 'FO-1001',
  currencyCode: 'SAR',
} as never

const accruals = [
  {
    id: 'accrual-1',
    employeeId: 'employee-1',
    status: 'accrued',
    computedAmountNet: '250.00',
    currencyCode: 'SAR',
  },
] as never

describe('freight commission payroll bridge', () => {
  it('creates the HR incentive and submits it for approval', async () => {
    const execute = jest.fn()
      .mockResolvedValueOnce({ result: { id: 'incentive-1' } })
      .mockResolvedValueOnce({ result: { submitted: true, approvalRequestId: 'approval-1' } })
    const ctx = { container: { resolve: () => ({ execute }) } } as never

    const result = await createCommissionIncentives(ctx, { tenantId: 't', organizationId: 'o' } as never, order, accruals, { enabled: true })

    expect(result.incentiveIds).toEqual(['incentive-1'])
    expect(result.updates).toEqual([{ accrualId: 'accrual-1', incentiveId: 'incentive-1' }])
    expect(execute).toHaveBeenCalledTimes(2)
    expect(execute.mock.calls[0][0]).toBe('hr_management.incentives.create')
    expect(execute.mock.calls[0][1].input).toMatchObject({
      employeeId: 'employee-1',
      incentiveType: 'commission',
      amount: '250.0000',
      currencyCode: 'SAR',
    })
    expect(execute.mock.calls[1][0]).toBe('hr_management.approvals.submit_for_entity')
    expect(execute.mock.calls[1][1].input).toMatchObject({
      entityType: 'hr_employee_incentive',
      entityId: 'incentive-1',
      summary: 'Freight commission FO-1001',
    })
    expect(result.warnings.some((warning) => warning.includes('pending approval'))).toBe(true)
    expect(result.warnings.some((warning) => warning.includes('No active HR approval workflow'))).toBe(false)
  })

  it('warns when no HR approval workflow is active for incentives', async () => {
    const execute = jest.fn()
      .mockResolvedValueOnce({ result: { id: 'incentive-2' } })
      .mockResolvedValueOnce({ result: { submitted: false } })
    const ctx = { container: { resolve: () => ({ execute }) } } as never

    const result = await createCommissionIncentives(ctx, { tenantId: 't', organizationId: 'o' } as never, order, accruals, { enabled: true })

    expect(result.incentiveIds).toEqual(['incentive-2'])
    expect(result.warnings.some((warning) => warning.includes('No active HR approval workflow'))).toBe(true)
  })
})
