# Backup & restore and spreadsheet imports for customers, accounts and opening balances

**Status:** Implemented (2026-12-19)
**Modules:** `backup_restore` (new app module), `financial`, `customers` (`packages/core`)
**Related:** [`2026-03-29-sync-excel-customers-import-foundation.md`](2026-03-29-sync-excel-customers-import-foundation.md), [`2026-11-21-freight-order-intake.md`](2026-11-21-freight-order-intake.md)

## TLDR

1. Add a `backup_restore` module with a Settings → System page and two APIs that export the
   current organization's database records as a JSON backup and restore a backup with a
   review step and two modes (`merge` and `replace`).
2. Add CSV/XLSX import dialogs with a **Validate (dry-run) → review report → Import** flow for:
   - Customers (people on the People page, companies on the Companies page).
   - Financial chart of accounts (Chart of accounts page).
   - Opening balances (Opening balances page), posted through the existing
     `financial.opening_balances.post` command as one opening entry.

## Problem Statement

Operators had no in-app way to take a safety copy before bulk work or restore organization
records after an incident, and every customer, account or opening-balance entry had to be
typed row by row. Imports must be reviewable before anything is saved so a malformed
spreadsheet cannot partially corrupt master data or post an unbalanced opening entry.

## Proposed Solution

### Backup & restore (`apps/mercato/src/modules/backup_restore`)

- **Scope:** current tenant + current organization. Tables included are every `public` table
  with both `tenant_id` and `organization_id` columns, plus scope-less child tables reachable
  through foreign keys (for example `gl_journal_lines`, `customer_deal_companies`,
  `customer_deal_people`, `user_roles`, `customer_user_roles`). Derived/ephemeral tables are
  excluded: `mikro_orm_migrations*`, `query_index_*`, `search_tokens`, `entity_indexes`,
  `entity_index_jobs`, sessions/password-reset/email-verification/token tables, and
  `progress_jobs`. Generated columns are excluded from inserts.
- **Backup format:** JSON `{ format: 'open-mercato-organization-backup', version: 1,
  exportedAt, tenantId, organizationId, tables: { table: rows[] }, counts, totalRows }`.
  Rows are produced with `to_jsonb(row)` and restored with `jsonb_populate_recordset`.
- **Export:** `GET /api/backup_restore/export` (`backup_restore.manage`) returns the backup
  payload; the page downloads it as `organization-backup-YYYY-MM-DD.json`.
- **Restore review:** the page parses the chosen JSON client-side, shows export date, table
  count, row count and a per-table preview, offers `merge` (insert missing rows via
  `ON CONFLICT DO NOTHING`) or `replace` (delete current organization rows in backed-up
  tables first; child tables deleted before parents), and requires an explicit checkbox for
  replace.
- **Restore server:** `POST /api/backup_restore/restore` validates the format, requires the
  backup's tenant/organization to match the current scope, rejects unsupported tables, runs
  in one transaction, and temporarily sets `session_replication_role = 'replica'` when the
  database user is a superuser so FK triggers do not impose row ordering. Tenant/organization
  columns are rewritten to the current scope on insert.
- Only database records are backed up; uploaded file storage and derived search indexes are
  not included (search indexes rebuild from restored rows).

### Customers import (`packages/core/src/modules/customers`)

- New parser `lib/customerImport.ts` with header aliases for people (`firstName`/`lastName`
  or a `fullName`/`name` column that is split into first/last, email, phone, job title,
  department, status, lifecycle stage, source, description) and companies (`displayName`,
  email, phone, legal name, brand name, domain, website URL, industry, size, annual
  revenue, status, lifecycle stage, source, description).
- New routes `POST /api/customers/people/import` (`customers.people.manage`) and
  `POST /api/customers/companies/import` (`customers.companies.manage`) with the shared
  dry-run/commit contract; rows are validated with `personCreateSchema` /
  `companyCreateSchema` under the caller's tenant/organization, duplicate emails within a
  file are flagged, and commit calls `customers.people.create` /
  `customers.companies.create` per valid row.
- `ImportCustomersDialog` is opened from the Import button in the People and Companies list
  page actions, with template download and row review table.

### Financial accounts import (`apps/mercato/src/modules/financial`)

- New parser `lib/accountImport.ts` supporting `code`, `name`, `accountClass`,
  `normalBalance`, `currencyCode` (defaults to `SAR`), `accountType`, `parentCode`,
  `description`, `isActive`, `isReconciliationRequired`, `countryCode`.
- `POST /api/financial/accounts/import` (`financial.write`): dry-run validates with
  `createAccountSchema`, rejects duplicate codes (existing or within the file) and missing
  or self-referencing parent codes; commit creates rows through `financial.accounts.create`
  and links `parentCode` rows through `financial.accounts.update` after creation.
