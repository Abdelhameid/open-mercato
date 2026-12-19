import {
  BackupError,
  BACKUP_FORMAT,
  BACKUP_VERSION,
  exportOrganizationBackup,
  parseBackupFile,
  planBackup,
  restoreOrganizationBackup,
  type DatabaseSchema,
  type SqlExecutor,
} from '../backup'

const schema: DatabaseSchema = {
  tables: [
    { name: 'orders', columns: ['id', 'tenant_id', 'organization_id', 'number'], hasTenantId: true, hasOrganizationId: true, primaryKey: ['id'] },
    { name: 'order_lines', columns: ['id', 'order_id', 'quantity'], hasTenantId: false, hasOrganizationId: false, primaryKey: ['id'] },
    { name: 'search_tokens', columns: ['id', 'tenant_id', 'organization_id', 'token'], hasTenantId: true, hasOrganizationId: true, primaryKey: ['id'] },
    { name: 'users', columns: ['id', 'tenant_id', 'organization_id'], hasTenantId: true, hasOrganizationId: true, primaryKey: ['id'] },
    { name: 'user_roles', columns: ['id', 'user_id', 'role_id'], hasTenantId: false, hasOrganizationId: false, primaryKey: ['id'] },
    { name: 'roles', columns: ['id', 'tenant_id'], hasTenantId: true, hasOrganizationId: false, primaryKey: ['id'] },
    { name: 'global_config', columns: ['id', 'value'], hasTenantId: false, hasOrganizationId: false, primaryKey: ['id'] },
  ],
  foreignKeys: [
    { childTable: 'order_lines', childColumns: ['order_id'], parentTable: 'orders', parentColumns: ['id'] },
    { childTable: 'user_roles', childColumns: ['user_id'], parentTable: 'users', parentColumns: ['id'] },
    { childTable: 'user_roles', childColumns: ['role_id'], parentTable: 'roles', parentColumns: ['id'] },
  ],
}

const scope = {
  tenantId: '11111111-1111-4111-8111-111111111111',
  organizationId: '22222222-2222-4222-8222-222222222222',
}

function makeBackup() {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: '2026-12-19T10:00:00.000Z',
    tenantId: scope.tenantId,
    organizationId: scope.organizationId,
    tables: {
      orders: [{ id: 'order-1', tenant_id: scope.tenantId, organization_id: scope.organizationId, number: 'SO-1' }],
      order_lines: [{ id: 'line-1', order_id: 'order-1', quantity: 2 }],
    },
  }
}

function buildExecutor(options: { superuser?: boolean } = {}) {
  const calls: Array<{ sql: string; params: unknown[] }> = []
  const executor: SqlExecutor = {
    async execute<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      calls.push({ sql, params })
      if (sql.includes('FROM information_schema.columns')) {
        return schema.tables.flatMap((table) =>
          table.columns.map((column) => ({ table_name: table.name, column_name: column, is_generated: 'NEVER' })),
        ) as unknown as T[]
      }
      if (sql.includes('FROM information_schema.table_constraints')) {
        return schema.tables.flatMap((table) =>
          table.primaryKey.map((column) => ({ table_name: table.name, column_name: column })),
        ) as unknown as T[]
      }
      if (sql.includes('FROM pg_constraint')) {
        return schema.foreignKeys.map((fk) => ({
          child_table: fk.childTable,
          parent_table: fk.parentTable,
          child_columns: fk.childColumns,
          parent_columns: fk.parentColumns,
        })) as unknown as T[]
      }
      if (sql.includes("current_setting('is_superuser')")) {
        return [{ superuser: options.superuser ?? true }] as unknown as T[]
      }
      if (sql.startsWith('SET LOCAL')) return [] as T[]
      if (sql.includes('INSERT INTO') || sql.includes('DELETE FROM')) {
        return [{ count: 1 }] as unknown as T[]
      }
      if (sql.includes('to_jsonb')) {
        return [{ row: { id: 'order-1', tenant_id: scope.tenantId, organization_id: scope.organizationId, number: 'SO-1' } }] as unknown as T[]
      }
      return [] as T[]
    },
  }
  return { executor, calls }
}

