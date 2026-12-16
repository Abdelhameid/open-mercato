# Land Transportation order intake, navigation, and cross-module integrations

**Status:** Implemented (2026-12-16)
**Modules:** `freight_operations`, `saudi_localization`, `transport_operations`, `vehicle_rentals`, `hr_management`, `financial`
**Related:** [`2026-11-21-freight-order-intake.md`](2026-11-21-freight-order-intake.md), [`2026-12-08-freight-port-import-program.md`](2026-12-08-freight-port-import-program.md), [`2026-11-23-hr-driver-register-consolidation.md`](2026-11-23-hr-driver-register-consolidation.md)

## TLDR

1. The order create/edit form gains selectable, suggestion-backed fields (country, importer,
   shipping line, vessel, pickup/drop-off city or map pin) and a stateless Bill of Lading
   extraction action that prefills the form before the order exists.
2. The `freight_operations` UI brand is renamed from "Freight" to "Land Transportation"
   (English and Arabic copy, page metadata fallbacks); module ids, API paths, ACL features,
   entity ids and route URLs are unchanged. The group sits beside HR and its nested pages
   stay expanded in the sidebar through an additive `navExpanded` page metadata flag.
3. Cross-module integration fixes:
   - `saudi_localization` seeds the `financial` jurisdiction as `SA` when unset so the Saudi
     chart of accounts is seeded before payroll/fleet/freight postings need it.
   - Freight commission incentives are submitted to the HR approval workflow for
     `hr_employee_incentive` so they can reach `approved` and be consumed by payroll.
   - Driver operation card expiry is enforced in transport, freight and rental assignment
     availability checks and included in the transport dashboard expiry count.
   - Map-picked pickup/drop-off coordinates persist through `pickup_address_snapshot` /
     `dropoff_address_snapshot` (columns already existed) and are exposed by the orders API.

## Problem Statement

Operators re-typed almost every B/L header and location value on the new order form even
though the document was on screen, and importer/shipping-line/country fields were free
text with no consistency. The module was still labelled "Freight" throughout the UI, and
the sidebar collapsed its pages behind the overview item unless the user was already on a
freight route. Several cross-module flows that depend on each other were incomplete:
Saudi tenants could end up without a chart of accounts for automatic postings, freight
commission incentives never reached the HR approval queue, and the newly captured
operation-card expiry was not consulted when assigning drivers.

## Proposed Solution

### Order form selectors and extraction

- Country of origin is a combobox over `ISO_COUNTRIES` (value = ISO-2 code, label includes
  the localized name and code; no custom values).
- Importer, shipping line and vessel are comboboxes with free-text allowed. Suggestions
  combine static lists (shipping lines, Saudi cities) with distinct values from the
  organization's previous orders via `GET /api/freight_operations/reference/order-options`.
- Pickup and drop-off use a custom `OrderLocationField`: city/address combobox plus an
  optional Leaflet map point picker (`MapPointPicker`, dynamically loaded). Picked
  coordinates are stored as `{ latitude, longitude, source: 'map' }` in the existing
  address snapshot columns; removing the pin clears the snapshot.
- The new order form shows **Auto-fill from Bill of Lading** (`OrderExtractionField`). It
  uploads the PDF/image to `POST /api/freight_operations/orders/extractions/preview`,
  which runs the existing extraction prompt/schema through
  `extractDocumentFactsFromFile` without writing attachments or extraction rows. The
  client maps normalized facts with `buildOrderPrefill`: B/L header fields, ISO country,
  matched ports, matched customer (only when the customer field is empty), cargo
  description (only when empty) and pickup location from the matched discharge port (only
  when empty). Containers are reported as a review reminder for the order Documents
  section. Country name → ISO normalization is also supported in the extraction
  normalizer and schema (max length loosened from 2 to 60).

### Rename and navigation

- All brand-level English copy, component fallbacks, and page metadata fallbacks use
  "Land Transportation" / "land transportation"; Arabic uses "النقل البري". Cargo terms
  such as the `carrier_freight` expense kind are unchanged.
- Additive `navExpanded?: boolean` on `PageMetadata` / `ModuleRoute`, carried through
  `resolvePageRouteMetadata`, the CLI module generator, `AdminNavItem`, backend chrome
  serialization, sidebar cloning and `AppShell`. `/backend/freight/page.meta.ts` sets
  `navExpanded: true`; `AppShell` renders its children when `expanded === true` regardless
  of the current pathname. `modules.ts` `nav.groupOrder` lists HR followed by the
  `freight_operations` group.

### Integration fixes

