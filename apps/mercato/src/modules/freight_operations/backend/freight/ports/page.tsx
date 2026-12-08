import { Page, PageBody } from '@open-mercato/ui/backend/Page'
import { PortsTable } from '../../../components/referenceData/portsPage'

export default function FreightPortsPage() {
  return (
    <Page>
      <PageBody>
        <PortsTable />
      </PageBody>
    </Page>
  )
}
