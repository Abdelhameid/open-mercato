import type { CommissionBasis } from '../data/entities'
import { amountToString, toAmountNumber } from './money'

export type CommissionFacts = {
  basis: CommissionBasis
  rateAmount: string | number
  minimumAmount?: string | number | null
  maximumAmount?: string | number | null
  distanceKm?: string | number | null
  billableWeightKg?: string | number | null
  revenueNet?: string | number | null
}

/**
 * The commission quantity is the number the rule's rate multiplies:
 * a movement count, kilometres, tons (billable kg / 1000), or revenue.
 */
export function computeCommissionBasisQuantity(input: CommissionFacts): string {
  switch (input.basis) {
    case 'per_km':
      return (toAmountNumber(input.distanceKm)).toFixed(4)
    case 'per_ton':
      return (toAmountNumber(input.billableWeightKg) / 1000).toFixed(4)
    case 'percentage_of_revenue':
      return toAmountNumber(input.revenueNet).toFixed(4)
    case 'per_movement':
    case 'fixed_per_order':
    default:
      return '1.0000'
  }
}

export function computeCommissionAmount(input: CommissionFacts): string {
  const rate = toAmountNumber(input.rateAmount)
  const quantity = toAmountNumber(computeCommissionBasisQuantity(input))
  let amount = 0
  switch (input.basis) {
    case 'per_km':
    case 'per_ton':
      amount = rate * quantity
      break
    case 'percentage_of_revenue':
      amount = (rate / 100) * quantity
      break
    case 'per_movement':
    case 'fixed_per_order':
    default:
      amount = rate
      break
  }
  const minimum = input.minimumAmount === null || input.minimumAmount === undefined
    ? null
    : toAmountNumber(input.minimumAmount)
  const maximum = input.maximumAmount === null || input.maximumAmount === undefined
    ? null
    : toAmountNumber(input.maximumAmount)
  if (minimum !== null) amount = Math.max(amount, minimum)
  if (maximum !== null) amount = Math.min(amount, maximum)
  return amountToString(Math.max(0, amount))
}
