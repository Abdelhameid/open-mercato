export type ShutdownStepOutcome =
  | { status: 'completed' }
  | { status: 'failed'; error: unknown }
  | { status: 'timed-out' }

export const QUEUE_CLOSE_TIMEOUT_MS = 5000
export const WORKER_SHUTDOWN_TIMEOUT_MS = 15_000
export const WORKER_TELEMETRY_FLUSH_TIMEOUT_MS = 5000

function resolvePositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(raw ?? '', 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

export function resolveQueueCloseTimeoutMs(): number {
  return resolvePositiveInt(process.env.QUEUE_CLOSE_TIMEOUT_MS, QUEUE_CLOSE_TIMEOUT_MS)
}

export function resolveWorkerShutdownTimeoutMs(): number {
  return resolvePositiveInt(process.env.QUEUE_WORKER_SHUTDOWN_TIMEOUT_MS, WORKER_SHUTDOWN_TIMEOUT_MS)
}

export function createShutdownDeadline(timeoutMs: number): number {
  return Date.now() + timeoutMs
}

export function runShutdownStep(
  deadline: number,
  step: () => Promise<unknown> | unknown,
): Promise<ShutdownStepOutcome> {
  const remainingMs = deadline - Date.now()
  if (remainingMs <= 0) {
    return Promise.resolve({ status: 'timed-out' })
  }

  let work: Promise<unknown>
  try {
    work = Promise.resolve(step())
  } catch (error) {
    return Promise.resolve({ status: 'failed', error })
  }

  return new Promise((resolve) => {
    let settled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const finish = (outcome: ShutdownStepOutcome) => {
      if (settled) return
      settled = true
      if (timer !== undefined) clearTimeout(timer)
      resolve(outcome)
    }
    timer = setTimeout(() => finish({ status: 'timed-out' }), remainingMs)
    ;(timer as unknown as { unref?: () => void }).unref?.()
    work.then(
      () => finish({ status: 'completed' }),
      (error) => finish({ status: 'failed', error }),
    )
  })
}
