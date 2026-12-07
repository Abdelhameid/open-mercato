#!/usr/bin/env node
import pg from 'pg'
import { getSslConfig } from '@open-mercato/shared/lib/db/ssl'

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  console.error('DATABASE_URL is not set')
  process.exit(2)
}

const parsedTimeout = Number.parseInt(process.env.DB_PROBE_TIMEOUT_MS ?? '', 10)
const timeoutMs = Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 10_000
const client = new pg.Client({
  connectionString,
  ssl: getSslConfig(),
  connectionTimeoutMillis: timeoutMs,
  query_timeout: timeoutMs,
})

let exitCode = 0
try {
  await client.connect()
  const table = await client.query("SELECT to_regclass('public.users') AS regclass")
  if (!table.rows?.[0]?.regclass) {
    console.log('0')
  } else {
    const result = await client.query('SELECT COUNT(*)::text AS count FROM users')
    console.log(result.rows?.[0]?.count ?? '0')
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  exitCode = 1
} finally {
  try {
    await client.end()
  } catch {
    exitCode = exitCode || 1
  }
}
process.exit(exitCode)
