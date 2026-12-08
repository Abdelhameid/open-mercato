import { Page, PageBody } from '@open-mercato/ui/backend/Page'
import { ContainerTypeEditForm } from '../../../../../components/referenceData/containerTypesPage'

export default async function FreightContainerTypeEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <Page>
      <PageBody>
        <ContainerTypeEditForm id={id} />
      </PageBody>
    </Page>
  )
}