- `ImportAccountsDialog` is opened from **Import accounts** on the Chart of accounts page.

### Opening balances import (`apps/mercato/src/modules/financial`)

- New parser `lib/openingBalanceImport.ts` supporting `accountCode` (aliases `code`,
  `account`), optional `accountName`, `debitAmount`, `creditAmount`, `description`, with
  client-side number checks and client totals.
- `POST /api/financial/opening-balances/import` (`financial.post`): validates the header
  (`openingDate`, `description`, `currencyCode`), rejects when opening balances are already
  posted, resolves the accounting period for the opening date and checks period status,
  resolves account codes against the organization's chart of accounts, validates each row
  as a single-sided non-negative amount in the entry currency, and requires at least two
  lines with total debits equal to total credits. Dry-run returns row reports plus totals
  and top-level errors; commit posts through `financial.opening_balances.post` and returns
  the resulting opening entry.
- `ImportOpeningBalancesDialog` is opened from **Import from spreadsheet** on the Opening
  balances page (hidden once opening balances are already posted). Commit stays disabled
  until validation is clean, totals are balanced and no top-level errors remain.

## API Contracts

- `GET /api/backup_restore/export` → backup JSON payload.
- `POST /api/backup_restore/restore` body `{ mode: 'merge' | 'replace', backup }` →
  `{ ok, summary: { mode, tables, rowsInBackup, inserted, skipped, deleted } }`.
- `POST /api/customers/people/import`, `POST /api/customers/companies/import` body
  `{ mode: 'dry-run' | 'commit', rows: [{ rowNumber, payload }] }` →
  `{ ok, mode, summary, rows }`.
- `POST /api/financial/accounts/import` (same body) → `{ ok, mode, summary, rows }`.
- `POST /api/financial/opening-balances/import` body `{ mode, openingDate, description,
  currencyCode, rows }` → `{ ok, mode, summary, rows, totals, errors?, entry? }`.
- All new routes are guarded by the mutation guard pipeline and existing ACL features;
  `backup_restore.manage` is granted to `superadmin` and `admin`.

## Data Models

No new database tables, columns or migrations are introduced. The backup module discovers
the schema from `information_schema` and `pg_constraint` at runtime.

## Risks & Impact Review

| Risk | Severity | Mitigation | Residual |
|---|---|---|---|
| Restore into the wrong organization overwrites or mixes data | High | Backup carries tenantId/organizationId; server rejects scope mismatch; UI flags mismatch before submit; replace mode requires explicit checkbox | Superuser with edited JSON could still target own organization |
| Large backup request exceeds memory/body limits | Medium | Derived `search_tokens`/query index tables excluded; rows transferred in 200-row insert chunks; export of typical org is thousands of rows | Very large organizations may need a file-based dump outside the UI |
| Restore fails midway leaving partial data | High | Whole restore runs inside one database transaction; any failure rolls back | Non-superuser databases must satisfy FK ordering without replica mode (parent-before-child order is used) |
| Generated columns break insert | Medium | `information_schema.columns.is_generated` filters generated columns out of insert column lists | None |
| Import creates duplicate master data | Medium | Account code duplicates checked against existing rows and within the file; customer duplicate email within file flagged; server re-validates all rows on commit | Existing CRM duplicate emails are not blocked |
| Opening balances imported twice or unbalanced | High | Route rejects when an opening entry already exists; requires balanced, single-sided lines, valid period and matching account currency; posts through the existing atomic opening command | None |
| Parent account wrong or cycle | Low | Parent code must exist or be in the batch, self-parent refused, parent linked through update command after create | Deep cycles across multiple rows are not detected upfront |
| New module route/metadata not discovered | Low | Module registered in `apps/mercato/src/modules.ts`, `yarn generate` run, ACL synced for existing tenants | None |

## Final Compliance Report

- Tenant/organization scoping enforced on every query and write; restore rejects foreign
  scope; import rows inject server-side scope.
- No cross-module ORM relations added; imports call existing commands through the command
  bus; backup uses generic `information_schema`/`pg_constraint` queries.
- No new migrations; no contract-breaking changes to existing routes.
- All new user-facing copy lives in six locale files (English and Arabic authored, other
  locales populated) and `yarn i18n:check-sync` passes.
- Unit tests cover customer/account/opening-balance parsers and backup planning, file
  parsing, scope rejection, merge/replace SQL order; backup export + transactional replace
  restore was verified against the local database (rolled back).

## Changelog

- **2026-12-19** — Added organization-scoped Backup & Restore settings module with JSON
  export and reviewed merge/replace restore; added CSV/XLSX imports with dry-run validation
  preview for customers (people/companies), financial chart of accounts and opening
  balances.
