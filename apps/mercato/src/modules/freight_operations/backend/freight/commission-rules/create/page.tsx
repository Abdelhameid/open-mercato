import { Page, PageBody } from '@open-mercato/ui/backend/Page'
import { CommissionRuleCreateForm } from '../../../../components/referenceData/commissionRulesPage'

export default function FreightCommissionRuleCreatePage() {
  return (
    <Page>
      <PageBody>
        <CommissionRuleCreateForm />
      </PageBody>
    </Page>
  )
}
