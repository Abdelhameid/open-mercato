import { Page, PageBody } from '@open-mercato/ui/backend/Page'
import { CommissionRuleEditForm } from '../../../../../components/referenceData/commissionRulesPage'

export default async function FreightCommissionRuleEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <Page>
      <PageBody>
        <CommissionRuleEditForm id={id} />
      </PageBody>
    </Page>
  )
}
