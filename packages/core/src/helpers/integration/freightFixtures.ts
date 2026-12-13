import { expect, type APIRequestContext } from '@playwright/test';
import { apiRequest } from './api';
import { readJsonSafe } from './generalFixtures';

type JsonMap = Record<string, unknown>;

export type FreightCustomerSnapshotInput = {
  id: string;
  kind: 'company' | 'person';
  displayName: string;
  primaryEmail?: string | null;
  primaryPhone?: string | null;
};

export type FreightOrderFixtureInput = {
  customerId: string;
  customerSnapshot: FreightCustomerSnapshotInput;
  cargoDescription?: string;
  pickupLocation?: string;
  dropoffLocation?: string;
  agreedAmountNet?: string | number;
  adjustmentAmountNet?: string | number | null;
  vatRate?: string | number;
  requestedPickupAt?: string;
  requestedDeliveryAt?: string;
  truckTypeRequired?: string;
  orderType?: 'land' | 'port_import';
  blNumber?: string;
  blIssueDate?: string;
  importerName?: string;
  shippingLine?: string;
  vesselName?: string;
  voyageNumber?: string;
  countryOfOrigin?: string;
  portOfLoadingId?: string;
  portOfLoadingSnapshot?: Record<string, unknown>;
  portOfDischargeId?: string;
  portOfDischargeSnapshot?: Record<string, unknown>;
  shipmentWeightKg?: string | number;
  includeContainerTare?: boolean;
  billableWeightOverrideKg?: string | number | null;
};

export type FreightContractFixtureInput = {
  customerId: string;
  customerSnapshot: FreightCustomerSnapshotInput;
  title?: string;
  validFrom?: string;
  validTo?: string;
  requiresCustomerApproval?: boolean;
  paymentTermsDays?: number;
};

export type FreightContractRouteFixtureInput = {
  origin?: string;
  destination?: string;
  rateBasis?: string;
  rateAmount?: string | number;
  minimumCharge?: string | number | null;
  lineNumber?: number;
};

export type FreightTripFixtureInput = {
  contractId: string;
  contractRouteId: string;
  executionDate?: string;
  quantity?: string | number;
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function isoDate(offsetDays: number): string {
  return new Date(Date.now() + offsetDays * DAY_MS).toISOString().slice(0, 10);
}

export function isoInstant(offsetDays: number): string {
  return new Date(Date.now() + offsetDays * DAY_MS).toISOString();
}

let fixtureCounter = 0;
export function uniqueFreightSuffix(): string {
  fixtureCounter += 1;
  return `${Date.now()}-${fixtureCounter}`;
}

function readStringByKey(payload: unknown, keys: string[]): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const map = payload as JsonMap;
  for (const key of keys) {
    const value = map[key];
    if (typeof value === 'string' && value.length > 0) return value;
  }
  for (const value of Object.values(map)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const nested = readStringByKey(value, keys);
      if (nested) return nested;
    }
  }
  return null;
}

async function createFreightEntity(
  request: APIRequestContext,
  token: string,
  path: string,
  data: Record<string, unknown>,
  idKeys: string[],
): Promise<string> {
  const response = await apiRequest(request, 'POST', path, { token, data, retryTransport: false });
  const payload = await readJsonSafe(response);
  expect(response.ok(), `Failed POST ${path}: ${response.status()} ${JSON.stringify(payload)?.slice(0, 400)}`).toBeTruthy();
  const id = readStringByKey(payload, idKeys);
  expect(id, `No id in POST ${path} response`).toBeTruthy();
  return id as string;
}

export async function createTransportVehicleFixture(
  request: APIRequestContext,
  token: string,
  overrides: { status?: string } = {},
): Promise<string> {
  const suffix = uniqueFreightSuffix();
  return createFreightEntity(request, token, '/api/transport_operations/vehicles', {
    plateNumber: `QAFR-${suffix}`,
    vin: `VIN-${suffix}`.slice(0, 32),
    make: 'MAN',
    model: 'TGS',
    year: 2024,
    capacity: 25,
    status: overrides.status ?? 'active',
  }, ['id', 'vehicleId']);
}

export async function createTransportDriverFixture(
  request: APIRequestContext,
  token: string,
  overrides: { status?: string; licenseExpiry?: string; userId?: string | null } = {},
): Promise<string> {
  const suffix = uniqueFreightSuffix();
  return createFreightEntity(request, token, '/api/transport_operations/drivers', {
    fullName: `QA driver ${suffix}`,
    nationalId: `205${suffix.replace(/\D/g, '').slice(-7)}`,
    licenseNumber: `QALIC-${suffix}`,
    licenseExpiry: overrides.licenseExpiry ?? isoDate(90),
    phone: '+966500000001',
    status: overrides.status ?? 'available',
    ...(overrides.userId ? { userId: overrides.userId } : {}),
  }, ['id', 'driverId']);
}

export type FreightPortFixtureResult = {
  id: string;
  code: string;
  name: string;
  countryCode: string;
};

