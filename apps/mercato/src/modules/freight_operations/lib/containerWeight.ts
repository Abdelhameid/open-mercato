/**
 * Client-safe container and billable-weight arithmetic.
 *
 * Weights are stored as numeric(18,3) strings; every calculation returns a
 * 3-decimal string so the form preview, the stored aggregate and the commission
 * basis all read the same value. An explicit override always wins over the
 * derived weight, which is the operator's escape hatch when the B/L weight is
 * authoritative and the container tare must not be added.
 */

const WEIGHT_SCALE = 3
const WEIGHT_FACTOR = 10 ** WEIGHT_SCALE

export type WeightSource = {
  shipmentWeightKg?: string | number | null
  containerTareTotalKg?: string | number | null
  includeContainerTare?: boolean | null
  overrideKg?: string | number | null
}

export type ContainerWeightInput = {
  tareWeightKg?: string | number | null
  grossWeightKg?: string | number | null
  payloadWeightKg?: string | number | null
}

function toFiniteNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export function roundWeight(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.round((value + Number.EPSILON) * WEIGHT_FACTOR) / WEIGHT_FACTOR
}

export function weightToString(value: number | null | undefined): string | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null
  return roundWeight(value).toFixed(WEIGHT_SCALE)
}

export function sumContainerTareKg(containers: ContainerWeightInput[]): string {
  const total = containers.reduce((sum, container) => {
    const tare = toFiniteNumber(container.tareWeightKg)
    return sum + (tare !== null && tare > 0 ? tare : 0)
  }, 0)
  return weightToString(total) ?? '0.000'
}

export function computeBillableWeightKg(source: WeightSource): string | null {
  const override = toFiniteNumber(source.overrideKg)
  if (override !== null) return weightToString(override)

  const shipment = toFiniteNumber(source.shipmentWeightKg)
  if (shipment === null) return null

  const tare = toFiniteNumber(source.containerTareTotalKg) ?? 0
  const includeTare = source.includeContainerTare !== false
  return weightToString(includeTare ? shipment + tare : shipment)
}

export function computeContainerPayloadKg(container: ContainerWeightInput): string | null {
  const explicit = toFiniteNumber(container.payloadWeightKg)
  if (explicit !== null) return weightToString(explicit)
  const gross = toFiniteNumber(container.grossWeightKg)
  const tare = toFiniteNumber(container.tareWeightKg)
  if (gross === null || tare === null) return null
  return weightToString(gross - tare)
}
