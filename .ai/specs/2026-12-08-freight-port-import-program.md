# Freight port-import program (B/L, movements, subcontracting, commissions, close, statements)

## TLDR

Extend the app-local `freight_operations` module beyond factory-origin land transport to
port-to-destination import drayage. A port-import work order carries Bill of Lading (B/L) data,
one or more containers, and several execution movements (own fleet or subcontracted). Route-based
driver commissions accrue per movement. The order remains financially open until a deliberate
`close`, which creates the customer invoice, draft AP bills for carrier/company costs, and HR
commission incentives. Ports, container types and carriers are new master data. Clients receive a
period account statement plus an internal per-order job summary. B/L and invoice fields can be
extracted from uploaded documents with a human review step. Factory/land orders keep their
existing lifecycle and `orders.invoice` behavior.

## Problem statement

The department today can schedule a factory pickup and issue a truck invoice, but cannot model the
import chain: the B/L header, multiple containers with tare weights, a port→yard→warehouse
sequence with different vehicles/drivers, a third-party carrier whose bill must be attached to the
order, driver commission rules per shipping route, or a controlled financial close that processes
revenue and cost together. Without those, port jobs are run outside the system and margin cannot
be measured.

Non-goals for this program: ZATCA signing/clearance, FX conversion, customs declarations, carrier
portals, payroll replacement, and intra-leg multi-stop routing.

## Locked product decisions (2026-12-08)

1. **Commissions** — freight-owned rules + per-movement accrual ledger. At close, create
   `HrEmployeeIncentive` records (type `commission`) for payroll. Subcontractor movements are
   excluded; the freight ledger stores the HR incentive/payroll link.
2. **Statements** — client account statement (invoices, payments, credit/debit notes, opening and
   closing balance, period) plus a per-order job summary (revenue, carrier cost, expenses,
   commission, margin) for the same period.
3. **Close posting** — auto-create draft AP vendor invoices for the carrier and company-borne
   expenses, linked to the order. Auto-post only when the GL period and expense accounts are
   configured; otherwise leave the bill draft with a visible action.
4. **Scope** — full program, implemented phase by phase; each phase keeps legacy land flows green.

## Architecture

- **Order type switch.** `freight_orders.order_type` is `land` (default, backfills existing rows)
  or `port_import`. Existing land APIs/commands/pages are unchanged.
- **Terminal state.** Do not add an order status: keep `invoiced` (payments and portal/tracking
  depend on it) and add a separate `close_status` state machine
  (`open|in_progress|closed|failed`). The UI renders "Closed" when `close_status='closed'`.
  Legacy invoiced orders are backfilled to `closed_at` in the closing migration.
- **Movements are the execution unit.** A leg is one resource (own vehicle+driver or a carrier).
  Partial unloading means multiple legs. One B/L per order; multiple B/Ls are multiple orders.
- **Coupling.** Customer, port, container type, carrier, vehicle and driver references use
  id + JSON snapshot. Money flows through commands: sales via `createFreightSalesInvoice`, AP via
  `financial.ap_vendor_invoices.*`, HR via a commission incentive command. No cross-module ORM
  relations; optional peers are read tolerantly.
- **Currency.** The order currency is authoritative; cost/commission currencies must match it at
  save/close (`currency_mismatch`). No FX in v1.
- **Optimistic locking ON** for every new editable entity (`updated_at` + `updatedAt`), with
  pessimistic locks in action commands.

## Data models

All tables: `id uuid`, `tenant_id`, `organization_id`, `created_by`, `created_at`,
`updated_at`, `deleted_at`, scoped indexes, soft delete. Child rows use plain UUID columns
(matching `FreightTrip.freightOrderId`).

### `freight_orders` additions

- Identity/B/L: `order_type`, `bl_number`, `bl_issue_date`, `importer_name`, `shipping_line`,
  `vessel_name`, `voyage_number`, `country_of_origin` (ISO-2).
- Ports: `port_of_loading_id` + snapshot, `port_of_discharge_id` + snapshot
  (`{id, code, name, nameAr, countryCode}`).