export async function createFreightPortFixture(
  request: APIRequestContext,
  token: string,
  overrides: { code?: string; name?: string; countryCode?: string; portType?: string } = {},
): Promise<FreightPortFixtureResult> {
  const suffix = uniqueFreightSuffix();
  const code = overrides.code ?? `QA${Date.now().toString(36).toUpperCase()}${fixtureCounter}`;
  const name = overrides.name ?? `QA port ${suffix}`;
  const countryCode = overrides.countryCode ?? 'SA';
  const id = await createFreightEntity(request, token, '/api/freight_operations/ports', {
    code,
    name,
    countryCode,
    city: 'Jeddah',
    portType: overrides.portType ?? 'sea',
    isActive: true,
  }, ['id', 'portId']);
  return { id, code, name, countryCode };
}

export type FreightContainerTypeFixtureResult = {
  id: string;
  code: string;
  name: string;
  tareWeightKg: string;
};

export async function createFreightContainerTypeFixture(
  request: APIRequestContext,
  token: string,
  overrides: { code?: string; name?: string; tareWeightKg?: string } = {},
): Promise<FreightContainerTypeFixtureResult> {
  const suffix = uniqueFreightSuffix();
  const code = overrides.code ?? `QA${Date.now().toString(36).toUpperCase()}${fixtureCounter}`;
  const name = overrides.name ?? `QA container ${suffix}`;
  const tareWeightKg = overrides.tareWeightKg ?? '2200';
  const id = await createFreightEntity(request, token, '/api/freight_operations/container-types', {
    code,
    name,
    tareWeightKg,
    isActive: true,
    sortOrder: 999,
  }, ['id', 'containerTypeId']);
  return { id, code, name, tareWeightKg };
}

export async function createFreightCarrierFixture(
  request: APIRequestContext,
  token: string,
  overrides: { code?: string; name?: string; apVendorId?: string | null } = {},
): Promise<string> {
  const suffix = uniqueFreightSuffix();
  return createFreightEntity(request, token, '/api/freight_operations/carriers', {
    code: overrides.code ?? `QA${Date.now().toString(36).toUpperCase()}${fixtureCounter}`,
    name: overrides.name ?? `QA carrier ${suffix}`,
    ...(overrides.apVendorId ? { apVendorId: overrides.apVendorId } : {}),
    isActive: true,
  }, ['id', 'carrierId']);
}

export async function createApVendorFixture(
  request: APIRequestContext,
  token: string,
  overrides: { code?: string; name?: string } = {},
): Promise<string> {
  const suffix = uniqueFreightSuffix();
  return createFreightEntity(request, token, '/api/financial/ap/vendors', {
    code: overrides.code ?? `QAV${Date.now().toString(36).toUpperCase()}${fixtureCounter}`,
    name: overrides.name ?? `QA vendor ${suffix}`,
    isActive: true,
  }, ['id', 'vendorId']);
}

export type FreightMovementFixtureInput = {
  legType?: string;
  origin?: string;
  destination?: string;
  plannedStartAt?: string;
  plannedEndAt?: string;
  distanceKm?: string | number;
  subcontractCostNet?: string | number;
  notes?: string;
};

export async function createFreightMovementFixture(
  request: APIRequestContext,
  token: string,
  orderId: string,
  input: FreightMovementFixtureInput = {},
): Promise<string> {
  return createFreightEntity(request, token, '/api/freight_operations/orders/movements', {
    orderId,
    legType: input.legType ?? 'port_to_yard',
    origin: input.origin ?? 'Jeddah Port',
    destination: input.destination ?? 'Holding yard',
    ...(input.plannedStartAt ? { plannedStartAt: input.plannedStartAt } : {}),
    ...(input.plannedEndAt ? { plannedEndAt: input.plannedEndAt } : {}),
    ...(input.distanceKm !== undefined ? { distanceKm: input.distanceKm } : {}),
    ...(input.subcontractCostNet !== undefined ? { subcontractCostNet: input.subcontractCostNet } : {}),
    ...(input.notes ? { notes: input.notes } : {}),
  }, ['id', 'movementId']);
}

export async function assignFreightMovementFixture(
  request: APIRequestContext,
  token: string,
  movementId: string,
  data: Record<string, unknown>,
): Promise<void> {
  const response = await apiRequest(request, 'POST', '/api/freight_operations/orders/movements/assign', {
    token,
    data: { id: movementId, ...data },
    retryTransport: false,
  });
  const body = await readJsonSafe(response);
  expect(
    response.ok(),
    `movement assign failed with ${response.status()}: ${JSON.stringify(body)?.slice(0, 400)}`,
  ).toBeTruthy();
}

export async function runFreightMovementAction(
  request: APIRequestContext,
  token: string,
  movementId: string,
  action: 'dispatch' | 'start' | 'deliver' | 'complete' | 'cancel' | 'reopen',
  data: Record<string, unknown> = {},
): Promise<{ ok: boolean; status: number; body: JsonMap | null }> {
  const response = await apiRequest(request, 'POST', `/api/freight_operations/orders/movements/${action}`, {
    token,
    data: { id: movementId, ...data },
    retryTransport: false,
  });
  const body = await readJsonSafe<JsonMap>(response);
  return { ok: response.ok(), status: response.status(), body };
}