- `saudi_localization` `setup.seedDefaults` writes `financial.jurisdiction = 'SA'` when no
  jurisdiction is configured. `saudi_localization` precedes `financial` in
  `enabledModules`, so `financial.seedDefaults` seeds the Saudi chart of accounts that
  payroll, fleet insurance/work-order and freight AP posting rely on.
- `createCommissionIncentives` calls `hr_management.approvals.submit_for_entity` for
  each created incentive (`entityType: 'hr_employee_incentive'`) and warns when no active
  workflow exists. Approving the request flips the incentive to `approved` via the HR
  approval engine, making it consumable by payroll calculation.
- `transport_operations` driver availability, `freight_operations` assignment and
  `vehicle_rentals` handover reject drivers whose operation card has expired
  (`driver_operation_card_expired`); the transport dashboard expiry count includes
  operation card expiry. The freight/rental reference endpoints return
  `operationCardExpiry`.

## API Contracts

- `POST /api/freight_operations/orders/extractions/preview` (multipart `file`,
  optional `documentKind`, feature `freight.orders.manage`) → `{ ok, status:
  'ok'|'notConfigured'|'aiUnavailable', normalizedData?, confidence?, warnings? }`.
- `GET /api/freight_operations/reference/order-options` (feature `freight.read`) →
  `{ shippingLines, vesselNames, importers, pickupLocations, dropoffLocations }` scoped
  to tenant/organization; lists cap at 100 distinct values.
- `GET /api/freight_operations/orders` list projection and OpenAPI item schema add
  `pickup_address_snapshot` / `dropoff_address_snapshot` (additive, nullable).
- `GET /api/freight_operations/reference/transport` driver entries and
  `GET /api/vehicle_rentals/reference/transport` driver entries add
  `operationCardExpiry` (additive, nullable).
- `PageMetadata` / route manifests add `navExpanded?: boolean` and backend chrome nav
  items add `expanded?: boolean` (additive; omitted for all existing routes).

## Data Models

No new tables or columns in this change. Existing `freight_orders.pickup_address_snapshot`
and `dropoff_address_snapshot` jsonb columns now receive map pin coordinates. The HR
driver migration from the driver-register consolidation adds the operation-card columns
that the compliance checks read.

## Risks & Impact Review

| Risk | Severity | Mitigation | Residual |
|---|---|---|---|
| AI extraction returns wrong facts and overwrites typed values | Medium | Extraction only runs on explicit click; customer, pickup and cargo description are only filled when empty; all fields stay editable; the operator reviews before saving | Operator can save without reviewing |
| Extraction preview is abused with large or unexpected files | Medium | Same 10 MB limit and JPEG/PNG/WebP/PDF allow-list as order document uploads; route is auth + `freight.orders.manage` gated; nothing is persisted | AI provider cost per upload |
| New suggestion queries leak cross-tenant order values | High | Queries filter by `tenant_id`, `organization_id` and `deleted_at is null` | None |
| Sidebar expansion changes behaviour for other modules | Low | Opt-in per route via `navExpanded`; default falsy keeps existing rendering | None |
| Saudi jurisdiction seeding overwrites an explicit jurisdiction | Medium | Only writes when no value is configured for the tenant/organization; failures are swallowed | Existing SA tenants without CoA still need `seed:defaults` |
| Commission approval submission fails | Low | Wrapped per incentive and reported as a closing warning; incentive remains pending for manual follow-up | No active workflow leaves incentive pending with an explicit warning |
| Operation card expiry breaks existing assignments/drivers with missing data | Low | Check only applies when `operation_card_expiry` is present and in the past | Drivers with genuinely expired cards are now refused (intended) |
| Leaflet CSS breaks unit tests importing the form module | Medium | `MapPointPicker` is loaded with `React.lazy`, keeping Leaflet out of the import graph until the map opens | None |

## Final Compliance Report

- Tenant/organization scope enforced on all new endpoints and raw SQL queries.
- No cross-module ORM relations added; cross-module writes use commands/events.
- Additive contract changes only (new optional metadata fields, new routes, nullable
  response fields); existing route ids, ACL features, event ids and entity ids unchanged.
- All user-facing strings live in the six module locale files (Arabic authored); i18n
  sync passes.
- No local `yarn db:migrate` was run; migrations/snapshots ship in the change.
- New unit tests cover prefill mapping, address snapshot payloads, country normalization,
  incentive approval wiring and Saudi jurisdiction seeding.

## Changelog

- **2026-12-16** — Order form selectors, map pin snapshots, stateless B/L extraction
  prefill; Freight → Land Transportation UI rename; `navExpanded` sidebar metadata and
  expanded Land Transportation menu; Saudi financial jurisdiction seeding; HR incentive
  approval bridge; operation card expiry checks across transport/freight/rentals.