- Weight: `shipment_weight_kg` (declared cargo net), `include_container_tare` (default true),
  `container_tare_total_kg`, `billable_weight_kg` (derived), `billable_weight_override_kg`.
- Close: `close_status` (`open|in_progress|closed|failed`), `close_attempt`,
  `close_attempted_at`, `close_key`, `close_error`, `close_warnings` jsonb, `closed_at`.

Derivation: `billable_weight_kg` = override when set, else
`include_container_tare ? shipment + tare : shipment`.

### New entities

| Entity / table | Purpose and key fields |
|---|---|
| `FreightPort` / `freight_ports` | code (tenant-unique), name, name_ar, country_code, city, un_locode, port_type (`sea|land|air|dry_port`), is_active, notes |
| `FreightContainerType` / `freight_container_types` | code (tenant-unique), name, iso_code, teu, tare_weight_kg, max_gross_weight_kg, is_active, sort_order |
| `FreightCarrier` / `freight_carriers` | code, name/name_ar, `ap_vendor_id` + snapshot, vat/cr numbers, contact, default_expense_account_id, is_active |
| `FreightOrderContainer` / `freight_order_containers` | order_id, container_type_id + snapshot, container_number, seal_number, tare/gross/payload kg, source (`manual|extracted`), position; unique container number per order |
| `FreightOrderMovement` / `freight_order_movements` | order_id, sequence, leg_type, status, origin/destination + port snapshots, planned/actual times, assignment_mode (`own_fleet|subcontracted`), vehicle/driver + snapshots, carrier + snapshot, carrier driver/plate text, distance, subcontract cost/VAT, carrier invoice number, carrier_ap_invoice_id, freight_revenue_net, commission_excluded, movement POD |
| `FreightOrderExpense` / `freight_order_expenses` | order_id, movement_id?, kind (`carrier_freight|appointment_slot|parking|waiting_area|yard_storage|handling|toll|other`), status (`planned|received|billed|void`), carrier/vendor + snapshots, booking/slot reference and reserved window, service_date, quantity, unit/net/VAT/gross, currency, is_billable, customer_charge_net, invoice number/date/attachment, extraction_id, ap_vendor_invoice_id |
| `FreightCommissionRule` / `freight_commission_rules` | code/name, active, priority, effective dates, customer?, leg_type?, POL/POD?, origin/destination text?, vehicle/equipment?, basis (`per_movement|per_km|per_ton|percentage_of_revenue|fixed_per_order`), rate, min/max, currency, include_billable_expenses_in_revenue |
| `FreightCommissionAccrual` / `freight_commission_accruals` | order_id, movement_id, rule_id + snapshot, driver_id + snapshot, employee_id, basis/quantity/rate/amount, currency, status (`accrued|included|paid|voided|skipped`), skip_reason, hr_incentive_id, hr_sync_status, payroll_run_id, void fields, reversal_of_id; unique live accrual per movement |
| `FreightDocumentExtraction` / `freight_document_extractions` | order_id?, attachment_id, document_kind, status, provider/model/schema_version, extracted/normalized/applied data jsonb, confidence, warnings, error code/message, applied_at/by |
| `FreightDocumentLink` / `freight_document_links` | order_id, movement_id?, expense_id?, attachment_id, document_kind, reference, linked_by/at; unique attachment+order+kind |

### Settings and numbering

`freightSettings` gains `portOrderNumberPrefix` (`FP`), `movementNumberPrefix` (`MV`),
`autoIncludeContainerTare`, `requirePodForClose`, `closeAutoPostGl`, `commissionHrSyncEnabled`,
and expense account codes by category (defaults `5300` carrier/professional, `5500`
yard/parking/other; stored as codes and resolved to GL account ids at close).
`DOCUMENT_SEQUENCE_KINDS` gains `port_order` and `movement`.

### Seeds

`setup.ts` `seedDefaults` seeds Saudi sea/dry ports (Jeddah, King Abdullah, Yanbu, Dammam,
Jubail, Jazan, Ras Al Khair, Riyadh Dry Port) and ISO container types (20GP/40GP/40HC/45HC,
20RF/40RF, 20OT/40OT, 20FR/40FR) with curated tare figures, idempotent by code. UN/LOCODE values
must be verified against the UN code list before production use.

