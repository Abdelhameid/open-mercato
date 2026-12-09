import { Migration } from '@mikro-orm/migrations';

// The record upsert in `@open-mercato/shared/lib/data/engine` writes
// `custom_entities_storage` with `on conflict (entity_type, entity_id, organization_id)`,
// but `Migration20251030150038` created `custom_entities_storage_unique_idx` as a plain
// index. Every scoped upsert therefore raised "no unique or exclusion constraint matching
// the ON CONFLICT specification" and fell back to update-then-insert, leaving duplicate
// rows unprotected against concurrent writers.
//
// Collapse existing duplicates before enforcing uniqueness: keep a live row over a
// soft-deleted one, then the most recently updated row. Rows with a NULL organization_id
// are distinct under a plain unique index (Postgres default NULL handling), so the
// global-scope fallback path is unaffected and those rows are left alone.
export class Migration20261210120000_custom_entities_storage_unique_idx extends Migration {

  override name = 'Migration20261210120000';

  override async up(): Promise<void> {
    this.addSql(`
      delete from "custom_entities_storage" as stale
      using "custom_entities_storage" as keeper
      where stale."organization_id" is not null
        and keeper."organization_id" = stale."organization_id"
        and keeper."entity_type" = stale."entity_type"
        and keeper."entity_id" = stale."entity_id"
        and keeper."id" <> stale."id"
        and (
          (keeper."deleted_at" is null and stale."deleted_at" is not null)
          or (
            (keeper."deleted_at" is null) = (stale."deleted_at" is null)
            and (keeper."updated_at", keeper."created_at", keeper."id")
              > (stale."updated_at", stale."created_at", stale."id")
          )
        );
    `);
    this.addSql(`drop index if exists "custom_entities_storage_unique_idx";`);
    this.addSql(`create unique index "custom_entities_storage_unique_idx" on "custom_entities_storage" ("entity_type", "entity_id", "organization_id");`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop index if exists "custom_entities_storage_unique_idx";`);
    this.addSql(`create index "custom_entities_storage_unique_idx" on "custom_entities_storage" ("entity_type", "entity_id", "organization_id");`);
  }

}
