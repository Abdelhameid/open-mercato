import type { EntityManager } from '@mikro-orm/postgresql'
import type { ModuleSetupConfig } from '@open-mercato/shared/modules/setup'
import { FreightContainerType, FreightPort, type PortType } from './data/entities'

type SeedScope = { tenantId: string; organizationId: string; em: EntityManager }

const SAUDI_PORTS: ReadonlyArray<{
  code: string
  name: string
  nameAr: string
  city: string
  unLocode: string | null
  portType: PortType
  sortRank: number
}> = [
  { code: 'JED', name: 'Jeddah Islamic Port', nameAr: 'ميناء جدة الإسلامي', city: 'Jeddah', unLocode: 'SAJED', portType: 'sea', sortRank: 10 },
  { code: 'KAP', name: 'King Abdullah Port', nameAr: 'ميناء الملك عبدالله', city: 'Rabigh', unLocode: null, portType: 'sea', sortRank: 20 },
  { code: 'YNB', name: 'Yanbu Commercial Port', nameAr: 'ميناء ينبع التجاري', city: 'Yanbu', unLocode: 'SAYNB', portType: 'sea', sortRank: 30 },
  { code: 'DMM', name: 'King Abdulaziz Port Dammam', nameAr: 'ميناء الملك عبدالعزيز بالدمام', city: 'Dammam', unLocode: 'SADMM', portType: 'sea', sortRank: 40 },
  { code: 'JUB', name: 'Jubail Commercial Port', nameAr: 'ميناء الجبيل التجاري', city: 'Jubail', unLocode: 'SAJUB', portType: 'sea', sortRank: 50 },
  { code: 'JAZ', name: 'Jazan Port', nameAr: 'ميناء جازان', city: 'Jazan', unLocode: 'SAJAZ', portType: 'sea', sortRank: 60 },
  { code: 'RAK', name: 'Ras Al Khair Port', nameAr: 'ميناء رأس الخير', city: 'Ras Al Khair', unLocode: null, portType: 'sea', sortRank: 70 },
  { code: 'RUH', name: 'Riyadh Dry Port', nameAr: 'الميناء الجاف بالرياض', city: 'Riyadh', unLocode: 'SARUH', portType: 'dry_port', sortRank: 80 },
]

const ISO_CONTAINER_TYPES: ReadonlyArray<{
  code: string
  name: string
  isoCode: string | null
  teu: string
  tareWeightKg: string
  maxGrossWeightKg: string | null
  sortOrder: number
}> = [
  { code: '20GP', name: '20 ft General Purpose', isoCode: '22G1', teu: '1', tareWeightKg: '2200', maxGrossWeightKg: '30480', sortOrder: 10 },
  { code: '40GP', name: '40 ft General Purpose', isoCode: '42G1', teu: '2', tareWeightKg: '3700', maxGrossWeightKg: '30480', sortOrder: 20 },
  { code: '40HC', name: '40 ft High Cube', isoCode: '45G1', teu: '2', tareWeightKg: '3900', maxGrossWeightKg: '30480', sortOrder: 30 },
  { code: '45HC', name: '45 ft High Cube', isoCode: null, teu: '2', tareWeightKg: '4800', maxGrossWeightKg: '32500', sortOrder: 40 },
  { code: '20RF', name: '20 ft Refrigerated', isoCode: '22R1', teu: '1', tareWeightKg: '2900', maxGrossWeightKg: '30480', sortOrder: 50 },
  { code: '40RF', name: '40 ft Refrigerated', isoCode: '42R1', teu: '2', tareWeightKg: '4400', maxGrossWeightKg: '32500', sortOrder: 60 },
  { code: '20OT', name: '20 ft Open Top', isoCode: '22U1', teu: '1', tareWeightKg: '2200', maxGrossWeightKg: '30480', sortOrder: 70 },
  { code: '40OT', name: '40 ft Open Top', isoCode: '42U1', teu: '2', tareWeightKg: '3700', maxGrossWeightKg: '30480', sortOrder: 80 },
  { code: '20FR', name: '20 ft Flat Rack', isoCode: '22P1', teu: '1', tareWeightKg: '2500', maxGrossWeightKg: '30480', sortOrder: 90 },
  { code: '40FR', name: '40 ft Flat Rack', isoCode: '42P1', teu: '2', tareWeightKg: '5000', maxGrossWeightKg: '40000', sortOrder: 100 },
]

async function seedPorts(scope: SeedScope): Promise<void> {
  for (const definition of SAUDI_PORTS) {
    const existing = await scope.em.findOne(FreightPort, {
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
      code: definition.code,
      deletedAt: null,
    })
    if (existing) continue
    scope.em.persist(scope.em.create(FreightPort, {
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
      code: definition.code,
      name: definition.name,
      nameAr: definition.nameAr,
      countryCode: 'SA',
      city: definition.city,
      unLocode: definition.unLocode,
      portType: definition.portType,
      isActive: true,
      notes: null,
    }))
  }
  await scope.em.flush()
}

async function seedContainerTypes(scope: SeedScope): Promise<void> {
  for (const definition of ISO_CONTAINER_TYPES) {
    const existing = await scope.em.findOne(FreightContainerType, {
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
      code: definition.code,
      deletedAt: null,
    })
    if (existing) continue
    scope.em.persist(scope.em.create(FreightContainerType, {
      tenantId: scope.tenantId,
      organizationId: scope.organizationId,
      code: definition.code,
      name: definition.name,
      isoCode: definition.isoCode,
      teu: definition.teu,
      tareWeightKg: definition.tareWeightKg,
      maxGrossWeightKg: definition.maxGrossWeightKg,
      isActive: true,
      sortOrder: definition.sortOrder,
    }))
  }
  await scope.em.flush()
}

export const setup: ModuleSetupConfig = {
  defaultRoleFeatures: {
    superadmin: ['freight.*'],
    admin: [
      'freight.*',
      'customers.companies.view',
      'customers.people.view',
      'sales.orders.view',
      'sales.invoices.manage',
      'sales.payments.manage',
    ],
    employee: ['freight.read', 'freight.driver_app'],
  },
  defaultCustomerRoleFeatures: {
    buyer: ['portal.freight.view', 'portal.freight.respond', 'portal.freight.orders.create', 'portal.freight.rate', 'portal.freight.statements.view'],
    viewer: ['portal.freight.view', 'portal.freight.statements.view'],
  },
  async seedDefaults({ em, tenantId, organizationId }) {
    const scope = { em, tenantId, organizationId }
    await seedPorts(scope)
    await seedContainerTypes(scope)
  },
}

export default setup