export async function getFreightMovements(
  request: APIRequestContext,
  token: string,
  orderId: string,
): Promise<Array<JsonMap>> {
  const response = await apiRequest(
    request,
    'GET',
    `/api/freight_operations/orders/movements?orderId=${encodeURIComponent(orderId)}`,
    { token },
  );
  const payload = await readJsonSafe<{ items?: JsonMap[] }>(response);
  return payload?.items ?? [];
}

export type FreightExpenseFixtureInput = {
  kind?: string;
  description?: string;
  unitAmountNet?: string | number;
  quantity?: string | number;
  vatRate?: string | number | null;
  movementId?: string | null;
  serviceDate?: string;
  isBillable?: boolean;
  customerChargeNet?: string | number | null;
  invoiceNumber?: string;
  vendorNameSnapshot?: string;
};

export async function createFreightExpenseFixture(
  request: APIRequestContext,
  token: string,
  orderId: string,
  input: FreightExpenseFixtureInput = {},
): Promise<string> {
  return createFreightEntity(request, token, '/api/freight_operations/orders/expenses', {
    orderId,
    kind: input.kind ?? 'parking',
    description: input.description ?? 'QA expense',
    unitAmountNet: input.unitAmountNet ?? '100',
    ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
    ...(input.vatRate !== undefined ? { vatRate: input.vatRate } : {}),
    ...(input.movementId ? { movementId: input.movementId } : {}),
    ...(input.serviceDate ? { serviceDate: input.serviceDate } : {}),
    ...(input.isBillable !== undefined ? { isBillable: input.isBillable } : {}),
    ...(input.customerChargeNet !== undefined ? { customerChargeNet: input.customerChargeNet } : {}),
    ...(input.invoiceNumber ? { invoiceNumber: input.invoiceNumber } : {}),
    ...(input.vendorNameSnapshot ? { vendorNameSnapshot: input.vendorNameSnapshot } : {}),
  }, ['expenseId', 'id']);
}

export async function getFreightExpenses(
  request: APIRequestContext,
  token: string,
  orderId: string,
): Promise<Array<JsonMap>> {
  const response = await apiRequest(
    request,
    'GET',
    `/api/freight_operations/orders/expenses?orderId=${encodeURIComponent(orderId)}`,
    { token },
  );
  const payload = await readJsonSafe<{ items?: JsonMap[] }>(response);
  return payload?.items ?? [];
}

export async function runFreightExpenseAction(
  request: APIRequestContext,
  token: string,
  expenseId: string,
  action: 'receive' | 'void',
): Promise<{ ok: boolean; status: number; body: JsonMap | null }> {
  const response = await apiRequest(request, 'POST', `/api/freight_operations/orders/expenses/${action}`, {
    token,
    data: { id: expenseId },
    retryTransport: false,
  });
  const body = await readJsonSafe<JsonMap>(response);
  return { ok: response.ok(), status: response.status(), body };
}

export type FreightCommissionRuleFixtureInput = {
  code?: string;
  name?: string;
  basis?: string;
  rateAmount?: string | number;
  minimumAmount?: string | number | null;
  maximumAmount?: string | number | null;
  currencyCode?: string;
  legType?: string | null;
  customerId?: string | null;
  originText?: string | null;
  destinationText?: string | null;
  priority?: number;
  isActive?: boolean;
  includeBillableExpensesInRevenue?: boolean;
};

export async function createFreightCommissionRuleFixture(
  request: APIRequestContext,
  token: string,
  input: FreightCommissionRuleFixtureInput = {},
): Promise<string> {
  return createFreightEntity(request, token, '/api/freight_operations/commission-rules', {
    code: input.code ?? `QAC${Date.now().toString(36).toUpperCase()}${fixtureCounter}`,
    name: input.name ?? 'QA commission rule',
    basis: input.basis ?? 'per_movement',
    rateAmount: input.rateAmount ?? '50',
    currencyCode: input.currencyCode ?? 'SAR',
    ...(input.minimumAmount !== undefined ? { minimumAmount: input.minimumAmount } : {}),
    ...(input.maximumAmount !== undefined ? { maximumAmount: input.maximumAmount } : {}),
    ...(input.legType !== undefined ? { legType: input.legType } : {}),
    ...(input.customerId !== undefined ? { customerId: input.customerId } : {}),
    ...(input.originText !== undefined ? { originText: input.originText } : {}),
    ...(input.destinationText !== undefined ? { destinationText: input.destinationText } : {}),
    ...(input.priority !== undefined ? { priority: input.priority } : {}),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    ...(input.includeBillableExpensesInRevenue !== undefined
      ? { includeBillableExpensesInRevenue: input.includeBillableExpensesInRevenue }
      : {}),
  }, ['id', 'ruleId']);
}

