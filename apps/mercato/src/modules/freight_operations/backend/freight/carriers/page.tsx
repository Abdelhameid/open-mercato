import { Page, PageBody } from '@open-mercato/ui/backend/Page'
import { CarriersTable } from '../../../components/referenceData/carriersPage'

export default function FreightCarriersPage() {
  return (
    <Page>
      <PageBody>
        <CarriersTable />
      </PageBody>
    </Page>
  )
}
