import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import {
  customerImportBodySchema,
  customerImportResponseSchema,
  runCustomerImport,
} from '../../../lib/customerImportServer'

export const metadata = {
  path: '/customers/people/import',
  POST: { requireAuth: true, requireFeatures: ['customers.people.manage'] },
}

export async function POST(req: Request): Promise<Response> {
  return runCustomerImport(req, 'person')
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Customers',
  summary: 'Import people from a spreadsheet',
  methods: {
    POST: {
      summary: 'Validate (dry-run) or commit a batch of people',
      requestBody: { contentType: 'application/json', schema: customerImportBodySchema },
      responses: [{
        status: 200,
        description: 'Per-row validation or creation report',
        schema: customerImportResponseSchema,
      }],
    },
  },
}