export async function getFreightCommissions(
  request: APIRequestContext,
  token: string,
  orderId: string,
): Promise<Array<JsonMap>> {
  const response = await apiRequest(
    request,
    'GET',
    `/api/freight_operations/orders/commissions?orderId=${encodeURIComponent(orderId)}`,
    { token },
  );
  const payload = await readJsonSafe<{ items?: JsonMap[] }>(response);
  return payload?.items ?? [];
}

export async function recomputeFreightCommissions(
  request: APIRequestContext,
  token: string,
  orderId: string,
): Promise<{ ok: boolean; status: number; body: JsonMap | null }> {
  const response = await apiRequest(request, 'POST', '/api/freight_operations/orders/commissions/recompute', {
    token,
    data: { orderId },
    retryTransport: false,
  });
  const body = await readJsonSafe<JsonMap>(response);
  return { ok: response.ok(), status: response.status(), body };
}

export async function voidFreightCommission(
  request: APIRequestContext,
  token: string,
  accrualId: string,
  reason?: string,
): Promise<{ ok: boolean; status: number; body: JsonMap | null }> {
  const response = await apiRequest(request, 'POST', '/api/freight_operations/orders/commissions/void', {
    token,
    data: { id: accrualId, ...(reason ? { reason } : {}) },
    retryTransport: false,
  });
  const body = await readJsonSafe<JsonMap>(response);
  return { ok: response.ok(), status: response.status(), body };
}

export type FreightDocumentUploadInput = {
  documentKind: string;
  fileName?: string;
  mimeType?: string;
  buffer?: Buffer;
  reference?: string;
};

const MINIMAL_PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
)

export async function uploadFreightDocumentFixture(
  request: APIRequestContext,
  token: string,
  orderId: string,
  input: FreightDocumentUploadInput,
): Promise<{ attachmentId: string; extractionId: string; fileName: string }> {
  const response = await request.post('/api/freight_operations/orders/attachments', {
    headers: { Authorization: `Bearer ${token}` },
    multipart: {
      orderId,
      documentKind: input.documentKind,
      ...(input.reference ? { reference: input.reference } : {}),
      file: {
        name: input.fileName ?? `document-${uniqueFreightSuffix()}.pdf`,
        mimeType: input.mimeType ?? 'application/pdf',
        buffer: input.buffer ?? MINIMAL_PDF,
      },
    },
    timeout: 30_000,
  })
  const payload = await readJsonSafe<{ item?: { id?: string; fileName?: string }; extractionId?: string }>(response)
  expect(
    response.ok(),
    `document upload failed with ${response.status()}: ${JSON.stringify(payload)?.slice(0, 400)}`,
  ).toBeTruthy()
  expect(payload?.item?.id, 'upload response has no attachment id').toBeTruthy()
  expect(payload?.extractionId, 'upload response has no extraction id').toBeTruthy()
  return {
    attachmentId: payload?.item?.id as string,
    extractionId: payload?.extractionId as string,
    fileName: payload?.item?.fileName ?? '',
  }
}

export async function getFreightExtractions(
  request: APIRequestContext,
  token: string,
  orderId: string,
): Promise<{ items: Array<JsonMap>; links: Array<JsonMap> }> {
  const response = await apiRequest(
    request,
    'GET',
    `/api/freight_operations/orders/extractions?orderId=${encodeURIComponent(orderId)}`,
    { token },
  )
  const payload = await readJsonSafe<{ items?: JsonMap[]; links?: JsonMap[] }>(response)
  return { items: payload?.items ?? [], links: payload?.links ?? [] }
}

export async function extractFreightDocumentFixture(
  request: APIRequestContext,
  token: string,
  extractionId: string,
  manualData?: Record<string, unknown>,
): Promise<{ ok: boolean; status: number; body: JsonMap | null }> {
  const response = await apiRequest(request, 'POST', '/api/freight_operations/orders/extractions/extract', {
    token,
    data: { id: extractionId, ...(manualData ? { manualData } : {}) },
    retryTransport: false,
  })
  const body = await readJsonSafe<JsonMap>(response)
  return { ok: response.ok(), status: response.status(), body }
}

export async function applyFreightExtractionFixture(
  request: APIRequestContext,
  token: string,
  extractionId: string,
  data?: Record<string, unknown>,
  options: { overwriteFields?: string[]; overwriteContainers?: boolean; createExpenses?: boolean } = {},
): Promise<{ ok: boolean; status: number; body: JsonMap | null }> {
  const response = await apiRequest(request, 'POST', '/api/freight_operations/orders/extractions/apply', {
    token,
    data: {
      id: extractionId,
      ...(data ? { data } : {}),
      ...(options.overwriteFields ? { overwriteFields: options.overwriteFields } : {}),
      ...(options.overwriteContainers !== undefined ? { overwriteContainers: options.overwriteContainers } : {}),
      ...(options.createExpenses !== undefined ? { createExpenses: options.createExpenses } : {}),
    },
    retryTransport: false,
  })
  const body = await readJsonSafe<JsonMap>(response)
  return { ok: response.ok(), status: response.status(), body }
}

