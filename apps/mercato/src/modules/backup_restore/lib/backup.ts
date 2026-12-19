import type { EntityManager } from '@mikro-orm/postgresql'

export const BACKUP_FORMAT = 'open-mercato-organization-backup'
export const BACKUP_VERSION = 1

export type BackupScope = {
  tenantId: string
  organizationId: string
}

export type SqlExecutor = {
  execute<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>
}

export type BackupFile = {
  format: typeof BACKUP_FORMAT
  version: number
  exportedAt: string
  tenantId: string
  organizationId: string
  tables: Record<string, Record<string, unknown>[]>
  counts: Record<string, number>
  totalRows: number
}

export type BackupTableSchema = {
  name: string
  columns: string[]
  hasTenantId: boolean
  hasOrganizationId: boolean
  primaryKey: string[]
}

export type ForeignKeySchema = {
  childTable: string
  childColumns: string[]
  parentTable: string
  parentColumns: string[]
}

export type DatabaseSchema = {
  tables: BackupTableSchema[]
  foreignKeys: ForeignKeySchema[]
}

export type BackupTableSpec = {
  name: string
  scoped: boolean
  columns: string[]
  primaryKey: string[]
}

export type BackupPlan = {
  tables: Map<string, BackupTableSpec>
  insertOrder: string[]
  deleteOrder: string[]
  foreignKeysByChild: Map<string, ForeignKeySchema[]>
}

export type RestoreMode = 'merge' | 'replace'

export type RestoreSummary = {
  mode: RestoreMode
  tables: number
  rowsInBackup: number
  inserted: number
  skipped: number
  deleted: number
}

export class BackupError extends Error {
  readonly code: BackupValidationCode

  constructor(code: BackupValidationCode, message?: string) {
    super(message ?? code)
    this.name = 'BackupError'
    this.code = code
  }
}

export type BackupValidationCode =
  | 'invalid_format'
  | 'unsupported_version'
  | 'invalid_scope'
  | 'invalid_tables'
  | 'invalid_mode'
  | 'scope_mismatch'
  | 'unsupported_table'

const EXCLUDED_TABLES = new Set([
  'sessions',
  'user_sessions',
  'customer_user_sessions',
  'password_resets',
  'customer_user_password_resets',
  'customer_user_email_verifications',
  'message_access_tokens',
  'progress_jobs',
  'search_tokens',
  'entity_indexes',
  'entity_index_jobs',
])

const RESTORE_CHUNK_SIZE = 200

export function isExcludedBackupTable(name: string): boolean {
  if (EXCLUDED_TABLES.has(name)) return true
  return /^mikro_orm_migrations/.test(name) || /^query_index_/.test(name)
}

export function createEntityManagerExecutor(em: EntityManager): SqlExecutor {
  return {
    async execute<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const connection = em.getConnection()
      const result = await connection.execute<Record<string, unknown>[]>(
        sql,
        params,
        'all',
        em.getTransactionContext(),
      )
      return result as unknown as T[]
    },
  }
}

