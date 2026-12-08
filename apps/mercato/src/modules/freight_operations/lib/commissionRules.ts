import type { CommissionBasis, OrderLegType } from '../data/entities'

export type CommissionRuleCandidate = {
  id: string
  code: string
  name: string
  isActive: boolean
  priority: number
  effectiveFrom?: Date | string | null
  effectiveTo?: Date | string | null
  customerId?: string | null
  legType?: OrderLegType | null
  portOfLoadingId?: string | null
  portOfDischargeId?: string | null
  originText?: string | null
  destinationText?: string | null
  vehicleTypeId?: string | null
  equipmentType?: string | null
  basis: CommissionBasis
  rateAmount: string
  minimumAmount?: string | null
  maximumAmount?: string | null
  currencyCode: string
  includeBillableExpensesInRevenue: boolean
}

export type CommissionMatchFacts = {
  customerId: string
  legType: OrderLegType
  portOfLoadingId?: string | null
  portOfDischargeId?: string | null
  origin: string
  destination: string
  vehicleTypeId?: string | null
  equipmentType?: string | null
  movementDate: Date
  currencyCode: string
}

function toTime(value: Date | string | null | undefined): number | null {
  if (!value) return null
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime()
  return Number.isFinite(time) ? time : null
}

function textMatches(ruleValue: string | null | undefined, factValue: string): boolean {
  if (!ruleValue) return true
  return ruleValue.trim().toLowerCase() === factValue.trim().toLowerCase()
}

function specificity(rule: CommissionRuleCandidate): number {
  let score = 0
  if (rule.customerId) score += 16
  if (rule.portOfLoadingId) score += 4
  if (rule.portOfDischargeId) score += 4
  if (rule.portOfLoadingId || rule.portOfDischargeId) score += 4
  if (rule.legType) score += 8
  if (rule.vehicleTypeId || rule.equipmentType) score += 4
  return score
}

function matches(rule: CommissionRuleCandidate, facts: CommissionMatchFacts): boolean {
  if (!rule.isActive) return false
  if (rule.currencyCode.toUpperCase() !== facts.currencyCode.toUpperCase()) return false

  const movementTime = facts.movementDate.getTime()
  const from = toTime(rule.effectiveFrom)
  const to = toTime(rule.effectiveTo)
  if (from !== null && movementTime < from) return false
  if (to !== null && movementTime > to) return false

  if (rule.customerId && rule.customerId !== facts.customerId) return false
  if (rule.legType && rule.legType !== facts.legType) return false
  if (rule.portOfLoadingId && rule.portOfLoadingId !== facts.portOfLoadingId) return false
  if (rule.portOfDischargeId && rule.portOfDischargeId !== facts.portOfDischargeId) return false
  if (!textMatches(rule.originText, facts.origin)) return false
  if (!textMatches(rule.destinationText, facts.destination)) return false
  if (rule.vehicleTypeId && rule.vehicleTypeId !== facts.vehicleTypeId) return false
  if (rule.equipmentType && rule.equipmentType !== facts.equipmentType) return false
  return true
}

/**
 * Deterministic rule selection: highest specificity, then lowest priority
 * number, then newest effective date, then id. The caller supplies the
 * tenant/org-scoped rule set.
 */
export function selectCommissionRule(
  rules: CommissionRuleCandidate[],
  facts: CommissionMatchFacts,
): CommissionRuleCandidate | null {
  const candidates = rules.filter((rule) => matches(rule, facts))
  if (candidates.length === 0) return null
  candidates.sort((left, right) => {
    const specificityDelta = specificity(right) - specificity(left)
    if (specificityDelta !== 0) return specificityDelta
    if (left.priority !== right.priority) return left.priority - right.priority
    const leftFrom = toTime(left.effectiveFrom) ?? 0
    const rightFrom = toTime(right.effectiveFrom) ?? 0
    if (leftFrom !== rightFrom) return rightFrom - leftFrom
    return left.id.localeCompare(right.id)
  })
  return candidates[0] ?? null
}