export async function discardFreightExtractionFixture(
  request: APIRequestContext,
  token: string,
  extractionId: string,
): Promise<{ ok: boolean; status: number; body: JsonMap | null }> {
  const response = await apiRequest(request, 'POST', '/api/freight_operations/orders/extractions/discard', {
    token,
    data: { id: extractionId },
    retryTransport: false,
  })
  const body = await readJsonSafe<JsonMap>(response)
  return { ok: response.ok(), status: response.status(), body }
}

export async function getFreightOrderContainers(
  request: APIRequestContext,
  token: string,
  orderId: string,
): Promise<Array<JsonMap>> {
  const response = await apiRequest(
    request,
    'GET',
    `/api/freight_operations/orders/containers?orderId=${encodeURIComponent(orderId)}`,
    { token },
  )
  const payload = await readJsonSafe<{ items?: JsonMap[] }>(response)
  return payload?.items ?? []
}

export async function closeFreightOrderFixture(
  request: APIRequestContext,
  token: string,
  orderId: string,
  retry = false,
): Promise<{ ok: boolean; status: number; body: JsonMap | null }> {
  const response = await apiRequest(
    request,
    'POST',
    `/api/freight_operations/orders/close${retry ? '/retry' : ''}`,
    { token, data: { id: orderId }, retryTransport: false },
  )
  const body = await readJsonSafe<JsonMap>(response)
  return { ok: response.ok(), status: response.status(), body }
}

export async function getFreightApInvoices(
  request: APIRequestContext,
  token: string,
  search: string,
): Promise<Array<JsonMap>> {
  const response = await apiRequest(
    request,
    'GET',
    `/api/financial/ap/invoices?search=${encodeURIComponent(search)}&pageSize=100`,
    { token },
  )
  const payload = await readJsonSafe<{ items?: JsonMap[] }>(response)
  return payload?.items ?? []
}

export async function getFreightJobSummary(
  request: APIRequestContext,
  token: string,
  orderId: string,
): Promise<JsonMap | null> {
  const response = await apiRequest(
    request,
    'GET',
    `/api/freight_operations/orders/job-summary?id=${encodeURIComponent(orderId)}`,
    { token },
  )
  const payload = await readJsonSafe<{ item?: JsonMap | null }>(response)
  return payload?.item ?? null
}

export async function getFreightClientStatement(
  request: APIRequestContext,
  token: string,
  customerId: string,
  range: { from?: string; to?: string } = {},
): Promise<JsonMap | null> {
  const params = new URLSearchParams({ customerId })
  if (range.from) params.set('from', range.from)
  if (range.to) params.set('to', range.to)
  const response = await apiRequest(
    request,
    'GET',
    `/api/freight_operations/statements/client?${params.toString()}`,
    { token },
  )
  return readJsonSafe<JsonMap>(response)
}

export async function createFreightOrderFixture(
  request: APIRequestContext,
  token: string,
  input: FreightOrderFixtureInput,
): Promise<{ id: string; orderNumber: string | null }> {
  const id = await createFreightEntity(request, token, '/api/freight_operations/orders', {
    cargoDescription: input.cargoDescription ?? 'QA cargo',
    pickupLocation: input.pickupLocation ?? 'Riyadh',
    dropoffLocation: input.dropoffLocation ?? 'Dammam',
    agreedAmountNet: input.agreedAmountNet ?? '1000',
    ...(input.adjustmentAmountNet !== undefined ? { adjustmentAmountNet: input.adjustmentAmountNet } : {}),
    ...(input.vatRate !== undefined ? { vatRate: input.vatRate } : {}),
    ...(input.requestedPickupAt ? { requestedPickupAt: input.requestedPickupAt } : {}),
    ...(input.requestedDeliveryAt ? { requestedDeliveryAt: input.requestedDeliveryAt } : {}),
    ...(input.truckTypeRequired ? { truckTypeRequired: input.truckTypeRequired } : {}),
    ...(input.orderType ? { orderType: input.orderType } : {}),
    ...(input.blNumber ? { blNumber: input.blNumber } : {}),
    ...(input.blIssueDate ? { blIssueDate: input.blIssueDate } : {}),
    ...(input.importerName ? { importerName: input.importerName } : {}),
    ...(input.shippingLine ? { shippingLine: input.shippingLine } : {}),
    ...(input.vesselName ? { vesselName: input.vesselName } : {}),
    ...(input.voyageNumber ? { voyageNumber: input.voyageNumber } : {}),
    ...(input.countryOfOrigin ? { countryOfOrigin: input.countryOfOrigin } : {}),
    ...(input.portOfLoadingId ? { portOfLoadingId: input.portOfLoadingId } : {}),
    ...(input.portOfLoadingSnapshot ? { portOfLoadingSnapshot: input.portOfLoadingSnapshot } : {}),
    ...(input.portOfDischargeId ? { portOfDischargeId: input.portOfDischargeId } : {}),
    ...(input.portOfDischargeSnapshot ? { portOfDischargeSnapshot: input.portOfDischargeSnapshot } : {}),
    ...(input.shipmentWeightKg !== undefined ? { shipmentWeightKg: input.shipmentWeightKg } : {}),
    ...(input.includeContainerTare !== undefined ? { includeContainerTare: input.includeContainerTare } : {}),
    ...(input.billableWeightOverrideKg !== undefined ? { billableWeightOverrideKg: input.billableWeightOverrideKg } : {}),
    customerId: input.customerId,
    customerSnapshot: input.customerSnapshot,
  }, ['id', 'orderId']);
  const order = await getFreightOrderFixture(request, token, id);
  const orderNumber = order && typeof order.order_number === 'string' ? order.order_number : null;
  return { id, orderNumber };
}