## API contracts

Effective URLs are prefixed with `/api`.

| Area | Routes | ACL |
|---|---|---|
| Ports | `GET/POST/PUT/DELETE /freight_operations/ports` | `freight.read` / `freight.ports.manage` |
| Container types | `GET/POST/PUT/DELETE /freight_operations/container-types` | `freight.read` / `freight.container_types.manage` |
| Carriers | `GET/POST/PUT/DELETE /freight_operations/carriers` | `freight.read` / `freight.carriers.manage` |
| Order containers | `GET/POST /freight_operations/orders/containers` | `freight.read` / `freight.orders.manage` |
| Movements (Phase 2) | CRUD + `assign|dispatch|start|deliver|complete|cancel|reopen` under `/freight_operations/orders/movements` | `freight.movements.manage` |
| Expenses (Phase 3) | CRUD + `receive|void` under `/freight_operations/orders/expenses` | `freight.expenses.manage` |
| Commission rules (Phase 3) | CRUD + `preview` under `/freight_operations/commission-rules` | `freight.commissions.manage` |
| Commissions (Phase 3) | `GET` accruals + `recompute|void|sync-payroll` | `freight.commissions.manage` |
| Documents (Phase 4) | upload, extract, apply, discard under `/freight_operations/orders/attachments|extractions` | `freight.documents.extract` + target manage |
| Close (Phase 5) | `POST /freight_operations/orders/close|close/retry` | `freight.orders.close` |
| Statements (Phase 5) | `GET /freight_operations/statements/client`, `GET /freight_operations/orders/job-summary`, portal statement | `freight.statements.view`, `portal.freight.statements.view` |

New event ids: `freight_operations.{port,container_type,carrier}.{created,updated,deleted}`,
`order.containers_updated`, `movement.*`, `expense.*`, `commission_rule.*`, `commission.*`,
`document.extraction_*`, `order.closed`, `order.close_failed`.

## Close runbook (`orders.close`, Phase 5)

1. **Preflight (no side effects).** `close_status` open/failed; order completed; all non-cancelled
   movements completed with POD when required; B/L present; no planned expenses; carrier/expense
   vendors and GL account mappings resolvable; currencies match. Fail with actionable 409s.
2. **Transaction 1.** Lock the order, set `close_status='in_progress'`, increment `close_attempt`,
   generate `close_key`.
3. **Revenue.** Adopt an existing sales order/invoice pair by external reference/metadata; else
   build a multi-line draft (freight line + optional movement allocations + billable expense lines,
   halala-exact via `buildInvoiceDraft`) and call `createFreightSalesInvoice`. Persist the ids,
   `invoiced_at`, `status='invoiced'`.
4. **AP drafts.** Group carrier movements by carrier and company expenses by vendor/currency;
   deterministic internal numbers (`FREIGHT-{order}-C-{carrier}` / `-E-{vendor}`); adopt an
   existing draft before creating; persist `ap_vendor_invoice_id` on movements/expenses. Never
   update a posted bill.
5. **Commissions.** Group accruals by employee, create one HR commission incentive per
   `(order, employee)` with a deterministic reason token, stamp `hr_incentive_id`, mark
   `included`. Prefer an approved-commission HR command; fall back to pending + visible warning.
6. **Conditional AP post.** When `closeAutoPostGl` and the GL period/posting settings exist, post
   the draft bills. Configuration errors become `close_warnings`; they never fail the close.
7. **Transaction 3.** Re-lock, require `in_progress`, merge warnings, set `close_status='closed'`
   and `closed_at`, emit `order.closed`. On failure set `close_status='failed'` with a safe error
   and keep artifacts for retry.

Retries adopt artifacts by deterministic keys; only the sales bridge deletes its own half-created
order. Movements/expenses/commissions are read-only once `close_status != 'open'`. `orders.invoice`
remains unchanged for `land`; port orders return `use_close`.

## Commission engine (Phase 3)

- Accrual is written inside `movements.complete` in the same transaction.
- Eligible: `assignment_mode='own_fleet'`, driver resolves to an HR employee, rule currency matches,
  `commission_excluded=false`. Subcontracted movements and missing employees get `skipped` audit
  rows, never an amount.
