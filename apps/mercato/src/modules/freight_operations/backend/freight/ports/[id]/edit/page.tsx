import { Page, PageBody } from '@open-mercato/ui/backend/Page'
import { PortEditForm } from '../../../../../components/referenceData/portsPage'

export default async function FreightPortEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <Page>
      <PageBody>
        <PortEditForm id={id} />
      </PageBody>
    </Page>
  )
}