describe('backup plan', () => {
  it('includes organization-scoped tables and scope-less child tables, excluding derived tables', () => {
    const plan = planBackup(schema)
    expect([...plan.tables.keys()].sort()).toEqual(['order_lines', 'orders', 'user_roles', 'users'])
    expect(plan.insertOrder.indexOf('orders')).toBeLessThan(plan.insertOrder.indexOf('order_lines'))
    expect(plan.deleteOrder.indexOf('order_lines')).toBeLessThan(plan.deleteOrder.indexOf('orders'))
    expect(plan.tables.has('search_tokens')).toBe(false)
  })
})

describe('backup file parsing', () => {
  it('rejects an invalid format and unsupported version', () => {
    expect(() => parseBackupFile(null)).toThrow(BackupError)
    expect(() => parseBackupFile({ format: 'other' })).toThrow(BackupError)
    expect(() => parseBackupFile({ ...makeBackup(), version: 2 })).toThrow(BackupError)
  })

  it('parses a valid file and computes counts', () => {
    const parsed = parseBackupFile(makeBackup())
    expect(parsed.totalRows).toBe(2)
    expect(parsed.counts.orders).toBe(1)
  })
})

describe('backup export and restore', () => {
  it('exports rows for scoped tables using the tenant and organization filter', async () => {
    const { executor, calls } = buildExecutor()
    const backup = await exportOrganizationBackup(executor, scope)
    expect(backup.format).toBe(BACKUP_FORMAT)
    expect(backup.tables.orders).toHaveLength(1)
    const orderQuery = calls.find((call) => call.sql.includes('FROM "orders"'))
    expect(orderQuery?.params).toEqual([scope.tenantId, scope.organizationId])
  })

  it('rejects restoring a backup from another organization', async () => {
    const { executor } = buildExecutor()
    const backup = { ...makeBackup(), organizationId: '33333333-3333-4333-8333-333333333333' }
    await expect(restoreOrganizationBackup(executor, scope, backup, 'merge')).rejects.toMatchObject({ code: 'scope_mismatch' })
  })

  it('rejects unsupported tables in a backup', async () => {
    const { executor } = buildExecutor()
    const backup = makeBackup()
    backup.tables = { ...backup.tables, unknown_table: [] }
    await expect(restoreOrganizationBackup(executor, scope, backup, 'merge')).rejects.toMatchObject({ code: 'unsupported_table' })
  })

  it('merges rows with scope enforced and reports inserted count', async () => {
    const { executor, calls } = buildExecutor()
    const summary = await restoreOrganizationBackup(executor, scope, makeBackup(), 'merge')
    expect(summary.mode).toBe('merge')
    expect(summary.deleted).toBe(0)
    expect(summary.rowsInBackup).toBe(2)
    const insertCalls = calls.filter((call) => call.sql.includes('INSERT INTO'))
    expect(insertCalls).toHaveLength(2)
    expect(insertCalls[0].sql).toContain('INSERT INTO "orders"')
    expect(insertCalls[1].sql).toContain('INSERT INTO "order_lines"')
    const payload = JSON.parse(String(insertCalls[0].params[0])) as Array<Record<string, unknown>>
    expect(payload[0]).toMatchObject({ tenant_id: scope.tenantId, organization_id: scope.organizationId })
  })

  it('deletes child rows before parent rows in replace mode', async () => {
    const { executor, calls } = buildExecutor()
    const summary = await restoreOrganizationBackup(executor, scope, makeBackup(), 'replace')
    expect(summary.mode).toBe('replace')
    const deleteCalls = calls.filter((call) => call.sql.includes('DELETE FROM'))
    expect(deleteCalls.length).toBe(2)
    expect(deleteCalls[0].sql).toContain('DELETE FROM "order_lines"')
    expect(deleteCalls[1].sql).toContain('DELETE FROM "orders"')
  })
})
