import { Page, PageBody } from '@open-mercato/ui/backend/Page'
import { CarrierEditForm } from '../../../../../components/referenceData/carriersPage'

export default async function FreightCarrierEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <Page>
      <PageBody>
        <CarrierEditForm id={id} />
      </PageBody>
    </Page>
  )
}