- Rule matching: customer, leg type, POL/POD, origin/destination text, vehicle/equipment; highest
  specificity wins, then lower priority, then newest effective date, then id.
- Bases: per movement, per km, per ton (`billable_weight_kg / 1000`), percentage of revenue,
  fixed per order (primary movement only). Halala rounding, min/max clamping.
- The rule and all basis facts are snapshotted on the accrual. Recompute is pre-close only (void
  and re-accrue); after close use explicit void/adjustment.
- HR incentive: one per `(order, employee)`, `incentiveType='commission'`, period-stamped with the
  movement dates; payroll's existing posting recognizes the expense when the run closes. The
  freight ledger stores the incentive/payroll link; `commissions.sync-payroll` and the payroll
  closed subscriber fill `payroll_run_id`/`paid`.

## Document extraction (Phase 4)

Upload → extract → review → apply, always human-in-the-loop.

- Upload a JPEG/PNG/WebP/PDF (10 MB) through the module-owned upload route; persist it with
  `attachmentService.createScoped` (partition `privateAttachments`), create a document link and a
  pending extraction.
- Extract with `createModelFactory(container).resolveModel({ moduleId: 'freight_operations' })`,
  `resolveAttachmentParts` and `generateObject` with a strict Zod schema per document kind
  (`freight.bl.v1`, `freight.carrier_invoice.v1`, `freight.yard_invoice.v1`), temperature 0,
  30 s timeout. `notConfigured`/`aiUnavailable` return HTTP 200 with a status and a retryable
  audit row; manual data is accepted through the same schema.
- Apply fills only empty order fields, requires per-field overwrite flags, merges containers by
  container number, creates expenses from invoice lines (yard/appointment lines default billable),
  dedupes by invoice number/reference/amount, and records the applied diff. Nothing is applied
  automatically and no invoice is issued from extraction alone.

## Statements and job summary (Phase 5)

- **Client account statement** (`lib/clientStatement.ts`, freight-owned): opening balance from
  invoices/payments/issued adjustment notes strictly before the period; period lines for invoices
  (debit), payments (credit), credit notes (credit) and debit notes (debit); closing balance.
  Currency filter with a `mixedCurrency` notice; no FX conversion. Do not extend
  `financial/lib/arService.ts` (it is financial-owned and lacks credits/opening balance).
- **Job summary** (`lib/jobSummary.ts`): per order, revenue (sales invoice net), AP cost
  (draft|posted|paid, excluding void), commission (accrued|included|paid, excluding
  skipped/void), margin and percent, movement count, B/L and close status. Batch queries only.
- UI: `/backend/freight/statements` with Statement and Job summary tabs, period presets, print and
  CSV. Portal statement page exposes the account section only (`portal.freight.statements.view`).

## Phases

| Phase | Scope | Status |
|---|---|---|
| 1 | Port order foundation: B/L columns, ports/container types/carriers, order containers with tare/billable weight, master-data screens and seeds | Implemented 2026-12-08 |
| 2 | Movements and multi-leg assignment; own-fleet vs subcontracted; order status roll-up; driver workspace; legacy command guards | Implemented 2026-12-08 |
| 3 | Expenses/appointments, commission rules, accrual on movement completion, recompute/void/sync-payroll | Implemented 2026-12-08 |
| 4 | Document extraction: upload/extract/review/apply, B/L and invoice schemas, audit links | Implemented 2026-12-08 |
| 5 | Order close (sales invoice, AP drafts, HR incentives, conditional GL post), client statements, job summary, portal | Implemented 2026-12-08 |