export async function getFreightOrderFixture(
  request: APIRequestContext,
  token: string,
  id: string,
): Promise<JsonMap | null> {
  const response = await apiRequest(request, 'GET', `/api/freight_operations/orders?ids=${encodeURIComponent(id)}&pageSize=1`, { token });
  const payload = await readJsonSafe<{ items?: JsonMap[] }>(response);
  if (!response.ok()) return null;
  return payload?.items?.[0] ?? null;
}

export async function runFreightOrderAction(
  request: APIRequestContext,
  token: string,
  id: string,
  action: 'confirm' | 'assign' | 'dispatch' | 'deliver' | 'complete' | 'cancel' | 'invoice',
  data: Record<string, unknown> = {},
): Promise<{ ok: boolean; status: number; body: JsonMap | null }> {
  const response = await apiRequest(request, 'POST', `/api/freight_operations/orders/${action}`, {
    token,
    data: { id, ...data },
    retryTransport: false,
  });
  const body = await readJsonSafe<JsonMap>(response);
  return { ok: response.ok(), status: response.status(), body };
}

/**
 * Walk a confirmed-or-draft order through the full execution path to
 * `completed`, asserting each transition so a failure names the step.
 */
export async function advanceFreightOrderToCompleted(
  request: APIRequestContext,
  token: string,
  orderId: string,
  vehicleId: string,
  driverId: string,
): Promise<void> {
  const steps: Array<{ action: 'confirm' | 'assign' | 'dispatch' | 'deliver' | 'complete'; data?: Record<string, unknown> }> = [
    { action: 'confirm' },
    { action: 'assign', data: { vehicleId, driverId } },
    { action: 'dispatch' },
    { action: 'deliver', data: { podReference: `POD-${orderId.slice(0, 8)}` } },
    { action: 'complete' },
  ];
  for (const step of steps) {
    const result = await runFreightOrderAction(request, token, orderId, step.action, step.data ?? {});
    expect(result.ok, `order ${step.action} failed with ${result.status}: ${JSON.stringify(result.body)}`).toBeTruthy();
  }
}

export async function createFreightContractFixture(
  request: APIRequestContext,
  token: string,
  input: FreightContractFixtureInput,
): Promise<{ id: string; contractNumber: string | null }> {
  const id = await createFreightEntity(request, token, '/api/freight_operations/contracts', {
    customerId: input.customerId,
    customerSnapshot: input.customerSnapshot,
    title: input.title ?? `QA contract ${uniqueFreightSuffix()}`,
    validFrom: input.validFrom ?? isoDate(-30),
    validTo: input.validTo ?? isoDate(180),
    ...(input.requiresCustomerApproval !== undefined ? { requiresCustomerApproval: input.requiresCustomerApproval } : {}),
    ...(input.paymentTermsDays !== undefined ? { paymentTermsDays: input.paymentTermsDays } : {}),
  }, ['id', 'contractId']);
  const response = await apiRequest(request, 'GET', `/api/freight_operations/contracts?ids=${encodeURIComponent(id)}&pageSize=1`, { token });
  const payload = await readJsonSafe<{ items?: JsonMap[] }>(response);
  const contractNumber = payload?.items?.[0]?.contract_number;
  return { id, contractNumber: typeof contractNumber === 'string' ? contractNumber : null };
}

export async function activateFreightContractFixture(
  request: APIRequestContext,
  token: string,
  id: string,
): Promise<void> {
  const response = await apiRequest(request, 'POST', '/api/freight_operations/contracts/activate', {
    token,
    data: { id },
    retryTransport: false,
  });
  expect(response.ok(), `Failed to activate contract: ${response.status()}`).toBeTruthy();
}

export async function createFreightContractRouteFixture(
  request: APIRequestContext,
  token: string,
  contractId: string,
  input: FreightContractRouteFixtureInput = {},
): Promise<string> {
  return createFreightEntity(request, token, '/api/freight_operations/contract-routes', {
    contractId,
    origin: input.origin ?? 'Riyadh',
    destination: input.destination ?? 'Dammam',
    rateBasis: input.rateBasis ?? 'per_trip',
    rateAmount: input.rateAmount ?? '450',
    ...(input.minimumCharge !== undefined ? { minimumCharge: input.minimumCharge } : {}),
    ...(input.lineNumber !== undefined ? { lineNumber: input.lineNumber } : {}),
  }, ['id', 'routeId']);
}

