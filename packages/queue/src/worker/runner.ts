import { createQueue } from '../factory'
import { createLogger } from '@open-mercato/shared/lib/logger'
import {
  getTelemetryRuntime,
  isTelemetryBackendEnabled,
} from '@open-mercato/shared/lib/telemetry/runtime'
import {
  createShutdownDeadline,
  resolveWorkerShutdownTimeoutMs,
  runShutdownStep,
  WORKER_TELEMETRY_FLUSH_TIMEOUT_MS,
} from '../shutdown'
import type { Queue, JobHandler, AsyncQueueOptions, QueueStrategyType } from '../types'

const logger = createLogger('queue').child({ component: 'worker' })

/**
 * Options for running a queue worker.
 */
export type WorkerRunnerOptions<T = unknown> = {
  /** Name of the queue to process */
  queueName: string
  /** Handler function to process each job */
  handler: JobHandler<T>
  /** Redis connection options (only used for async strategy) */
  connection?: AsyncQueueOptions['connection']
  /** Number of concurrent jobs to process */
  concurrency?: number
  /** How long a job lock is held before the job counts as stalled, in ms. */
  lockDuration?: number
  /** Number of stalled-job recoveries BullMQ permits before failing a job. */
  maxStalledCount?: number
  /** Called when the queue abandons a job without running the handler. */
  onJobAbandoned?: AsyncQueueOptions['onJobAbandoned']
  /** Whether to set up graceful shutdown handlers */
  gracefulShutdown?: boolean
  /** If true, don't block - return immediately after starting processing (for multi-queue mode) */
  background?: boolean
  /** Queue strategy to use. Defaults to QUEUE_STRATEGY env var or 'local' */
  strategy?: QueueStrategyType
}

const managedQueues = new Set<Queue<unknown>>()
const managedShutdownHooks = new Set<() => Promise<void> | void>()
let shutdownHandlersRegistered = false
let shutdownInProgress = false

function unregisterShutdownHandlers(sigtermHandler: () => void, sigintHandler: () => void): void {
  process.off('SIGTERM', sigtermHandler)
  process.off('SIGINT', sigintHandler)
  shutdownHandlersRegistered = false
}

function registerShutdownHandlers(): void {
  if (shutdownHandlersRegistered) return

  const shutdown = async (signal: string) => {
    if (shutdownInProgress) return
    shutdownInProgress = true

    logger.info('Received signal, shutting down gracefully', { signal })

    const timeoutMs = resolveWorkerShutdownTimeoutMs()
    const deadline = createShutdownDeadline(timeoutMs)
    let hasError = false
    let shutdownTimedOut = false

    const queues = [...managedQueues]
    managedQueues.clear()
    const queueOutcomes = await Promise.all(
      queues.map(async (queue) => ({
        queue,
        outcome: await runShutdownStep(deadline, () => queue.close()),
      })),
    )
    const timedOutQueues: string[] = []
    for (const { queue, outcome } of queueOutcomes) {
      if (outcome.status === 'timed-out') {
        timedOutQueues.push(queue.name)
      } else if (outcome.status === 'failed') {
        hasError = true
        logger.error('Error during shutdown', { queue: queue.name, err: outcome.error })
      }
    }
    if (timedOutQueues.length > 0) {
      shutdownTimedOut = true
      logger.warn('Worker shutdown timed out closing queues; exiting anyway', {
        timeoutMs,
        pending: timedOutQueues.length,
        queues: timedOutQueues.slice(0, 5),
      })
    }

    const hooks = [...managedShutdownHooks]
    managedShutdownHooks.clear()
    let timedOutHooks = 0
    for (const hook of hooks) {
      const outcome = await runShutdownStep(deadline, () => hook())
      if (outcome.status === 'timed-out') {
        timedOutHooks += 1
      } else if (outcome.status === 'failed') {
        hasError = true
        logger.error('Error during shutdown hook', { err: outcome.error })
      }
    }
    if (timedOutHooks > 0) {
      shutdownTimedOut = true
      logger.warn('Worker shutdown timed out running shutdown hooks; exiting anyway', {
        timeoutMs,
        pending: timedOutHooks,
      })
    }

    unregisterShutdownHandlers(sigtermHandler, sigintHandler)
    shutdownInProgress = false

    // Flush buffered spans/logs before the process dies. A worker never returns
    // from run(), so bin.ts's post-run shutdownTelemetry() is unreachable on this
    // path — without this, the BatchSpanProcessor's ~5s tail is dropped on every
    // restart/redeploy. Idempotent and a no-op when telemetry is off; a flush
    // failure must not turn a clean shutdown into a failed one.
    const telemetryOutcome = await runShutdownStep(
      createShutdownDeadline(WORKER_TELEMETRY_FLUSH_TIMEOUT_MS),
      () => getTelemetryRuntime()?.shutdown(),
    )
    if (telemetryOutcome.status === 'failed') {
      logger.error('Error flushing telemetry during shutdown', { err: telemetryOutcome.error })
    } else if (telemetryOutcome.status === 'timed-out') {
      logger.warn('Timed out flushing telemetry during shutdown', {
        timeoutMs: WORKER_TELEMETRY_FLUSH_TIMEOUT_MS,
      })
    }

    if (!hasError && !shutdownTimedOut) {
      logger.info('Worker closed successfully')
    }

    process.exit(hasError ? 1 : 0)
  }

  const sigtermHandler = () => {
    void shutdown('SIGTERM')
  }

  const sigintHandler = () => {
    void shutdown('SIGINT')
  }

  process.on('SIGTERM', sigtermHandler)
  process.on('SIGINT', sigintHandler)
  shutdownHandlersRegistered = true
}