Every phase ships unit tests plus Playwright `TC-FREIGHT-*` coverage; `TC-FREIGHT-001..021` stay
green at each checkpoint.

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| Partial close failure after the sales invoice exists | `close_status='failed'` + step error; deterministic adoption on retry; never delete posted documents |
| Retry duplicates AP bills / HR incentives | Deterministic internal numbers, freight-side ids, HR reason token; read-before-create |
| Missing/closed GL period (sales posting subscriber swallows 4xx) | Preflight GL readiness; `close_warnings`; visible post-revenue action |
| Missing expense-account mapping | Preflight blocks before any artifact with a settings link |
| Rule drift changes historical accruals | Rule snapshots; recompute only pre-close; explicit void/adjustment after |
| AI hallucination on amounts/ids | Strict schemas, confidence/warnings, mandatory review, apply diff, never auto-invoice |
| Tare double-count / gross-vs-net confusion | Explicit derived weight, override flag, extraction normalizer, review UI |
| Port order uses legacy assign/invoice | 409 `use_movements`/`use_close`; UI hides legacy actions |
| Cross-tenant leak in statement SQL | Every query scoped by tenant+org+customer; cross-tenant integration test |
| Migration drift | Per-phase migration review + snapshot; never `db:migrate` without approval |

## Validation

Per phase: `yarn generate`; `yarn db:generate` and keep only freight SQL plus the updated
`.snapshot-open-mercato.json`; `yarn typecheck`; targeted app unit tests; Playwright with
`OM_INTEGRATION_MODULES=freight_operations`; `yarn i18n:check-sync`; ACL sync commands; final app
build. `freight_operations` is app-local and excluded from `template:sync`
(`TEMPLATE_APP_LOCAL_MODULE_IDS`), so it has no create-app template mirror.

## Changelog

- 2026-12-08: Initial program spec. Phase 1 implemented: `order_type`, B/L header, ports,
  container types, carriers, order containers with tare/billable-weight derivation, master-data
  APIs/screens, Arabic-first locale keys, seeds, migration, unit and Playwright coverage
  (TC-FREIGHT-022/023). Phases 2–5 remain pending.
- 2026-12-08: Phase 2 implemented: `freight_order_movements` with own-fleet/subcontracted
  assignment, per-leg dispatch/deliver/complete/cancel/reopen, order status roll-up, driver
  workspace movement list and actions, and guards that keep port orders out of the legacy
  order-level execution/invoice commands. Covered by TC-FREIGHT-024/025.
- 2026-12-08: Phase 3 implemented: `freight_order_expenses` (appointment/slot, parking/waiting,
  yard/handling, carrier, toll, other; derived VAT and billable customer charge; receive/void/
  delete lifecycle), `freight_commission_rules` with deterministic specificity/priority matching
  and preview, and `freight_commission_accruals` created inside `movements.complete` with a rule
  snapshot, HR-employee resolution and skipped audit rows (`subcontracted`, `no_hr_employee`,
  `no_rule`, `excluded`, `no_driver`). Recompute voids and re-accrues pre-close; void and
  sync-payroll actions are exposed. Adds the commission-rules reference screen and the order
  expenses/commissions panels. Covered by unit tests (`commissionMath`, `commissionRules`) and
  TC-FREIGHT-026/027.
- 2026-12-08: Phase 4 implemented: multipart document upload through
  `attachmentService.createScoped` with order/document-kind links, AI extraction via the model
  factory and `resolveAttachmentParts` (`generateObject`, temperature 0, 30 s timeout), the
  manual `manualData` path for degraded operation, strict B/L/shipping/carrier/yard schemas with
  normalizers, and human-reviewed apply that fills empty order fields (per-field overwrite
  flags), merges containers by number, and creates deduplicated expenses from invoice lines.
  `notConfigured`/`aiUnavailable` are audited and return HTTP 200. Adds the order documents panel
  with upload and review dialogs. Covered by unit normalizer tests and TC-FREIGHT-028.
- 2026-12-08: Phase 5 implemented: `orders.close` (plus `/close/retry`) with a side-effect-free
  preflight, a visible `failed` state that still allows fixing data, a multi-line sales invoice
  (freight plus billable expenses), deterministic draft AP bills for carrier movements and
  vendor expenses (adopted on retry, never updating posted bills), HR commission incentives for
  own-fleet accruals (pending approval, period-stamped), and conditional AP posting that degrades
  to `close_warnings`. Adds the per-order job summary, the client account statement with opening
  balance and credit/debit-note lines, the customer portal statement (feature
  `portal.freight.statements.view`), backend statement screen, and `financial` to the module
  requires. Covered by TC-FREIGHT-029/030/031/032/033.