export async function createFreightTripFixture(
  request: APIRequestContext,
  token: string,
  input: FreightTripFixtureInput,
): Promise<string> {
  return createFreightEntity(request, token, '/api/freight_operations/trips', {
    contractId: input.contractId,
    contractRouteId: input.contractRouteId,
    executionDate: input.executionDate ?? isoDate(-1),
    ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
  }, ['id', 'tripId']);
}

export async function getFreightTripFixture(
  request: APIRequestContext,
  token: string,
  id: string,
): Promise<JsonMap | null> {
  const response = await apiRequest(request, 'GET', `/api/freight_operations/trips?ids=${encodeURIComponent(id)}&pageSize=1`, { token });
  const payload = await readJsonSafe<{ items?: JsonMap[] }>(response);
  if (!response.ok()) return null;
  return payload?.items?.[0] ?? null;
}

export async function deleteFreightEntityIfExists(
  request: APIRequestContext,
  token: string,
  path: string,
  id: string | null | undefined,
): Promise<void> {
  if (!id) return;
  try {
    await apiRequest(request, 'DELETE', `${path}?id=${encodeURIComponent(id)}`, { token, retryTransport: false });
  } catch {
    // Cleanup must not mask the assertion that failed first.
  }
}

export function readNumericString(source: JsonMap | null | undefined, keys: string[]): number | null {
  if (!source) return null;
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string' || typeof value === 'number') {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

/**
 * Walk a planned trip to `delivered`, the state abstract generation requires.
 * The trip's POD gate only applies when `requirePodForBilling` is on (default
 * off), but the delivery carries a reference either way so the abstract's trips
 * look like the ones an operator records.
 */
export async function advanceFreightTripToDelivered(
  request: APIRequestContext,
  token: string,
  tripId: string,
): Promise<void> {
  const steps: Array<{ action: 'dispatch' | 'deliver'; data?: Record<string, unknown> }> = [
    { action: 'dispatch' },
    { action: 'deliver', data: { podReference: `POD-${tripId.slice(0, 8)}` } },
  ];
  for (const step of steps) {
    const response = await apiRequest(request, 'POST', `/api/freight_operations/trips/${step.action}`, {
      token,
      data: { id: tripId, ...(step.data ?? {}) },
      retryTransport: false,
    });
    const payload = await readJsonSafe(response);
    expect(
      response.ok(),
      `trip ${step.action} failed with ${response.status()}: ${JSON.stringify(payload)?.slice(0, 400)}`,
    ).toBeTruthy();
  }
}

export type FreightAbstractFixtureInput = {
  contractId: string;
  periodFrom?: string;
  periodTo?: string;
};

export async function generateFreightAbstractFixture(
  request: APIRequestContext,
  token: string,
  input: FreightAbstractFixtureInput,
): Promise<string> {
  return createFreightEntity(request, token, '/api/freight_operations/abstracts/generate', {
    contractId: input.contractId,
    periodFrom: input.periodFrom ?? isoDate(-30),
    periodTo: input.periodTo ?? isoDate(0),
  }, ['abstractId', 'id']);
}

export async function getFreightAbstractFixture(
  request: APIRequestContext,
  token: string,
  id: string,
): Promise<JsonMap | null> {
  const response = await apiRequest(request, 'GET', `/api/freight_operations/abstracts?ids=${encodeURIComponent(id)}&pageSize=1`, { token });
  const payload = await readJsonSafe<{ items?: JsonMap[] }>(response);
  if (!response.ok()) return null;
  return payload?.items?.[0] ?? null;
}

export async function getFreightAbstractLinesFixture(
  request: APIRequestContext,
  token: string,
  abstractId: string,
): Promise<JsonMap[]> {
  const response = await apiRequest(request, 'GET', `/api/freight_operations/abstracts/lines?id=${encodeURIComponent(abstractId)}`, { token });
  const payload = await readJsonSafe<{ items?: JsonMap[] }>(response);
  expect(response.ok(), `Failed to load abstract lines: ${response.status()}`).toBeTruthy();
  return payload?.items ?? [];
}

export type FreightAbstractAction =
  | 'submit'
  | 'respond'
  | 'resolve'
  | 'finalize'
  | 'record-offline-approval'
  | 'invoice'
  | 'cancel';

export async function runFreightAbstractAction(
  request: APIRequestContext,
  token: string,
  id: string,
  action: FreightAbstractAction,
  data: Record<string, unknown> = {},
): Promise<{ ok: boolean; status: number; body: JsonMap | null }> {
  const response = await apiRequest(request, 'POST', `/api/freight_operations/abstracts/${action}`, {
    token,
    data: { id, ...data },
    retryTransport: false,
  });
  const body = await readJsonSafe<JsonMap>(response);
  return { ok: response.ok(), status: response.status(), body };
}

export async function getFreightPaymentRows(
  request: APIRequestContext,
  token: string,
  query: { abstractId?: string; orderId?: string },
): Promise<JsonMap[]> {
  const params = new URLSearchParams({ pageSize: '50' });
  if (query.abstractId) params.set('abstractId', query.abstractId);
  if (query.orderId) params.set('orderId', query.orderId);
  const response = await apiRequest(request, 'GET', `/api/freight_operations/payments?${params.toString()}`, { token });
  const payload = await readJsonSafe<{ items?: JsonMap[] }>(response);
  if (!response.ok()) return [];
  return payload?.items ?? [];
}

export async function createDeliveryNoteFixture(
  request: APIRequestContext,
  token: string,
  input: { freightOrderId?: string; freightTripId?: string; cargoDescription?: string; consigneeName?: string },
): Promise<{ id: string; noteNumber: string | null }> {
  const id = await createFreightEntity(request, token, '/api/freight_operations/delivery-notes', {
    ...(input.freightOrderId ? { freightOrderId: input.freightOrderId } : {}),
    ...(input.freightTripId ? { freightTripId: input.freightTripId } : {}),
    ...(input.cargoDescription ? { cargoDescription: input.cargoDescription } : {}),
    ...(input.consigneeName ? { consigneeName: input.consigneeName } : {}),
  }, ['id', 'deliveryNoteId']);
  const note = await getDeliveryNoteFixture(request, token, id);
  const noteNumber = note && typeof note.note_number === 'string' ? note.note_number : null;
  return { id, noteNumber };
}

export async function getDeliveryNoteFixture(
  request: APIRequestContext,
  token: string,
  id: string,
): Promise<JsonMap | null> {
  const response = await apiRequest(
    request,
    'GET',
    `/api/freight_operations/delivery-notes?ids=${encodeURIComponent(id)}&pageSize=1`,
    { token },
  );
  const payload = await readJsonSafe<{ items?: JsonMap[] }>(response);
  if (!response.ok()) return null;
  return payload?.items?.[0] ?? null;
}

export type DeliveryNoteAction = 'issue' | 'deliver' | 'cancel' | 'record-waybill';

export async function runDeliveryNoteAction(
  request: APIRequestContext,
  token: string,
  id: string,
  action: DeliveryNoteAction,
  data: Record<string, unknown> = {},
): Promise<{ ok: boolean; status: number; body: JsonMap | null }> {
  const response = await apiRequest(request, 'POST', `/api/freight_operations/delivery-notes/${action}`, {
    token,
    data: { id, ...data },
    retryTransport: false,
  });
  const body = await readJsonSafe<JsonMap>(response);
  return { ok: response.ok(), status: response.status(), body };
}

export type ChecklistTemplateFixtureItem = {
  key: string;
  label: string;
  description?: string | null;
  required: boolean;
  requiresAttachment: boolean;
};

export async function createChecklistTemplateFixture(
  request: APIRequestContext,
  token: string,
  input: {
    name: string;
    description?: string | null;
    items: ChecklistTemplateFixtureItem[];
    isActive?: boolean;
    isDefault?: boolean;
  },
): Promise<{ id: string; name: string }> {
  const id = await createFreightEntity(request, token, '/api/freight_operations/checklist-templates', {
    name: input.name,
    ...(input.description !== undefined ? { description: input.description } : {}),
    items: input.items,
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
  }, ['id']);
  return { id, name: input.name };
}

export async function uploadDriverAttachmentFixture(
  request: APIRequestContext,
  token: string,
  input: {
    targetKind: 'order' | 'trip';
    targetId: string;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
  },
): Promise<{ id: string; fileName: string }> {
  const baseUrl = process.env.BASE_URL?.trim() || 'http://localhost:3000';
  const response = await request.fetch(`${baseUrl}/api/freight_operations/driver/attachments`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    multipart: {
      targetKind: input.targetKind,
      targetId: input.targetId,
      file: {
        name: input.fileName,
        mimeType: input.mimeType,
        buffer: input.buffer,
      },
    },
  });
  const payload = await readJsonSafe<{ item?: { id?: string; fileName?: string } }>(response);
  expect(response.status(), 'POST /api/freight_operations/driver/attachments should return 200').toBe(200);
  const id = payload?.item?.id;
  expect(id, 'Driver attachment response should include item.id').toBeTruthy();
  return { id: String(id), fileName: String(payload?.item?.fileName ?? input.fileName) };
}

export async function getChecklistRunsFixture(
  request: APIRequestContext,
  token: string,
  query: { orderId?: string; tripId?: string },
): Promise<JsonMap[]> {
  const params = new URLSearchParams();
  if (query.orderId) params.set('orderId', query.orderId);
  if (query.tripId) params.set('tripId', query.tripId);
  const response = await apiRequest(request, 'GET', `/api/freight_operations/checklist-runs?${params.toString()}`, { token });
  const payload = await readJsonSafe<{ runs?: JsonMap[] }>(response);
  if (!response.ok()) return [];
  return payload?.runs ?? [];
}
