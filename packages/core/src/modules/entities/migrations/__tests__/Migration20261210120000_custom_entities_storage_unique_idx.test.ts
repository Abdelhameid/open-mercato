import { describe, expect, jest, test } from '@jest/globals'
import { Migration20261210120000_custom_entities_storage_unique_idx } from '../Migration20261210120000_custom_entities_storage_unique_idx'

async function collectSql(direction: 'up' | 'down'): Promise<string[]> {
  const migration = Object.create(
    Migration20261210120000_custom_entities_storage_unique_idx.prototype,
  ) as Migration20261210120000_custom_entities_storage_unique_idx
  const statements: string[] = []
  Object.defineProperty(migration, 'addSql', {
    value: jest.fn((sql: string) => statements.push(sql)),
  })

  await migration[direction]()

  return statements
}

function normalize(sql: string): string {
  return sql.replace(/\s+/g, ' ').trim()
}

describe('Migration20261210120000_custom_entities_storage_unique_idx', () => {
  test('dedupes scoped rows before enforcing uniqueness', async () => {
    const [dedupe] = (await collectSql('up')).map(normalize)

    expect(dedupe).toContain('delete from "custom_entities_storage" as stale')
    expect(dedupe).toContain('using "custom_entities_storage" as keeper')
    expect(dedupe).toContain('stale."organization_id" is not null')
    expect(dedupe).toContain('keeper."organization_id" = stale."organization_id"')
    expect(dedupe).toContain('keeper."entity_type" = stale."entity_type"')
    expect(dedupe).toContain('keeper."entity_id" = stale."entity_id"')
    // Live rows must win over soft-deleted ones; otherwise the ranking below decides.
    expect(dedupe).toContain('keeper."deleted_at" is null and stale."deleted_at" is not null')
    expect(dedupe).toContain(
      '(keeper."updated_at", keeper."created_at", keeper."id") > (stale."updated_at", stale."created_at", stale."id")',
    )
  })

  test('replaces the plain index with the unique key the upsert targets', async () => {
    const statements = (await collectSql('up')).map(normalize)

    expect(statements).toHaveLength(3)
    expect(statements[1]).toBe('drop index if exists "custom_entities_storage_unique_idx";')
    expect(statements[2]).toBe(
      'create unique index "custom_entities_storage_unique_idx" on "custom_entities_storage" ("entity_type", "entity_id", "organization_id");',
    )
  })

  test('down restores the original non-unique index', async () => {
    const statements = (await collectSql('down')).map(normalize)

    expect(statements).toHaveLength(2)
    expect(statements[0]).toBe('drop index if exists "custom_entities_storage_unique_idx";')
    expect(statements[1]).toBe(
      'create index "custom_entities_storage_unique_idx" on "custom_entities_storage" ("entity_type", "entity_id", "organization_id");',
    )
  })
})
