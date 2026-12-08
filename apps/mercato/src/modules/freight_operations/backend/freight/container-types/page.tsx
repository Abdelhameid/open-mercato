import { Page, PageBody } from '@open-mercato/ui/backend/Page'
import { ContainerTypesTable } from '../../../components/referenceData/containerTypesPage'

export default function FreightContainerTypesPage() {
  return (
    <Page>
      <PageBody>
        <ContainerTypesTable />
      </PageBody>
    </Page>
  )
}
