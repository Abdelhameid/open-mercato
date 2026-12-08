import { Page, PageBody } from '@open-mercato/ui/backend/Page'
import { CommissionRulesTable } from '../../../components/referenceData/commissionRulesPage'

export default function FreightCommissionRulesPage() {
  return (
    <Page>
      <PageBody>
        <CommissionRulesTable />
      </PageBody>
    </Page>
  )
}