function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`
}

function toStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((entry) => String(entry))
  if (typeof value !== 'string') return []
  const trimmed = value.trim()
  if (!trimmed) return []
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed)
      if (Array.isArray(parsed)) return parsed.map((entry) => String(entry))
    } catch {
      return []
    }
  }
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return trimmed
      .slice(1, -1)
      .split(',')
      .map((entry) => entry.replace(/^"|"$/g, '').replace(/""/g, '"').trim())
      .filter((entry) => entry.length > 0)
  }
  return []
}

export async function loadDatabaseSchema(executor: SqlExecutor): Promise<DatabaseSchema> {
  const columnRows = await executor.execute<{
    table_name: string
    column_name: string
    is_generated?: string | null
  }>(
    `SELECT table_name, column_name, is_generated
       FROM information_schema.columns
      WHERE table_schema = 'public'
      ORDER BY table_name, ordinal_position`,
  )
  const columnMap = new Map<string, string[]>()
  for (const row of columnRows) {
    const table = String(row.table_name ?? '')
    const column = String(row.column_name ?? '')
    if (!table || !column) continue
    if (String(row.is_generated ?? 'NEVER').toUpperCase() === 'ALWAYS') continue
    const list = columnMap.get(table) ?? []
    list.push(column)
    columnMap.set(table, list)
  }

  const pkRows = await executor.execute<{ table_name: string; column_name: string }>(
    `SELECT tc.table_name, kcu.column_name
       FROM information_schema.table_constraints tc
       JOIN information_schema.key_column_usage kcu
         ON kcu.constraint_name = tc.constraint_name
        AND kcu.table_schema = tc.table_schema
        AND kcu.table_name = tc.table_name
      WHERE tc.table_schema = 'public'
        AND tc.constraint_type = 'PRIMARY KEY'
      ORDER BY tc.table_name, kcu.ordinal_position`,
  )
  const pkMap = new Map<string, string[]>()
  for (const row of pkRows) {
    const table = String(row.table_name ?? '')
    const column = String(row.column_name ?? '')
    if (!table || !column) continue
    const list = pkMap.get(table) ?? []
    list.push(column)
    pkMap.set(table, list)
  }

  const fkRows = await executor.execute<{
    child_table: string
    parent_table: string
    child_columns: unknown
    parent_columns: unknown
  }>(
    `SELECT child.relname AS child_table,
            parent.relname AS parent_table,
            array_agg(child_att.attname ORDER BY k.ord) AS child_columns,
            array_agg(parent_att.attname ORDER BY k.ord) AS parent_columns
       FROM pg_constraint con
       JOIN pg_class child ON child.oid = con.conrelid
       JOIN pg_class parent ON parent.oid = con.confrelid
       JOIN pg_namespace child_ns ON child_ns.oid = child.relnamespace
       JOIN pg_namespace parent_ns ON parent_ns.oid = parent.relnamespace
       JOIN LATERAL unnest(con.conkey, con.confkey) WITH ORDINALITY AS k(child_attnum, parent_attnum, ord) ON true
       JOIN pg_attribute child_att ON child_att.attrelid = con.conrelid AND child_att.attnum = k.child_attnum
       JOIN pg_attribute parent_att ON parent_att.attrelid = con.confrelid AND parent_att.attnum = k.parent_attnum
      WHERE con.contype = 'f'
        AND child_ns.nspname = 'public'
        AND parent_ns.nspname = 'public'
      GROUP BY child.relname, parent.relname, con.conname`,
  )

  const tables: BackupTableSchema[] = [...columnMap.entries()].map(([name, columns]) => ({
    name,
    columns,
    hasTenantId: columns.includes('tenant_id'),
    hasOrganizationId: columns.includes('organization_id'),
    primaryKey: pkMap.get(name) ?? [],
  }))
  const foreignKeys: ForeignKeySchema[] = fkRows
    .map((row) => ({
      childTable: String(row.child_table ?? ''),
      parentTable: String(row.parent_table ?? ''),
      childColumns: toStringArray(row.child_columns),
      parentColumns: toStringArray(row.parent_columns),
    }))
    .filter((fk) => fk.childTable && fk.parentTable && fk.childColumns.length > 0 && fk.childColumns.length === fk.parentColumns.length)

  return { tables, foreignKeys }
}

function topologicalOrder(
  names: string[],
  included: Map<string, BackupTableSpec>,
  foreignKeysByChild: Map<string, ForeignKeySchema[]>,
): string[] {
  const result: string[] = []
  const state = new Map<string, 'visiting' | 'done'>()
  const visit = (name: string) => {
    const current = state.get(name)
    if (current === 'done' || current === 'visiting') return
    state.set(name, 'visiting')
    const dependencies = new Set<string>()
    for (const fk of foreignKeysByChild.get(name) ?? []) {
      if (fk.parentTable !== name && included.has(fk.parentTable)) dependencies.add(fk.parentTable)
    }
    for (const dependency of [...dependencies].sort()) visit(dependency)
    state.set(name, 'done')
    result.push(name)
  }
  for (const name of [...names].sort()) visit(name)
  return result
}

export function planBackup(schema: DatabaseSchema): BackupPlan {
  const tableByName = new Map(schema.tables.map((table) => [table.name, table]))
  const included = new Map<string, BackupTableSpec>()
  for (const table of schema.tables) {
    if (isExcludedBackupTable(table.name)) continue
    if (!table.hasTenantId || !table.hasOrganizationId) continue
    included.set(table.name, {
      name: table.name,
      scoped: true,
      columns: table.columns,
      primaryKey: table.primaryKey.length > 0 ? table.primaryKey : ['id'],
    })
  }

  const foreignKeysByChild = new Map<string, ForeignKeySchema[]>()
  for (const fk of schema.foreignKeys) {
    if (!tableByName.has(fk.childTable) || !tableByName.has(fk.parentTable)) continue
    const list = foreignKeysByChild.get(fk.childTable) ?? []
    list.push(fk)
    foreignKeysByChild.set(fk.childTable, list)
  }

  let changed = true
  while (changed) {
    changed = false
    for (const fk of schema.foreignKeys) {
      if (!tableByName.has(fk.childTable) || !tableByName.has(fk.parentTable)) continue
      if (included.has(fk.childTable) || isExcludedBackupTable(fk.childTable)) continue
      if (!included.has(fk.parentTable)) continue
      const child = tableByName.get(fk.childTable)
      if (!child || child.hasTenantId || child.hasOrganizationId) continue
      included.set(fk.childTable, {
        name: fk.childTable,
        scoped: false,
        columns: child.columns,
        primaryKey: child.primaryKey.length > 0 ? child.primaryKey : ['id'],
      })
      changed = true
    }
  }

  const insertOrder = topologicalOrder([...included.keys()], included, foreignKeysByChild)
  return {
    tables: included,
    insertOrder,
    deleteOrder: [...insertOrder].reverse(),
    foreignKeysByChild,
  }
}

type FilterFragment = { sql: string; params: unknown[] }

function buildTableFilter(
  tableName: string,
  alias: string,
  scope: BackupScope,
  plan: BackupPlan,
  stack: string[] = [],
): FilterFragment {
  const spec = plan.tables.get(tableName)
  if (!spec) return { sql: 'false', params: [] }
  const quotedAlias = quoteIdent(alias)
  if (spec.scoped) {
    return {
      sql: `${quotedAlias}."tenant_id" = ? AND ${quotedAlias}."organization_id" = ?`,
      params: [scope.tenantId, scope.organizationId],
    }
  }
  if (stack.includes(tableName)) return { sql: 'false', params: [] }
  const nextStack = [...stack, tableName]
  const clauses: string[] = []
  const params: unknown[] = []
  let index = 0
  for (const fk of plan.foreignKeysByChild.get(tableName) ?? []) {
    if (!plan.tables.has(fk.parentTable) || fk.parentTable === tableName) continue
    if (fk.childColumns.length !== fk.parentColumns.length) continue
    const parentAlias = `p${stack.length}_${index}`
    const parentFilter = buildTableFilter(fk.parentTable, parentAlias, scope, plan, nextStack)
    if (parentFilter.sql === 'false') continue
    const quotedParentAlias = quoteIdent(parentAlias)
    const selectedColumns = fk.parentColumns
      .map((column, columnIndex) => `${quotedParentAlias}.${quoteIdent(column)} AS "k${columnIndex}"`)
      .join(', ')
    const matches = fk.childColumns
      .map((column, columnIndex) => `"m"."k${columnIndex}" = ${quotedAlias}.${quoteIdent(column)}`)
      .join(' AND ')
    clauses.push(
      `EXISTS (SELECT 1 FROM (SELECT ${selectedColumns} FROM ${quoteIdent(fk.parentTable)} ${quotedParentAlias} WHERE ${parentFilter.sql}) "m" WHERE ${matches})`,
    )
    params.push(...parentFilter.params)
    index += 1
  }
  if (clauses.length === 0) return { sql: 'false', params: [] }
  return { sql: clauses.join(' OR '), params }
}

function normalizeJsonRow(entry: unknown): Record<string, unknown> | null {
  if (entry && typeof entry === 'object' && !Array.isArray(entry) && 'row' in entry) {
    const row = (entry as { row?: unknown }).row
    if (typeof row === 'string') {
      try {
        const parsed = JSON.parse(row)
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null
      } catch {
        return null
      }
    }
    return row && typeof row === 'object' && !Array.isArray(row) ? row as Record<string, unknown> : null
  }
  if (typeof entry === 'string') {
    try {
      const parsed = JSON.parse(entry)
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null
    } catch {
      return null
    }
  }
  return entry && typeof entry === 'object' && !Array.isArray(entry) ? entry as Record<string, unknown> : null
}

export async function exportOrganizationBackup(
  executor: SqlExecutor,
  scope: BackupScope,
): Promise<BackupFile> {
  const schema = await loadDatabaseSchema(executor)
  const plan = planBackup(schema)
  const tables: Record<string, Record<string, unknown>[]> = {}
  const counts: Record<string, number> = {}
  let totalRows = 0

  for (const tableName of [...plan.tables.keys()].sort()) {
    const filter = buildTableFilter(tableName, 't', scope, plan)
    const rawRows = await executor.execute<{ row?: unknown }>(
      `SELECT to_jsonb("t") AS row FROM ${quoteIdent(tableName)} "t" WHERE ${filter.sql}`,
      filter.params,
    )
    const rows = rawRows
      .map((entry) => normalizeJsonRow(entry))
      .filter((row): row is Record<string, unknown> => row !== null)
    tables[tableName] = rows
    counts[tableName] = rows.length
    totalRows += rows.length
  }

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    tables,
    counts,
    totalRows,
  }
}

export function parseBackupFile(raw: unknown): BackupFile {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new BackupError('invalid_format')
  const record = raw as Record<string, unknown>
  if (record.format !== BACKUP_FORMAT) throw new BackupError('invalid_format')
  if (record.version !== BACKUP_VERSION) throw new BackupError('unsupported_version')
  if (typeof record.tenantId !== 'string' || typeof record.organizationId !== 'string') {
    throw new BackupError('invalid_scope')
  }
  if (!record.tables || typeof record.tables !== 'object' || Array.isArray(record.tables)) {
    throw new BackupError('invalid_tables')
  }
  const tables: Record<string, Record<string, unknown>[]> = {}
  let totalRows = 0
  for (const [tableName, value] of Object.entries(record.tables as Record<string, unknown>)) {
    if (!Array.isArray(value)) throw new BackupError('invalid_tables')
    const rows = value.filter(
      (row): row is Record<string, unknown> => !!row && typeof row === 'object' && !Array.isArray(row),
    )
    tables[tableName] = rows
    totalRows += rows.length
  }
  const counts: Record<string, number> = {}
  for (const [tableName, rows] of Object.entries(tables)) counts[tableName] = rows.length
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: typeof record.exportedAt === 'string' ? record.exportedAt : '',
    tenantId: record.tenantId,
    organizationId: record.organizationId,
    tables,
    counts,
    totalRows,
  }
}

export function summarizeBackup(backup: BackupFile): {
  tableCount: number
  totalRows: number
  tables: Array<{ table: string; rows: number }>
} {
  const tables = Object.entries(backup.tables)
    .map(([table, rows]) => ({ table, rows: rows.length }))
    .sort((left, right) => right.rows - left.rows || left.table.localeCompare(right.table))
  return {
    tableCount: tables.length,
    totalRows: backup.totalRows,
    tables,
  }
}

function readCount(result: Array<{ count?: unknown }>): number {
  const value = result[0]?.count
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

export async function restoreOrganizationBackup(
  executor: SqlExecutor,
  scope: BackupScope,
  rawBackup: unknown,
  mode: RestoreMode,
): Promise<RestoreSummary> {
  const backup = parseBackupFile(rawBackup)
  if (backup.tenantId !== scope.tenantId || backup.organizationId !== scope.organizationId) {
    throw new BackupError('scope_mismatch')
  }
  if (mode !== 'merge' && mode !== 'replace') throw new BackupError('invalid_mode')

  const schema = await loadDatabaseSchema(executor)
  const plan = planBackup(schema)
  for (const tableName of Object.keys(backup.tables)) {
    if (isExcludedBackupTable(tableName) || !plan.tables.has(tableName)) {
      throw new BackupError('unsupported_table', tableName)
    }
  }

  const superuserRows = await executor.execute<{ superuser?: unknown }>(
    `SELECT current_setting('is_superuser') = 'on' AS superuser`,
  )
  const superuserValue = superuserRows[0]?.superuser
  const isSuperuser = superuserValue === true || superuserValue === 't' || superuserValue === 'true'
  if (isSuperuser) {
    await executor.execute(`SET LOCAL session_replication_role = 'replica'`)
  }

  let deleted = 0
  if (mode === 'replace') {
    for (const tableName of plan.deleteOrder) {
      if (!Object.prototype.hasOwnProperty.call(backup.tables, tableName)) continue
      const spec = plan.tables.get(tableName)
      if (!spec) continue
      let result: Array<{ count?: unknown }>
      if (spec.scoped) {
        result = await executor.execute<{ count?: unknown }>(
          `WITH deleted AS (DELETE FROM ${quoteIdent(tableName)} WHERE "tenant_id" = ? AND "organization_id" = ? RETURNING 1) SELECT count(*)::int AS count FROM deleted`,
          [scope.tenantId, scope.organizationId],
        )
      } else {
        const filter = buildTableFilter(tableName, 't', scope, plan)
        result = await executor.execute<{ count?: unknown }>(
          `WITH deleted AS (DELETE FROM ${quoteIdent(tableName)} AS "t" WHERE ${filter.sql} RETURNING 1) SELECT count(*)::int AS count FROM deleted`,
          filter.params,
        )
      }
      deleted += readCount(result)
    }
  }

  let inserted = 0
  let rowsInBackup = 0
  for (const tableName of plan.insertOrder) {
    const rows = backup.tables[tableName]
    if (!rows || rows.length === 0) continue
    const spec = plan.tables.get(tableName)
    if (!spec) continue
    rowsInBackup += rows.length
    const tableColumns = new Set(spec.columns)
    const normalizedRows = rows.map((row) => {
      const entry: Record<string, unknown> = {}
      for (const [key, value] of Object.entries(row)) {
        if (tableColumns.has(key)) entry[key] = value
      }
      if (spec.scoped) {
        entry.tenant_id = scope.tenantId
        entry.organization_id = scope.organizationId
      }
      return entry
    })
    const columnSet = new Set<string>()
    for (const row of normalizedRows) {
      for (const key of Object.keys(row)) {
        if (tableColumns.has(key)) columnSet.add(key)
      }
    }
    if (spec.scoped) {
      columnSet.add('tenant_id')
      columnSet.add('organization_id')
    }
    const columns = [...columnSet]
    if (columns.length === 0) continue
    const columnList = columns.map(quoteIdent).join(', ')
    const selectList = columns.map(quoteIdent).join(', ')
    for (let offset = 0; offset < normalizedRows.length; offset += RESTORE_CHUNK_SIZE) {
      const chunk = normalizedRows.slice(offset, offset + RESTORE_CHUNK_SIZE)
      const result = await executor.execute<{ count?: unknown }>(
        `WITH inserted AS (
           INSERT INTO ${quoteIdent(tableName)} (${columnList})
           SELECT ${selectList}
             FROM jsonb_populate_recordset(NULL::${quoteIdent(tableName)}, ?::jsonb)
           ON CONFLICT DO NOTHING
           RETURNING 1
         )
         SELECT count(*)::int AS count FROM inserted`,
        [JSON.stringify(chunk)],
      )
      inserted += readCount(result)
    }
  }

  return {
    mode,
    tables: Object.keys(backup.tables).length,
    rowsInBackup,
    inserted,
    skipped: rowsInBackup - inserted,
    deleted,
  }
}
