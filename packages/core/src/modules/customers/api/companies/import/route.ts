import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import {
  customerImportBodySchema,
  customerImportResponseSchema,
  runCustomerImport,
} from '../../../lib/customerImportServer'

export const metadata = {
  path: '/customers/companies/import',
  POST: { requireAuth: true, requireFeatures: ['customers.companies.manage'] },
}

export async function POST(req: Request): Promise<Response> {
  return runCustomerImport(req, 'company')
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Customers',
  summary: 'Import companies from a spreadsheet',
  methods: {
    POST: {
      summary: 'Validate (dry-run) or commit a batch of companies',
      requestBody: { contentType: 'application/json', schema: customerImportBodySchema },
      responses: [{
        status: 200,
        description: 'Per-row validation or creation report',
        schema: customerImportResponseSchema,
      }],
    },
  },
}