/**
 * Register a process-local service that must stop before a worker exits.
 * The returned callback removes the hook when the service is stopped early.
 */
export function registerWorkerShutdownHook(hook: () => Promise<void> | void): () => void {
  managedShutdownHooks.add(hook)
  return () => managedShutdownHooks.delete(hook)
}

/**
 * Runs a queue worker that processes jobs continuously.
 *
 * This function:
 * 1. Creates an async queue instance
 * 2. Starts a BullMQ worker
 * 3. Sets up graceful shutdown on SIGTERM/SIGINT
 * 4. Keeps the process running until shutdown
 *
 * @template T - The job payload type
 * @param options - Worker configuration
 *
 * @example
 * ```typescript
 * import { runWorker } from '@open-mercato/queue/worker'
 *
 * await runWorker({
 *   queueName: 'events',
 *   handler: async (job, ctx) => {
 *     console.log(`Processing ${ctx.jobId}:`, job.payload)
 *   },
 *   connection: { url: process.env.REDIS_URL },
 *   concurrency: 5,
 * })
 * ```
 */
export async function runWorker<T = unknown>(
  options: WorkerRunnerOptions<T>
): Promise<void> {
  const {
    queueName,
    handler,
    connection,
    concurrency = 1,
    lockDuration,
    maxStalledCount,
    onJobAbandoned,
    gracefulShutdown = true,
    background = false,
    strategy: strategyOption,
  } = options

  // Worker processes don't run Next's instrumentation hook, so initialize
  // telemetry here — this is the single bootstrap every standalone worker passes
  // through. Import the telemetry package only for an explicit enabled backend;
  // with the default/unset backend the worker never evaluates the package.
  if (!getTelemetryRuntime() && isTelemetryBackendEnabled()) {
    const { initTelemetry } = await import('@open-mercato/telemetry')
    await initTelemetry()
  }

  // Determine queue strategy from option, env var, or default to 'local'
  const strategy: QueueStrategyType = strategyOption
    ?? (process.env.QUEUE_STRATEGY === 'async' ? 'async' : 'local')

  logger.info('Starting worker for queue', { queueName, strategy })

  const queue = createQueue<T>(queueName, strategy, {
    connection,
    concurrency,
    lockDuration,
    maxStalledCount,
    onJobAbandoned,
  })

  // Set up graceful shutdown
  if (gracefulShutdown) {
    managedQueues.add(queue as Queue<unknown>)
    registerShutdownHandlers()
  }

  // Start processing
  await queue.process(handler)

  logger.info('Worker running', { concurrency })

  if (background) {
    // Return immediately for multi-queue mode
    return
  }

  logger.info('Press Ctrl+C to stop')

  // Keep the process alive (single-queue mode)
  await new Promise(() => {
    // This promise never resolves, keeping the worker running
  })
}

/**
 * Creates a worker handler that routes jobs to specific handlers based on job type.
 *
 * @template T - Base job payload type (must include a 'type' field)
 * @param handlers - Map of job types to their handlers
 *
 * @example
 * ```typescript
 * const handler = createRoutedHandler({
 *   'user.created': async (job) => { ... },
 *   'order.placed': async (job) => { ... },
 * })
 *
 * await runWorker({ queueName: 'events', handler })
 * ```
 */
export function createRoutedHandler<T extends { type: string }>(
  handlers: Record<string, JobHandler<T>>
): JobHandler<T> {
  return async (job, ctx) => {
    const type = job.payload.type
    const handler = handlers[type]

    if (!handler) {
      logger.warn('No handler registered for job type', { type })
      return
    }

    await handler(job, ctx)
  }
}
